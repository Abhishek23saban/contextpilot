"""Run one small real-provider streaming smoke check without printing secrets."""
import asyncio
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'server'))
from contextpilot.config import Settings
from contextpilot.provider import ChatProvider, ProviderError


async def main():
    settings = Settings()
    if not settings.llm_configured:
        print('NOT CONFIGURED: enter LLM_API_KEY and LLM_MODEL in the root .env.')
        return 1
    print('Testing configured model:', settings.llm_model)
    chunks = []
    try:
        async with asyncio.timeout(settings.stream_timeout_seconds):
            async for chunk in ChatProvider(settings).stream([
                {'role': 'user', 'content': 'Reply with exactly: ContextPilot connection verified'}
            ]):
                chunks.append(chunk)
    except (ProviderError, TimeoutError) as exc:
        print('FAILED:', str(exc) if isinstance(exc, ProviderError) else 'Provider timed out.')
        return 1
    print(f'PASS: received {len(chunks)} streamed text chunks, {len("".join(chunks))} characters.')
    return 0


if __name__ == '__main__':
    raise SystemExit(asyncio.run(main()))

