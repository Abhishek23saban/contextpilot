import { useCallback, useEffect, useRef, useState } from 'react';
import { aborted, api, apiResponse, errorText, readStream } from './api';
import type { Conversation, Health, Message } from './types';

export function useWorkspace() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [query, setQuery] = useState('');
  const [health, setHealth] = useState<Health | null>(null);
  const [busy, setBusy] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const alive = useRef(true);
  const currentId = useRef<string | null>(null);
  const currentQuery = useRef('');
  const listVersion = useRef(0);
  const selectionRequest = useRef<AbortController | null>(null);
  const generation = useRef<AbortController | null>(null);
  const controllers = useRef(new Set<AbortController>());
  const inFlight = useRef(false);

  function controller() {
    const value = new AbortController();
    controllers.current.add(value);
    return value;
  }
  async function request<T>(path: string, options: RequestInit = {}) {
    const control = controller();
    try {
      const value = await api<T>(path, { ...options, signal: control.signal });
      if (!alive.current || control.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      return value;
    } finally { controllers.current.delete(control); }
  }

  const refreshList = useCallback(async () => {
    const version = ++listVersion.current;
    try {
      const data = await request<Conversation[]>(`/conversations?q=${encodeURIComponent(currentQuery.current)}`);
      if (alive.current && version === listVersion.current) setConversations(data);
    } catch (err) { if (alive.current && !aborted(err)) setError(errorText(err)); }
    finally { if (alive.current && version === listVersion.current) setHistoryLoading(false); }
  }, []);

  useEffect(() => {
    alive.current = true;
    request<Health>('/health').then(setHealth).catch(err => { if (!aborted(err) && alive.current) setError(errorText(err)); });
    return () => {
      alive.current = false;
      controllers.current.forEach(control => control.abort());
      controllers.current.clear();
      generation.current?.abort();
    };
  }, []);

  useEffect(() => {
    currentQuery.current = query;
    setHistoryLoading(true);
    const timer = window.setTimeout(() => { void refreshList(); }, 180);
    return () => window.clearTimeout(timer);
  }, [query, refreshList]);

  async function selectConversation(id: string | null) {
    if (inFlight.current) return;
    selectionRequest.current?.abort();
    currentId.current = id;
    setActiveId(id);
    setMessages([]);
    setDraft('');
    setError('');
    if (!id) { setLoading(false); return; }
    const control = controller();
    selectionRequest.current = control;
    setLoading(true);
    try {
      const data = await api<Message[]>(`/conversations/${id}/messages`, { signal: control.signal });
      if (alive.current && !control.signal.aborted && currentId.current === id) setMessages(data);
    } catch (err) { if (alive.current && !aborted(err)) setError(errorText(err)); }
    finally { controllers.current.delete(control); if (alive.current && !control.signal.aborted && currentId.current === id) setLoading(false); }
  }

  async function synchronizeMessages(id: string) {
    // Closing fetch does not mean the server has already committed cancellation.
    for (const delay of [0, 150, 300, 600, 1000, 1500, 2500]) {
      if (delay) await new Promise(resolve => window.setTimeout(resolve, delay));
      if (!alive.current || currentId.current !== id) return;
      const data = await request<Message[]>(`/conversations/${id}/messages`);
      if (!alive.current || currentId.current !== id) return;
      setMessages(data);
      if (!data.some(message => message.status === 'streaming')) return;
    }
    if (alive.current) setError('The server is still finishing this response. Wait a moment, then reopen this conversation before retrying.');
  }

  async function send(retry = false) {
    if (inFlight.current || (!retry && !draft.trim()) || health?.llm_configured === false) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    selectionRequest.current?.abort();
    const control = controller();
    generation.current = control;
    let id = currentId.current;
    let completed = false;
    try {
      if (!id) {
        const conversation = await request<Conversation>('/conversations', { method: 'POST', body: JSON.stringify({ title: draft.trim().slice(0, 70) }) });
        if (!alive.current || control.signal.aborted) return;
        id = conversation.id;
        currentId.current = id;
        setActiveId(id);
        setConversations(items => [conversation, ...items]);
      }
      const response = await apiResponse(`/conversations/${id}/${retry ? 'retry' : 'messages'}`, {
        method: 'POST', signal: control.signal,
        body: JSON.stringify({ ...(retry ? {} : { content: draft.trim() }), request_id: crypto.randomUUID() }),
      });
      await readStream(response, event => {
        if (!alive.current || control.signal.aborted || currentId.current !== id) return;
        if (event.event === 'start') {
          setDraft('');
          setMessages(previous => {
            const history = retry && previous.at(-1)?.role === 'assistant' ? previous.slice(0, -1) : previous;
            return [...history.filter(message => message.id !== event.data.user_message.id), event.data.user_message, event.data.assistant_message];
          });
        } else if (event.event === 'delta') {
          setMessages(previous => previous.map((message, index) => index === previous.length - 1 && message.role === 'assistant'
            ? { ...message, content: message.content + event.data.text } : message));
        } else {
          completed = true;
          setMessages(previous => previous.map(message => message.id === event.data.message.id ? event.data.message : message));
          if (event.event === 'error') setError(event.data.detail);
        }
      });
    } catch (err) {
      if (alive.current && !aborted(err)) setError(errorText(err));
    } finally {
      controllers.current.delete(control);
      if (alive.current && id && !completed) {
        try { await synchronizeMessages(id); } catch (err) { if (alive.current && !aborted(err)) setError(errorText(err)); }
      }
      if (alive.current) {
        setBusy(false); setStopping(false); inFlight.current = false; generation.current = null;
        void refreshList();
      }
    }
  }

  function stop() { setStopping(true); generation.current?.abort(); }

  async function renameConversation(id: string, title: string) {
    const result = await request<Conversation>(`/conversations/${id}`, { method: 'PATCH', body: JSON.stringify({ title }) });
    setConversations(items => items.map(item => item.id === id ? result : item));
  }

  async function deleteConversation(id: string) {
    await request(`/conversations/${id}`, { method: 'DELETE' });
    if (currentId.current === id) await selectConversation(null);
    setConversations(items => items.filter(item => item.id !== id));
  }

  async function exportConversation() {
    if (!activeId) return;
    const control = controller();
    try {
      const response = await apiResponse(`/conversations/${activeId}/export`, { signal: control.signal });
      const blob = await response.blob();
      if (!alive.current || control.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a'); link.href = url; link.download = 'contextpilot-conversation.md'; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) { if (alive.current && !aborted(err)) setError(errorText(err)); }
    finally { controllers.current.delete(control); }
  }

  return { conversations, activeId, messages, query, setQuery, health, busy, stopping, loading, historyLoading, error, setError,
    draft, setDraft, selectConversation, send, stop, renameConversation, deleteConversation, exportConversation };
}
