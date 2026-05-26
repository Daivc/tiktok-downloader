import { Router } from 'express';
import { saveCookies, loadCookies } from '../services/tiktok.js';

const router = Router();

/** GET /api/settings/cookies — kiểm tra cookies đã lưu */
router.get('/cookies', (req, res) => {
  const raw = loadCookies();
  // Không trả raw cookies, chỉ trả status
  const hasCookies = raw.length > 0;
  const preview = hasCookies
    ? raw.split(';').slice(0, 3).map(c => c.split('=')[0].trim()).join(', ') + '...'
    : '';

  res.json({ ok: true, hasCookies, preview });
});

/** POST /api/settings/cookies — lưu cookies */
router.post('/cookies', (req, res) => {
  const { cookies } = req.body;
  if (!cookies || typeof cookies !== 'string') {
    return res.status(400).json({ ok: false, error: 'cookies must be a string' });
  }
  saveCookies(cookies.trim());
  res.json({ ok: true, message: 'Cookies saved' });
});

/** DELETE /api/settings/cookies */
router.delete('/cookies', (req, res) => {
  saveCookies('');
  res.json({ ok: true, message: 'Cookies cleared' });
});

export default router;
