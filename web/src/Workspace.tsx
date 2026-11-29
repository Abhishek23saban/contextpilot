import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Alert, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Drawer, IconButton, InputBase, LinearProgress, TextField, Tooltip } from '@mui/material';
import { useSession } from './Session';
import { useWorkspace } from './useWorkspace';
import { errorText } from './api';
import type { Conversation } from './types';
import { Brand, Icon, type IconName } from './components/Icon';
import { Sidebar } from './components/Sidebar';
import { MessageItem } from './components/MessageItem';
import { SettingsDialog } from './components/SettingsDialog';

const starters: { icon: IconName; label: string; hint: string; prompt: string }[] = [
  { icon: 'layers', label: 'Make it click', hint: 'Understand something new', prompt: 'Explain a complex topic using a simple analogy. First, ask me which topic I would like to understand.' },
  { icon: 'write', label: 'Find the words', hint: 'Shape a thought into a draft', prompt: 'Help me turn an idea into a clear piece of writing. Ask me about the audience and the message I want to convey.' },
  { icon: 'code', label: 'Think in code', hint: 'Work through a problem', prompt: 'Help me reason through a programming problem step by step. Ask me what I am building and where I am stuck.' },
  { icon: 'sun', label: 'Explore an idea', hint: 'Follow your curiosity', prompt: 'Be my brainstorming partner. Ask me one question to understand the idea I want to explore.' },
];

