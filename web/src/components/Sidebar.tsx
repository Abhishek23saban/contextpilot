import { useState } from 'react';
import { Avatar, Button, IconButton, InputBase, Menu, MenuItem, Skeleton, Tooltip } from '@mui/material';
import { Brand, Icon } from './Icon';
import type { Conversation, User } from '../types';

type Props = { user: User; conversations: Conversation[]; activeId: string | null; query: string; setQuery: (query: string) => void; busy: boolean; loading: boolean;
  onSelect: (id: string | null) => void; onRename: (conversation: Conversation) => void; onDelete: (conversation: Conversation) => void; onSettings: () => void; onLogout: () => void; onClose: () => void };

export function Sidebar({ user, conversations, activeId, query, setQuery, busy, loading, onSelect, onRename, onDelete, onSettings, onLogout, onClose }: Props) {
  const [menu, setMenu] = useState<{ anchor: HTMLElement; conversation: Conversation } | null>(null);
  function select(id: string | null) { onSelect(id); onClose(); }
  return <aside className="sidebar">
    <div className="sidebar-top"><Brand /><IconButton className="mobile-close" aria-label="Close sidebar" onClick={onClose}><Icon name="close" /></IconButton></div>
    <Button className="new-chat-button" variant="outlined" fullWidth startIcon={<Icon name="plus" />} onClick={() => select(null)} disabled={busy}>New conversation<span className="new-chat-shortcut">↗</span></Button>
    <div className="search-field"><Icon name="search" fontSize="small" /><InputBase value={query} onChange={event => setQuery(event.target.value)} placeholder="Search conversations" inputProps={{ 'aria-label': 'Search conversations', maxLength: 100 }} fullWidth />{query && <IconButton size="small" aria-label="Clear search" onClick={() => setQuery('')}><Icon name="close" fontSize="small" /></IconButton>}</div>
    <div className="history-heading"><span>{query ? 'SEARCH RESULTS' : 'YOUR CONVERSATIONS'}</span><span>{conversations.length || ''}</span></div>
    <nav className="history-list" aria-label="Conversations" aria-busy={loading}>
      {loading && conversations.length === 0 ? <div className="history-skeleton"><Skeleton /><Skeleton /><Skeleton /></div>
        : conversations.length === 0 ? <div className="history-empty"><Icon name={query ? 'search' : 'chat'} /><p>{query ? 'No conversations found.' : 'A fresh start.'}</p><span>{query ? 'Try a different search.' : 'Your conversations will appear here.'}</span></div>
          : conversations.map(conversation => <div key={conversation.id} className={`history-row ${activeId === conversation.id ? 'active' : ''}`}><button type="button" className="history-select" disabled={busy} onClick={() => select(conversation.id)} aria-current={activeId === conversation.id ? 'page' : undefined}><Icon name="chat" fontSize="small" /><span>{conversation.title}</span></button><Tooltip title="Conversation options"><IconButton size="small" aria-label={`Options for ${conversation.title}`} disabled={busy} onClick={event => setMenu({ anchor: event.currentTarget, conversation })}><Icon name="more" fontSize="small" /></IconButton></Tooltip></div>)}
    </nav>
    <div className="sidebar-bottom"><div className="sidebar-tip"><span className="tip-symbol">✦</span><p>A thought worth keeping?<br /><span>Export any conversation as Markdown.</span></p></div><div className="account-row"><Avatar sx={{ width: 33, height: 33, bgcolor: '#454a40', color: '#ecdfba', fontSize: 13 }}>{user.display_name.slice(0, 2).toUpperCase()}</Avatar><div className="account-name"><strong>{user.display_name}</strong><span>Personal workspace</span></div><Tooltip title="Settings"><IconButton aria-label="Settings" size="small" onClick={onSettings}><Icon name="settings" fontSize="small" /></IconButton></Tooltip><Tooltip title="Sign out"><IconButton aria-label="Sign out" size="small" onClick={onLogout}><Icon name="logout" fontSize="small" /></IconButton></Tooltip></div></div>
    <Menu anchorEl={menu?.anchor} open={Boolean(menu)} onClose={() => setMenu(null)}><MenuItem onClick={() => { if (menu) onRename(menu.conversation); setMenu(null); }}><Icon name="pencil" fontSize="small" sx={{ mr: 1.5 }} />Rename</MenuItem><MenuItem sx={{ color: 'error.main' }} onClick={() => { if (menu) onDelete(menu.conversation); setMenu(null); }}><Icon name="trash" fontSize="small" sx={{ mr: 1.5 }} />Delete</MenuItem></Menu>
  </aside>;
}
