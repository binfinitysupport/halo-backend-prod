import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import userRoutes from './routes/userRoutes.js';

const app = express();

// Trust proxy for rate limiting and IP detection (important for load balancers, AWS, Heroku, etc.)
app.set('trust proxy', 1);

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'https:']
    }
  },
  hsts: { maxAge: 31536000, includeSubDomains: true, preload: true },
  frameOptions: { action: 'deny' },
  noSniff: true,
  xssFilter: true
}));

const raw = process.env.FRONTEND_URL || '';
const whitelist = raw.split(',').map(s => s.trim()).filter(Boolean);

if (process.env.NODE_ENV !== 'production') {
  whitelist.push('http://localhost:4200');
}

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (whitelist.length === 0 || whitelist.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: whitelist.length === 1,
  optionsSuccessStatus: 200
};

import { payloadEncryptionMiddleware } from './middleware/payloadEncryption.js';
import { inputSanitizerMiddleware } from './middleware/inputSanitizer.js';

app.use(cors(corsOptions));
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ limit: '10kb' }));
app.use(payloadEncryptionMiddleware);
app.use(inputSanitizerMiddleware);

app.get('/health', (_req, res) => res.json({ ok: true }));
app.use('/api', userRoutes);

export default app;
