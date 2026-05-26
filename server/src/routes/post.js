import { Router } from 'express';
import { fetchPostDetail, fetchAllComments, parsePostId, parseUsername } from '../services/tiktok.js';
import { streamVideo, streamMusic, streamPhotoZip, exportCommentsCSV } from '../services/downloader.js';

const router = Router();

/** GET /api/post?url=... — lấy metadata post */
router.get('/', async (req, res) => {
  try {
    const { url } = req.query;
    if (!url) return res.status(400).json({ error: 'Missing url parameter' });

    const post = await fetchPostDetail(url);
    res.json({ ok: true, data: post });
  } catch (err) {
    console.error('[post]', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

/** GET /api/post/download/video?url=...&name=... */
router.get('/download/video', async (req, res) => {
  try {
    const { url, name } = req.query;
    if (!url) return res.status(400).json({ error: 'Missing url' });

    const post = await fetchPostDetail(url);
    if (!post.videoUrl) return res.status(400).json({ error: 'No video URL available' });

    await streamVideo(res, post.videoUrl, name || `${post.author.uniqueId}_${post.id}`);
  } catch (err) {
    console.error('[download/video]', err.message);
    if (!res.headersSent) res.status(500).json({ ok: false, error: err.message });
  }
});

/** GET /api/post/download/photos?url=...&name=... */
router.get('/download/photos', async (req, res) => {
  try {
    const { url, name } = req.query;
    if (!url) return res.status(400).json({ error: 'Missing url' });

    const post = await fetchPostDetail(url);
    if (!post.images?.length) return res.status(400).json({ error: 'No images found' });

    await streamPhotoZip(res, post.images, name || `${post.author.uniqueId}_${post.id}`);
  } catch (err) {
    console.error('[download/photos]', err.message);
    if (!res.headersSent) res.status(500).json({ ok: false, error: err.message });
  }
});

/** GET /api/post/download/music?url=...&name=... */
router.get('/download/music', async (req, res) => {
  try {
    const { url, name } = req.query;
    if (!url) return res.status(400).json({ error: 'Missing url' });

    const post = await fetchPostDetail(url);
    if (!post.music?.playUrl) return res.status(400).json({ error: 'No music URL' });

    await streamMusic(res, post.music.playUrl, name || `[music]_${post.id}`);
  } catch (err) {
    console.error('[download/music]', err.message);
    if (!res.headersSent) res.status(500).json({ ok: false, error: err.message });
  }
});

/** GET /api/post/comments?url=...&max=2000 — export CSV */
router.get('/comments', async (req, res) => {
  try {
    const { url, max = 2000 } = req.query;
    if (!url) return res.status(400).json({ error: 'Missing url' });

    const awemeId = parsePostId(url);
    if (!awemeId) return res.status(400).json({ error: 'Invalid TikTok URL' });

    const username = parseUsername(url);
    if (!username) return res.status(400).json({ error: 'Cannot parse username from URL' });

    const comments = await fetchAllComments(awemeId, username, parseInt(max));
    exportCommentsCSV(res, comments, `comments_${awemeId}`);
  } catch (err) {
    console.error('[comments]', err.message);
    if (!res.headersSent) res.status(500).json({ ok: false, error: err.message });
  }
});

export default router;