export function Workspace() {
  const { user, logout } = useSession();
  const chat = useWorkspace();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editing, setEditing] = useState<{ kind: 'rename' | 'delete'; conversation: Conversation } | null>(null);
  const [title, setTitle] = useState('');
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const scrollPane = useRef<HTMLDivElement>(null);
  const nearBottom = useRef(true);
  const composer = useRef<HTMLTextAreaElement>(null);
  const active = chat.conversations.find(conversation => conversation.id === chat.activeId);
  const staleStream = chat.messages.some(message => message.status === 'streaming') && !chat.busy;
  const sendDisabled = chat.busy || chat.loading || staleStream || !chat.health?.llm_configured;

  useEffect(() => { nearBottom.current = true; }, [chat.activeId]);
  useEffect(() => {
    if (nearBottom.current && scrollPane.current) scrollPane.current.scrollTop = scrollPane.current.scrollHeight;
  }, [chat.messages, chat.busy]);

  function edit(kind: 'rename' | 'delete', conversation: Conversation) { setEditing({ kind, conversation }); setTitle(conversation.title); setDialogError(''); }
  async function submitEdit(event: FormEvent) {
    event.preventDefault(); if (!editing) return;
    setDialogBusy(true); setDialogError('');
    try {
      if (editing.kind === 'rename') await chat.renameConversation(editing.conversation.id, title.trim());
      else await chat.deleteConversation(editing.conversation.id);
      setEditing(null);
    } catch (err) { setDialogError(errorText(err)); }
    finally { setDialogBusy(false); }
  }
  const sidebar = <Sidebar user={user!} conversations={chat.conversations} activeId={chat.activeId} query={chat.query} setQuery={chat.setQuery} busy={chat.busy} loading={chat.historyLoading} onSelect={id => void chat.selectConversation(id)} onRename={conversation => edit('rename', conversation)} onDelete={conversation => edit('delete', conversation)} onSettings={() => setSettingsOpen(true)} onLogout={() => void logout()} onClose={() => setMobileOpen(false)} />;
  return <div className="workspace">
    <div className="desktop-sidebar">{sidebar}</div>
    <Drawer open={mobileOpen} onClose={() => setMobileOpen(false)} className="mobile-drawer" slotProps={{ paper: { sx: { width: 284, background: '#222622' } } }}>{sidebar}</Drawer>
    <main className="main-panel">
      <header className="workspace-header"><div className="header-left"><IconButton className="mobile-menu" aria-label="Open sidebar" onClick={() => setMobileOpen(true)}><Icon name="menu" /></IconButton><div className="header-title">{active?.title || 'A fresh conversation'}</div></div><div className="header-actions"><span className="model-label" title={chat.health?.model}><span className={`connection-dot ${chat.health?.llm_configured ? 'connected' : ''}`} />{chat.health?.llm_configured ? chat.health.model : 'AI not connected'}</span>{chat.activeId && <Tooltip title="Export conversation"><IconButton aria-label="Export conversation" onClick={() => void chat.exportConversation()} disabled={chat.busy}><Icon name="download" fontSize="small" /></IconButton></Tooltip>}<Tooltip title="Response preferences"><Button color="inherit" className="style-button" onClick={() => setSettingsOpen(true)} endIcon={<Icon name="settings" sx={{ fontSize: '15px !important' }} />}>{user!.settings.response_style}</Button></Tooltip></div></header>
      {chat.health && !chat.health.llm_configured && <div className="connection-banner"><Icon name="sun" fontSize="small" /><span><strong>Your workspace is ready.</strong> Connect an AI provider on the server to start chatting. No responses are simulated.</span></div>}
      <div className="conversation-scroll" ref={scrollPane} onScroll={() => { const el = scrollPane.current; if (el) nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120; }}>
        {chat.loading ? <div className="conversation-loading"><CircularProgress size={26} /><span>Opening conversation…</span></div> : chat.messages.length === 0 ? <div className="welcome"><span className="welcome-symbol"><Icon name="sun" /></span><span className="eyebrow">HELLO, {user!.display_name.split(' ')[0].toUpperCase()}</span><h1>Where should we begin?</h1><p>Bring a question, a rough idea, or a little curiosity.<br className="desktop-break" /> We’ll take it from there.</p><div className="starter-grid">{starters.map(starter => <button className="starter-card" key={starter.label} onClick={() => { chat.setDraft(starter.prompt); composer.current?.focus(); }} disabled={chat.busy}><Icon name={starter.icon} /><strong>{starter.label}</strong><span>{starter.hint}</span><Icon name="arrowRight" className="starter-arrow" /></button>)}</div></div>
          : <div className="message-list"><div className="conversation-divider"><span>A little clarity, one message at a time</span></div>{chat.messages.map((message, index) => <MessageItem key={message.id} message={message} name={user!.display_name} canRetry={message.role === 'assistant' && index === chat.messages.length - 1 && !sendDisabled} onRetry={() => void chat.send(true)} onError={chat.setError} />)}</div>}
      </div>
      <div className="composer-region"><div className="composer-inner">
        {chat.error && <Alert severity="error" onClose={() => chat.setError('')} sx={{ mb: 1.5 }}>{chat.error}</Alert>}
        {staleStream && !chat.error && <Alert severity="info" sx={{ mb: 1.5 }} action={<Button color="inherit" size="small" onClick={() => void chat.selectConversation(chat.activeId)}>Refresh</Button>}>A response is still being finalized. Refresh this conversation before continuing.</Alert>}
        <form className={`composer ${chat.busy ? 'composer-active' : ''}`} onSubmit={event => { event.preventDefault(); if (!sendDisabled) void chat.send(); }}>
          <InputBase multiline minRows={1} maxRows={6} fullWidth inputRef={composer} value={chat.draft} onChange={event => chat.setDraft(event.target.value)} placeholder="What’s on your mind?" inputProps={{ 'aria-label': 'Message ContextPilot', maxLength: 12000 }} disabled={chat.busy || chat.loading} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); if (!sendDisabled) void chat.send(); } }} />
          <div className="composer-bottom"><span className="composer-hint">{chat.stopping ? 'Stopping and saving your response…' : chat.busy ? 'ContextPilot is thinking…' : <><span className="composer-spark">✦</span> A good conversation starts here</>}</span><div className="composer-controls">{chat.draft.length > 11000 && <span className="character-count">{chat.draft.length.toLocaleString()}/12,000</span>}{chat.busy ? <Tooltip title="Stop response"><span><IconButton aria-label="Stop response" className="send-button stop-button" onClick={chat.stop} disabled={chat.stopping}>{chat.stopping ? <CircularProgress size={16} color="inherit" /> : <Icon name="stop" fontSize="small" />}</IconButton></span></Tooltip> : <Tooltip title="Send message"><span><IconButton aria-label="Send message" className="send-button" type="submit" disabled={sendDisabled || !chat.draft.trim()}><Icon name="arrow" fontSize="small" /></IconButton></span></Tooltip>}</div></div>
          {chat.stopping && <LinearProgress className="stop-progress" />}
        </form>
        <div className="composer-footer"><span>ContextPilot can make mistakes. Check important information.</span><span className="keyboard-hint">Enter to send · Shift + Enter for a new line</span></div>
      </div></div>
    </main>
    <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    <Dialog open={Boolean(editing)} onClose={dialogBusy ? undefined : () => setEditing(null)} fullWidth maxWidth="xs"><form onSubmit={submitEdit}><DialogTitle>{editing?.kind === 'rename' ? 'Rename conversation' : 'Delete this conversation?'}</DialogTitle><DialogContent>{dialogError && <Alert severity="error" sx={{ mb: 2 }}>{dialogError}</Alert>}{editing?.kind === 'rename' ? <TextField label="Conversation title" value={title} onChange={event => setTitle(event.target.value)} autoFocus fullWidth required disabled={dialogBusy} inputProps={{ maxLength: 120 }} sx={{ mt: 1 }} /> : <p className="muted">“{editing?.conversation.title}” and all its messages will be permanently deleted.</p>}</DialogContent><DialogActions sx={{ px: 3, pb: 3 }}><Button onClick={() => setEditing(null)} disabled={dialogBusy} color="inherit">Cancel</Button><Button variant="contained" color={editing?.kind === 'delete' ? 'error' : 'primary'} type="submit" disabled={dialogBusy || (editing?.kind === 'rename' && !title.trim())}>{dialogBusy ? 'Working…' : editing?.kind === 'rename' ? 'Save name' : 'Delete conversation'}</Button></DialogActions></form></Dialog>
  </div>;
}
