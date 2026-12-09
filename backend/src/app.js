const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');
const fs = require('fs');

const { config, checkEnvironmentStatus } = require('./config/environment');
const { sendSuccess } = require('./utils/response');
const { generalLimiter } = require('./middleware/rateLimiter');
const { errorHandler } = require('./middleware/errorHandler');
const { notFound } = require('./middleware/notFound');
const apiRouter = require('./routes');

const app = express();

// Trust reverse proxy (Render, Vercel, Cloudflare) so Express and express-rate-limit
// identify the real client IP via X-Forwarded-For instead of bundling all users into Render's internal router IP
app.set('trust proxy', 1);

// Disable ETag header generation across the entire app to prevent 304 Not Modified responses
app.set('etag', false);

// Security Headers with baseline CSP compatible with local Webflow assets, fonts and Cloudinary
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        scriptSrcAttr: ["'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https://res.cloudinary.com', 'https:'],
        connectSrc: [
          "'self'",
          // Previous Render URLs commented out for reference:
          // 'https://lane-4-ecommerce.onrender.com',
          // 'https://lane-4-ecommerce-hnnt.onrender.com',
          'https://lane-4.onrender.com',
          'https://identitytoolkit.googleapis.com',
          'https://securetoken.googleapis.com',
          'https://res.cloudinary.com'
        ],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'self'"],
        formAction: ["'self'"]
      }
    },
    crossOriginEmbedderPolicy: false
  })
);

// Explicit Origin Allowlist CORS configuration (no wildcard reflection in production)
function isOriginAllowed(origin) {
  if (!origin) return true;
  const normalized = String(origin).trim().replace(/\/+$/, '').toLowerCase();
  const allowedOrigins = new Set([
    'https://lane-4-nine.vercel.app',
    'https://lane4-phi.vercel.app',
    'https://lane-4-ecommerce.vercel.app',
    'https://www.lane4shop.in',
    'https://lane4shop.in'
  ]);
  if (config.frontendUrl) {
    allowedOrigins.add(String(config.frontendUrl).trim().replace(/\/+$/, '').toLowerCase());
  }
  const extraOrigins = (process.env.ALLOWED_ORIGINS || '').split(',');
  for (const item of extraOrigins) {
    const clean = item.trim().replace(/\/+$/, '').toLowerCase();
    if (clean) allowedOrigins.add(clean);
  }
  if (allowedOrigins.has(normalized)) {
    return true;
  }

  const effectiveEnv = String(process.env.NODE_ENV || config.env || 'development').toLowerCase();
  if (effectiveEnv === 'development' || effectiveEnv === 'test') {
    try {
      const parsed = new URL(normalized);
      if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
        return true;
      }
    } catch (_) {}
  }
  return false;
}

app.use(
  cors({
    origin: (origin, callback) => {
      return callback(null, isOriginAllowed(origin));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-guest-id', 'x-order-token']
  })
);

// Logging - only log API requests so static assets do not flood terminal
if (config.env !== 'test') {
  app.use(morgan('dev', {
    skip: (req) => !req.url.startsWith('/api')
  }));
}

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Disable caching and strip conditional headers on /api to guarantee 200 OK responses instead of 304
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  delete req.headers['if-none-match'];
  delete req.headers['if-modified-since'];
  next();
});

// Root health check endpoint (supports uptime bots pinging /health, /heath, or /ping directly)
app.get(['/health', '/heath', '/ping'], (req, res) => {
  const envStatus = checkEnvironmentStatus();
  return sendSuccess(res, {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    nodeVersion: process.version,
    integrations: envStatus
  });
});

// Apply rate limiting to all /api routes
app.use('/api', generalLimiter);

// API Endpoints
app.use('/api', apiRouter);

