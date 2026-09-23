import express from 'express';
import { pathToFileURL } from 'node:url';
import { conversationsRouter } from './routes/conversations.js';
import { webhookRouter } from './routes/webhook.js';

// Opens the SQLite file and applies `schema.sql`.
import './db.js';

export function createApp() {
  const app = express();

  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api/webhook', webhookRouter);
  app.use('/api/conversations', conversationsRouter);

  return app;
}

const port = Number(process.env.PORT ?? 3000);
const runningDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (runningDirectly) {
  createApp().listen(port, () => {
    console.log(`API listening on http://localhost:${port}`);
  });
}
