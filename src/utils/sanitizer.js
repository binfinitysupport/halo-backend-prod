const HTML_ENTITIES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#x27;',
  '/': '&#x2F;'
};

export const escapeHtml = (text) => {
  if (typeof text !== 'string') return text;
  return text.replace(/[&<>"'\/]/g, (char) => HTML_ENTITIES[char]);
};

export const sanitizeInput = (input) => {
  if (typeof input === 'string') {
    return input.trim().slice(0, 500);
  }
  return input;
};

export const sanitizeObject = (obj) => {
  if (Array.isArray(obj)) {
    return obj.map(sanitizeObject);
  }
  if (obj !== null && typeof obj === 'object') {
    const sanitized = {};
    for (const [key, value] of Object.entries(obj)) {
      if (typeof value === 'string') {
        sanitized[key] = sanitizeInput(value);
      } else {
        sanitized[key] = sanitizeObject(value);
      }
    }
    return sanitized;
  }
  return obj;
};
