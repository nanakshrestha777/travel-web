import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { config } from './config.js';
import { query } from './db.js';
import { rateLimitKey } from './lib/clientIp.js';
import { HttpError, errorHandler } from './lib/errors.js';
import auth from './routes/auth.js';
import catalog from './routes/catalog.js';
import enquiries from './routes/enquiries.js';
import me from './routes/me.js';
import staff from './routes/staff/index.js';

const limiter = (limit, windowMinutes) => rateLimit({
  limit,
  windowMs: windowMinutes * 60_000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: rateLimitKey,
  skip: () => config.isTest,
  handler: (req, res) => res.status(429).json({ error: { code: 'rate_limited', message: 'Too many requests; try again later' } }),
});

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigins, allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'] }));
  app.use(express.json({ limit: '256kb' }));

  app.get('/health', async (req, res) => {
    try {
      await query('SELECT 1');
      res.json({ status: 'ok' });
    } catch {
      res.status(503).json({ status: 'unavailable' });
    }
  });

  const v1 = express.Router();
  // Credential and anonymous-write endpoints get tight limits; everything else a general one.
  v1.use('/auth/login', limiter(10, 15));
  v1.use('/auth/register', limiter(10, 60));
  v1.post('/enquiries', limiter(10, 60));
  v1.use('/proposals/shared', limiter(60, 15));
  v1.use(limiter(600, 15));

  v1.use('/auth', auth);
  v1.use('/me', me);
  v1.use('/staff', staff);
  v1.use(catalog);
  v1.use(enquiries);
  app.use('/api/v1', v1);

  app.use((req, res, next) => next(new HttpError(404, 'not_found', `No route for ${req.method} ${req.path}`)));
  app.use(errorHandler);
  return app;
}
