import express from 'express';
import cors from 'cors';
import postRouter from './routes/post.js';
import channelRouter from './routes/channel.js';
import settingsRouter from './routes/settings.js';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '10mb' }));

// Routes
app.use('/api/post', postRouter);
app.use('/api/channel', channelRouter);
app.use('/api/settings', settingsRouter);

// Health check
app.get('/api/health', (_, res) => res.json({ ok: true, ts: Date.now() }));

app.listen(PORT, () => {
  console.log(`\n🚀 TikTok Web Server running at http://localhost:${PORT}`);
  console.log(`📋 API docs: http://localhost:${PORT}/api/health\n`);
});
