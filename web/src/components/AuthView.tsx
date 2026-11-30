import { useState, type FormEvent } from 'react';
import { Alert, Button, CircularProgress, TextField } from '@mui/material';
import { useSession } from '../Session';
import { errorText } from '../api';
import { Brand, Icon } from './Icon';

export function AuthView() {
  const { authenticate, notice } = useSession();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setBusy(true); setError('');
    try { await authenticate(mode, { email: String(values.get('email')), password: String(values.get('password')), ...(mode === 'register' ? { display_name: String(values.get('display_name')) } : {}) }); }
    catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  }
  return <div className="auth-layout">
    <aside className="auth-story">
      <Brand />
      <div className="story-main"><span className="eyebrow">A little room for big ideas</span><h1>Good questions.<br />Clearer thinking.</h1><p>A quiet space to explore an idea, untangle a problem, or find the words you were looking for.</p><div className="orbit-illustration" aria-hidden="true"><span className="orbit orbit-one" /><span className="orbit orbit-two" /><span className="orbit orbit-three" /><span className="orbit-center"><Icon name="sun" /></span><span className="orbit-dot" /></div></div>
      <div className="story-footer"><span>One conversation at a time.</span><span>✦</span></div>
    </aside>
    <main className="auth-main">
      <div className="mobile-brand"><Brand /></div>
      <div className="auth-form-wrap"><span className="eyebrow">YOUR SPACE TO THINK</span><h2>{mode === 'login' ? 'Welcome back.' : 'Make room for clarity.'}</h2><p className="muted">{mode === 'login' ? 'Sign in to pick up where you left off.' : 'Create an account to start your first conversation.'}</p>
        {(error || notice) && <Alert severity={error ? 'error' : 'info'} sx={{ my: 2 }}>{error || notice}</Alert>}
        <Alert severity="info" sx={{ mb: 2 }}>
          Assessment demo: use a unique test password, not one you use for other accounts. Please avoid personal or confidential information in chats.
        </Alert>
        <form onSubmit={submit} className="auth-form">
          {mode === 'register' && <TextField name="display_name" label="Your name" autoComplete="name" required fullWidth inputProps={{ maxLength: 80 }} disabled={busy} />}
          <TextField name="email" label="Email address" type="email" autoComplete="email" required fullWidth disabled={busy} inputProps={{ maxLength: 254 }} />
          <TextField name="password" label="Password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required fullWidth disabled={busy} inputProps={{ minLength: mode === 'register' ? 12 : 1, maxLength: 128 }} helperText={mode === 'register' ? 'Use at least 12 characters.' : undefined} />
          <Button variant="contained" type="submit" size="large" disabled={busy} endIcon={busy ? <CircularProgress size={18} color="inherit" /> : <Icon name="arrowRight" />}>{mode === 'login' ? 'Sign in' : 'Create account'}</Button>
        </form>
        <p className="auth-switch">{mode === 'login' ? 'New to ContextPilot?' : 'Already have an account?'} <button type="button" disabled={busy} onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button></p>
        <div className="auth-privacy"><Icon name="lock" fontSize="small" /><span>Your conversations are private to your account.</span></div>
      </div><span className="auth-bottom">ContextPilot · Thoughtfully simple.</span>
    </main>
  </div>;
}
