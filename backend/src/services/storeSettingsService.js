const { getDb } = require('../config/firebaseAdmin');

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

const DEFAULT_SHOWCASE = {
  spotlight: {
    badge: 'NEW',
    brandLabel: 'Surge Swim',
    title: 'Introducing Surge Swim, our own brand',
    subtitle: 'Premium, stylish swimming essentials for the next generation of swimmers.',
    ctaText: 'Shop',
    ctaHref: 'shop.html',
    imageUrl: '6424266ea05809dff501d86e/lane4-goggles-banner.svg'
  },
  story: {
    label: 'OUR STORY',
    headline: 'By Swimmers. For Swimmers. Beyond Limits.',
    ctaText: 'Learn more about',
    ctaHref: 'about.html',
    imageUrl: '6424266ea05809dff501d86e/lane4-story-800.jpg'
  },
  founders: [
    {
      name: 'Yash Gulhane',
      role: 'Founder',
      bio: 'International medalist swimmer and B.Tech Engineer.',
      imageUrl: '6424266ea05809dff501d86e/Yash-640w.jpeg'
    },
    {
      name: 'Riddhi Parmar',
      role: 'Co-Founder',
      bio: 'International Masters medalist Swimmer , MBA in Finance and swim coach at VIBGYOR World Academy.',
      imageUrl: '6424266ea05809dff501d86e/lane4-mVXZfwNkZ68-640x960.jpg'
    }
  ],
  heroBar: {
    pillText: 'LANE4 SALE',
    ctaText: 'Shop Sale',
    ctaHref: 'shop.html'
  },
  heroSlides: [
    {
      badge: 'SURGE LAUNCH SALE · UP TO 34% OFF',
      title: 'Own your lane.\nSwim with Lane4!',
      subtitle: 'Made by swimmers, for swimmers. Competition-tested SURGE goggles, Orbit Dome caps & launch bundles with tracked PAN India delivery.',
      imageUrl: '6424266ea05809dff501d86e/lane4-E9PJO_vL3E8-1600.jpg',
      priceText: '',
      mrpText: '',
      saveLabel: '',
      primaryText: 'Shop Launch Offers',
      primaryHref: 'shop.html',
      secondaryText: 'Exclusive Combos · Save ₹419',
      secondaryHref: 'category/detail.html?slug=combos',
      productSlug: '',
      ticker: 'SURGE Launch Offers — Up to 34% OFF on Racing Goggles & Orbit Dome Caps  •  Save ₹419 on Exclusive Combos',
      imageFocus: 'center',
      alignRight: false
    },
    {
      badge: 'EXCLUSIVE COMBOS · SAVE ₹419',
      title: 'Cap + Goggle\nRace Day Bundles',
      subtitle: 'Pair the SURGE Orbit Dome Racing Cap with Velocity Mirror (₹4,499) or Velocity Clear (₹4,299) goggles and save ₹419 off launch prices.',
      imageUrl: '6424266ea05809dff501d86e/lane4-surge-cap-worn-1400.jpg',
      priceText: 'From ₹4,299',
      mrpText: '₹4,718',
      saveLabel: 'Bundle & Save ₹419',
      primaryText: 'Shop All Combos',
      primaryHref: 'category/detail.html?slug=combos',
      secondaryText: 'Mirror Combo',
      secondaryHref: 'product/detail.html?slug=surge-orbit-cap-velocity-mirror-combo',
      productSlug: 'surge-orbit-cap-velocity-mirror-combo',
      ticker: 'EXCLUSIVE COMBO OFFERS — Cap + Mirror Goggle ₹4,499 & Cap + Clear Goggle ₹4,299 (Save ₹419)',
      imageFocus: 'right',
      alignRight: true
    },
    {
      badge: 'LAUNCH OFFER · 34% OFF',
      title: 'Surge Velocity\nMirror Goggle',
      subtitle: 'Anti-fog UV rainbow mirror lenses engineered to cut outdoor glare, locked in by dual split silicone straps in Black or White.',
      imageUrl: '6424266ea05809dff501d86e/lane4-nhbWwR_0oYY-1600.jpg',
      priceText: '₹1,949',
      mrpText: '₹2,949',
      saveLabel: 'Save ₹1,000 · Limited Launch Price',
      primaryText: 'Shop Velocity Mirror',
      primaryHref: 'product/detail.html?slug=surge-velocity-mirror-racing-goggle',
      secondaryText: 'All Racing Goggles',
      secondaryHref: 'category/detail.html?slug=goggles',
      productSlug: 'surge-velocity-mirror-racing-goggle',
      ticker: 'Surge Velocity Mirror Racing Goggle — ₹1,949 (MRP ₹2,949 · 34% OFF)  •  Black & White Strap Editions',
      imageFocus: 'right',
      alignRight: true
    },
    {
      badge: 'LAUNCH OFFER · 34% OFF',
      title: 'Surge Velocity\nClear Goggle',
      subtitle: 'Crystal-clear ice-blue optical lenses paired with signature white SURGE split straps for razor-sharp wall vision in indoor pools.',
      imageUrl: '6424266ea05809dff501d86e/lane4-W2oKzevjPwA-1920.jpg',
      priceText: '₹1,749',
      mrpText: '₹2,649',
      saveLabel: 'Save ₹900 · Limited Launch Price',
      primaryText: 'Shop Velocity Clear',
      primaryHref: 'product/detail.html?slug=surge-velocity-clear-racing-goggle',
      secondaryText: 'Combo With Cap · ₹4,299',
      secondaryHref: 'product/detail.html?slug=surge-orbit-cap-velocity-clear-combo',
      productSlug: 'surge-velocity-clear-racing-goggle',
      ticker: 'Surge Velocity Clear Racing Goggle — ₹1,749 (MRP ₹2,649 · 34% OFF)  •  Built for Indoor & Dawn Sets',
      imageFocus: 'center',
      alignRight: false
    },
    {
      badge: 'LAUNCH OFFER · 24% OFF',
      title: 'SURGE Orbit Dome\nRacing Cap',
      subtitle: 'Sculpted wrinkle-free dome silhouette, concentric Orbit contours, and an anti-slip inner lining built for high-speed race days.',
      imageUrl: '6424266ea05809dff501d86e/lane4-surge-cap-poolside-1536.jpg',
      priceText: '₹2,969',
      mrpText: '₹3,899',
      saveLabel: 'Save ₹930 · Anti-Slip Silicone',
      primaryText: 'Shop Orbit Dome Cap',
      primaryHref: 'product/detail.html?slug=surge-orbit-dome-racing-cap',
      secondaryText: 'Browse Racing Caps',
      secondaryHref: 'category/detail.html?slug=racing-caps',
      productSlug: 'surge-orbit-dome-racing-cap',
      ticker: 'SURGE Orbit Dome Racing Cap — ₹2,969 (MRP ₹3,899 · 24% OFF)  •  Sculpted Hydrodynamic Silicone Dome',
      imageFocus: 'center',
      alignRight: false
    },
    {
      badge: '22% OFF · FREE SHIPPING ₹1,999+',
      title: 'Race Ready.\nShipped PAN India.',
      subtitle: 'Classic Mirror Racing Goggles (₹1,399) and competition swim gear dispatched directly from Nagpur with express delivery across India.',
      imageUrl: '6424266ea05809dff501d86e/lane4-poJg8y3Bgfc-1600.jpg',
      priceText: '₹1,399',
      mrpText: '₹1,799',
      saveLabel: 'Save ₹400 · Everyday Bestseller',
      primaryText: 'Explore Full Store',
      primaryHref: 'shop.html',
      secondaryText: 'View Mirror Goggles',
      secondaryHref: 'product/detail.html?slug=mirror-racing-goggles',
      productSlug: 'mirror-racing-goggles',
      ticker: 'Mirror Racing Goggles — ₹1,399 (MRP ₹1,799 · 22% OFF)  •  Free PAN India Express Shipping on Orders ₹1,999+',
      imageFocus: 'center',
      alignRight: false
    }
  ],
  gallery: {
    heading: 'Life in the fast lane',
    subtitle: 'Performance swimming gear for every lane, delivered across India.',
    sections: [
      {
        id: 'shootings',
        name: 'Pool Sessions',
        photos: [
          { imageUrl: '6424266ea05809dff501d86e/lane4-hawN8XnaJuY-640x960.jpg', alt: 'Swimmer in pool session' },
          { imageUrl: '6424266ea05809dff501d86e/lane4-jKKq7XOL2Ds-640x407.jpg', alt: 'Pool lanes training view' },
          { imageUrl: '6424266ea05809dff501d86e/lane4-LkaGRQiic78-640x427.jpg', alt: 'Freestyle lap session' },
          { imageUrl: '6424266ea05809dff501d86e/lane4-QYXc9__YJCs-640x960.jpg', alt: 'Underwater lap capture' },
          { imageUrl: '6424266ea05809dff501d86e/lane4-JjUyjE-oEbM-640x968.jpg', alt: 'Poolside gear session' }
        ]
      },
      {
        id: 'fashion',
        name: 'Swim Meets 2026',
        photos: [
          { imageUrl: '6424266ea05809dff501d86e/lane4-UkcU4tiLzts-640x966.jpg', alt: 'Competitive swimmer dive start' },
          { imageUrl: '6424266ea05809dff501d86e/lane4-S_laDe2hxeM-640x960.jpg', alt: 'Swim meet race preparation' },
          { imageUrl: '6424266ea05809dff501d86e/lane4-roCWDRmiQJ4-640x427.jpg', alt: 'Racing lane sprint finish' },
          { imageUrl: '6424266ea05809dff501d86e/lane4-9rwxZcJPdpI-640x427.jpg', alt: 'Starting blocks competition' },
          { imageUrl: '6424266ea05809dff501d86e/lane4-1qCSGzVEKKQ-640x427.jpg', alt: 'Competition pool deck' }
        ]
      },
      {
        id: 'editorials',
        name: 'Training',
        photos: [
          { imageUrl: '6424266ea05809dff501d86e/lane4-n2v3lTWy74Y-640x960.jpg', alt: 'Daily swim training workout' },
          { imageUrl: '6424266ea05809dff501d86e/lane4-nhbWwR_0oYY-640x896.jpg', alt: 'Endurance stroke drill' },
          { imageUrl: '6424266ea05809dff501d86e/lane4-eQfMpQ3WcVY-640x900.jpg', alt: 'Goggles and cap kit focus' },
          { imageUrl: '6424266ea05809dff501d86e/lane4-TVOAbbLL050-640x960.jpg', alt: 'Morning training set' },
          { imageUrl: '6424266ea05809dff501d86e/lane4-gRof2_Ftu7A-640x800.jpg', alt: 'Coach timed pool lap' }
        ]
      },
      {
        id: 'behind-the-scene',
        name: 'Behind The Scenes',
        photos: [
          { imageUrl: '6424266ea05809dff501d86e/lane4-F20aPGvyhrQ-640x360.jpg', alt: 'Lane4 crew behind the scenes' },
          { imageUrl: '6424266ea05809dff501d86e/lane4-8PeOZQEb8a0-640x427.jpg', alt: 'Gear testing on deck' },
          { imageUrl: '6424266ea05809dff501d86e/lane4-uQp588ZWISk-640x427.jpg', alt: 'Production shoot preparation' },
          { imageUrl: '6424266ea05809dff501d86e/lane4-HuXaTzMDNWc-640x427.jpg', alt: 'Swimwear detail inspection' },
          { imageUrl: '6424266ea05809dff501d86e/lane4-TXE59cnJyJU-640x960.jpg', alt: 'Athlete portrait session' }
        ]
      }
    ]
  },
  categoryCards: [
    {
      title: 'Swimwear Collection',
      categorySlug: 'swimwear',
      ctaText: 'Shop',
      imageUrl: '6424266ea05809dff501d86e/lane4-swimwear-800.jpg'
    },
    {
      title: 'Swimming Goggles',
      categorySlug: 'swimming-goggles',
      ctaText: 'Shop',
      imageUrl: '6424266ea05809dff501d86e/lane4-goggles-card.svg'
    },
    {
      title: 'Racing Caps',
      categorySlug: 'racing-cap',
      ctaText: 'Shop',
      imageUrl: '6424266ea05809dff501d86e/lane4-racing-cap-800.jpg'
    }
  ],
  brands: [
    { slug: 'surge', name: 'SURGE', keyword: 'surge', stocked: true, logo: '6424266ea05809dff501d86e/brands/surge.png' },
    { slug: 'arena', name: 'Arena', keyword: 'arena', stocked: false, logo: '6424266ea05809dff501d86e/brands/arena.png' },
    { slug: 'speedo', name: 'Speedo', keyword: 'speedo', stocked: false, logo: '6424266ea05809dff501d86e/brands/speedo.png' },
    { slug: 'tyr', name: 'TYR', keyword: 'tyr', stocked: false, logo: '6424266ea05809dff501d86e/brands/tyr.png' },
    { slug: 'mad-wave', name: 'Mad Wave', keyword: 'mad wave', stocked: false, logo: '6424266ea05809dff501d86e/brands/mad-wave.png' },
    { slug: 'finis', name: 'FINIS', keyword: 'finis', stocked: false, logo: '6424266ea05809dff501d86e/brands/finis.png' }
  ]
};

