import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import cookieParser from 'cookie-parser';
import { attachAuth } from './auth.js';
import { authRouter } from './routes/authRoutes.js';
import { appointmentRouter } from './routes/appointmentRoutes.js';
import { adminRouter } from './routes/adminRoutes.js';
import './db.js';

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(attachAuth);

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'lumina-dental-api' });
});

app.use('/api/auth', authRouter);
app.use('/api/appointments', appointmentRouter);
app.use('/api/admin', adminRouter);

// Serve built static client in production if dist/ exists
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api')) {
      next();
      return;
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error('Unhandled server error:', err);
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  }
);

app.listen(PORT, () => {
  console.log(`Lumina Dental API server listening on http://localhost:${PORT}`);
});
