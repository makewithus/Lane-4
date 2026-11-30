const crypto = require('crypto');

const SCRYPT_PREFIX = 'scrypt';
const SCRYPT_KEY_LENGTH = 64;
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 };

/**
 * Hash a plaintext password with a unique 16-byte random salt using scrypt.
 */
function hashPassword(password) {
  if (!password || typeof password !== 'string') {
    throw new Error('Password must be a non-empty string.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, salt, SCRYPT_KEY_LENGTH, SCRYPT_PARAMS);
  return `${SCRYPT_PREFIX}$${salt}$${derivedKey.toString('hex')}`;
}

/**
 * Verify a candidate password against stored scrypt or legacy SHA-256 hash.
 * Rejects empty/missing stored hashes (prevents passwordless account takeover).
 * Flags legacy SHA-256 matches with needsUpgrade: true for transparent re-hashing.
 */
function verifyPassword(password, storedHash) {
  if (!password || typeof password !== 'string' || !storedHash || typeof storedHash !== 'string') {
    return { valid: false, needsUpgrade: false };
  }

  const trimmed = storedHash.trim();
  if (!trimmed) {
    return { valid: false, needsUpgrade: false };
  }

  if (trimmed.startsWith(`${SCRYPT_PREFIX}$`)) {
    const parts = trimmed.split('$');
    if (parts.length !== 3 || !parts[1] || !parts[2]) {
      return { valid: false, needsUpgrade: false };
    }
    try {
      const salt = parts[1];
      const expectedBuf = Buffer.from(parts[2], 'hex');
      if (expectedBuf.length !== SCRYPT_KEY_LENGTH) {
        return { valid: false, needsUpgrade: false };
      }
      const derivedBuf = crypto.scryptSync(password, salt, SCRYPT_KEY_LENGTH, SCRYPT_PARAMS);
      if (derivedBuf.length !== expectedBuf.length) {
        return { valid: false, needsUpgrade: false };
      }
      return { valid: crypto.timingSafeEqual(derivedBuf, expectedBuf), needsUpgrade: false };
    } catch (_) {
      return { valid: false, needsUpgrade: false };
    }
  }

  // Backward-compatible verification for legacy unsalted SHA-256 hashes (64 hex chars)
  if (/^[a-f0-9]{64}$/i.test(trimmed)) {
    const candidateHex = crypto.createHash('sha256').update(password).digest('hex');
    const candidateBuf = Buffer.from(candidateHex, 'hex');
    const expectedBuf = Buffer.from(trimmed.toLowerCase(), 'hex');
    if (candidateBuf.length === expectedBuf.length && crypto.timingSafeEqual(candidateBuf, expectedBuf)) {
      return { valid: true, needsUpgrade: true };
    }
  }

  return { valid: false, needsUpgrade: false };
}

/**
 * Remove sensitive authentication credentials before returning user documents in API responses.
 */
function sanitizeUserRecord(record) {
  if (!record || typeof record !== 'object') return record;
  const clean = { ...record };
  delete clean.passwordHash;
  delete clean.resetTokenHash;
  delete clean.verificationTokenHash;
  return clean;
}

module.exports = {
  hashPassword,
  verifyPassword,
  sanitizeUserRecord
};

