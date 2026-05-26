import { Router } from 'express';
import { fetchSecUid, fetchAllChannelPosts, parseUsername, fetchAllComments } from '../services/tiktok.js';
import { streamBatchZip, exportCommentsCSV } from '../services/downloader.js';

const router = Router();

/** GET /api/channel/info?url=... — lấy thông tin kênh */
router.get('/info', async (req, res) => {
  try {
    const { url } = req.query;
    if (!url) return res.status(400).json({ error: 'Missing url' });

    const username = parseUsername(url);
    if (!username) return res.status(400).json({ error: 'Cannot parse username from URL' });

    const info = await fetchSecUid(username);

    res.json({
      ok: true,
      data: {
        user: info.userInfo.user,
        stats: info.userInfo.stats,
      },
    });
  } catch (err) {
    console.error('[channel/info]', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

/** GET /api/channel/all?username=...&max=500 — toàn bộ posts qua SSE */
router.get('/all', async (req, res) => {
  const { username, max = 500 } = req.query;
  if (!username) return res.status(400).json({ error: 'Missing username' });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  try {
    const items = await fetchAllChannelPosts(username, parseInt(max), count => {
      res.write(`data: ${JSON.stringify({ type: 'progress', count })}\n\n`);
    });

    res.write(`data: ${JSON.stringify({ type: 'done', items })}\n\n`);
  } catch (err) {
    res.write(`data: ${JSON.stringify({ type: 'error', message: err.message })}\n\n`);
  } finally {
    res.end();
  }
});

/** POST /api/channel/download — batch download */
router.post('/download', async (req, res) => {
  try {
    const { items, zipName = 'tiktok_batch' } = req.body;
    if (!items?.length) return res.status(400).json({ error: 'No items provided' });
    await streamBatchZip(res, items, zipName);
  } catch (err) {
    console.error('[channel/download]', err.message);
    if (!res.headersSent) res.status(500).json({ ok: false, error: err.message });
  }
});

/** POST /api/channel/comments — export comments nhiều posts thành CSV */
router.post('/comments', async (req, res) => {
  try {
    // items: [{id, author: {uniqueId}}] — cần username để navigate
    const { items, max = 200, filename = 'comments' } = req.body;
    if (!items?.length) return res.status(400).json({ error: 'No items provided' });

    let allComments = [];
    for (const item of items) {
      const awemeId = item.id;
      const username = item.author?.uniqueId;
      if (!awemeId || !username) continue;

      try {
        const comments = await fetchAllComments(awemeId, username, parseInt(max));
        allComments = allComments.concat(comments.map(c => ({ ...c, postId: awemeId })));
      } catch (e) {
        console.error(`[channel/comments] Post ${awemeId}:`, e.message);
      }
    }

    exportCommentsCSV(res, allComments, filename);
  } catch (err) {
    console.error('[channel/comments]', err.message);
    if (!res.headersSent) res.status(500).json({ ok: false, error: err.message });
  }
});

export default router;
