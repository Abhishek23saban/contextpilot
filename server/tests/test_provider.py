import asyncio

import httpx
import pytest

from contextpilot.config import Settings
from contextpilot.provider import ChatProvider, ProviderError, build_context


def collect(provider):
    async def consume():
        return [chunk async for chunk in provider.stream([{'role': 'user', 'content': 'Hello'}])]
    return asyncio.run(consume())


def provider_with_response(monkeypatch, body='', status=200):
    settings = Settings(_env_file=None, llm_api_key='test-only-key', llm_model='test-model')
    client_class = httpx.AsyncClient
    transport = httpx.MockTransport(lambda _request: httpx.Response(status, text=body))
    monkeypatch.setattr(httpx, 'AsyncClient', lambda **kwargs: client_class(transport=transport, **kwargs))
    return ChatProvider(settings)


def test_parse_sse_comments_crlf_unicode_and_finish(monkeypatch):
    provider = provider_with_response(monkeypatch, ': keepalive\r\n\r\ndata: {"choices":[{"delta":{"content":"Hello ☀"}}]}\r\n\r\ndata: {"choices":[{"delta":{},"finish_reason":"stop"}]}\r\n\r\ndata: [DONE]\r\n\r\n')
    assert collect(provider) == ['Hello ☀']


@pytest.mark.parametrize('body, expected', [
    ('data: [DONE]\n\n', 'empty reply'),
    ('data: {broken}\n\n', 'invalid stream'),
    ('data: {"choices":[{"delta":{"content":"partial"}}]}\n\n', 'before the reply was complete'),
    ('data: {"choices":[{"delta":{"tool_calls":[{}]}}]}\n\n', 'tool this chat does not support'),
    ('data: {"choices":[{"delta":{"content":"partial"},"finish_reason":"length"}]}\n\n', 'output limit'),
    ('data: {"choices":[{"delta":{"content":"partial"},"finish_reason":"content_filter"}]}\n\n', 'content policy'),
])
def test_invalid_or_incomplete_stream_never_becomes_success(monkeypatch, body, expected):
    provider = provider_with_response(monkeypatch, body)
    with pytest.raises(ProviderError, match=expected):
        collect(provider)


def test_upstream_error_body_is_not_exposed(monkeypatch):
    provider = provider_with_response(monkeypatch, 'secret-token-and-provider-internals', 401)
    with pytest.raises(ProviderError) as error:
        collect(provider)
    assert 'secret-token' not in str(error.value)
    assert 'credentials' in str(error.value)


def test_production_refuses_missing_credentials_and_insecure_configuration():
    with pytest.raises(ValueError, match='Production requires LLM_API_KEY'):
        Settings(_env_file=None, app_env='production', llm_api_key='', llm_model='')
    with pytest.raises(ValueError, match='COOKIE_SECURE'):
        Settings(_env_file=None, app_env='production', llm_api_key='test-only', llm_model='test')


def test_context_excludes_failed_assistant_replies_and_keeps_latest_turn():
    from types import SimpleNamespace
    messages = [
        SimpleNamespace(role='user', status='complete', content='Old question'),
        SimpleNamespace(role='assistant', status='error', content='Misleading partial reply'),
        SimpleNamespace(role='user', status='complete', content='New question'),
    ]
    result = build_context(messages, 'concise', 1000)
    assert result[-1]['content'] == 'New question'
    assert all('Misleading' not in m['content'] for m in result)