// Mock Webflow GraphQL / CSRF endpoints to prevent 404/405 errors and Apollo batch length mismatch
const handleWfGraphql = (req, res) => {
  res.cookie('wf-csrf', 'mock-csrf-token', { path: '/' });
  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch (_) {}
  }

  const buildItem = (op) => ({
    data: {
      database: {
        commerceOrder: {
          id: 'lane4_order',
          userItems: [],
          userItemsCount: 0,
          subtotal: { value: 0 },
          availableShippingMethods: [
            {
              id: 'pan_india_express',
              name: 'PAN India Express Delivery',
              description: 'Tracked PAN India express courier (3–5 business days)',
              price: {
                value: 0,
                unit: 'INR',
                decimalValue: '0.00',
                string: 'FREE'
              }
            }
          ],
          statusFlags: { requiresShipping: false, shouldRecalc: false }
        },
        userSubscriptions: []
      },
      site: {
        commerce: {
          id: 'lane4_site',
          quickCheckoutEnabled: false
        }
      },
      ecommerceAddToCart: {
        itemPrice: { value: 0 }
      }
    }
  });

  if (Array.isArray(body)) {
    const responses = body.map(buildItem);
    return res.json(responses);
  }

  // If single operation or unparsed batch, provide an array matching Apollo batch expectations
  return res.json([
    buildItem(body),
    buildItem(body)
  ]);
};

app.use(['/.wf_graphql', '/lane4/.wf_graphql'], handleWfGraphql);
app.all(['/graphql', '/api/v1/sites/*/apollo'], handleWfGraphql);

