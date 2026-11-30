const INSECURE_DEFAULTS = new Set([
  'lane4-admin-super-secure-key-2026-athletic-secret',
  'lane4-customer-signing-key-2026-surge-athletic-secret',
  'AdminSecurePass2026!'
]);

function isProductionRuntime() {
  return process.env.NODE_ENV === 'production';
}

/**
 * Resolve primary signing secret and optional prior verification secrets for rotation.
 * Fails closed in production if missing or matching an insecure development default.
 */
function resolveSecretSet({ envKey, previousEnvKey, devFallback }) {
  const rawPrimary = (process.env[envKey] || '').trim();

  if (isProductionRuntime()) {
    if (!rawPrimary || INSECURE_DEFAULTS.has(rawPrimary)) {
      throw new Error(`SECURITY_MISCONFIGURED: ${envKey} must be set to a strong unique secret in production.`);
    }
  }

  const primary = rawPrimary || devFallback;
  const verifySecrets = [primary];

  if (previousEnvKey && process.env[previousEnvKey]) {
    String(process.env[previousEnvKey])
      .split(',')
      .map(s => s.trim())
      .filter(s => s && !verifySecrets.includes(s) && !(isProductionRuntime() && INSECURE_DEFAULTS.has(s)))
      .forEach(s => verifySecrets.push(s));
  }

  return { primary, verifySecrets };
}

module.exports = {
  INSECURE_DEFAULTS,
  isProductionRuntime,
  resolveSecretSet
};

