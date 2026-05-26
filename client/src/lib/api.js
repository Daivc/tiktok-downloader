const BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(BASE + path, options);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  // Settings
  getCookies: () => request('/settings/cookies'),
  saveCookies: (cookies) =>
    request('/settings/cookies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cookies }),
    }),
  clearCookies: () => request('/settings/cookies', { method: 'DELETE' }),

  // Post
  getPost: (url) => request(`/post?url=${encodeURIComponent(url)}`),

  // Channel
  getChannelInfo: (url) => request(`/channel/info?url=${encodeURIComponent(url)}`),
  getChannelPage: (secUid, cursor = 0, count = 35) =>
    request(`/channel/posts?secUid=${encodeURIComponent(secUid)}&cursor=${cursor}&count=${count}`),

  // Download URLs (dùng window.open hoặc <a href>)
  downloadVideoUrl: (postUrl, name) =>
    `${BASE}/post/download/video?url=${encodeURIComponent(postUrl)}&name=${encodeURIComponent(name)}`,
  downloadPhotosUrl: (postUrl, name) =>
    `${BASE}/post/download/photos?url=${encodeURIComponent(postUrl)}&name=${encodeURIComponent(name)}`,
  downloadMusicUrl: (postUrl, name) =>
    `${BASE}/post/download/music?url=${encodeURIComponent(postUrl)}&name=${encodeURIComponent(name)}`,
  downloadCommentsUrl: (postUrl) =>
    `${BASE}/post/comments?url=${encodeURIComponent(postUrl)}`,

  // Batch download
  batchDownload: (items, zipName) =>
    fetch(`${BASE}/channel/download`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items, zipName }),
    }),

  // Batch comments export
  batchComments: (items, filename) =>
    fetch(`${BASE}/channel/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items, filename }),
    }),
};

/** Format số lớn */
export function fmtNum(n) {
  if (!n) return '0';
  if (n >= 1e9) return (n / 1e9).toFixed(1) + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
  return String(n);
}

/** Format ngày */
export function fmtDate(unix) {
  if (!unix) return '';
  return new Date(unix * 1000).toLocaleDateString('vi-VN');
}

/** Filename an toàn */
export function makeFilename(post) {
  const date = fmtDate(post.createTime).replace(/\//g, '-');
  const desc = (post.desc || '').slice(0, 30).replace(/[^\w\sÀ-ỹ]/g, '').trim();
  return `@${post.author?.uniqueId}_${date}_${desc}`.replace(/\s+/g, '_');
}
