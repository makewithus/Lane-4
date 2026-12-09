const { getAuth, getDb } = require('../config/firebaseAdmin');
const { sendError } = require('../utils/response');
const { logger } = require('../utils/logger');
const { verifyAdminJwt } = require('../utils/adminToken');
const { verifyCustomerJwt } = require('../utils/customerToken');

/**
 * Authentication Middleware:
 * Verifies Bearer ID token with Signed Admin JWT or Firebase Admin SDK.
 * Attaches decoded token and user profile to req.user.
 */
async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return sendError(res, 'UNAUTHORIZED', 'Authentication token required.', null, 401);
  }

  const token = authHeader.split('Bearer ')[1].trim();

  // 1. Verify cryptographic Admin Session JWT
  const adminPayload = verifyAdminJwt(token);
  if (adminPayload) {
    try {
      const db = getDb();
      if (db && adminPayload.uid) {
        const adminDoc = await db.collection('adminUsers').doc(adminPayload.uid).get();
        if (adminDoc.exists) {
          const ad = adminDoc.data() || {};
          if (ad.isActive === false || ad.isDeleted === true || ad.status === 'suspended' || ad.status === 'deactivated') {
            return sendError(res, 'ACCOUNT_DEACTIVATED', 'This administrator account has been deactivated.', null, 403);
          }
        }
      }
    } catch (adminErr) {
      logger.warn('Failed admin account active check', { message: adminErr.message });
      return sendError(res, 'AUTH_UNAVAILABLE', 'Unable to verify administrator session.', null, 503);
    }

    const { ROLE_PERMISSIONS } = require('../constants/roles');
    const role = adminPayload.role || 'super_admin';
    const rolePerms = ROLE_PERMISSIONS[role] || [];
    const permissions = (Array.isArray(adminPayload.permissions) && adminPayload.permissions.length > 0)
      ? adminPayload.permissions
      : rolePerms;

    req.user = {
      uid: adminPayload.uid,
      email: adminPayload.email,
      role,
      permissions,
      emailVerified: true,
      token: adminPayload
    };
    return next();
  }

  // 1b. Cryptographically Verified Customer Session JWT
  const customerPayload = verifyCustomerJwt(token);
  if (customerPayload) {
    let dbEmailVerified = Boolean(customerPayload.emailVerified);
    // Invalidate session if account is suspended/deactivated or password was reset after token issuance
    try {
      const db = getDb();
      if (db) {
        const userDoc = await db.collection('users').doc(customerPayload.uid).get();
        if (userDoc.exists) {
          const userData = userDoc.data();
          if (userData.isDeleted === true || userData.isActive === false || userData.status === 'suspended' || userData.status === 'deactivated') {
            return sendError(res, 'ACCOUNT_DEACTIVATED', 'Your account has been deactivated. Please contact support.', null, 403);
          }
          if (userData.emailVerified === true) {
            dbEmailVerified = true;
          }
          if (userData.passwordChangedAt) {
            const changedAtMs = userData.passwordChangedAt.toMillis
              ? userData.passwordChangedAt.toMillis()
              : new Date(userData.passwordChangedAt).getTime();
            const tokenIssuedMs = typeof customerPayload.iatMs === 'number'
              ? customerPayload.iatMs
              : (customerPayload.iat * 1000);

            if (tokenIssuedMs < changedAtMs) {
              return sendError(res, 'INVALID_TOKEN', 'Session has expired or token is invalid due to a recent password reset.', null, 401);
            }
          }
        }
      }
    } catch (authErr) {
      logger.warn('Failed session revocation check', { message: authErr.message });
      return sendError(res, 'AUTH_UNAVAILABLE', 'Unable to verify session status. Please try again.', null, 503);
    }

    req.user = {
      uid: customerPayload.uid,
      email: customerPayload.email,
      displayName: customerPayload.displayName || '',
      role: 'customer',
      permissions: [],
      emailVerified: dbEmailVerified,
      token: customerPayload
    };
    return next();
  }

  // 2. Fall back to Firebase Admin SDK ID token verification
  try {
    const auth = getAuth();
    if (!auth) {
      return sendError(res, 'AUTH_UNAVAILABLE', 'Authentication service is currently unavailable.', null, 503);
    }

    const decodedToken = await auth.verifyIdToken(token);
    req.user = {
      uid: decodedToken.uid,
      email: decodedToken.email,
      role: decodedToken.role || 'customer',
      permissions: decodedToken.permissions || [],
      emailVerified: decodedToken.email_verified || false,
      token: decodedToken
    };

    return next();
  } catch (error) {
    logger.warn('Failed token verification', { message: error.message });
    return sendError(res, 'INVALID_TOKEN', 'Session has expired or token is invalid.', null, 401);
  }
}

/**
 * Optional Authentication:
 * Attaches req.user if valid token present, but does not block guests.
 */
async function optionalAuthenticate(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    req.user = null;
    return next();
  }

  const token = authHeader.split('Bearer ')[1].trim();

  // Check Admin JWT first
  const adminPayload = verifyAdminJwt(token);
  if (adminPayload) {
    const { ROLE_PERMISSIONS } = require('../constants/roles');
    const role = adminPayload.role || 'super_admin';
    const rolePerms = ROLE_PERMISSIONS[role] || [];
    const permissions = (Array.isArray(adminPayload.permissions) && adminPayload.permissions.length > 0)
      ? adminPayload.permissions
      : rolePerms;

    req.user = {
      uid: adminPayload.uid,
      email: adminPayload.email,
      role,
      permissions,
      emailVerified: true,
      token: adminPayload
    };
    return next();
  }

  // Check Customer JWT
  const customerPayload = verifyCustomerJwt(token);
  if (customerPayload) {
    let dbEmailVerified = Boolean(customerPayload.emailVerified);
    try {
      const db = getDb();
      if (db) {
        const userDoc = await db.collection('users').doc(customerPayload.uid).get();
        if (userDoc.exists) {
          const userData = userDoc.data();
          if (userData.isDeleted === true || userData.isActive === false || userData.status === 'suspended' || userData.status === 'deactivated') {
            req.user = null;
            return next();
          }
          if (userData.emailVerified === true) {
            dbEmailVerified = true;
          }
          if (userData.passwordChangedAt) {
            const changedAtMs = userData.passwordChangedAt.toMillis
              ? userData.passwordChangedAt.toMillis()
              : new Date(userData.passwordChangedAt).getTime();
            const tokenIssuedMs = typeof customerPayload.iatMs === 'number'
              ? customerPayload.iatMs
              : (customerPayload.iat * 1000);

            if (tokenIssuedMs < changedAtMs) {
              req.user = null;
              return next();
            }
          }
        }
      }
    } catch (_) {
      req.user = null;
      return next();
    }

    req.user = {
      uid: customerPayload.uid,
      email: customerPayload.email,
      displayName: customerPayload.displayName || '',
      role: 'customer',
      permissions: [],
      emailVerified: dbEmailVerified,
      token: customerPayload
    };
    return next();
  }

  try {
    const auth = getAuth();
    if (auth) {
      const decodedToken = await auth.verifyIdToken(token);
      req.user = {
        uid: decodedToken.uid,
        email: decodedToken.email,
        role: decodedToken.role || 'customer',
        permissions: decodedToken.permissions || [],
        emailVerified: decodedToken.email_verified || false
      };
    }
  } catch (e) {
    req.user = null;
  }

  return next();
}

module.exports = {
  authenticate,
  optionalAuthenticate
};

