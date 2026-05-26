/**
 * Download service – proxy fetch từ TikTok CDN về client
 * Hỗ trợ: video, photo (zip), music
 */

import archiver from 'archiver';
import { Readable } from 'stream';
import { loadCookies } from './tiktok.js';

const CDN_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept': '*/*',
  'Accept-Encoding': 'identity',
  'Referer': 'https://www.tiktok.com/',
  'sec-fetch-dest': 'video',
  'sec-fetch-mode': 'no-cors',
  'sec-fetch-site': 'cross-site',
};

/** Fetch một file từ CDN, thử lần lượt các URL trong urlList */
async function fetchFromCDN(urlList) {
  const urls = Array.isArray(urlList) ? urlList : [urlList];
  const cookies = loadCookies();

  for (const url of urls) {
    if (!url) continue;
    try {
      const res = await fetch(url, {
        headers: {
          ...CDN_HEADERS,
          ...(cookies ? { Cookie: cookies } : {}),
        },
      });
      if (res.ok) return res;
    } catch (e) {
      console.error('[downloader] fetch failed:', url, e.message);
    }
  }
  throw new Error('All CDN URLs failed');
}

/**
 * Chuyển Web Streams ReadableStream → Node.js Readable
 * Bắt buộc vì archiver chỉ chấp nhận Node.js stream
 */
function toNodeStream(webStream) {
  return Readable.fromWeb(webStream);
}

/** Stream video trực tiếp về client */
export async function streamVideo(res, videoUrl, filename) {
  const upstream = await fetchFromCDN([videoUrl]);
  const contentLength = upstream.headers.get('content-length');

  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(filename)}.mp4`);
  res.setHeader('Content-Type', 'video/mp4');
  if (contentLength) res.setHeader('Content-Length', contentLength);

  toNodeStream(upstream.body).pipe(res);
}

/** Stream music trực tiếp về client */
export async function streamMusic(res, musicUrl, filename) {
  const upstream = await fetchFromCDN([musicUrl]);
  const contentLength = upstream.headers.get('content-length');

  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(filename)}.mp3`);
  res.setHeader('Content-Type', 'audio/mpeg');
  if (contentLength) res.setHeader('Content-Length', contentLength);

  toNodeStream(upstream.body).pipe(res);
}

/** Stream ZIP chứa tất cả ảnh của 1 photo post */
export async function streamPhotoZip(res, images, filename) {
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(filename)}.zip`);
  res.setHeader('Content-Type', 'application/zip');

  const archive = archiver('zip', { zlib: { level: 1 } });
  archive.on('error', (err) => {
    console.error('[downloader] archiver error:', err.message);
    if (!res.headersSent) res.status(500).json({ error: err.message });
    else res.destroy();
  });
  archive.pipe(res);

  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    const urlList = img.urls || img;
    try {
      const upstream = await fetchFromCDN(urlList);
      const ct = upstream.headers.get('content-type') || 'image/jpeg';
      const ext = ct.includes('png') ? 'png' : ct.includes('webp') ? 'webp' : 'jpg';
      // Dùng toNodeStream() để archiver có thể đọc được
      archive.append(toNodeStream(upstream.body), { name: `${i + 1}.${ext}` });
    } catch (e) {
      console.error(`[downloader] photo ${i + 1} failed:`, e.message);
    }
  }

  await archive.finalize();
}

/** Stream ZIP chứa nhiều items (batch download) */
export async function streamBatchZip(res, items, zipName) {
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(zipName)}.zip`);
  res.setHeader('Content-Type', 'application/zip');

  const archive = archiver('zip', { zlib: { level: 1 } });
  archive.on('error', (err) => {
    console.error('[downloader] batch archiver error:', err.message);
    if (!res.headersSent) res.status(500).json({ error: err.message });
    else res.destroy();
  });
  archive.pipe(res);

  for (const item of items) {
    const safeName = sanitizeFilename(item.filename || item.id);

    if (item.type === 'photo') {
      for (let i = 0; i < (item.images || []).length; i++) {
        const urlList = item.images[i].urls || [];
        try {
          const upstream = await fetchFromCDN(urlList);
          const ct = upstream.headers.get('content-type') || 'image/jpeg';
          const ext = ct.includes('png') ? 'png' : ct.includes('webp') ? 'webp' : 'jpg';
          archive.append(toNodeStream(upstream.body), { name: `${safeName}/${i + 1}.${ext}` });
        } catch (e) {
          console.error(`[batch] photo ${safeName}/${i + 1} failed:`, e.message);
        }
      }
    } else if (item.videoUrl) {
      try {
        const upstream = await fetchFromCDN([item.videoUrl]);
        archive.append(toNodeStream(upstream.body), { name: `${safeName}.mp4` });
      } catch (e) {
        console.error(`[batch] video ${safeName} failed:`, e.message);
      }
    }

    if (item.desc) {
      archive.append(item.desc, { name: `${safeName}_caption.txt` });
    }
  }

  await archive.finalize();
}

/** Export comments thành CSV */
export function exportCommentsCSV(res, comments, filename) {
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(filename)}.csv`);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');

  // BOM để Excel đọc được UTF-8
  res.write('﻿');
  res.write('id,username,nickname,text,likes,reply_count,create_time,post_id\n');

  for (const c of comments) {
    const row = [
      c.id,
      c.user?.uniqueId || '',
      c.user?.nickname || '',
      `"${(c.text || '').replace(/"/g, '""')}"`,
      c.likes || 0,
      c.replyCount || 0,
      c.createTime ? new Date(c.createTime * 1000).toISOString() : '',
      c.postId || '',
    ];
    res.write(row.join(',') + '\n');
  }

  res.end();
}

function sanitizeFilename(name) {
  return String(name).replace(/[/\\?%*:|"<>]/g, '_').slice(0, 80);
}
