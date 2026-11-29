import { describe, expect, it } from 'vitest';
import { EventDecoder, readStream } from './api';

describe('SSE transport', () => {
  it('buffers fragmented CRLF frames and ignores heartbeat comments', () => {
    const decoder = new EventDecoder();
    expect(decoder.push(': heartbeat\r\n\r\nevent: delta\r\ndata: {"text":"hel')).toEqual([]);
    expect(decoder.push('lo"}\r\n\r')).toEqual([]);
    expect(decoder.push('\nevent: done\ndata: {}\n\n')).toEqual([
      { event: 'delta', data: '{"text":"hello"}' }, { event: 'done', data: '{}' },
    ]);
  });
  it('joins multiple data lines and preserves empty data fields', () => {
    expect(new EventDecoder().push('data: one\ndata: two\n\ndata:\n\n')).toEqual([
      { event: 'message', data: 'one\ntwo' }, { event: 'message', data: '' },
    ]);
  });
  it('decodes UTF-8 across byte boundaries', async () => {
    const data = new TextEncoder().encode('event: delta\ndata: {"text":"✨"}\n\nevent: done\ndata: {"message":{}}\n\n');
    const chunks = new ReadableStream({ start(controller) { for (const byte of data) controller.enqueue(new Uint8Array([byte])); controller.close(); } });
    const received: unknown[] = [];
    await readStream(new Response(chunks), event => received.push(event));
    expect(received[0]).toEqual({ event: 'delta', data: { text: '✨' } });
  });
  it('does not report a truncated stream as successful', async () => {
    await expect(readStream(new Response('event: delta\ndata: {"text":"partial"}\n\n'), () => {})).rejects.toThrow('connection ended');
  });
});
