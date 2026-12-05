import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';

export const encryptPayload = (data) => {
  try {
    const stringData = typeof data === 'string' ? data : JSON.stringify(data);
    const secret = crypto.scryptSync(process.env.ENCRYPTION_SECRET, 'salt', 32);
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(ALGORITHM, secret, iv);

    let encrypted = cipher.update(stringData, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    const authTag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
  } catch (error) {
    if (process.env.NODE_ENV === 'development') {
      console.error("Encryption failed");
    }
    throw new Error("Failed to encrypt data");
  }
};

export const decryptPayload = (cipherText) => {
  try {
    const parts = cipherText.split(':');
    if (parts.length !== 3) throw new Error("Invalid ciphertext format");

    const iv = Buffer.from(parts[0], 'hex');
    const authTag = Buffer.from(parts[1], 'hex');
    const encrypted = parts[2];

    const secret = crypto.scryptSync(process.env.ENCRYPTION_SECRET, 'salt', 32);
    const decipher = crypto.createDecipheriv(ALGORITHM, secret, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return JSON.parse(decrypted);
  } catch (error) {
    if (process.env.NODE_ENV === 'development') {
      console.error("Decryption failed");
    }
    throw new Error("Failed to decrypt payload");
  }
};
