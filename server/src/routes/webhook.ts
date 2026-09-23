import { Router } from 'express';
import { db } from '../db.js';
import { processInboundMessage } from '../triage/pipeline.js';
import { parseWebhookPayload } from '../triage/webhookPayload.js';

export const webhookRouter = Router();

// Not async: better-sqlite3 is synchronous, and keeping this handler synchronous end-to-end makes
// the duplicate-message check in processInboundMessage a true atomicity boundary.
webhookRouter.post('/', (req, res) => {
  const payload = parseWebhookPayload(req.body);
  if (payload === null) {
    res.status(400).json({ error: 'invalid payload' });
    return;
  }

  processInboundMessage(db, payload);
  res.status(200).json({ ok: true });
});