// In production, backend strictly operates as a dedicated API server
if (config.env === 'production' && process.env.SERVE_FRONTEND !== 'true') {
  app.get('/', (req, res) => {
    res.json({
      name: 'The LANE4 Performance Store — API Backend',
      status: 'online',
      version: '1.0.0',
      environment: config.env,
      healthCheck: '/api/health',
      frontendUrl: config.frontendUrl || 'https://lane4-phi.vercel.app'
    });
  });
} else {
  // Static file serving for local development only with strict path & upload access guards
  const frontendRoot = path.resolve(__dirname, '../../');
  const uploadsRoot = path.resolve(frontendRoot, 'uploads');
  const { authenticate } = require('./middleware/authenticate');
  const { requireAdmin } = require('./middleware/requireAdmin');

  function decodeAndNormalizePath(rawPath) {
    let decoded = String(rawPath || '');
    for (let i = 0; i < 2; i++) {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    }
    if (decoded.includes('\0') || decoded.includes('\\')) {
      return null;
    }
    const normalized = path.posix.normalize(decoded);
    if (normalized.includes('..')) {
      return null;
    }
    return normalized.toLowerCase();
  }

  // Block accidental exposure of backend source, tests, deployment manifests, and config files
  app.use((req, res, next) => {
    let normalized;
    try {
      normalized = decodeAndNormalizePath(req.path || '');
    } catch (_) {
      return res.status(404).sendFile(path.join(frontendRoot, '404.html'));
    }
    if (!normalized) {
      return res.status(404).sendFile(path.join(frontendRoot, '404.html'));
    }

    const blockedSegments = [
      '/backend',
      '/tests',
      '/scripts',
      '/coverage',
      '/.git',
      '/.firebase',
      '/node_modules',
      '/render.yaml',
      '/vercel.json',
      '/firestore.rules',
      '/firestore.indexes.json',
      '/firebase.json',
      '/.firebaserc',
      '/jest.config.js',
      '/package.json',
      '/package-lock.json',
      '/readme.md',
      '/serviceaccountkey.json'
    ];

    const hitsBlockedSegment = blockedSegments.some(seg =>
      normalized === seg ||
      normalized.startsWith(seg + '/') ||
      normalized.includes(seg + '/') ||
      normalized.endsWith(seg)
    );
    const hitsSensitiveExt = /(\/\.env|\.md$|\.yaml$|\.yml$|\.log$|\.bak$|\.tmp$|\.pem$|\.rules$)/i.test(normalized);

    if (hitsBlockedSegment || hitsSensitiveExt) {
      return res.status(404).sendFile(path.join(frontendRoot, '404.html'));
    }
    return next();
  });

  const staticOpts = {
    extensions: ['html', 'htm'],
    etag: true,
    lastModified: true,
    setHeaders: (res, filePath) => {
      if (/\.(css|js)$/i.test(filePath)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      } else if (/\.(png|jpg|jpeg|gif|svg|webp|woff2?|ico|ttf|eot)$/i.test(filePath)) {
        res.setHeader('Cache-Control', 'public, max-age=3600');
      } else if (/\.(html|htm)$/i.test(filePath)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      }
    }
  };

  // Payment proof screenshots under /uploads/payments and /uploads/payment_proofs strictly require authenticated Admin staff
  app.use('/uploads/payments', authenticate, requireAdmin, express.static(path.join(uploadsRoot, 'payments'), staticOpts));
  app.use('/uploads/payment_proofs', authenticate, requireAdmin, express.static(path.join(uploadsRoot, 'payment_proofs'), staticOpts));
  app.use('/uploads', (req, res, next) => {
    let decodedRel;
    try {
      decodedRel = decodeAndNormalizePath('/' + String(req.path || '').replace(/^\/+/, ''));
    } catch (_) {
      return res.status(404).end();
    }
    if (!decodedRel) {
      return res.status(404).end();
    }
    if (
      decodedRel === '/payments' ||
      decodedRel.startsWith('/payments/') ||
      decodedRel === '/payment_proofs' ||
      decodedRel.startsWith('/payment_proofs/')
    ) {
      return authenticate(req, res, (authErr) => {
        if (authErr) return next(authErr);
        return requireAdmin(req, res, next);
      });
    }
    return next();
  }, express.static(uploadsRoot, staticOpts));

  app.use(express.static(frontendRoot, staticOpts));

  function resolveSafeSlugPage(subdir, rawSlug) {
    let decoded = String(rawSlug || '');
    try { decoded = decodeURIComponent(decoded); } catch (_) {}
    const cleanSlug = decoded.replace(/\.html$/i, '').trim();
    if (!/^[a-z0-9 -]+$/i.test(cleanSlug)) return null;
    const baseDir = path.resolve(frontendRoot, subdir);
    const fileSlug = cleanSlug.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/(^-|-$)/g, '');
    const candidate = fileSlug ? path.resolve(baseDir, `${fileSlug}.html`) : null;
    if (candidate && !candidate.startsWith(baseDir + path.sep)) return null;
    return { cleanSlug, candidate };
  }

  // Route dynamic categories, subcategories & products cleanly to detail templates in local dev, or 404 when missing
  app.get(['/category/:cat/:subcat', '/category/:cat/:subcat.html'], async (req, res) => {
    let rawCat = req.params.cat || '';
    let rawSub = req.params.subcat || '';
    try { rawCat = decodeURIComponent(rawCat); } catch (_) {}
    try { rawSub = decodeURIComponent(rawSub); } catch (_) {}
    const catSlug = rawCat.replace(/\.html$/i, '').toLowerCase().trim();
    const subSlug = rawSub.replace(/\.html$/i, '').toLowerCase().trim();
    if (!/^[a-z0-9 -]+$/i.test(catSlug) || !/^[a-z0-9 -]+$/i.test(subSlug)) {
      return res.status(404).sendFile(path.join(frontendRoot, '404.html'));
    }
    try {
      const categoryService = require('./services/categoryService');
      const catData = await categoryService.getCategoryBySlug(catSlug);
      if (catData && catData.isPublished !== false) {
        const subs = Array.isArray(catData.subcategories) ? catData.subcategories : [];
        const normSub = subSlug.replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        const hasMatchingSub = subs.some(s => String(s.slug || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') === normSub);
        if (hasMatchingSub) {
          return res.sendFile(path.join(frontendRoot, 'category', 'detail.html'));
        }
        const { getDb } = require('./config/firebaseAdmin');
        const db = getDb();
        if (db) {
          const prodSnap = await db.collection('products')
            .where('subcategorySlug', '==', normSub)
            .where('isPublished', '==', true)
            .where('isDeleted', '==', false)
            .get();
          const normCat = String(catData.slug || catSlug).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
          const aliasSet = new Set([normCat, catSlug.replace(/[^a-z0-9]+/g, '-')]);
          if (aliasSet.has('swimming-goggles') || aliasSet.has('goggles')) { aliasSet.add('goggles'); aliasSet.add('swimming-goggles'); }
          if (aliasSet.has('racing-cap') || aliasSet.has('racing-caps')) { aliasSet.add('racing-cap'); aliasSet.add('racing-caps'); }
          if (aliasSet.has('combo-offers') || aliasSet.has('combos')) { aliasSet.add('combo-offers'); aliasSet.add('combos'); }
          if (aliasSet.has('swimwear') || aliasSet.has('racing-suits') || aliasSet.has('racing-suit')) { aliasSet.add('swimwear'); aliasSet.add('racing-suits'); aliasSet.add('racing-suit'); }
          const hasProd = prodSnap.docs.some(d => {
            const p = d.data() || {};
            const pCat = String(p.categorySlug || p.category || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
            return aliasSet.has(pCat);
          });
          if (hasProd) {
            return res.sendFile(path.join(frontendRoot, 'category', 'detail.html'));
          }
        }
      }
    } catch (_) {}
    return res.status(404).sendFile(path.join(frontendRoot, '404.html'));
  });

  app.get(['/category/:slug', '/category/:slug.html'], async (req, res) => {
    const resolved = resolveSafeSlugPage('category', req.params.slug);
    if (!resolved) {
      return res.status(404).sendFile(path.join(frontendRoot, '404.html'));
    }
    const { cleanSlug: slug, candidate } = resolved;
    if (candidate && fs.existsSync(candidate)) return res.sendFile(candidate);
    if (['index.htm', 'about', 'shop', 'gallery', 'contact-us', 'faq', 'checkout', 'blog'].includes(slug)) {
      return res.redirect(slug === 'index.htm' ? '/' : `/${slug}.html`);
    }
    try {
      const categoryService = require('./services/categoryService');
      const catData = await categoryService.getCategoryBySlug(slug);
      if (catData && catData.isPublished !== false) {
        return res.sendFile(path.join(frontendRoot, 'category', 'detail.html'));
      }
    } catch (_) {}
    return res.status(404).sendFile(path.join(frontendRoot, '404.html'));
  });

  app.get(['/product/:slug', '/product/:slug.html'], async (req, res) => {
    const resolved = resolveSafeSlugPage('product', req.params.slug);
    if (!resolved) {
      return res.status(404).sendFile(path.join(frontendRoot, '404.html'));
    }
    const { cleanSlug: slug, candidate } = resolved;
    if (fs.existsSync(candidate)) return res.sendFile(candidate);
    if (['index.htm', 'about', 'shop', 'gallery', 'contact-us', 'faq', 'checkout', 'blog'].includes(slug)) {
      return res.redirect(slug === 'index.htm' ? '/' : `/${slug}.html`);
    }
    try {
      const productService = require('./services/productService');
      const prod = await productService.getProductBySlug(slug, false);
      if (prod) {
        return res.sendFile(path.join(frontendRoot, 'product', 'detail.html'));
      }
    } catch (_) {}
    return res.status(404).sendFile(path.join(frontendRoot, '404.html'));
  });

  // Mount only explicit public frontend subdirectories scoped strictly to themselves
  const publicStaticSubdirs = ['js', '6424266ea05809dff501d86e', 'admin', 'product', 'category', 'blog', 'authors', 'utility-pages', 'category-blog'];
  for (const subdir of publicStaticSubdirs) {
    app.use(`/${subdir}`, express.static(path.join(frontendRoot, subdir), staticOpts));
  }

  app.get('/', (req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(path.join(frontendRoot, 'index.htm'));
  });

  app.get(['/admin', '/admin/'], (req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(path.join(frontendRoot, 'admin/index.html'));
  });

  // Catch-all 404 page for unknown non-API storefront routes
  app.use((req, res, next) => {
    if (req.path.startsWith('/api') || req.path === '/health') return next();
    return res.status(404).sendFile(path.join(frontendRoot, '404.html'));
  });
}

// 404 for API requests
app.use('/api', notFound);

// Global Error Handler
app.use(errorHandler);

module.exports = app;

