import { useEffect, useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, FormControlLabel, FormLabel, Radio, RadioGroup } from '@mui/material';
import { useSession } from '../Session';
import type { Settings } from '../types';
import { errorText } from '../api';

export function SettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, saveSettings } = useSession();
  const [settings, setSettings] = useState<Settings>(user!.settings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (open && user) { setSettings(user.settings); setError(''); } }, [open, user]);
  async function save() {
    setBusy(true); setError('');
    try { await saveSettings(settings); onClose(); }
    catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  }
  return <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="xs" aria-labelledby="settings-title">
    <DialogTitle id="settings-title">Make yourself at home</DialogTitle>
    <DialogContent><p className="muted">Your preferences, saved to your account.</p>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <FormControl fullWidth sx={{ my: 2 }} disabled={busy}><FormLabel>Appearance</FormLabel><RadioGroup row value={settings.theme} onChange={event => setSettings({ ...settings, theme: event.target.value as Settings['theme'] })}><FormControlLabel value="light" control={<Radio size="small" />} label="Light" /><FormControlLabel value="dark" control={<Radio size="small" />} label="Dark" /><FormControlLabel value="system" control={<Radio size="small" />} label="System" /></RadioGroup></FormControl>
      <FormControl fullWidth sx={{ my: 2 }} disabled={busy}><FormLabel>Response style</FormLabel><RadioGroup value={settings.response_style} onChange={event => setSettings({ ...settings, response_style: event.target.value as Settings['response_style'] })}><FormControlLabel value="concise" control={<Radio size="small" />} label="Concise — get to the point" /><FormControlLabel value="balanced" control={<Radio size="small" />} label="Balanced — just enough detail" /><FormControlLabel value="detailed" control={<Radio size="small" />} label="Detailed — explore the reasoning" /></RadioGroup></FormControl>
      <p className="settings-footnote">The response style applies to your next message. ContextPilot can make mistakes; check important information.</p>
    </DialogContent><DialogActions sx={{ px: 3, pb: 3 }}><Button onClick={onClose} disabled={busy} color="inherit">Cancel</Button><Button onClick={save} disabled={busy} variant="contained">{busy ? 'Saving…' : 'Save preferences'}</Button></DialogActions>
  </Dialog>;
}
