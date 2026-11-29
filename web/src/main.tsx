import { useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import { CircularProgress, CssBaseline, ThemeProvider, createTheme, useMediaQuery } from '@mui/material';
import { SessionProvider, useSession } from './Session';
import { AuthView } from './components/AuthView';
import { Brand } from './components/Icon';
import { Workspace } from './Workspace';
import 'highlight.js/styles/github-dark.css';
import './styles.css';

function App() {
  const { user, loading } = useSession();
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)');
  const dark = user?.settings.theme === 'dark' || (user?.settings.theme === 'system' && systemDark);
  const theme = useMemo(() => createTheme({
    palette: {
      mode: dark ? 'dark' : 'light',
      primary: { main: dark ? '#dfbc79' : '#354637', contrastText: dark ? '#222622' : '#fff' },
      background: { default: dark ? '#1a1d1a' : '#faf9f6', paper: dark ? '#252a24' : '#ffffff' },
      text: { primary: dark ? '#efeee7' : '#292e27', secondary: dark ? '#a6aea2' : '#73786d' },
      divider: dark ? '#383e35' : '#e5e5dc',
      error: { main: dark ? '#ef9991' : '#b54337' },
    },
    typography: { fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif', fontSize: 14, button: { textTransform: 'none', fontWeight: 600, letterSpacing: 0 }, h6: { fontWeight: 600 } },
    shape: { borderRadius: 10 },
    components: {
      MuiButton: { defaultProps: { disableElevation: true }, styleOverrides: { root: { borderRadius: 8 }, sizeLarge: { minHeight: 48 } } },
      MuiDialog: { styleOverrides: { paper: { borderRadius: 16, backgroundImage: 'none' } } },
      MuiTooltip: { styleOverrides: { tooltip: { fontSize: 12 } } },
      MuiTextField: { defaultProps: { variant: 'outlined' } },
      MuiOutlinedInput: { styleOverrides: { root: { fontSize: 14 } } },
    },
  }), [dark]);
  return <ThemeProvider theme={theme}><CssBaseline /><div className={`theme-root ${dark ? 'theme-dark' : ''}`}>
    {loading && <div className="app-loading"><Brand /><CircularProgress size={25} /><span>Opening your workspace…</span></div>}
    {user ? <div style={{ display: loading ? 'none' : 'contents' }}><Workspace key={user.id} /></div> : !loading && <AuthView />}
  </div></ThemeProvider>;
}

createRoot(document.getElementById('root')!).render(<SessionProvider><App /></SessionProvider>);
