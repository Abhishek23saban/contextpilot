import { useState } from 'react';
import { Avatar, Button, Tooltip } from '@mui/material';
import { Icon } from './Icon';
import { Markdown } from './Markdown';
import type { Message } from '../types';

export function MessageItem({ message, name, canRetry, onRetry, onError }: { message: Message; name: string; canRetry: boolean; onRetry: () => void; onError: (error: string) => void }) {
  const [copied, setCopied] = useState(false);
  const assistant = message.role === 'assistant';
  async function copy() {
    try { await navigator.clipboard.writeText(message.content); setCopied(true); window.setTimeout(() => setCopied(false), 1800); }
    catch { onError('Copy was blocked by the browser. You can select and copy the text directly.'); }
  }
  return <article className={`message ${assistant ? 'assistant-message' : 'user-message'}`} aria-label={`${assistant ? 'ContextPilot' : name} message`}>
    {assistant ? <span className="assistant-avatar"><Icon name="sun" /></span> : <Avatar className="user-avatar" sx={{ width: 31, height: 31, fontSize: 11 }}>{name.slice(0, 2).toUpperCase()}</Avatar>}
    <div className="message-body"><div className="message-heading"><strong>{assistant ? 'ContextPilot' : 'You'}</strong>{message.status === 'streaming' && <span className="stream-label">Thinking with you</span>}{message.status === 'cancelled' && <span className="status-label">Stopped</span>}{message.status === 'error' && <span className="status-label error-label">Incomplete response</span>}</div>
      {message.content ? <><Markdown content={message.content} />{message.status === 'streaming' && <span className="stream-cursor" aria-hidden="true" />}</> : message.status === 'streaming' ? <span className="thinking-dots" aria-label="Generating response"><i /><i /><i /></span> : <p className="muted">{message.status === 'cancelled' ? 'Response stopped before any text arrived.' : 'No reply was generated. Please try again.'}</p>}
      {message.status !== 'streaming' && <div className="message-actions">{message.content && <Tooltip title={copied ? 'Copied' : 'Copy message'}><Button size="small" color="inherit" startIcon={<Icon name={copied ? 'check' : 'copy'} />} onClick={copy}>{copied ? 'Copied' : 'Copy'}</Button></Tooltip>}{canRetry && <Button size="small" color="inherit" startIcon={<Icon name="retry" />} onClick={onRetry}>Retry</Button>}</div>}
    </div>
  </article>;
}
