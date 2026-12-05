import { sanitizeObject } from '../utils/sanitizer.js';

export const inputSanitizerMiddleware = (req, res, next) => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeObject(req.body);
  }
  next();
};
