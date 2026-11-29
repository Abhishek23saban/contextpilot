import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, ApiError, errorText } from './api';
import type { Settings, User } from './types';

type SessionValue = {
  user: User | null; loading: boolean; notice: string;
  authenticate: (mode: 'login' | 'register', fields: { email: string; password: string; display_name?: string }) => Promise<void>;
  logout: () => Promise<void>;
  saveSettings: (settings: Settings) => Promise<void>;
};
const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const currentUser = useRef<User | null>(null);
  const setUser = useCallback((value: User | null) => {
    currentUser.current = value;
    setUserState(value);
  }, []);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const version = useRef(0);
  const pending = useRef(new Set<AbortController>());
  const channel = useRef<BroadcastChannel | null>(null);
  const reset = useCallback(() => {
    version.current += 1;
    pending.current.forEach(controller => controller.abort());
    pending.current.clear();
    setUser(null);
  }, [setUser]);

  useEffect(() => {
    const controller = new AbortController();
    const generation = version.current;
    pending.current.add(controller);
    api<User>('/auth/me', { signal: controller.signal }).then(result => {
      if (!controller.signal.aborted && generation === version.current) setUser(result);
    }).catch(error => {
      if (!controller.signal.aborted && !(error instanceof ApiError && error.status === 401)) setNotice('The server is unavailable. Check the connection and try again.');
    }).finally(() => { pending.current.delete(controller); if (!controller.signal.aborted && generation === version.current) setLoading(false); });
    const expired = () => { reset(); setLoading(false); setNotice('Your session has expired. Please sign in again.'); };
    window.addEventListener('contextpilot:session-expired', expired);
    return () => { controller.abort(); window.removeEventListener('contextpilot:session-expired', expired); };
  }, [reset]);

  useEffect(() => {
    const broadcast = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('contextpilot-session') : null;
    channel.current = broadcast;
    let refreshController: AbortController | null = null;
    const refresh = (identityChanged: boolean) => {
      // A focus check must not unmount the workspace or discard its draft.
      // Explicit account changes still clear private data immediately.
      if (identityChanged) {
        reset();
        setLoading(true);
      } else if (pending.current.size > 0) {
        return; // Do not race login, logout, settings, or another session check.
      }
      refreshController?.abort();
      const generation = version.current;
      const controller = new AbortController();
      refreshController = controller;
      pending.current.add(controller);
      api<User>('/auth/me', { signal: controller.signal }).then(result => {
        if (controller.signal.aborted || generation !== version.current) return;
        if (currentUser.current?.id !== result.id) reset();
        setUser(result);
        setLoading(false);
      }).catch(error => {
        if (controller.signal.aborted || generation !== version.current) return;
        if (error instanceof ApiError && error.status === 401) {
          reset();
          setLoading(false);
          setNotice('Your session has expired. Please sign in again.');
        } else {
          setNotice('Could not verify your session. Check your connection and try again.');
        }
      }).finally(() => {
        pending.current.delete(controller);
        if (!controller.signal.aborted && generation === version.current) setLoading(false);
      });
    };
    const onFocus = () => refresh(false);
    if (broadcast) broadcast.onmessage = () => refresh(true);
    window.addEventListener('focus', onFocus);
    return () => {
      refreshController?.abort();
      broadcast?.close();
      channel.current = null;
      window.removeEventListener('focus', onFocus);
    };
  }, [reset, setUser]);

  async function authenticate(mode: 'login' | 'register', fields: { email: string; password: string; display_name?: string }) {
    reset();
    const generation = version.current;
    const controller = new AbortController();
    pending.current.add(controller);
    try {
      const result = await api<User>(`/auth/${mode}`, { method: 'POST', body: JSON.stringify(fields), signal: controller.signal });
      if (generation === version.current && !controller.signal.aborted) { setUser(result); setNotice(''); channel.current?.postMessage('changed'); }
    } finally { pending.current.delete(controller); }
  }

  async function logout() {
    // Unmount the workspace immediately, cancelling streams and removing user data.
    setLoading(true);
    reset();
    const controller = new AbortController();
    pending.current.add(controller);
    try { await api('/auth/logout', { method: 'POST', signal: controller.signal }); setNotice(''); channel.current?.postMessage('changed'); }
    catch (error) { setNotice(`The server could not confirm sign-out: ${errorText(error)} Close this browser session if you are on a shared device.`); }
    finally { pending.current.delete(controller); setLoading(false); }
  }

  async function saveSettings(settings: Settings) {
    const generation = version.current;
    const controller = new AbortController();
    pending.current.add(controller);
    try {
      const result = await api<User>('/settings', { method: 'PATCH', body: JSON.stringify(settings), signal: controller.signal });
      if (generation === version.current && !controller.signal.aborted) setUser(result);
    } finally { pending.current.delete(controller); }
  }

  return <SessionContext.Provider value={{ user, loading, notice, authenticate, logout, saveSettings }}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error('SessionProvider is missing.');
  return value;
}
