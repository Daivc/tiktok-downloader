import { useState, useEffect } from 'react';
import { api } from '../lib/api';

export function SettingsModal({ open, onClose }) {
  const [cookieText, setCookieText] = useState('');
  const [status, setStatus] = useState(null);
  const [info, setInfo] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      api.getCookies().then(d => setInfo(d)).catch(() => {});
    }
  }, [open]);

  if (!open) return null;

  const handleSave = async () => {
    if (!cookieText.trim()) return;
    setSaving(true);
    try {
      await api.saveCookies(cookieText.trim());
      setStatus({ ok: true, msg: 'Đã lưu cookies thành công!' });
      setCookieText('');
      const d = await api.getCookies();
      setInfo(d);
    } catch (e) {
      setStatus({ ok: false, msg: e.message });
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    await api.clearCookies();
    setInfo(null);
    setStatus({ ok: true, msg: 'Đã xóa cookies' });
  };

  return (
    <div style={styles.overlay} onClick={onClose}>
      <div style={styles.modal} onClick={e => e.stopPropagation()}>
        <div style={styles.header}>
          <h2 style={styles.title}>⚙️ Cài đặt Cookie TikTok</h2>
          <button style={styles.closeBtn} onClick={onClose}>✕</button>
        </div>

        <div style={styles.body}>
          {/* Hướng dẫn */}
          <div style={styles.guide}>
            <b>Cách lấy cookies:</b>
            <ol style={{ margin: '8px 0 0', paddingLeft: 20, lineHeight: 1.7 }}>
              <li>Đăng nhập TikTok trên Chrome</li>
              <li>Mở DevTools (F12) → Tab <b>Application</b></li>
              <li>Bên trái: <b>Cookies → https://www.tiktok.com</b></li>
              <li>Click chuột phải vào vùng cookies → <b>Copy all cookies</b></li>
              <li>Paste vào ô bên dưới</li>
            </ol>
          </div>

          {/* Status hiện tại */}
          {info && (
            <div style={{ ...styles.statusBox, background: info.hasCookies ? '#e6f7ec' : '#fff7e6' }}>
              {info.hasCookies
                ? `✅ Đang có cookies: ${info.preview}`
                : '⚠️ Chưa có cookies — một số tính năng cần đăng nhập'}
            </div>
          )}

          {/* Textarea */}
          <textarea
            style={styles.textarea}
            value={cookieText}
            onChange={e => setCookieText(e.target.value)}
            placeholder="Paste cookies vào đây..."
            rows={5}
          />

          {status && (
            <div style={{ color: status.ok ? 'green' : 'red', marginTop: 8 }}>
              {status.msg}
            </div>
          )}

          <div style={styles.actions}>
            <button style={styles.clearBtn} onClick={handleClear}>Xóa cookies</button>
            <button
              style={{ ...styles.saveBtn, opacity: saving ? 0.6 : 1 }}
              onClick={handleSave}
              disabled={saving || !cookieText.trim()}
            >
              {saving ? 'Đang lưu...' : 'Lưu cookies'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const styles = {
  overlay: {
    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    zIndex: 1000,
  },
  modal: {
    background: '#fff', borderRadius: 12, width: '90%', maxWidth: 560,
    boxShadow: '0 8px 32px rgba(0,0,0,0.2)',
  },
  header: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '16px 20px', borderBottom: '1px solid #eee',
  },
  title: { margin: 0, fontSize: 16, fontWeight: 700 },
  closeBtn: {
    background: 'none', border: 'none', fontSize: 18, cursor: 'pointer',
    color: '#999', lineHeight: 1,
  },
  body: { padding: 20 },
  guide: {
    background: '#f5f7ff', borderRadius: 8, padding: '12px 16px',
    fontSize: 13, lineHeight: 1.5,
  },
  statusBox: {
    borderRadius: 8, padding: '10px 14px', marginTop: 12, fontSize: 13,
  },
  textarea: {
    width: '100%', marginTop: 12, borderRadius: 8, border: '1px solid #ddd',
    padding: 10, fontFamily: 'monospace', fontSize: 12, resize: 'vertical',
    boxSizing: 'border-box',
  },
  actions: { display: 'flex', gap: 10, marginTop: 12, justifyContent: 'flex-end' },
  clearBtn: {
    padding: '8px 16px', borderRadius: 8, border: '1px solid #ddd',
    background: '#fff', cursor: 'pointer', fontSize: 13,
  },
  saveBtn: {
    padding: '8px 20px', borderRadius: 8, border: 'none',
    background: '#ff4d4f', color: '#fff', cursor: 'pointer',
    fontSize: 13, fontWeight: 600,
  },
};
