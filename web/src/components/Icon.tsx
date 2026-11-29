import { SvgIcon, type SvgIconProps } from '@mui/material';

const paths = {
  sun: 'M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  plus: 'M12 5v14M5 12h14',
  search: 'm16.5 16.5 4 4M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z',
  chat: 'M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  arrow: 'M12 19V5m-6 6 6-6 6 6',
  arrowRight: 'M5 12h14m-6-6 6 6-6 6',
  close: 'm6 6 12 12M6 18 18 6',
  menu: 'M4 6h16M4 12h16M4 18h16',
  copy: 'M9 9h11v11H9zM15 9V4H4v11h5',
  check: 'm5 12 4 4L19 6',
  retry: 'M3 10a9 9 0 1 1 2.7 8.5M3 3v7h7',
  stop: 'M7 7h10v10H7z',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',
  logout: 'M9 4H4v16h5m5-13 5 5-5 5M8 12h11',
  pencil: 'm16 3 5 5-12 12-6 1 1-6L16 3Zm-2 2 5 5',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  code: 'm8 6-6 6 6 6m8-12 6 6-6 6M14 3l-4 18',
  layers: 'm12 3 10 6-10 6L2 9l10-6Zm-9 12 9 6 9-6',
  write: 'M4 4h11M4 9h7M4 14h5m9-5 3 3-8 8-4 1 1-4 8-8Z',
  image: 'M3 3h18v18H3zM3 17l6-6 4 4 3-3 5 5M16 7h.01',
  lock: 'M5 10h14v11H5zM8 10V6a4 4 0 0 1 8 0v4',
};
export type IconName = keyof typeof paths;
export function Icon({ name, ...props }: SvgIconProps & { name: IconName }) {
  return <SvgIcon {...props} viewBox="0 0 24 24"><path d={paths[name]} fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 3.5 : 1.7} strokeLinecap="round" strokeLinejoin="round" /></SvgIcon>;
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return <div className="brand"><span className="brand-mark"><Icon name="sun" /></span>{!compact && <span>Context<span className="brand-light">Pilot</span></span>}</div>;
}
