/**
 * TikTok API client — dùng browser stealth để bypass bot detection.
 *
 * Cách lấy cookies:
 *   1. Đăng nhập TikTok trên Chrome
 *   2. DevTools → Network → chọn request bất kỳ tới tiktok.com
 *   3. Request Headers → tìm "cookie:" → copy toàn bộ value
 *   4. Dán vào modal ⚙️ Cookies trong app
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { scrapeUserInfo, scrapeChannelPosts, scrapePostDetail, scrapeComments } from './browser.js';

const __dir = dirname(fileURLToPath(import.meta.url));
const COOKIE_FILE = join(__dir, '../../data/cookies.json');
const DATA_DIR = join(__dir, '../../data');
mkdirSync(DATA_DIR, { recursive: true });

// ─── Cookie management ────────────────────────────────────────────────────────

export function saveCookies(cookieStr) {
  writeFileSync(COOKIE_FILE, JSON.stringify({ raw: cookieStr, updatedAt: new Date().toISOString() }));
}

export function loadCookies() {
  if (!existsSync(COOKIE_FILE)) return '';
  try { return JSON.parse(readFileSync(COOKIE_FILE, 'utf-8')).raw || ''; }
  catch { return ''; }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Parse awemeId từ URL post */
export function parsePostId(url) {
  const m = url.match(/\/(video|photo)\/(\d+)/);
  return m ? m[2] : null;
}

/** Parse username từ URL */
export function parseUsername(url) {
  const m = url.match(/@([^/?#]+)/);
  return m ? m[1] : null;
}

/** Chọn URL video chất lượng cao nhất */
function bestVideoUrl(item) {
  const infos = item?.video?.bitrateInfo;
  if (infos?.length) {
    const sorted = [...infos].sort((a, b) => (b.Bitrate || 0) - (a.Bitrate || 0));
    return sorted[0]?.PlayAddr?.UrlList?.[0] || item?.video?.playAddr || '';
  }
  return item?.video?.playAddr || '';
}

/** Chuẩn hóa một item TikTok thành format đồng nhất */
export function normalizeItem(raw) {
  const author = raw.author || {};
  const stats = raw.stats || {};
  const video = raw.video || {};
  const music = raw.music || {};
  const imagePost = raw.imagePost || null;
  const isPhoto = !!imagePost;

  return {
    id: raw.id,
    type: isPhoto ? 'photo' : 'video',
    desc: raw.desc || '',
    createTime: raw.createTime,
    author: {
      id: author.id,
      uniqueId: author.uniqueId,
      nickname: author.nickname,
      avatarUrl: author.avatarThumb,
    },
    stats: {
      plays: stats.playCount || 0,
      likes: stats.diggCount || 0,
      comments: stats.commentCount || 0,
      shares: stats.shareCount || 0,
      saves: stats.collectCount || 0,
    },
    music: music.id ? {
      id: music.id,
      title: music.title,
      author: music.authorName,
      playUrl: music.playUrl,
      coverUrl: music.coverThumb,
    } : null,
    videoUrl: isPhoto ? null : bestVideoUrl(raw),
    coverUrl: video.cover || video.dynamicCover || imagePost?.images?.[0]?.imageURL?.urlList?.[0] || '',
    duration: video.duration || 0,
    images: isPhoto
      ? (imagePost.images || []).map(img => ({
          urls: img.imageURL?.urlList || [],
          width: img.imageWidth,
          height: img.imageHeight,
        }))
      : null,
  };
}

// ─── API Methods ──────────────────────────────────────────────────────────────

/** Lấy thông tin user + secUid từ HTML */
export async function fetchSecUid(username) {
  const info = await scrapeUserInfo(username);
  return {
    secUid: info.secUid,
    userInfo: {
      user: info.user,
      stats: info.stats,
    },
  };
}

/** Lấy chi tiết 1 post từ URL */
export async function fetchPostDetail(postUrl) {
  const awemeId = parsePostId(postUrl);
  if (!awemeId) throw new Error('Invalid TikTok post URL');

  const username = parseUsername(postUrl);
  if (!username) throw new Error('Cannot parse username from URL');

  const raw = await scrapePostDetail(postUrl, username, awemeId);
  return normalizeItem(raw);
}

/** Lấy toàn bộ posts của channel (browser-based scroll) */
export async function fetchAllChannelPosts(secUidOrUsername, maxItems = 500, onProgress = null) {
  // secUidOrUsername có thể là secUid hoặc username
  // Dùng username để navigate
  let username = secUidOrUsername;
  if (secUidOrUsername.startsWith('MS4')) {
    // Đây là secUid — cần find username từ đâu đó, tạm thời skip
    throw new Error('Please pass username instead of secUid to fetchAllChannelPosts');
  }

  const profileUrl = `https://www.tiktok.com/@${username}`;
  const rawItems = await scrapeChannelPosts(profileUrl, maxItems, onProgress);
  return rawItems.map(normalizeItem);
}

/**
 * Lấy toàn bộ comments của 1 post.
 * @param {string} awemeId   - Post ID
 * @param {string} username  - TikTok username (cần để navigate tới profile)
 * @param {number} maxComments
 */
export async function fetchAllComments(awemeId, username, maxComments = 2000, onProgress = null) {
  if (!username) throw new Error('Username required for comment scraping');

  const rawComments = await scrapeComments(username, awemeId, maxComments, onProgress);

  return rawComments.map(c => ({
    id: c.id,
    text: c.text,
    likes: c.digg_count || 0,
    createTime: c.create_time,
    user: {
      id: c.user?.uid,
      uniqueId: c.user?.unique_id,
      nickname: c.user?.nickname,
    },
    replyCount: c.reply_comment_total || 0,
  }));
}

// Giữ lại để tương thích với channel.js
export async function fetchChannelPosts(secUid, cursor = 0, count = 35) {
  throw new Error('Use fetchAllChannelPosts instead — browser-based approach required');
}