function sanitizeSafeUrl(value, fallback = '') {
  const raw = String(value === undefined || value === null ? '' : value).trim();
  if (!raw) return fallback;
  const lower = raw.toLowerCase();
  if (lower.startsWith('data:')) {
    if (/^data:image\/(?:png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(raw)) {
      return raw;
    }
    return fallback;
  }
  if (lower.startsWith('javascript:') || lower.startsWith('vbscript:')) {
    return fallback;
  }
  return raw;
}

function toSlugSafe(val) {
  return String(val || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function normalizeHeroSlidesList(list, fallback) {
  if (!Array.isArray(list)) return null;
  const cleaned = list
    .filter(item => item && typeof item === 'object')
    .map((item, idx) => {
      const def = DEFAULT_SHOWCASE.heroSlides[idx] || null;
      const rawImg = item.imageUrl === undefined
        ? (def ? def.imageUrl : '')
        : String(item.imageUrl ?? '').trim();
      const imageUrl = sanitizeSafeUrl(rawImg, item.imageUrl === undefined && def ? def.imageUrl : '');
      const title = item.title === undefined
        ? (def ? def.title : '')
        : String(item.title ?? '').trim();
      const primaryText = item.primaryText === undefined
        ? (def ? def.primaryText : '')
        : String(item.primaryText ?? '').trim();
      const primaryHref = primaryText ? sanitizeSafeUrl(item.primaryHref, 'shop.html') : '';
      const secondaryText = String(item.secondaryText ?? '').trim();
      const secondaryHref = secondaryText ? sanitizeSafeUrl(item.secondaryHref, 'shop.html') : '';
      const rawFocus = String(item.imageFocus || '').trim().toLowerCase();
      const imageFocus = ['right', 'upper', 'center'].includes(rawFocus)
        ? rawFocus
        : (item.alignRight ? 'right' : (item.imageFocus === undefined && def ? def.imageFocus : 'center'));
      return {
        badge: item.badge === undefined ? (def ? def.badge : '') : String(item.badge ?? '').trim(),
        title,
        subtitle: item.subtitle === undefined ? (def ? def.subtitle : '') : String(item.subtitle ?? '').trim(),
        imageUrl,
        priceText: item.priceText === undefined ? (def ? (def.priceText || '') : '') : String(item.priceText ?? '').trim(),
        mrpText: item.mrpText === undefined ? (def ? (def.mrpText || '') : '') : String(item.mrpText ?? '').trim(),
        saveLabel: item.saveLabel === undefined ? (def ? (def.saveLabel || '') : '') : String(item.saveLabel ?? '').trim(),
        primaryText,
        primaryHref,
        secondaryText,
        secondaryHref,
        productSlug: toSlugSafe(item.productSlug),
        ticker: String(item.ticker ?? '').trim(),
        imageFocus,
        alignRight: imageFocus === 'right'
      };
    })
    .filter(s => Boolean(s.imageUrl));
  return cleaned.length ? cleaned : fallback;
}

function normalizeCategoryCardsList(list, fallback) {
  if (!Array.isArray(list)) return null;
  const cleaned = list
    .filter(item => item && typeof item === 'object')
    .map((item, idx) => {
      const def = DEFAULT_SHOWCASE.categoryCards[idx] || { title: 'Shop Collection', categorySlug: 'shop', ctaText: 'Shop', imageUrl: '6424266ea05809dff501d86e/lane4-swimwear-800.jpg' };
      const title = String(item.title ?? '').trim();
      if (!title) return null;
      const rawTarget = sanitizeSafeUrl(item.categorySlug ?? item.ctaHref ?? '', '');
      const cleanSlug = rawTarget && !/^https?:\/\//i.test(rawTarget) && !rawTarget.includes('.html') && !rawTarget.startsWith('/')
        ? toSlugSafe(rawTarget)
        : rawTarget;
      return {
        title,
        categorySlug: cleanSlug || toSlugSafe(title) || def.categorySlug,
        ctaText: String(item.ctaText ?? '').trim() || 'Shop',
        imageUrl: sanitizeSafeUrl(item.imageUrl, def.imageUrl)
      };
    })
    .filter(Boolean);
  return cleaned.length ? cleaned : fallback;
}

function normalizeBrandsList(list, fallback) {
  if (!Array.isArray(list)) return null;
  const seen = new Set();
  const cleaned = [];
  list.forEach(item => {
    if (!item || typeof item !== 'object') return;
    const name = String(item.name ?? '').trim();
    if (!name) return;
    const slug = toSlugSafe(item.slug || name);
    if (!slug || seen.has(slug)) return;
    seen.add(slug);
    const defMatch = DEFAULT_SHOWCASE.brands.find(b => b.slug === slug);
    cleaned.push({
      slug,
      name,
      keyword: String(item.keyword ?? '').trim().toLowerCase() || name.toLowerCase(),
      stocked: Boolean(item.stocked),
      logo: sanitizeSafeUrl(item.logo, defMatch ? defMatch.logo : '6424266ea05809dff501d86e/lane4-logo.png')
    });
  });
  return cleaned.length ? cleaned : fallback;
}

function normalizeGalleryConfig(incoming, fallback) {
  const base = (fallback && typeof fallback === 'object') ? fallback : DEFAULT_SHOWCASE.gallery;
  const inc = (incoming && typeof incoming === 'object') ? incoming : {};

  const heading = inc.heading === undefined
    ? base.heading
    : (String(inc.heading ?? '').trim() || base.heading);
  const subtitle = inc.subtitle === undefined
    ? base.subtitle
    : String(inc.subtitle ?? '').trim();

  if (!Array.isArray(inc.sections)) {
    return {
      heading,
      subtitle,
      sections: Array.isArray(base.sections) ? base.sections : DEFAULT_SHOWCASE.gallery.sections
    };
  }

  const seenIds = new Set();
  const sections = [];
  inc.sections.forEach((sec, sIdx) => {
    if (!sec || typeof sec !== 'object') return;
    const name = String(sec.name ?? '').trim();
    if (!name) return;
    let id = toSlugSafe(sec.id || name) || `section-${sIdx + 1}`;
    if (seenIds.has(id)) {
      let n = 2;
      while (seenIds.has(`${id}-${n}`)) n++;
      id = `${id}-${n}`;
    }
    seenIds.add(id);

    const rawPhotos = Array.isArray(sec.photos) ? sec.photos : [];
    const photos = rawPhotos
      .filter(p => p && typeof p === 'object')
      .map(p => ({
        imageUrl: sanitizeSafeUrl(p.imageUrl, ''),
        alt: String(p.alt ?? '').trim()
      }))
      .filter(p => Boolean(p.imageUrl));

    if (!photos.length) return;
    sections.push({ id, name, photos });
  });

  return {
    heading,
    subtitle,
    sections: sections.length ? sections : (Array.isArray(base.sections) ? base.sections : DEFAULT_SHOWCASE.gallery.sections)
  };
}

function mergeShowcase(existingShowcase, incomingShowcase) {
  const cur = (existingShowcase && typeof existingShowcase === 'object') ? existingShowcase : {};
  const inc = (incomingShowcase && typeof incomingShowcase === 'object') ? incomingShowcase : {};

  const mergeObj = (def, prev, next, urlKeys = [], requiredKeys = []) => {
    const out = { ...def, ...(prev && typeof prev === 'object' ? prev : {}) };
    if (next && typeof next === 'object') {
      for (const k of Object.keys(def)) {
        if (next[k] !== undefined && next[k] !== null) {
          const val = urlKeys.includes(k)
            ? sanitizeSafeUrl(next[k], def[k])
            : String(next[k]).trim();
          out[k] = (requiredKeys.includes(k) && !val) ? def[k] : val;
        }
      }
    }
    return out;
  };

  const baseFounders = Array.isArray(cur.founders) && cur.founders.length ? cur.founders : DEFAULT_SHOWCASE.founders;
  const incFounders = Array.isArray(inc.founders) ? inc.founders : null;
  const maxLen = Math.max(DEFAULT_SHOWCASE.founders.length, baseFounders.length, incFounders ? incFounders.length : 0);
  const founders = [];
  for (let i = 0; i < maxLen; i++) {
    const defItem = DEFAULT_SHOWCASE.founders[i] || { name: '', role: '', bio: '', imageUrl: '' };
    const prevItem = baseFounders[i] || defItem;
    const nextItem = incFounders ? incFounders[i] : null;
    founders.push(mergeObj(defItem, prevItem, nextItem, ['imageUrl'], ['name', 'imageUrl']));
  }

  const baseHeroSlides = normalizeHeroSlidesList(cur.heroSlides, DEFAULT_SHOWCASE.heroSlides) || DEFAULT_SHOWCASE.heroSlides;
  const heroSlides = normalizeHeroSlidesList(inc.heroSlides, baseHeroSlides) || baseHeroSlides;

  const baseCategoryCards = normalizeCategoryCardsList(cur.categoryCards, DEFAULT_SHOWCASE.categoryCards) || DEFAULT_SHOWCASE.categoryCards;
  const categoryCards = normalizeCategoryCardsList(inc.categoryCards, baseCategoryCards) || baseCategoryCards;

  const baseBrands = normalizeBrandsList(cur.brands, DEFAULT_SHOWCASE.brands) || DEFAULT_SHOWCASE.brands;
  const brands = normalizeBrandsList(inc.brands, baseBrands) || baseBrands;

  const baseGallery = normalizeGalleryConfig(cur.gallery, DEFAULT_SHOWCASE.gallery);
  const gallery = normalizeGalleryConfig(inc.gallery, baseGallery);

  const heroBar = mergeObj(DEFAULT_SHOWCASE.heroBar, cur.heroBar, inc.heroBar, ['ctaHref'], []);
  heroBar.ctaHref = heroBar.ctaText ? sanitizeSafeUrl(heroBar.ctaHref, 'shop.html') : '';

  return {
    spotlight: mergeObj(DEFAULT_SHOWCASE.spotlight, cur.spotlight, inc.spotlight, ['imageUrl', 'ctaHref'], ['title', 'ctaText', 'ctaHref', 'imageUrl']),
    story: mergeObj(DEFAULT_SHOWCASE.story, cur.story, inc.story, ['imageUrl', 'ctaHref'], ['label', 'headline', 'ctaText', 'ctaHref', 'imageUrl']),
    founders,
    heroBar,
    heroSlides,
    categoryCards,
    brands,
    gallery
  };
}

const DEFAULT_STORE_SETTINGS = {
  storeName: 'The Lane4 Performance Store',
  legalName: 'The Lane4 Performance Store',
  gstin: '',
  supportEmail: 'Lane4performancestore@gmail.com',
  supportPhone: '+91 79725 41297',
  storeAddress: 'Nagpur, Maharashtra, India',
  city: 'Nagpur',
  state: 'Maharashtra',
  stateCode: '27',
  instagramUrl: 'https://www.instagram.com/lane4.ps_swim.india',
  googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=The+Lane4+Performance+Store+Nagpur+Maharashtra',
  announcementBanner: {
    enabled: true,
    text: 'PAN India Delivery · Founded by National Medalist Swimmers in Nagpur'
  },
  showcase: DEFAULT_SHOWCASE
};

function isValidCertifiedGstin(gstin) {
  const clean = String(gstin || '').trim().toUpperCase();
  return Boolean(clean && GSTIN_REGEX.test(clean) && !clean.includes('TEST') && !clean.includes('PENDING'));
}

class StoreSettingsService {
  async seedInitialStoreSettings() {
    const db = getDb();
    if (!db) return;

    try {
      const doc = await db.collection('storeSettings').doc('profile').get();
      if (!doc.exists) {
        await db.collection('storeSettings').doc('profile').set({
          ...DEFAULT_STORE_SETTINGS,
          updatedAt: new Date()
        });
      }
    } catch (e) {
      // ignore
    }
  }

  async getStoreSettings() {
    const db = getDb();
    let stored = {};
    if (db) {
      const doc = await db.collection('storeSettings').doc('profile').get();
      if (doc.exists) stored = doc.data() || {};
    }
    const merged = {
      ...DEFAULT_STORE_SETTINGS,
      ...stored,
      showcase: mergeShowcase(stored.showcase, null)
    };
    const effectiveGstin = (merged.gstin || process.env.SELLER_GSTIN || '').trim().toUpperCase();
    return {
      ...merged,
      gstin: (merged.gstin || '').trim().toUpperCase(),
      envGstinConfigured: isValidCertifiedGstin(process.env.SELLER_GSTIN || ''),
      effectiveGstin: isValidCertifiedGstin(effectiveGstin) ? effectiveGstin : '',
      isCertifiedGstin: isValidCertifiedGstin(effectiveGstin)
    };
  }

  async updateStoreSettings(data, adminUser) {
    const db = getDb();
    const docRef = db.collection('storeSettings').doc('profile');
    const existingDoc = await docRef.get();
    const existingData = existingDoc.exists ? (existingDoc.data() || {}) : {};

    const updates = {
      updatedAt: new Date()
    };

    const stringFields = ['storeName', 'legalName', 'supportEmail', 'supportPhone', 'storeAddress', 'city', 'state', 'stateCode', 'instagramUrl', 'googleMapsUrl'];
    for (const key of stringFields) {
      if (data[key] !== undefined && data[key] !== null) {
        updates[key] = String(data[key]).trim();
      }
    }
    if (data.announcementBanner !== undefined && typeof data.announcementBanner === 'object') {
      updates.announcementBanner = data.announcementBanner;
    }
    if (data.showcase !== undefined && typeof data.showcase === 'object') {
      updates.showcase = mergeShowcase(existingData.showcase, data.showcase);
    }

    // Preserve existing GSTIN unless explicitly updated with a valid 15-char GSTIN or explicitly cleared
    if (data.clearGstin === true) {
      updates.gstin = '';
    } else if (data.gstin !== undefined && data.gstin !== null) {
      const cleanGstin = String(data.gstin).trim().toUpperCase();
      if (cleanGstin) {
        if (!isValidCertifiedGstin(cleanGstin)) {
          const err = new Error('Please enter a valid 15-character Indian GSTIN (e.g. 27AABCL1234M1Z5).');
          err.statusCode = 400;
          err.code = 'INVALID_GSTIN';
          throw err;
        }
        updates.gstin = cleanGstin;
      } else if (existingData.gstin) {
        // Never wipe previously configured GSTIN on empty/partial settings save
        updates.gstin = existingData.gstin;
      }
    }

    await docRef.set(updates, { merge: true });

    if (adminUser) {
      try {
        await db.collection('adminActivityLogs').add({
          adminUid: adminUser.uid || 'admin',
          adminEmail: adminUser.email || 'staff@lane4.in',
          action: 'store_settings_updated',
          resourceType: 'settings',
          resourceId: 'store_profile',
          details: updates,
          timestamp: new Date()
        });
      } catch (_) {}
    }

    return this.getStoreSettings();
  }
}

module.exports = new StoreSettingsService();
