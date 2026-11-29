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
  const [user, setUser] = useState<User | null>(null);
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
  }, []);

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
    const refresh = () => {
      reset();
      setLoading(true);
      const generation = version.current;
      const controller = new AbortController();
      pending.current.add(controller);
      api<User>('/auth/me', { signal: controller.signal }).then(result => {
        if (!controller.signal.aborted && generation === version.current) setUser(result);
      }).catch(error => {
        if (!controller.signal.aborted && !(error instanceof ApiError && error.status === 401)) setNotice('Please sign in again to verify your session.');
      }).finally(() => {
        pending.current.delete(controller);
        if (!controller.signal.aborted && generation === version.current) setLoading(false);
      });
    };
    if (broadcast) broadcast.onmessage = refresh;
    window.addEventListener('focus', refresh);
    return () => { broadcast?.close(); channel.current = null; window.removeEventListener('focus', refresh); };
  }, [reset]);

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
    try { await api('/auth/logout', { method: 'POST' }); setNotice(''); channel.current?.postMessage('changed'); }
    catch (error) { setNotice(`The server could not confirm sign-out: ${errorText(error)} Close this browser session if you are on a shared device.`); }
    finally { setLoading(false); }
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
