import type { StreamEvent } from './types';

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export async function apiResponse(path: string, options: RequestInit = {}): Promise<Response> {
  const headers = new Headers(options.headers);
  if (options.body) headers.set('Content-Type', 'application/json');
  if (options.method && options.method !== 'GET') headers.set('X-ContextPilot-Request', '1');
  const response = await fetch(`/api${path}`, { ...options, headers, credentials: 'include' });
  if (!response.ok) {
    const body = await response.json().catch(error => {
      if (options.signal?.aborted || aborted(error)) throw error;
      return {};
    });
    if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const message = typeof body.detail === 'string' ? body.detail
      : Array.isArray(body.detail) ? body.detail.map((item: { msg: string }) => item.msg).join('. ')
      : `Request failed (${response.status}). Please try again.`;
    if (response.status === 401 && !['/auth/login', '/auth/register', '/auth/me'].includes(path)) {
      window.dispatchEvent(new Event('contextpilot:session-expired'));
    }
    throw new ApiError(message, response.status);
  }
  return response;
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await apiResponse(path, options);
  return response.status === 204 ? undefined as T : response.json();
}

/** Incremental SSE framing handles network chunks, CRLF, comments and UTF-8. */
export class EventDecoder {
  private buffer = '';
  push(text: string): Array<{ event: string; data: string }> {
    this.buffer += text;
    const result: Array<{ event: string; data: string }> = [];
    let delimiter: RegExpExecArray | null;
    while ((delimiter = /\r?\n\r?\n/.exec(this.buffer))) {
      const block = this.buffer.slice(0, delimiter.index);
      this.buffer = this.buffer.slice(delimiter.index + delimiter[0].length);
      let event = 'message';
      const data: string[] = [];
      for (const line of block.split(/\r?\n/)) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
      }
      if (data.length) result.push({ event, data: data.join('\n') });
    }
    return result;
  }
}

export async function readStream(response: Response, onEvent: (event: StreamEvent) => void): Promise<void> {
  if (!response.body) throw new Error('Your browser could not open the response stream.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const frames = new EventDecoder();
  let terminal = false;
  try {
    while (true) {
      const { value, done } = await reader.read();
      const text = decoder.decode(value, { stream: !done });
      for (const frame of frames.push(text)) {
        if (!['start', 'delta', 'done', 'error'].includes(frame.event)) continue;
        const event = { event: frame.event, data: JSON.parse(frame.data) } as StreamEvent;
        if (event.event === 'done' || event.event === 'error') terminal = true;
        onEvent(event);
      }
      if (done) break;
    }
    if (!terminal) throw new Error('The connection ended before the reply finished. You can retry the response.');
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

export function aborted(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}
