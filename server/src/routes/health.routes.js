import { Router } from 'express';
import mongoose from 'mongoose';

const router = Router();
const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];

router.get('/', (req, res) => {
  const db = states[mongoose.connection.readyState] || 'unknown';
  res.status(db === 'connected' ? 200 : 503).json({ status: 'ok', db, uptime: process.uptime() });
});

export default router;
