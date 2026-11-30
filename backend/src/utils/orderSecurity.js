const crypto = require('crypto');
const { resolveSecretSet } = require('./jwtSecrets');
const { ADMIN_ROLES } = require('../constants/roles');

function getOrderSecretSet() {
  const rawOrderSecret = (process.env.ORDER_ACCESS_SECRET || '').trim();
  if (rawOrderSecret) {
    return resolveSecretSet({
      envKey: 'ORDER_ACCESS_SECRET',
      previousEnvKey: 'CUSTOMER_JWT_PREVIOUS_SECRETS',
      devFallback: 'lane4-customer-signing-key-2026-surge-athletic-secret'
    });
  }
  return resolveSecretSet({
    envKey: 'CUSTOMER_JWT_SECRET',
    previousEnvKey: 'CUSTOMER_JWT_PREVIOUS_SECRETS',
    devFallback: 'lane4-customer-signing-key-2026-surge-athletic-secret'
  });
}

function signOrderTokenWithSecret(cleanId, cleanEmail, secret) {
  return crypto
    .createHmac('sha256', secret)
    .update(`${cleanId}:${cleanEmail}`)
    .digest('hex');
}

/**
 * Generate a secure, HMAC-SHA256 order-specific credential for guest order verification
 */
function generateOrderAccessToken(orderId, customerEmail) {
  if (!orderId || !customerEmail) return '';
  const cleanId = String(orderId).trim();
  const cleanEmail = String(customerEmail).toLowerCase().trim();
  const { primary } = getOrderSecretSet();
  return signOrderTokenWithSecret(cleanId, cleanEmail, primary);
}

/**
 * Verify order access token in constant time across active and rotated secrets
 */
function verifyOrderAccessToken(orderId, customerEmail, providedToken) {
  if (!orderId || !customerEmail || !providedToken || typeof providedToken !== 'string') {
    return false;
  }
  const cleanId = String(orderId).trim();
  const cleanEmail = String(customerEmail).toLowerCase().trim();
  const providedBuf = Buffer.from(providedToken.trim());
  const { verifySecrets } = getOrderSecretSet();

  return verifySecrets.some(secret => {
    const expected = signOrderTokenWithSecret(cleanId, cleanEmail, secret);
    const expectedBuf = Buffer.from(expected);
    return expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);
  });
}

/**
 * Enforce consistent order ownership / token authorization across payments, orders, and invoices.
 */
function authorizeOrderAccess(orderDocId, orderData, callerUser = null, providedToken = '') {
  const isAdmin = Boolean(callerUser && callerUser.role && ADMIN_ROLES.includes(callerUser.role));
  if (isAdmin) return true;

  const orderCustomerId = orderData && orderData.customerId;
  const orderEmail = orderData && orderData.customerEmail
    ? String(orderData.customerEmail).toLowerCase().trim()
    : '';
  const callerEmail = callerUser && callerUser.email
    ? String(callerUser.email).toLowerCase().trim()
    : '';

  const tokenValid = Boolean(
    providedToken &&
    orderDocId &&
    orderEmail &&
    verifyOrderAccessToken(orderDocId, orderEmail, providedToken)
  );
  if (tokenValid) return true;

  const uidMatch = Boolean(callerUser && callerUser.uid && orderCustomerId && callerUser.uid === orderCustomerId);
  const verifiedEmailMatch = Boolean(
    callerUser &&
    callerUser.emailVerified === true &&
    callerEmail &&
    orderEmail &&
    callerEmail === orderEmail
  );

  if (orderCustomerId) {
    if (uidMatch || verifiedEmailMatch) return true;
    const err = new Error(callerUser
      ? 'Unauthorized: You do not have permission to access this order.'
      : 'Authentication required to access this customer order.');
    err.statusCode = callerUser ? 403 : 401;
    err.code = callerUser ? 'FORBIDDEN' : 'UNAUTHORIZED';
    throw err;
  }

  if (verifiedEmailMatch) return true;

  const err = new Error(callerUser || providedToken
    ? 'Unauthorized: Invalid order access credential.'
    : 'Order access token or verified customer account required.');
  err.statusCode = (callerUser || providedToken) ? 403 : 401;
  err.code = (callerUser || providedToken) ? 'FORBIDDEN' : 'UNAUTHORIZED';
  throw err;
}

module.exports = {
  generateOrderAccessToken,
  verifyOrderAccessToken,
  authorizeOrderAccess
};

