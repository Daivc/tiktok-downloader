import { useState } from 'react';
import { api, fmtNum, fmtDate, makeFilename } from '../lib/api';

export function PostPage() {
  const [url, setUrl] = useState('');
  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [dlState, setDlState] = useState({});

  const handleLoad = async (e) => {
    e.preventDefault();
    if (!url.trim()) return;
    setLoading(true);
    setError(null);
    setPost(null);
    try {
      const { data } = await api.getPost(url.trim());
      setPost(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const download = async (key, href) => {
    setDlState(s => ({ ...s, [key]: true }));
    const a = document.createElement('a');
    a.href = href;
    a.target = '_blank';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => setDlState(s => ({ ...s, [key]: false })), 2000);
  };

  const downloadComments = async () => {
    setDlState(s => ({ ...s, comments: true }));
    const href = api.downloadCommentsUrl(url);
    const a = document.createElement('a');
    a.href = href;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => setDlState(s => ({ ...s, comments: false })), 3000);
  };

  const name = post ? makeFilename(post) : '';

  return (
    <div style={styles.page}>
      <h2 style={styles.title}>🔗 Tải theo link post</h2>

      <form onSubmit={handleLoad} style={styles.form}>
        <input
          style={styles.input}
          value={url}
          onChange={e => setUrl(e.target.value)}
          placeholder="Dán link TikTok vào đây... (video hoặc photo)"
        />
        <button style={styles.btn} type="submit" disabled={loading}>
          {loading ? '⏳ Đang tải...' : '🔍 Phân tích'}
        </button>
      </form>

      {error && <div style={styles.error}>❌ {error}</div>}

      {post && (
        <div style={styles.card}>
          {/* Thumbnail */}
          <div style={styles.thumbWrap}>
            <img src={post.coverUrl} alt="cover" style={styles.thumb} />
            <span style={styles.typeBadge}>
              {post.type === 'photo' ? '🖼️ Ảnh' : '🎬 Video'}
            </span>
          </div>

          {/* Info */}
          <div style={styles.info}>
            <div style={styles.author}>
              <img src={post.author.avatarUrl} alt="" style={styles.avatar} />
              <div>
                <div style={styles.nickname}>{post.author.nickname}</div>
                <div style={styles.uniqueId}>@{post.author.uniqueId}</div>
              </div>
            </div>

            <p style={styles.desc}>{post.desc || '(Không có caption)'}</p>

            <div style={styles.stats}>
              {[
                ['▶️', post.stats.plays],
                ['❤️', post.stats.likes],
                ['💬', post.stats.comments],
                ['🔁', post.stats.shares],
                ['🔖', post.stats.saves],
              ].map(([icon, val]) => (
                <span key={icon} style={styles.stat}>{icon} {fmtNum(val)}</span>
              ))}
              <span style={styles.stat}>📅 {fmtDate(post.createTime)}</span>
            </div>

            {post.music && (
              <div style={styles.music}>
                🎵 {post.music.title} — {post.music.author}
              </div>
            )}

            {/* Download buttons */}
            <div style={styles.dlRow}>
              {post.type === 'video' && (
                <DlBtn
                  loading={dlState.video}
                  onClick={() => download('video', api.downloadVideoUrl(url, name))}
                  label="⬇ Video"
                  color="#1677ff"
                />
              )}
              {post.type === 'photo' && (
                <DlBtn
                  loading={dlState.photos}
                  onClick={() => download('photos', api.downloadPhotosUrl(url, name))}
                  label="⬇ Ảnh (ZIP)"
                  color="#52c41a"
                />
              )}
              {post.music?.playUrl && (
                <DlBtn
                  loading={dlState.music}
                  onClick={() => download('music', api.downloadMusicUrl(url, '[music]_' + name))}
                  label="⬇ Nhạc"
                  color="#722ed1"
                />
              )}
              <DlBtn
                loading={dlState.comments}
                onClick={downloadComments}
                label="⬇ Comment (CSV)"
                color="#fa8c16"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DlBtn({ loading, onClick, label, color }) {
  return (
    <button
      style={{ ...styles.dlBtn, background: color, opacity: loading ? 0.6 : 1 }}
      onClick={onClick}
      disabled={loading}
    >
      {loading ? '⏳...' : label}
    </button>
  );
}

const styles = {
  page: { padding: '0 0 40px' },
  title: { fontSize: 20, fontWeight: 700, marginBottom: 16 },
  form: { display: 'flex', gap: 8, marginBottom: 16 },
  input: {
    flex: 1, padding: '10px 14px', borderRadius: 8,
    border: '1px solid #ddd', fontSize: 14, outline: 'none',
  },
  btn: {
    padding: '10px 20px', background: '#ff4d4f', color: '#fff',
    border: 'none', borderRadius: 8, cursor: 'pointer',
    fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap',
  },
  error: {
    background: '#fff2f0', border: '1px solid #ffccc7',
    borderRadius: 8, padding: '10px 14px', color: '#cf1322', marginBottom: 16,
  },
  card: {
    display: 'flex', gap: 20, background: '#fff',
    borderRadius: 12, padding: 20, boxShadow: '0 2px 12px rgba(0,0,0,0.08)',
    flexWrap: 'wrap',
  },
  thumbWrap: { position: 'relative', flexShrink: 0 },
  thumb: { width: 160, height: 220, objectFit: 'cover', borderRadius: 8 },
  typeBadge: {
    position: 'absolute', top: 8, left: 8,
    background: 'rgba(0,0,0,0.6)', color: '#fff',
    borderRadius: 6, padding: '2px 8px', fontSize: 11,
  },
  info: { flex: 1, minWidth: 240 },
  author: { display: 'flex', gap: 10, alignItems: 'center', marginBottom: 10 },
  avatar: { width: 40, height: 40, borderRadius: '50%', objectFit: 'cover' },
  nickname: { fontWeight: 700, fontSize: 15 },
  uniqueId: { color: '#888', fontSize: 12 },
  desc: {
    fontSize: 13, color: '#333', lineHeight: 1.6,
    margin: '0 0 10px', maxHeight: 80, overflow: 'hidden',
  },
  stats: { display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 10 },
  stat: { fontSize: 13, color: '#555', background: '#f5f5f5', borderRadius: 6, padding: '3px 8px' },
  music: { fontSize: 12, color: '#722ed1', marginBottom: 14 },
  dlRow: { display: 'flex', flexWrap: 'wrap', gap: 8 },
  dlBtn: {
    padding: '8px 16px', color: '#fff', border: 'none',
    borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 600,
  },
};
