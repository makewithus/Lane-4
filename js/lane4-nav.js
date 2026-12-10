/**
 * LANE4 Storefront Navigation, Mobile Drawer, Brands Showcase & Speedo-Inspired Search Overlay
 * Keeps Lane4's Swiss monochrome layout crisp across desktop and mobile.
 */
(function () {
  if (window.__LANE4_NAV_INITIALIZED__) return;
  window.__LANE4_NAV_INITIALIZED__ = true;

  const INITIAL_CACHED_SHOWCASE = (window.LANE4 && typeof window.LANE4.getCachedShowcase === 'function' && window.LANE4.getCachedShowcase())
    || (window.__LANE4_HEAD_CONFIG_JSON__ && window.__LANE4_HEAD_CONFIG_JSON__.data && window.__LANE4_HEAD_CONFIG_JSON__.data.store && window.__LANE4_HEAD_CONFIG_JSON__.data.store.showcase)
    || null;
  let BRANDS = (INITIAL_CACHED_SHOWCASE && Array.isArray(INITIAL_CACHED_SHOWCASE.brands) && INITIAL_CACHED_SHOWCASE.brands.length)
    ? INITIAL_CACHED_SHOWCASE.brands.map(b => ({
        slug: b.slug,
        name: b.name,
        keyword: b.keyword || b.name.toLowerCase(),
        stocked: Boolean(b.stocked),
        logo: b.logo || '6424266ea05809dff501d86e/lane4-logo.png'
      }))
    : [
    { slug: 'surge', name: 'SURGE', keyword: 'surge', stocked: true, logo: '6424266ea05809dff501d86e/brands/surge.png' },
    { slug: 'arena', name: 'Arena', keyword: 'arena', stocked: false, logo: '6424266ea05809dff501d86e/brands/arena.png' },
    { slug: 'speedo', name: 'Speedo', keyword: 'speedo', stocked: false, logo: '6424266ea05809dff501d86e/brands/speedo.png' },
    { slug: 'tyr', name: 'TYR', keyword: 'tyr', stocked: false, logo: '6424266ea05809dff501d86e/brands/tyr.png' },
    { slug: 'mad-wave', name: 'Mad Wave', keyword: 'mad wave', stocked: false, logo: '6424266ea05809dff501d86e/brands/mad-wave.png' },
    { slug: 'finis', name: 'FINIS', keyword: 'finis', stocked: false, logo: '6424266ea05809dff501d86e/brands/finis.png' }
  ];

  window.LANE4 = window.LANE4 || {};
  window.LANE4.BRANDS = BRANDS;
  window.LANE4.getBrandsConfig = () => BRANDS;

  const TRENDING_SEARCHES = [
    { label: 'Mirror Racing Goggles', query: 'Mirror' },
    { label: 'Orbit Dome Racing Cap', query: 'Orbit Dome' },
    { label: 'Velocity Clear Goggle', query: 'Velocity Clear' },
    { label: 'Velocity Mirror Goggle', query: 'Velocity Mirror' },
    { label: 'Cap + Goggle Combos', query: 'Combo' },
    { label: 'SURGE Gear', query: 'SURGE' },
    { label: 'Racing Caps', query: 'Cap' },
    { label: 'Swim Goggles', query: 'Goggle' }
  ];

  const FALLBACK_CATEGORIES = [
    { slug: 'goggles', name: 'Goggles' },
    { slug: 'racing-caps', name: 'Racing Caps' },
    { slug: 'combos', name: 'Exclusive Combos' }
  ];

  const STATIC_CATEGORY_SLUGS = new Set([
    'accessories',
    'fins-and-flippers',
    'goggles',
    'hand-bands',
    'racing-caps',
    'swimwear',
    'training-gear'
  ]);

  let cachedProducts = null;
  let cachedProductsTs = 0;
  let productsFetchPromise = null;
  let cachedCategories = null;
  let categoriesFetchPromise = null;

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isSubfolderPath() {
    const p = (window.location && window.location.pathname) || '';
    return /\/(product|category|blog|authors|utility-pages|category-blog)\//i.test(p);
  }

  function resolvePath(rel) {
    const clean = String(rel || '').replace(/^\/+/, '');
    if (window.location && window.location.protocol !== 'file:') {
      return '/' + clean;
    }
    return (isSubfolderPath() ? '../' : '') + clean;
  }

  function resolveLogoUrl(rel) {
    if (window.LANE4 && typeof window.LANE4.resolveAssetUrl === 'function') {
      return window.LANE4.resolveAssetUrl(rel);
    }
    return resolvePath(rel);
  }

  function buildCategoryHref(slug) {
    if (!slug) return resolvePath('shop.html');
    const clean = String(slug).toLowerCase().trim();
    if (STATIC_CATEGORY_SLUGS.has(clean)) {
      return resolvePath(`category/${clean}.html`);
    }
    return resolvePath(`category/detail.html?slug=${encodeURIComponent(clean)}`);
  }

  function buildProductHref(slug) {
    return resolvePath(`product/${encodeURIComponent(slug)}.html`);
  }

  function buildBrandHref(slug) {
    return resolvePath(`shop.html?brand=${encodeURIComponent(slug)}`);
  }

  function buildSearchHref(q) {
    return resolvePath(`shop.html?search=${encodeURIComponent(q)}`);
  }

  function formatInrShort(paise) {
    const rs = Math.round((paise || 0) / 100);
    return '₹' + rs.toLocaleString('en-IN');
  }

  async function apiGet(path) {
    if (typeof window.lane4ApiRequest === 'function') {
      return window.lane4ApiRequest(path);
    }
    const res = await fetch('/api' + path, { headers: { Accept: 'application/json' } });
    return res.json();
  }

  async function getSearchProducts() {
    const now = Date.now();
    if (cachedProducts && now - cachedProductsTs < 60000) {
      return cachedProducts;
    }
    if (productsFetchPromise) return productsFetchPromise;
    productsFetchPromise = apiGet('/products?limit=200')
      .then(res => {
        const list = (res && res.data && Array.isArray(res.data.products) ? res.data.products : null) ||
          (res && Array.isArray(res.data) ? res.data : []);
        cachedProducts = list.filter(p => p && p.isPublished !== false && !p.isDeleted);
        cachedProductsTs = Date.now();
        return cachedProducts;
      })
      .catch(() => cachedProducts || [])
      .finally(() => {
        productsFetchPromise = null;
      });
    return productsFetchPromise;
  }

  async function getCategories() {
    if (cachedCategories) return cachedCategories;
    if (categoriesFetchPromise) return categoriesFetchPromise;
    categoriesFetchPromise = apiGet('/categories')
      .then(res => {
        if (res && res.success !== false && Array.isArray(res.data) && res.data.length) {
          cachedCategories = res.data;
        } else {
          cachedCategories = FALLBACK_CATEGORIES;
        }
        return cachedCategories;
      })
      .catch(() => FALLBACK_CATEGORIES)
      .finally(() => {
        categoriesFetchPromise = null;
      });
    return categoriesFetchPromise;
  }

  function buildBrandTilesHtml(variantClass) {
    return BRANDS.map(b => `
      <a href="${buildBrandHref(b.slug)}" class="${variantClass}" data-brand="${escapeHtml(b.slug)}">
        ${b.stocked ? '<span class="lane4-brand-badge">In Stock</span>' : ''}
        <span class="lane4-brand-logo-box">
          <img src="${escapeHtml(resolveLogoUrl(b.logo))}" alt="${escapeHtml(b.name)} logo" loading="lazy" />
        </span>
        <span class="lane4-brand-name">${escapeHtml(b.name)}</span>
      </a>
    `).join('');
  }

  function highlightMatch(text, query) {
    const raw = String(text || '');
    const q = String(query || '').trim();
    if (!q) return escapeHtml(raw);
    const idx = raw.toLowerCase().indexOf(q.toLowerCase());
    if (idx === -1) return escapeHtml(raw);
    const before = raw.slice(0, idx);
    const match = raw.slice(idx, idx + q.length);
    const after = raw.slice(idx + q.length);
    return `${escapeHtml(before)}<mark class="lane4-so-mark">${escapeHtml(match)}</mark>${escapeHtml(after)}`;
  }

  function initStorefrontNav() {
    const cNav = document.querySelector('.c-nav');
    const navbar = document.querySelector('.navbar');
    const navRow = document.querySelector('.navbar .nav');
    if (!cNav || !navbar || !navRow) return;

    const navLinksWrap = navRow.querySelector('.nav-links');
    const logoLink = navRow.querySelector('.nav-logo-wrapper');
    const cartIconWrap = navRow.querySelector('.cart-icon-wrapper');

    // 1. Mobile Hamburger Button (left of logo inside .nav)
    let hamburgerBtn = navRow.querySelector('.lane4-hamburger');
    if (!hamburgerBtn) {
      hamburgerBtn = document.createElement('button');
      hamburgerBtn.type = 'button';
      hamburgerBtn.className = 'lane4-hamburger';
      hamburgerBtn.setAttribute('aria-label', 'Open navigation menu');
      hamburgerBtn.setAttribute('aria-expanded', 'false');
      hamburgerBtn.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round">
          <line x1="3" y1="6.5" x2="21" y2="6.5"></line>
          <line x1="3" y1="12" x2="21" y2="12"></line>
          <line x1="3" y1="17.5" x2="21" y2="17.5"></line>
        </svg>
      `;
      if (logoLink) {
        navRow.insertBefore(hamburgerBtn, logoLink);
      } else {
        navRow.prepend(hamburgerBtn);
      }
    }

    // 2. Desktop "Brands" dropdown trigger (inserted cleanly right after Shop)
    let desktopBrandsBtn = null;
    if (navLinksWrap && !navLinksWrap.querySelector('.lane4-nav-brands-btn')) {
      desktopBrandsBtn = document.createElement('button');
      desktopBrandsBtn.type = 'button';
      desktopBrandsBtn.className = 'link-nav lane4-nav-brands-btn';
      desktopBrandsBtn.setAttribute('aria-expanded', 'false');
      desktopBrandsBtn.setAttribute('aria-haspopup', 'true');
      desktopBrandsBtn.innerHTML = `
        <span class="text-block">Brands</span>
        <svg class="lane4-nav-caret" width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="2.5 4.5 6 8 9.5 4.5"></polyline>
        </svg>
      `;
      const shopAnchor = Array.from(navLinksWrap.querySelectorAll('a.link-nav')).find(a =>
        (a.textContent || '').trim().toLowerCase() === 'shop'
      );
      if (shopAnchor && shopAnchor.nextSibling) {
        navLinksWrap.insertBefore(desktopBrandsBtn, shopAnchor.nextSibling);
      } else if (shopAnchor) {
        navLinksWrap.appendChild(desktopBrandsBtn);
      } else {
        navLinksWrap.prepend(desktopBrandsBtn);
      }
    } else if (navLinksWrap) {
      desktopBrandsBtn = navLinksWrap.querySelector('.lane4-nav-brands-btn');
    }

    // 3. Unified Global Search Button inside .cart-icon-wrapper (shown on BOTH desktop & mobile!)
    let navSearchBtn = null;
    if (cartIconWrap && !cartIconWrap.querySelector('.lane4-nav-search-btn')) {
      navSearchBtn = document.createElement('button');
      navSearchBtn.type = 'button';
      navSearchBtn.className = 'lane4-nav-search-btn';
      navSearchBtn.setAttribute('aria-label', 'Search products');
      navSearchBtn.setAttribute('aria-expanded', 'false');
      navSearchBtn.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7.5"></circle>
          <line x1="16.65" y1="16.65" x2="21" y2="21"></line>
        </svg>
        <span class="lane4-nav-search-label">Search</span>
      `;
      cartIconWrap.prepend(navSearchBtn);
    } else if (cartIconWrap) {
      navSearchBtn = cartIconWrap.querySelector('.lane4-nav-search-btn');
    }

    // 4. Desktop Brands Dropdown Panel (pinned below .nav)
    let desktopBrandsPanel = navbar.querySelector('.lane4-brands-panel');
    if (!desktopBrandsPanel) {
      desktopBrandsPanel = document.createElement('div');
      desktopBrandsPanel.className = 'lane4-brands-panel';
      desktopBrandsPanel.setAttribute('aria-hidden', 'true');
      desktopBrandsPanel.innerHTML = `
        <div class="lane4-bp-header">
          <div class="lane4-bp-title-group">
            <span class="lane4-bp-eyebrow">Shop by Brand</span>
            <span class="lane4-bp-sub">Competition swim brands curated for Indian swimmers</span>
          </div>
          <a href="${resolvePath('shop.html')}" class="lane4-bp-all-link">Explore Full Store &rarr;</a>
        </div>
        <div class="lane4-bp-grid">
          ${buildBrandTilesHtml('lane4-bp-card')}
        </div>
      `;
      navRow.insertAdjacentElement('afterend', desktopBrandsPanel);
    }

    // 5. Speedo.in-Inspired Full-Width Dark Search Overlay (Desktop + Mobile)
    let searchBackdrop = document.getElementById('lane4-search-backdrop');
    let searchOverlay = document.getElementById('lane4-search-overlay');
    if (!searchBackdrop || !searchOverlay) {
      searchBackdrop = document.createElement('div');
      searchBackdrop.id = 'lane4-search-backdrop';
      searchBackdrop.className = 'lane4-search-backdrop';
      searchBackdrop.setAttribute('aria-hidden', 'true');

      searchOverlay = document.createElement('div');
      searchOverlay.id = 'lane4-search-overlay';
      searchOverlay.className = 'lane4-search-overlay';
      searchOverlay.setAttribute('role', 'dialog');
      searchOverlay.setAttribute('aria-modal', 'true');
      searchOverlay.setAttribute('aria-label', 'Search store');
      searchOverlay.setAttribute('aria-hidden', 'true');

      searchOverlay.innerHTML = `
        <div class="lane4-so-container">
          <form class="lane4-so-form" role="search" action="${resolvePath('shop.html')}" method="get">
            <input
              type="search"
              name="search"
              class="lane4-so-input"
              placeholder="Search goggles, racing caps, SURGE, combos..."
              aria-label="Search Lane4 store"
              autocomplete="off"
            />
            <button type="submit" class="lane4-so-submit" aria-label="Submit search">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="11" cy="11" r="7.5"></circle>
                <line x1="16.65" y1="16.65" x2="21" y2="21"></line>
              </svg>
            </button>
            <button type="button" class="lane4-so-close" aria-label="Close search">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </form>

          <div class="lane4-so-body" data-so-body></div>
        </div>
      `;

      document.body.appendChild(searchBackdrop);
      document.body.appendChild(searchOverlay);
    }

    const searchForm = searchOverlay.querySelector('.lane4-so-form');
    const searchInput = searchOverlay.querySelector('.lane4-so-input');
    const searchCloseBtn = searchOverlay.querySelector('.lane4-so-close');
    const searchBody = searchOverlay.querySelector('[data-so-body]');

    // Pre-fill query if landing on shop.html?search=...
    try {
      const currentSearch = new URLSearchParams(window.location.search).get('search');
      if (currentSearch && searchInput) {
        searchInput.value = currentSearch;
      }
    } catch (_) { }

    // 6. Mobile Slide-Out Sidebar Drawer (Main Menu + Brands Grid View)
    let drawerBackdrop = document.getElementById('lane4-mobile-drawer-backdrop');
    let drawer = document.getElementById('lane4-mobile-drawer');
    if (!drawerBackdrop || !drawer) {
      drawerBackdrop = document.createElement('div');
      drawerBackdrop.id = 'lane4-mobile-drawer-backdrop';
      drawerBackdrop.className = 'lane4-drawer-backdrop';
      drawerBackdrop.setAttribute('aria-hidden', 'true');

      drawer = document.createElement('aside');
      drawer.id = 'lane4-mobile-drawer';
      drawer.className = 'lane4-mobile-drawer';
      drawer.setAttribute('role', 'dialog');
      drawer.setAttribute('aria-modal', 'true');
      drawer.setAttribute('aria-label', 'Store navigation');
      drawer.setAttribute('aria-hidden', 'true');

      const sortedAlphaBrands = [...BRANDS].sort((a, b) => a.name.localeCompare(b.name));
      const logoImgSrc = resolveLogoUrl('6424266ea05809dff501d86e/lane4-logo.png');

      drawer.innerHTML = `
        <div class="lane4-drawer-views">
          <!-- Main Menu Panel -->
          <div class="lane4-drawer-view lane4-drawer-view--main">
            <div class="lane4-drawer-head">
              <a href="${resolvePath('index.htm')}" class="lane4-drawer-brand">
                <img src="${escapeHtml(logoImgSrc)}" alt="The Lane4 Performance Store" />
              </a>
              <button type="button" class="lane4-drawer-close" aria-label="Close menu">&times;</button>
            </div>
            <div class="lane4-drawer-search-shortcut">
              <button type="button" class="lane4-drawer-search-trigger" data-drawer-open-search>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="7.5"></circle>
                  <line x1="16.65" y1="16.65" x2="21" y2="21"></line>
                </svg>
                <span>Search goggles, caps, brands...</span>
              </button>
            </div>
            <div class="lane4-drawer-body">
              <button type="button" class="lane4-drawer-item lane4-drawer-item--trigger" data-drawer-open-brands>
                <span class="lane4-drawer-item-left">
                  <span class="lane4-drawer-item-title">Brands</span>
                  <span class="lane4-drawer-pill">${String(BRANDS.length).padStart(2, '0')}</span>
                </span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
              </button>

              <a href="${resolvePath('shop.html')}" class="lane4-drawer-item">
                <span>Shop All Gear</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
              </a>

              <div class="lane4-drawer-cat-list" data-drawer-categories>
                ${FALLBACK_CATEGORIES.map(c => `
                  <a href="${buildCategoryHref(c.slug)}" class="lane4-drawer-item">
                    <span>${escapeHtml(c.name)}</span>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
                  </a>
                `).join('')}
              </div>

              <a href="${buildBrandHref('surge')}" class="lane4-drawer-item lane4-drawer-item--sale">
                <span class="lane4-drawer-item-left">
                  <span class="lane4-drawer-live-dot" aria-hidden="true"></span>
                  <span>SURGE Launch Offers</span>
                </span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
              </a>

              <div class="lane4-drawer-section-label">Explore Lane4</div>
              <a href="${resolvePath('about.html')}" class="lane4-drawer-item lane4-drawer-item--subtle">
                <span>About Us</span>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><polyline points="9 18 15 12 9 6"></polyline></svg>
              </a>
              <a href="${resolvePath('gallery.html')}" class="lane4-drawer-item lane4-drawer-item--subtle">
                <span>Photo Gallery</span>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><polyline points="9 18 15 12 9 6"></polyline></svg>
              </a>
              <a href="${resolvePath('faq.html')}" class="lane4-drawer-item lane4-drawer-item--subtle">
                <span>Questions &amp; FAQ</span>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><polyline points="9 18 15 12 9 6"></polyline></svg>
              </a>
              <a href="${resolvePath('contact-us.html')}" class="lane4-drawer-item lane4-drawer-item--subtle">
                <span>Contact Us</span>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><polyline points="9 18 15 12 9 6"></polyline></svg>
              </a>
            </div>
            <div class="lane4-drawer-foot">
              <div class="lane4-drawer-foot-actions">
                <button type="button" class="lane4-drawer-foot-btn" data-drawer-account>Account</button>
                <button type="button" class="lane4-drawer-foot-btn lane4-drawer-foot-btn--outline" data-drawer-cart>Cart (<span data-drawer-cart-count>0</span>)</button>
              </div>
              <p class="lane4-drawer-foot-note">PAN India express shipping from Nagpur</p>
            </div>
          </div>

          <!-- Brands Drill-In Panel -->
          <div class="lane4-drawer-view lane4-drawer-view--brands">
            <div class="lane4-drawer-head">
              <button type="button" class="lane4-drawer-back" data-drawer-back>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>
                <span>Back</span>
              </button>
              <span class="lane4-drawer-head-title">Brands</span>
              <button type="button" class="lane4-drawer-close" aria-label="Close menu">&times;</button>
            </div>
            <div class="lane4-drawer-body lane4-drawer-body--brands">
              <div class="lane4-drawer-brands-label">Featured Swim Brands</div>
              <div class="lane4-drawer-brands-grid">
                ${buildBrandTilesHtml('lane4-db-card')}
              </div>
              <div class="lane4-drawer-brands-label">All Brands (A&ndash;Z)</div>
              <div class="lane4-drawer-alpha-list">
                ${sortedAlphaBrands.map(b => `
                  <a href="${buildBrandHref(b.slug)}" class="lane4-drawer-item lane4-drawer-item--subtle">
                    <span class="lane4-drawer-item-left">
                      <span>${escapeHtml(b.name)}</span>
                      ${b.stocked ? '<span class="lane4-brand-badge lane4-brand-badge--inline">In Stock</span>' : ''}
                    </span>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><polyline points="9 18 15 12 9 6"></polyline></svg>
                  </a>
                `).join('')}
              </div>
            </div>
          </div>
        </div>
      `;

      document.body.appendChild(drawerBackdrop);
      document.body.appendChild(drawer);
    }

    function buildAlphaBrandsHtml() {
      return [...BRANDS].sort((a, b) => a.name.localeCompare(b.name)).map(b => `
        <a href="${buildBrandHref(b.slug)}" class="lane4-drawer-item lane4-drawer-item--subtle">
          <span class="lane4-drawer-item-left">
            <span>${escapeHtml(b.name)}</span>
            ${b.stocked ? '<span class="lane4-brand-badge lane4-brand-badge--inline">In Stock</span>' : ''}
          </span>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><polyline points="9 18 15 12 9 6"></polyline></svg>
        </a>
      `).join('');
    }

    function refreshNavBrandElements() {
      const bpGrid = desktopBrandsPanel ? desktopBrandsPanel.querySelector('.lane4-bp-grid') : null;
      if (bpGrid) bpGrid.innerHTML = buildBrandTilesHtml('lane4-bp-card');
      const dGrid = drawer ? drawer.querySelector('.lane4-drawer-brands-grid') : null;
      if (dGrid) dGrid.innerHTML = buildBrandTilesHtml('lane4-db-card');
      const dAlpha = drawer ? drawer.querySelector('.lane4-drawer-alpha-list') : null;
      if (dAlpha) dAlpha.innerHTML = buildAlphaBrandsHtml();
      const dPill = drawer ? drawer.querySelector('[data-drawer-open-brands] .lane4-drawer-pill') : null;
      if (dPill) dPill.textContent = String(BRANDS.length).padStart(2, '0');
    }

    const loadConfigPromise = (window.LANE4 && typeof window.LANE4.getPublicConfig === 'function')
      ? window.LANE4.getPublicConfig()
      : apiGet('/config/public').catch(() => null);

    Promise.resolve(loadConfigPromise).then(res => {
      const liveBrands = res && res.data && res.data.store && res.data.store.showcase && res.data.store.showcase.brands;
      if (Array.isArray(liveBrands) && liveBrands.length) {
        BRANDS = liveBrands.map(b => ({
          slug: String(b.slug || '').trim(),
          name: String(b.name || '').trim(),
          keyword: String(b.keyword || b.name || '').trim().toLowerCase(),
          stocked: Boolean(b.stocked),
          logo: String(b.logo || '6424266ea05809dff501d86e/lane4-logo.png').trim()
        })).filter(b => b.slug && b.name);
        window.LANE4.BRANDS = BRANDS;
        refreshNavBrandElements();
        if (searchOverlay && searchOverlay.classList.contains('is-open')) {
          renderSearchBody(searchInput ? searchInput.value : '');
        }
        window.dispatchEvent(new CustomEvent('lane4:brands-updated', { detail: BRANDS }));
      }
    }).catch(() => {});

    // Hydrate dynamic categories inside drawer asynchronously
    const drawerCatHost = drawer.querySelector('[data-drawer-categories]');
    if (drawerCatHost) {
      getCategories().then(cats => {
        if (!Array.isArray(cats) || !cats.length) return;
        drawerCatHost.innerHTML = cats.map(c => `
          <a href="${buildCategoryHref(c.slug)}" class="lane4-drawer-item">
            <span>${escapeHtml(c.name)}</span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
          </a>
        `).join('');
      });
    }

    function updateScrollLock() {
      const locked = drawer.classList.contains('is-open') || searchOverlay.classList.contains('is-open');
      document.body.classList.toggle('lane4-drawer-locked', locked);
    }

    function setDesktopBrandsOpen(open) {
      const next = Boolean(open);
      desktopBrandsPanel.classList.toggle('is-open', next);
      desktopBrandsPanel.setAttribute('aria-hidden', String(!next));
      if (desktopBrandsBtn) {
        desktopBrandsBtn.classList.toggle('is-open', next);
        desktopBrandsBtn.setAttribute('aria-expanded', String(next));
      }
      if (next) setSearchOverlayOpen(false);
    }

    function setDrawerOpen(open) {
      const next = Boolean(open);
      if (next) {
        setSearchOverlayOpen(false);
        syncDrawerMeta();
      }
      drawer.classList.toggle('is-open', next);
      drawerBackdrop.classList.toggle('is-open', next);
      drawer.setAttribute('aria-hidden', String(!next));
      drawerBackdrop.setAttribute('aria-hidden', String(!next));
      hamburgerBtn.setAttribute('aria-expanded', String(next));
      if (!next) {
        drawer.classList.remove('is-brands-view');
      }
      updateScrollLock();
    }

    function setSearchOverlayOpen(open) {
      const next = Boolean(open);
      if (next) {
        setDesktopBrandsOpen(false);
        if (drawer.classList.contains('is-open')) setDrawerOpen(false);
      }
      searchOverlay.classList.toggle('is-open', next);
      searchBackdrop.classList.toggle('is-open', next);
      searchOverlay.setAttribute('aria-hidden', String(!next));
      searchBackdrop.setAttribute('aria-hidden', String(!next));
      if (navSearchBtn) {
        navSearchBtn.classList.toggle('is-open', next);
        navSearchBtn.setAttribute('aria-expanded', String(next));
      }
      updateScrollLock();
      if (next) {
        getSearchProducts();
        renderSearchBody(searchInput ? searchInput.value : '');
        setTimeout(() => {
          if (searchInput) {
            searchInput.focus();
            if (searchInput.value) searchInput.select();
          }
        }, 60);
      }
    }

    function syncDrawerMeta() {
      const accountBtn = drawer.querySelector('[data-drawer-account]');
      const cartCountEl = drawer.querySelector('[data-drawer-cart-count]');
      const navQty = document.querySelector('.cart-quantity');
      if (cartCountEl && navQty) {
        cartCountEl.textContent = (navQty.textContent || '0').trim();
      }
      if (accountBtn) {
        const user = window.LANE4 && typeof window.LANE4.getUser === 'function' ? window.LANE4.getUser() : null;
        accountBtn.textContent = user
          ? `Hi, ${(user.displayName || user.email.split('@')[0])}`
          : 'Sign In / Account';
      }
    }

    async function renderSearchBody(rawQuery) {
      if (!searchBody) return;
      const q = String(rawQuery || '').trim();

      // Default Trending Searches View (matching Speedo.in clean empty search drawer)
      if (!q) {
        searchBody.innerHTML = `
          <div class="lane4-so-grid">
            <div class="lane4-so-col">
              <div class="lane4-so-heading">
                <svg class="lane4-so-trend-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <polyline points="23 6 13.5 15.5 8.5 10.5 1 18"></polyline>
                  <polyline points="17 6 23 6 23 12"></polyline>
                </svg>
                <span>Trending Searches on Lane4</span>
              </div>
              <ul class="lane4-so-trending-list">
                ${TRENDING_SEARCHES.map(item => `
                  <li>
                    <a href="${buildSearchHref(item.query)}" class="lane4-so-trending-link" data-so-query="${escapeHtml(item.query)}">
                      <span>${escapeHtml(item.label)}</span>
                      <span class="lane4-so-trending-arrow">&rarr;</span>
                    </a>
                  </li>
                `).join('')}
              </ul>
            </div>
            <div class="lane4-so-col lane4-so-col--brands">
              <div class="lane4-so-subhead">Popular Brands</div>
              <div class="lane4-so-brand-pills">
                ${BRANDS.map(b => `
                  <a href="${buildBrandHref(b.slug)}" class="lane4-so-brand-pill">
                    <span>${escapeHtml(b.name)}</span>
                    ${b.stocked ? '<span class="lane4-so-pill-tag">In Stock</span>' : ''}
                  </a>
                `).join('')}
              </div>
            </div>
          </div>
        `;
        return;
      }

      const lower = q.toLowerCase();
      const matchedBrands = BRANDS.filter(b =>
        b.name.toLowerCase().includes(lower) || b.slug.includes(lower)
      ).slice(0, 4);

      const products = await getSearchProducts();
      if (String(searchInput ? searchInput.value : '').trim().toLowerCase() !== lower) {
        return; // input changed while fetching
      }

      const matchedProducts = products.filter(p => {
        const hay = [
          p.name,
          p.shortDescription,
          p.description,
          p.brand,
          p.categoryName || p.category,
          p.categorySlug,
          p.sku
        ].filter(Boolean).join(' ').toLowerCase();
        return hay.includes(lower);
      });

      const shownProducts = matchedProducts.slice(0, 6);

      if (!matchedBrands.length && !shownProducts.length) {
        searchBody.innerHTML = `
          <div class="lane4-so-empty">
            <p class="lane4-so-empty-title">No instant matches for "${escapeHtml(q)}"</p>
            <p class="lane4-so-empty-sub">Try searching a trending keyword below or browse the full store.</p>
            <div class="lane4-so-brand-pills" style="justify-content:center;margin-top:14px;">
              ${TRENDING_SEARCHES.slice(0, 4).map(t => `
                <a href="${buildSearchHref(t.query)}" class="lane4-so-brand-pill">${escapeHtml(t.label)}</a>
              `).join('')}
            </div>
          </div>
        `;
        return;
      }

      const brandsSection = matchedBrands.length ? `
        <div class="lane4-so-results-block">
          <div class="lane4-so-subhead">Matching Brands</div>
          <div class="lane4-so-brand-pills">
            ${matchedBrands.map(b => `
              <a href="${buildBrandHref(b.slug)}" class="lane4-so-brand-pill">
                <span>${highlightMatch(b.name, q)}</span>
                ${b.stocked ? '<span class="lane4-so-pill-tag">In Stock</span>' : ''}
              </a>
            `).join('')}
          </div>
        </div>
      ` : '';

      const productsSection = shownProducts.length ? `
        <div class="lane4-so-results-block">
          <div class="lane4-so-subhead">Products (${matchedProducts.length})</div>
          <div class="lane4-so-product-list">
            ${shownProducts.map(p => {
        const rawImg = (p.images && p.images[0] && (p.images[0].secureUrl || p.images[0].url)) ||
          '6424266ea05809dff501d86e/lane4-6dbhNuWa5oI-640x640.jpg';
        const thumb = resolveLogoUrl(rawImg);
        const activePrice = (p.salePricePaise && p.salePricePaise > 0 && p.salePricePaise < (p.regularPricePaise || 0))
          ? p.salePricePaise
          : (p.regularPricePaise || p.salePricePaise || 0);
        const catText = p.categoryName || p.category || '';
        return `
                <a href="${buildProductHref(p.slug)}" class="lane4-so-product-row">
                  <img src="${escapeHtml(thumb)}" alt="${escapeHtml(p.name)}" class="lane4-so-thumb" />
                  <span class="lane4-so-meta">
                    <span class="lane4-so-prod-title">${highlightMatch(p.name, q)}</span>
                    ${catText ? `<span class="lane4-so-prod-cat">${escapeHtml(catText)}</span>` : ''}
                  </span>
                  <span class="lane4-so-prod-price">${formatInrShort(activePrice)}</span>
                </a>
              `;
      }).join('')}
          </div>
        </div>
      ` : '';

      searchBody.innerHTML = `
        ${brandsSection}
        ${productsSection}
        <a href="${buildSearchHref(q)}" class="lane4-so-view-all">
          View all results for "${escapeHtml(q)}" &rarr;
        </a>
      `;
    }

    // Bindings: Mobile Drawer
    hamburgerBtn.addEventListener('click', () => setDrawerOpen(!drawer.classList.contains('is-open')));
    drawerBackdrop.addEventListener('click', () => setDrawerOpen(false));
    drawer.querySelectorAll('.lane4-drawer-close').forEach(btn => {
      btn.addEventListener('click', () => setDrawerOpen(false));
    });
    const openBrandsTrigger = drawer.querySelector('[data-drawer-open-brands]');
    if (openBrandsTrigger) {
      openBrandsTrigger.addEventListener('click', () => drawer.classList.add('is-brands-view'));
    }
    const backTrigger = drawer.querySelector('[data-drawer-back]');
    if (backTrigger) {
      backTrigger.addEventListener('click', () => drawer.classList.remove('is-brands-view'));
    }
    const drawerSearchBtn = drawer.querySelector('[data-drawer-open-search]');
    if (drawerSearchBtn) {
      drawerSearchBtn.addEventListener('click', () => setSearchOverlayOpen(true));
    }

    const drawerAccountBtn = drawer.querySelector('[data-drawer-account]');
    if (drawerAccountBtn) {
      drawerAccountBtn.addEventListener('click', () => {
        setDrawerOpen(false);
        const target = document.querySelector('.lane4-account-trigger, .cart-inner a, .info-bar-button');
        if (target) target.click();
      });
    }
    const drawerCartBtn = drawer.querySelector('[data-drawer-cart]');
    if (drawerCartBtn) {
      drawerCartBtn.addEventListener('click', () => {
        setDrawerOpen(false);
        const cartOpen = document.querySelector('[data-node-type="commerce-cart-open-link"], .cart-button');
        if (cartOpen) cartOpen.click();
      });
    }

    // Bindings: Desktop Brands
    if (desktopBrandsBtn) {
      desktopBrandsBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        setDesktopBrandsOpen(!desktopBrandsPanel.classList.contains('is-open'));
      });
    }

    // Bindings: Global Search Overlay
    if (navSearchBtn) {
      navSearchBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        setSearchOverlayOpen(!searchOverlay.classList.contains('is-open'));
      });
    }
    searchBackdrop.addEventListener('click', () => setSearchOverlayOpen(false));
    if (searchCloseBtn) {
      searchCloseBtn.addEventListener('click', () => setSearchOverlayOpen(false));
    }

    let searchDebounce = null;
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        const val = searchInput.value;
        clearTimeout(searchDebounce);
        searchDebounce = setTimeout(() => renderSearchBody(val), 110);
      });
    }

    if (searchForm) {
      searchForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const q = searchInput ? searchInput.value.trim() : '';
        window.location.href = q ? buildSearchHref(q) : resolvePath('shop.html');
      });
    }

    // Global Outside Click & Keyboard Shortcuts
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.lane4-brands-panel') && !e.target.closest('.lane4-nav-brands-btn')) {
        setDesktopBrandsOpen(false);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        setDesktopBrandsOpen(false);
        setSearchOverlayOpen(false);
        setDrawerOpen(false);
      } else if (
        e.key === '/' &&
        !e.metaKey && !e.ctrlKey && !e.altKey &&
        !/INPUT|TEXTAREA|SELECT/.test((document.activeElement && document.activeElement.tagName) || '')
      ) {
        e.preventDefault();
        setSearchOverlayOpen(true);
      }
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth >= 992 && drawer.classList.contains('is-open')) {
        setDrawerOpen(false);
      }
    });

    window.addEventListener('lane4:auth-changed', syncDrawerMeta);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initStorefrontNav);
  } else {
    initStorefrontNav();
  }
})();
