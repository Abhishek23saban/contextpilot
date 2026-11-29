"""A deliberately small OpenAI-compatible SSE adapter, with no fake fallback."""
import json
from collections.abc import AsyncIterator

import httpx


class ProviderError(Exception):
    """A safe, user-facing provider failure (never includes credentials or payloads)."""


class ChatProvider:
    def __init__(self, settings):
        self.settings = settings

    async def stream(self, messages: list[dict]) -> AsyncIterator[str]:
        settings = self.settings
        timeout = httpx.Timeout(30.0, connect=10.0)
        try:
            async with httpx.AsyncClient(timeout=timeout, follow_redirects=False) as client:
                async with client.stream(
                    'POST', settings.llm_base_url.rstrip('/') + '/chat/completions',
                    headers={'Authorization': 'Bearer ' + settings.llm_api_key.get_secret_value(), 'Accept': 'text/event-stream'},
                    json={'model': settings.llm_model, 'messages': messages, 'stream': True, 'max_tokens': 2048},
                ) as response:
                    if response.status_code in {401, 403}:
                        raise ProviderError('The AI provider rejected its credentials. Check the server configuration.')
                    if response.status_code == 429:
                        raise ProviderError('The AI provider is at its usage limit. Please try again later.')
                    if response.status_code >= 400:
                        raise ProviderError('The AI provider could not complete this request. Please try again.')
                    data_lines = []
                    saw_content = False
                    finished = False
                    event_size = 0
                    async for line in response.aiter_lines():
                        if line == '':
                            if not data_lines:
                                continue
                            raw = '\n'.join(data_lines)
                            data_lines = []
                            event_size = 0
                            if raw.strip() == '[DONE]':
                                finished = True
                                break
                            try:
                                payload = json.loads(raw)
                                if 'error' in payload:
                                    raise ProviderError('The AI provider returned an error. Please try again.')
                                choices = payload.get('choices', [])
                                if not choices:
                                    continue
                                choice = choices[0]
                                delta = choice.get('delta', {})
                                if delta.get('tool_calls') or delta.get('function_call'):
                                    raise ProviderError('This model requested a tool this chat does not support. Choose a chat model.')
                                content = delta.get('content')
                                if isinstance(content, str) and content:
                                    saw_content = True
                                    yield content
                                finish_reason = choice.get('finish_reason')
                                if finish_reason == 'length':
                                    raise ProviderError('The reply reached the model output limit and is incomplete. Try a more focused question.')
                                if finish_reason == 'content_filter':
                                    raise ProviderError('The AI provider stopped this reply because of its content policy.')
                                if finish_reason in {'tool_calls', 'function_call'}:
                                    raise ProviderError('This model requested a tool this chat does not support. Choose a chat model.')
                                if finish_reason == 'stop':
                                    finished = True
                            except (ValueError, TypeError, AttributeError, IndexError):
                                raise ProviderError('The AI provider returned an invalid stream.') from None
                        elif line.startswith('data:'):
                            event_size += len(line)
                            if event_size > 262144:
                                raise ProviderError('The AI provider returned an oversized stream event.')
                            data_lines.append(line[5:].lstrip(' '))
                    if not saw_content:
                        raise ProviderError('The AI provider returned an empty reply. Please retry or select another model.')
                    if not finished:
                        raise ProviderError('The AI connection ended before the reply was complete. Please retry.')
        except httpx.TimeoutException:
            raise ProviderError('The AI provider timed out. Please try again.') from None
        except httpx.HTTPError:
            raise ProviderError('Could not connect to the AI provider. Please try again.') from None


def build_context(messages, response_style: str, budget: int) -> list[dict]:
    instruction = {
        'concise': 'Keep answers brief and direct.',
        'detailed': 'Explain your reasoning clearly with useful examples, without exposing private chain-of-thought.',
        'balanced': 'Use clear explanations and a useful level of detail.',
    }[response_style]
    system = (
        'You are ContextPilot, a helpful conversational assistant. ' + instruction +
        ' Use Markdown for formatting, tables, lists and fenced code where useful. '
        'Be honest about uncertainty. You do not have browsing or external tools; never pretend you used them. '
        'Do not invent links to images. If asked to display an image supplied by the user, use its given URL.'
    )
    history = []
    used = len(system)
    for message in reversed(messages):
        if message.role == 'assistant' and message.status != 'complete':
            continue
        if used + len(message.content) > budget:
            break
        history.append({'role': message.role, 'content': message.content})
        used += len(message.content)
    history.reverse()
    while history and history[0]['role'] != 'user':
        history.pop(0)
    return [{'role': 'system', 'content': system}, *history]
