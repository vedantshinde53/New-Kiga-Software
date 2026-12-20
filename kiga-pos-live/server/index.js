import http from 'http';
import path from 'path';
import fs from 'fs';
import express from 'express';
import cors from 'cors';
import cron from 'node-cron';
import dotenv from 'dotenv';
import { Server as SocketIOServer } from 'socket.io';
import { fileURLToPath } from 'url';
import { DB_PATH, runCleanup } from './db.js';
import { createRouter } from './routes.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

export function startServer({ port = parseInt(process.env.PORT || '3001', 10) || 3001, host = '0.0.0.0' } = {}) {
  const app = express();
  app.set('trust proxy', 1); // Cloudflare Tunnel & Render HTTPS proxy support
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '2mb' }));

  const server = http.createServer(app);
  const io = new SocketIOServer(server, {
    cors: { origin: true, methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'], credentials: true },
    transports: ['websocket', 'polling'],
  });

  app.use('/api', createRouter(io));

  if (fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    app.use(express.static(DIST_DIR));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.send('<h1>Kiga Ice-cream POS Server</h1><p>Run <code>npm run build</code> first.</p>');
    });
  }

  // Automatic 40-day expiry cleanup on startup + daily at 03:30 AM IST + 24h interval safety net
  const initCleanup = runCleanup({ retentionDays: 40 });
  console.log(`[40-Day Cleanup] Startup: ${initCleanup.summary}`);

  const cronJob = cron.schedule(
    '30 3 * * *',
    () => {
      const r = runCleanup({ retentionDays: 40 });
      console.log(`[40-Day Cleanup] Scheduled: ${r.summary}`);
      io.emit('cleanup_completed', r);
    },
    { timezone: 'Asia/Kolkata' }
  );
  const intervalId = setInterval(() => {
    const r = runCleanup({ retentionDays: 40 });
    io.emit('cleanup_completed', r);
  }, 24 * 60 * 60 * 1000);
  intervalId.unref?.();

  const stop = () =>
    new Promise((resolve) => {
      cronJob.stop?.();
      clearInterval(intervalId);
      io.close(() => server.close(() => resolve()));
    });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      console.log(`\nKiga Ice-cream POS live on http://localhost:${port}`);
      console.log(`SQLite DB: ${DB_PATH} (40-day auto-expiry + VACUUM)\n`);
      resolve({ server, io, port, stop });
    });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  startServer().catch((err) => {
    console.error('[Server] Fatal error:', err);
    process.exit(1);
  });
}
