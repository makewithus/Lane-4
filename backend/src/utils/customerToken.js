const crypto = require('crypto');
const { resolveSecretSet } = require('./jwtSecrets');

const DEFAULT_EXPIRY_SECONDS = parseInt(process.env.CUSTOMER_JWT_EXPIRY_SECONDS, 10) || (30 * 24 * 3600); // 30 days default

function getCustomerSecretSet() {
  return resolveSecretSet({
    envKey: 'CUSTOMER_JWT_SECRET',
    previousEnvKey: 'CUSTOMER_JWT_PREVIOUS_SECRETS',
    devFallback: 'lane4-customer-signing-key-2026-surge-athletic-secret'
  });
}

function base64UrlEncode(str) {
  return Buffer.from(str)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str) {
  str = str.replace(/-/g, '+').replace(/_/g, '/');
  while (str.length % 4) str += '=';
  return Buffer.from(str, 'base64').toString('utf8');
}

function signData(data, secret) {
  return crypto
    .createHmac('sha256', secret)
    .update(data)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function generateCustomerJwt(payload, expiresInSeconds = DEFAULT_EXPIRY_SECONDS) {
  const { primary } = getCustomerSecretSet();
  const header = { alg: 'HS256', typ: 'JWT' };
  const nowMs = Date.now();
  const now = Math.floor(nowMs / 1000);
  const fullPayload = {
    ...payload,
    role: 'customer',
    iat: now,
    iatMs: nowMs,
    exp: now + expiresInSeconds
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(fullPayload));
  const data = `${encodedHeader}.${encodedPayload}`;
  const signature = signData(data, primary);

  return `${data}.${signature}`;
}

function verifyCustomerJwt(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [encodedHeader, encodedPayload, signature] = parts;
  const data = `${encodedHeader}.${encodedPayload}`;

  try {
    const { verifySecrets } = getCustomerSecretSet();
    const sigBuf = Buffer.from(signature);
    const isValid = verifySecrets.some(secret => {
      const expected = signData(data, secret);
      const expectedBuf = Buffer.from(expected);
      return expectedBuf.length === sigBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf);
    });
    if (!isValid) return null;

    const payload = JSON.parse(base64UrlDecode(encodedPayload));
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp < now) {
      return null; // Expired
    }
    if (payload.role !== 'customer') {
      return null; // Must have customer role
    }
    return payload;
  } catch (e) {
    return null;
  }
}

module.exports = {
  generateCustomerJwt,
  verifyCustomerJwt,
  DEFAULT_EXPIRY_SECONDS
};

