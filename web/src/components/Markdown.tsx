import { useState } from 'react';
import { Button } from '@mui/material';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { Icon } from './Icon';

function ExternalImage({ src, alt }: { src?: string; alt?: string }) {
  const [loaded, setLoaded] = useState(false);
  let address: URL;
  try { address = new URL(src || ''); } catch { return <span>[Image unavailable]</span>; }
  if (!['http:', 'https:'].includes(address.protocol)) return <span>[Image unavailable]</span>;
  return loaded ? <img className="message-image" src={src} alt={alt || 'Image from the conversation'} loading="lazy" referrerPolicy="no-referrer" />
    : <span className="image-consent"><Icon name="image" /><span><strong>{alt || 'External image'}</strong><small>Load from {address.hostname}. This shares your IP address with that host.</small></span><Button size="small" onClick={() => setLoaded(true)}>Load image</Button></span>;
}

export function Markdown({ content }: { content: string }) {
  return <div className="markdown"><ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}
    components={{
      a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
      img: ({ src, alt }) => <ExternalImage src={typeof src === 'string' ? src : undefined} alt={alt} />,
      table: ({ children }) => <div className="table-scroll"><table>{children}</table></div>,
    }}>{content}</ReactMarkdown></div>;
}
