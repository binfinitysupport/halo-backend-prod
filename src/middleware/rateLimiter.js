import rateLimit from 'express-rate-limit';

/**
 * Get client IP address - handles proxy correctly
 */
const getClientIp = (req) => {
  return req.ip ||
         req.connection.remoteAddress ||
         req.socket.remoteAddress ||
         req.connection.socket.remoteAddress ||
         'unknown';
};

/**
 * loginLimiter — max 10 login attempts per IP per 15 minutes.
 * Prevents brute-force password attacks.
 */
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    // Use email or phone if available to track per-account attempts
    const { email, phone } = req.body;
    const identifier = email || phone || getClientIp(req);
    return `login:${identifier}`;
  },
  message: {
    statusCode: 429,
    message: 'Too many login attempts. Please try again in 15 minutes.',
    data: null,
  },
});

/**
 * otpLimiter — max 5 OTP requests per email/IP per 10 minutes.
 * Prevents OTP spam/enumeration attacks.
 */
export const otpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const { email } = req.body;
    const identifier = email || getClientIp(req);
    return `otp:${identifier}`;
  },
  message: {
    statusCode: 429,
    message: 'Too many OTP requests. Please try again in 10 minutes.',
    data: null,
  },
});

/**
 * withdrawLimiter — max 5 withdrawal attempts per user/IP per 10 minutes.
 * Prevents rapid repeated withdrawal manipulation.
 */
export const withdrawLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const { userId } = req.body;
    const identifier = userId || getClientIp(req);
    return `withdraw:${identifier}`;
  },
  message: {
    statusCode: 429,
    message: 'Too many withdrawal requests. Please try again in 10 minutes.',
    data: null,
  },
});

/**
 * generalLimiter — broad API-wide rate limit.
 * Max 200 requests per IP per 15 minutes.
 */
export const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    // Use user ID if authenticated, otherwise use IP
    const userId = req.user?.userId;
    const identifier = userId || getClientIp(req);
    return `api:${identifier}`;
  },
  message: {
    statusCode: 429,
    message: 'Too many requests. Please slow down.',
    data: null,
  },
});
