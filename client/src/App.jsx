import { useState } from 'react';
import { PostPage } from './pages/PostPage';
import { ChannelPage } from './pages/ChannelPage';
import { SettingsModal } from './components/SettingsModal';

export default function App() {
  const [tab, setTab] = useState('post');
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <div style={styles.root}>
      {/* Header */}
      <header style={styles.header}>
        <div style={styles.logo}>
          <span style={styles.logoIcon}>🎵</span>
          <span style={styles.logoText}>TikTok Downloader</span>
        </div>
        <nav style={styles.nav}>
          <button
            style={{ ...styles.navBtn, ...(tab === 'post' ? styles.navActive : {}) }}
            onClick={() => setTab('post')}
          >
            🔗 Tải theo link
          </button>
          <button
            style={{ ...styles.navBtn, ...(tab === 'channel' ? styles.navActive : {}) }}
            onClick={() => setTab('channel')}
          >
            📊 Theo kênh
          </button>
        </nav>
        <button style={styles.settingsBtn} onClick={() => setSettingsOpen(true)}>
          ⚙️ Cookies
        </button>
      </header>

      {/* Content */}
      <main style={styles.main}>
        {tab === 'post' ? <PostPage /> : <ChannelPage />}
      </main>

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}

const styles = {
  root: {
    minHeight: '100vh',
    background: '#f5f5f5',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  },
  header: {
    background: '#fff',
    borderBottom: '1px solid #eee',
    padding: '0 24px',
    height: 56,
    display: 'flex',
    alignItems: 'center',
    gap: 20,
    position: 'sticky',
    top: 0,
    zIndex: 100,
    boxShadow: '0 1px 8px rgba(0,0,0,0.06)',
  },
  logo: { display: 'flex', alignItems: 'center', gap: 8 },
  logoIcon: { fontSize: 22 },
  logoText: { fontWeight: 800, fontSize: 16, color: '#ff4d4f' },
  nav: { display: 'flex', gap: 4, flex: 1 },
  navBtn: {
    padding: '6px 16px', borderRadius: 8, border: 'none',
    background: 'none', cursor: 'pointer', fontSize: 13,
    fontWeight: 500, color: '#555',
  },
  navActive: {
    background: '#fff0f0', color: '#ff4d4f', fontWeight: 700,
  },
  settingsBtn: {
    padding: '6px 14px', borderRadius: 8,
    border: '1px solid #ddd', background: '#fff',
    cursor: 'pointer', fontSize: 13, whiteSpace: 'nowrap',
  },
  main: {
    maxWidth: 1200,
    margin: '0 auto',
    padding: '24px 16px',
  },
};
