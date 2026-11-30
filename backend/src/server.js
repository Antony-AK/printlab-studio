import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { env, isSupabaseConfigured } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';

import authRoutes from './routes/auth.js';
import productRoutes from './routes/products.js';
import pricingRoutes from './routes/pricing.js';
import designRoutes from './routes/designs.js';
import orderRoutes from './routes/orders.js';
import proofRoutes from './routes/proofs.js';
import csvRoutes from './routes/csv.js';
import adminRoutes from './routes/admin.js';

const app = express();


// Security & middleware
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin: [env.frontendUrl, 'http://localhost:5173', 'http://localhost:3000'],
  credentials: true
}));
app.use(express.json({
  limit: '10mb',
  verify: (req, _res, buf) => {
    req.rawBody = buf.toString('utf8');
  }
}));
app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false
});
app.use('/api', apiLimiter);

// Health Check
app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    service: 'digital-heroes-api',
    timestamp: new Date().toISOString(),
    supabaseConfigured: isSupabaseConfigured()
  });
});

// Mount API routes
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/pricing', pricingRoutes);
app.use('/api/designs', designRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api', proofRoutes);
app.use('/api/csv', csvRoutes);
app.use('/api/admin', adminRoutes);

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    error: { code: 'NOT_FOUND', message: 'Endpoint not found' }
  });
});

app.use(errorHandler);

if (process.env.NODE_ENV !== 'test') {
  app.listen(env.port, () => {
    console.log(`[Digital Heroes API] Listening on port ${env.port} (${env.nodeEnv})`);
    if (!isSupabaseConfigured()) {
      console.warn('[Digital Heroes API] WARNING: Supabase credentials not configured in .env');
    }
  });
}

export default app;
