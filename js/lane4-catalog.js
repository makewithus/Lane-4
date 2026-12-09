/**
 * LANE4 Storefront Dynamic Catalog Hydration
 * Real-time synchronization of products & categories from the database.
 */

(function () {
  let STOREFRONT_BRANDS = Array.isArray(window.LANE4 && window.LANE4.BRANDS) && window.LANE4.BRANDS.length
    ? window.LANE4.BRANDS
    : [
        { slug: 'arena', name: 'Arena', keyword: 'arena', logo: '6424266ea05809dff501d86e/brands/arena.png' },
        { slug: 'speedo', name: 'Speedo', keyword: 'speedo', logo: '6424266ea05809dff501d86e/brands/speedo.png' },
        { slug: 'tyr', name: 'TYR', keyword: 'tyr', logo: '6424266ea05809dff501d86e/brands/tyr.png' },
        { slug: 'mad-wave', name: 'Mad Wave', keyword: 'mad wave', logo: '6424266ea05809dff501d86e/brands/mad-wave.png' },
        { slug: 'finis', name: 'FINIS', keyword: 'finis', logo: '6424266ea05809dff501d86e/brands/finis.png' },
        { slug: 'surge', name: 'SURGE', keyword: 'surge', logo: '6424266ea05809dff501d86e/brands/surge.png' }
      ];

  window.LANE4 = window.LANE4 || {};
  if (!Array.isArray(window.LANE4.BRANDS) || !window.LANE4.BRANDS.length) {
    window.LANE4.BRANDS = STOREFRONT_BRANDS;
  }

  function refreshActiveBrandsList() {
    if (Array.isArray(window.LANE4 && window.LANE4.BRANDS) && window.LANE4.BRANDS.length) {
      STOREFRONT_BRANDS = window.LANE4.BRANDS;
    }
  }

  const STATIC_CATEGORY_SLUGS = new Set([
    'accessories',
    'fins-and-flippers',
    'goggles',
    'hand-bands',
    'racing-caps',
    'swimwear',
    'training-gear'
  ]);

  const CATEGORY_SLUG_ALIASES = {
    'goggles': ['goggles', 'swimming-goggles'],
    'swimming-goggles': ['swimming-goggles', 'goggles'],
    'racing-caps': ['racing-caps', 'racing-cap'],
    'racing-cap': ['racing-cap', 'racing-caps'],
    'combos': ['combos', 'combo-offers'],
    'combo-offers': ['combo-offers', 'combos'],
    'swimwear': ['swimwear', 'racing-suits', 'racing-suit', 'swim-suits', 'costumes'],
    'racing-suits': ['racing-suits', 'racing-suit', 'swimwear', 'swim-suits', 'costumes'],
    'racing-suit': ['racing-suit', 'racing-suits', 'swimwear', 'swim-suits', 'costumes']
  };

  function normalizeSlugStr(val) {
    return String(val || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  }

  function categorySlugMatches(candidateSlug, targetSlug) {
    const cleanP = normalizeSlugStr(candidateSlug);
    const cleanT = normalizeSlugStr(targetSlug);
    if (!cleanP || !cleanT) return false;
    if (cleanP === cleanT || cleanP + 's' === cleanT || cleanT + 's' === cleanP || cleanP.replace(/s$/, '') === cleanT.replace(/s$/, '')) {
      return true;
    }
    const aliases = CATEGORY_SLUG_ALIASES[cleanT] || [];
    return aliases.includes(cleanP);
  }

  function subcategorySlugMatches(candidateSubSlug, targetSubSlug) {
    const cleanS = normalizeSlugStr(candidateSubSlug);
    const cleanT = normalizeSlugStr(targetSubSlug);
    if (!cleanS || !cleanT) return false;
    if (cleanS === cleanT || cleanS + 's' === cleanT || cleanT + 's' === cleanS || cleanS.replace(/s$/, '') === cleanT.replace(/s$/, '')) {
      return true;
    }
    const stemS = cleanS.replace(/-(goggles|goggle|caps|cap)$/i, '').replace(/s$/, '');
    const stemT = cleanT.replace(/-(goggles|goggle|caps|cap)$/i, '').replace(/s$/, '');
    return Boolean(stemS && stemT && stemS === stemT);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function humanizeSlug(slug) {
    return String(slug || '')
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, c => c.toUpperCase())
      .trim();
  }

  function getCategoryPrefix() {
    if (window.location.protocol !== 'file:') return '/category/';
    const pathname = window.location.pathname || '/';
    if (/\/category\//i.test(pathname)) return '';
    if (/\/(product|blog|authors|utility-pages|category-blog)\//i.test(pathname)) return '../category/';
    return 'category/';
  }

  function buildCategoryHref(slug, catPrefix) {
    if (!slug) return `${catPrefix}detail.html`;
    if (STATIC_CATEGORY_SLUGS.has(slug)) {
      return `${catPrefix}${slug}.html`;
    }
    return `${catPrefix}detail.html?slug=${encodeURIComponent(slug)}`;
  }

  function resolveProductImageUrl(p, isInSubfolder) {
    const rawImg = (p.images && p.images[0] && (p.images[0].secureUrl || p.images[0].url)) ||
      '6424266ea05809dff501d86e/lane4-6dbhNuWa5oI-640x640.jpg';
    let imgUrl = rawImg;
    if (window.LANE4 && window.LANE4.resolveAssetUrl) {
      imgUrl = window.LANE4.resolveAssetUrl(rawImg);
    }
    if (isInSubfolder && !imgUrl.startsWith('http') && !imgUrl.startsWith('/') && !imgUrl.startsWith('../')) {
      imgUrl = '../' + imgUrl;
    }
    return imgUrl;
  }

  function formatProductPriceHtml(p) {
    const regularPrice = p.regularPricePaise || 0;
    const hasSale = p.salePricePaise && p.salePricePaise > 0 && p.salePricePaise < regularPrice;
    if (hasSale) {
      const saleFormatted = window.LANE4 ? `${window.LANE4.formatINR(p.salePricePaise)} INR` : `₹ ${(p.salePricePaise / 100).toFixed(2)} INR`;
      const regFormatted = window.LANE4 ? `${window.LANE4.formatINR(regularPrice)} INR` : `₹ ${(regularPrice / 100).toFixed(2)} INR`;
      return `${saleFormatted} <span style="font-size:12px;text-decoration:line-through;color:#94a3b8;font-weight:normal;margin-left:6px;">${regFormatted}</span>`;
    }
    const primaryVal = regularPrice > 0 ? regularPrice : (p.salePricePaise || 0);
    return window.LANE4 ? `${window.LANE4.formatINR(primaryVal)} INR` : `₹ ${(primaryVal / 100).toFixed(2)} INR`;
  }

  function buildProductHref(slug, isInSubfolder) {
    if (window.location.protocol !== 'file:') return `/product/${slug}.html`;
    return isInSubfolder ? `../product/${slug}.html` : `product/${slug}.html`;
  }

  function createShopProductItem(p, isInSubfolder, itemClass = 'w-dyn-item') {
    const imgUrl = resolveProductImageUrl(p, isInSubfolder);
    const priceHtml = formatProductPriceHtml(p);
    const linkHref = buildProductHref(p.slug, isInSubfolder);

    const itemEl = document.createElement('div');
    itemEl.setAttribute('role', 'listitem');
    itemEl.className = itemClass;
    itemEl.setAttribute('data-category', p.categorySlug || p.category || '');
    itemEl.innerHTML = `
      <div style="opacity: 1;" class="shop-product">
        <a href="${linkHref}" class="sp-image-wrapper w-inline-block">
          <img alt="${escapeHtml(p.name)}" src="${escapeHtml(imgUrl)}" class="image" style="width:100%;height:100%;object-fit:cover;" />
        </a>
        <div class="sp-content">
          <p class="paragraph-14px">${escapeHtml(p.name)}</p>
          <p class="paragraph-13px grey">${escapeHtml(p.shortDescription || 'Pool-tested performance gear')}</p>
          <p class="paragraph-16px">${priceHtml}</p>
        </div>
      </div>
    `;
    return itemEl;
  }

  function revealCategoryPageSections() {
    document.querySelectorAll('.hs-content, .collection-list-categories, .category-row .cr-grid, .collection-list-wrapper-category, .categories-cta, .sp-grid').forEach(el => {
      el.style.opacity = '1';
    });
  }

  function buildSubcategoryHref(parentSlug, subSlug, catPrefix) {
    if (window.location.protocol !== 'file:') {
      return `/category/${encodeURIComponent(parentSlug)}/${encodeURIComponent(subSlug)}`;
    }
    return `${catPrefix}detail.html?slug=${encodeURIComponent(parentSlug)}&sub=${encodeURIComponent(subSlug)}`;
  }

  function renderSubcategoryBar(parentCat, activeSubSlug, parentProducts = []) {
    const categoriesBar = document.querySelector('.categories');
    if (!categoriesBar || !parentCat) {
      return;
    }

    const mergedMap = new Map();
    if (Array.isArray(parentCat.subcategories)) {
      parentCat.subcategories.forEach(sub => {
        if (!sub || (!sub.slug && !sub.name)) return;
        const slug = normalizeSlugStr(sub.slug || sub.name);
        if (!slug) return;
        mergedMap.set(slug, { name: sub.name || humanizeSlug(slug), slug });
      });
    }
    if (Array.isArray(parentProducts)) {
      parentProducts.forEach(p => {
        const rawSubName = p && (p.subcategory || p.subcategorySlug);
        const slug = normalizeSlugStr((p && p.subcategorySlug) || rawSubName);
        if (!slug) return;
        // Avoid duplicating stem-equivalent subcategory entries (e.g. mirrored-racing vs mirrored-racing-goggles)
        const alreadyCovered = Array.from(mergedMap.keys()).some(existing => subcategorySlugMatches(slug, existing));
        if (!alreadyCovered) {
          mergedMap.set(slug, { name: (p.subcategory && String(p.subcategory).trim()) || humanizeSlug(slug), slug });
        }
      });
    }

    const subcategories = Array.from(mergedMap.values());
    if (!subcategories.length) return;

    const existing = document.getElementById('lane4-subcategory-bar');
    if (existing) {
      if (typeof existing._lane4Cleanup === 'function') existing._lane4Cleanup();
      existing.remove();
    }

    const catPrefix = getCategoryPrefix();
    const normalizedSub = normalizeSlugStr(activeSubSlug || '');
    const isAllActive = !normalizedSub;
    const hasProductCounts = Array.isArray(parentProducts) && parentProducts.length > 0;

    const bar = document.createElement('nav');
    bar.id = 'lane4-subcategory-bar';
    bar.className = 'lane4-subcat-bar';
    bar.setAttribute('aria-label', 'Filter by subcategory');

    const labelWrap = document.createElement('div');
    labelWrap.className = 'lane4-subcat-label-wrap';

    const label = document.createElement('span');
    label.className = 'lane4-subcat-label';
    label.textContent = 'Filter by Type';
    labelWrap.appendChild(label);

    const divider = document.createElement('span');
    divider.className = 'lane4-subcat-divider';
    divider.setAttribute('aria-hidden', 'true');
    labelWrap.appendChild(divider);

    bar.appendChild(labelWrap);

    const sliderWrap = document.createElement('div');
    sliderWrap.className = 'lane4-subcat-slider-wrap';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'lane4-subcat-nav prev';
    prevBtn.setAttribute('aria-label', 'Scroll subcategories left');
    prevBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>';

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'lane4-subcat-nav next';
    nextBtn.setAttribute('aria-label', 'Scroll subcategories right');
    nextBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>';

    const list = document.createElement('div');
    list.className = 'lane4-subcat-list';
    list.setAttribute('role', 'list');

    function makeSubLink(text, href, isCurrent, count) {
      const a = document.createElement('a');
      a.href = href;
      a.className = `lane4-subcat-pill${isCurrent ? ' is-active' : ''}`;
      if (isCurrent) a.setAttribute('aria-current', 'page');

      const textSpan = document.createElement('span');
      textSpan.textContent = text;
      a.appendChild(textSpan);

      if (hasProductCounts && typeof count === 'number') {
        const countSpan = document.createElement('span');
        countSpan.className = 'lane4-subcat-count';
        countSpan.textContent = String(count);
        a.appendChild(countSpan);
      }
      return a;
    }

    list.appendChild(
      makeSubLink(
        `All ${parentCat.name || humanizeSlug(parentCat.slug)}`,
        buildCategoryHref(parentCat.slug, catPrefix),
        isAllActive,
        hasProductCounts ? parentProducts.length : null
      )
    );

    subcategories.forEach(sub => {
      const isCurrent = Boolean(normalizedSub) && subcategorySlugMatches(sub.slug, normalizedSub);
      const subCount = hasProductCounts
        ? parentProducts.filter(p => subcategorySlugMatches((p && (p.subcategorySlug || p.subcategory)) || '', sub.slug)).length
        : null;
      list.appendChild(
        makeSubLink(
          sub.name || humanizeSlug(sub.slug),
          buildSubcategoryHref(parentCat.slug, sub.slug, catPrefix),
          isCurrent,
          subCount
        )
      );
    });

    sliderWrap.appendChild(prevBtn);
    sliderWrap.appendChild(list);
    sliderWrap.appendChild(nextBtn);
    bar.appendChild(sliderWrap);
    categoriesBar.insertAdjacentElement('afterend', bar);

    function updateSliderControls() {
      const maxScroll = Math.max(0, list.scrollWidth - list.clientWidth);
      const canPrev = maxScroll > 2 && list.scrollLeft > 4;
      const canNext = maxScroll > 2 && list.scrollLeft < maxScroll - 4;
      prevBtn.classList.toggle('is-visible', canPrev);
      nextBtn.classList.toggle('is-visible', canNext);
      sliderWrap.classList.toggle('has-fade-left', canPrev);
      sliderWrap.classList.toggle('has-fade-right', canNext);
    }

    prevBtn.onclick = () => {
      const step = Math.max(180, Math.round(list.clientWidth * 0.65));
      list.scrollBy({ left: -step, behavior: 'smooth' });
    };

    nextBtn.onclick = () => {
      const step = Math.max(180, Math.round(list.clientWidth * 0.65));
      list.scrollBy({ left: step, behavior: 'smooth' });
    };

    list.addEventListener('scroll', updateSliderControls, { passive: true });
    window.addEventListener('resize', updateSliderControls);

    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateSliderControls);
      ro.observe(list);
    }

    bar._lane4Cleanup = () => {
      window.removeEventListener('resize', updateSliderControls);
      if (ro) ro.disconnect();
    };

    requestAnimationFrame(() => {
      const activePill = list.querySelector('.lane4-subcat-pill.is-active');
      if (activePill && list.scrollWidth > list.clientWidth + 2) {
        const targetLeft = activePill.offsetLeft - (list.clientWidth - activePill.offsetWidth) / 2;
        list.scrollTo({ left: Math.max(0, targetLeft), behavior: 'auto' });
      }
      updateSliderControls();
    });
  }

  function applyCategoryMeta(slug, cat, subCat) {
    const baseName = (cat && cat.name) || humanizeSlug(slug);
    const subName = subCat && (subCat.name || humanizeSlug(subCat.slug));
    const displayName = subName ? `${baseName} / ${subName}` : baseName;
    const fallbackCollectionDesc = /swim/i.test(baseName)
      ? `Explore our ${baseName} collection engineered for training and race day.`
      : `Explore our ${baseName} swimming collection engineered for training and race day.`;
    const displayDesc = subName
      ? `Browse ${subName} under ${baseName}.`
      : ((cat && cat.description && cat.description.trim()) || fallbackCollectionDesc);

    const sectionHeading = document.querySelector('.category-row .title-h2, .category-row h2, .category-title');
    if (sectionHeading && displayName) sectionHeading.textContent = subName || baseName;

    const sectionDesc = document.querySelector('.category-row .cr-paragraph .paragraph-16px, .category-description');
    if (sectionDesc && displayDesc) sectionDesc.textContent = displayDesc;

    const breadcrumbActive = document.querySelector('.breadcrumbs a.w--current, .breadcrumbs a:last-child');
    if (breadcrumbActive && displayName) {
      const inner = breadcrumbActive.querySelector('div, p') || breadcrumbActive;
      inner.textContent = displayName;
      breadcrumbActive.setAttribute('href', window.location.pathname + window.location.search);
    }

    if (displayName) {
      document.title = `${displayName} | Swimming Gear | The Lane4 Performance Store`;
    }
    revealCategoryPageSections();
  }

  function renderCategoryEmptyState(productGrid, isInSubfolder) {
    const shopHref = window.location.protocol !== 'file:' ? '/shop.html' : (isInSubfolder ? '../shop.html' : 'shop.html');
    const emptyEl = document.createElement('div');
    emptyEl.style.cssText = 'text-align:center;padding:48px 20px;grid-column:1/-1;color:#525252;font-size:14px;width:100%;border:1px solid #e5e5e5;background:#fafafa;border-radius:0px;';
    emptyEl.innerHTML = `
      <p style="font-weight:500;font-size:16px;color:#111111;margin-bottom:8px;letter-spacing:0.2px;">No products under this category</p>
      <p style="margin:0;color:#64748b;">New gear is on the way. Explore our complete collection in the <a href="${shopHref}" style="color:#111111;text-decoration:underline;font-weight:500;">Shop</a>.</p>
    `;
    productGrid.appendChild(emptyEl);
  }

  function renderShopFilterBanner(brandInfo, rawBrand, rawSearch, rawCat, count, isInSubfolder) {
    const heroShop = document.querySelector('.hero-shop');
    if (!heroShop) return;
    const shopHref = window.location.protocol !== 'file:' ? '/shop.html' : (isInSubfolder ? '../shop.html' : 'shop.html');

    const titleEl = heroShop.querySelector('.display-big, h1');
    const descEl = heroShop.querySelector('.hs-text-wrapper .paragraph-16px, .hs-inner .paragraph-16px');
    const breadcrumbCurrent = heroShop.querySelector('.breadcrumbs a.w--current div, .breadcrumbs a:last-child div');
    const brandName = brandInfo ? brandInfo.name : humanizeSlug(rawBrand);
    const catName = rawCat ? humanizeSlug(rawCat) : '';

    if (brandInfo || rawBrand) {
      if (titleEl) titleEl.textContent = brandName;
      if (descEl) {
        descEl.textContent = count > 0
          ? `Explore ${count} ${brandName} performance product${count === 1 ? '' : 's'} with PAN India delivery.`
          : `Curated ${brandName} swimming gear at The Lane4 Performance Store.`;
      }
      if (breadcrumbCurrent) breadcrumbCurrent.textContent = `Brands / ${brandName}`;
      document.title = `${brandName} | Brands | The Lane4 Performance Store`;
    } else if (rawSearch) {
      if (titleEl) titleEl.textContent = 'Search Results';
      if (descEl) {
        descEl.textContent = count > 0
          ? `Found ${count} product${count === 1 ? '' : 's'} matching "${rawSearch}".`
          : `No products found matching "${rawSearch}".`;
      }
      if (breadcrumbCurrent) breadcrumbCurrent.textContent = `Search: ${rawSearch}`;
      document.title = `Search: ${rawSearch} | The Lane4 Performance Store`;
    } else if (catName) {
      if (titleEl) titleEl.textContent = catName;
      if (descEl) {
        descEl.textContent = count > 0
          ? `Explore ${count} ${catName} product${count === 1 ? '' : 's'} with PAN India delivery.`
          : `Browse ${catName} swimming gear at The Lane4 Performance Store.`;
      }
      if (breadcrumbCurrent) breadcrumbCurrent.textContent = `Categories / ${catName}`;
      document.title = `${catName} | The Lane4 Performance Store`;
    }

    heroShop.querySelectorAll('.hs-content, .filtering, .title-h1, .display-big').forEach(el => {
      el.style.opacity = '1';
      el.style.transform = 'none';
    });

    const existingBar = document.getElementById('lane4-active-filter-bar');
    if (existingBar) existingBar.remove();

    const bar = document.createElement('div');
    bar.id = 'lane4-active-filter-bar';
    bar.className = 'lane4-shop-filter-bar';
    const labelText = (brandInfo || rawBrand)
      ? `Brand: ${brandName}`
      : (rawSearch ? `Search: "${rawSearch}"` : `Category: ${catName}`);
    bar.innerHTML = `
      <div class="lane4-sfb-left">
        <span class="lane4-sfb-pill">${escapeHtml(labelText)}</span>
        <span class="lane4-sfb-count">${count} product${count === 1 ? '' : 's'}</span>
      </div>
      <a href="${shopHref}" class="lane4-sfb-clear">Clear filter &times;</a>
    `;
    const filterHost = heroShop.querySelector('.filtering') || heroShop;
    filterHost.insertAdjacentElement('afterend', bar);
  }

  function renderShopFilteredEmptyState(productGrid, brandInfo, rawBrand, rawSearch, rawCat, isInSubfolder) {
    const shopHref = window.location.protocol !== 'file:' ? '/shop.html' : (isInSubfolder ? '../shop.html' : 'shop.html');
    const surgeHref = `${shopHref}?brand=surge`;
    const emptyEl = document.createElement('div');
    emptyEl.className = 'lane4-filtered-empty';

    if (brandInfo || rawBrand) {
      const brandName = brandInfo ? brandInfo.name : humanizeSlug(rawBrand);
      const logoSrc = brandInfo && window.LANE4 && window.LANE4.resolveAssetUrl
        ? window.LANE4.resolveAssetUrl(brandInfo.logo)
        : (brandInfo ? brandInfo.logo : '');
      emptyEl.innerHTML = `
        ${logoSrc ? `<div class="lane4-fe-logo-wrap"><img src="${escapeHtml(logoSrc)}" alt="${escapeHtml(brandName)}" /></div>` : ''}
        <p class="lane4-fe-title">${escapeHtml(brandName)} collection coming soon</p>
        <p class="lane4-fe-desc">We're onboarding ${escapeHtml(brandName)} gear for PAN India delivery. Browse our full in-stock catalog or explore SURGE launch offers below.</p>
        <div class="lane4-fe-actions">
          <a href="${shopHref}" class="lane4-fe-btn lane4-fe-btn--primary">View All Products</a>
          <a href="${surgeHref}" class="lane4-fe-btn lane4-fe-btn--secondary">Shop SURGE Gear</a>
        </div>
      `;
    } else if (rawSearch) {
      emptyEl.innerHTML = `
        <p class="lane4-fe-title">No products matching "${escapeHtml(rawSearch)}"</p>
        <p class="lane4-fe-desc">Try searching for goggles, racing caps, or combos — or browse our complete store collection.</p>
        <div class="lane4-fe-actions">
          <a href="${shopHref}" class="lane4-fe-btn lane4-fe-btn--primary">Clear Search &amp; View All</a>
        </div>
      `;
    } else {
      const catName = humanizeSlug(rawCat || 'category');
      emptyEl.innerHTML = `
        <p class="lane4-fe-title">No products under ${escapeHtml(catName)} yet</p>
        <p class="lane4-fe-desc">New ${escapeHtml(catName)} gear is on the way. Explore our full store collection below.</p>
        <div class="lane4-fe-actions">
          <a href="${shopHref}" class="lane4-fe-btn lane4-fe-btn--primary">View All Products</a>
        </div>
      `;
    }
    productGrid.appendChild(emptyEl);
  }

  function decodeSlugSegment(val) {
    if (!val) return null;
    try {
      return decodeURIComponent(String(val)).replace(/\.html?$/i, '').trim();
    } catch (_) {
      return String(val).replace(/\.html?$/i, '').trim();
    }
  }

  async function hydrateCatalog() {
    const isInSubfolder = /\/(product|category|blog|authors|utility-pages|category-blog)\//i.test(window.location.pathname);
    const subCatMatch = window.location.pathname.match(/\/category\/([^/?#]+)\/([^/?#]+)(?:\.html?)?$/i);
    const catMatch = window.location.pathname.match(/\/category\/([^/?#]+)(?:\.html?)?$/i);
    const isCategoryPage = /\/category\//i.test(window.location.pathname);
    const isShopPage = !isCategoryPage && /\/shop(?:\.html?)?$/i.test(window.location.pathname);
    const searchParams = new URLSearchParams(window.location.search);
    const queryCatSlug = isCategoryPage ? searchParams.get('slug') : (searchParams.get('category') || null);
    const querySubSlug = isCategoryPage ? searchParams.get('sub') : null;
    const rawBrand = !isCategoryPage && searchParams.get('brand') ? searchParams.get('brand').trim() : '';
    const rawSearch = !isCategoryPage && searchParams.get('search') ? searchParams.get('search').trim() : '';
    const docSlug = document.documentElement.getAttribute('data-wf-item-slug');

    const rawCatSeg = catMatch ? decodeSlugSegment(catMatch[1]) : null;
    const rawSingleCat = (rawCatSeg && rawCatSeg !== 'detail' && rawCatSeg !== 'index') ? rawCatSeg : null;
    const parentCatSlug = subCatMatch ? decodeSlugSegment(subCatMatch[1]) : (rawSingleCat || queryCatSlug || (isCategoryPage && docSlug !== 'detail' ? docSlug : null));
    const subCatSlug = subCatMatch ? decodeSlugSegment(subCatMatch[2]) : (querySubSlug || null);
    const currentCatSlug = subCatSlug || parentCatSlug;
    let categoryNotFound = false;
    let resolvedParentCat = null;
    let cachedProductsList = [];

    if (parentCatSlug || currentCatSlug) {
      applyCategoryMeta(parentCatSlug || currentCatSlug, null, subCatSlug ? { slug: subCatSlug } : null);
      try {
        window.lane4ApiRequest(`/categories/${encodeURIComponent(parentCatSlug || currentCatSlug)}`).then(catRes => {
          if (catRes && catRes.data) {
            resolvedParentCat = catRes.data;
            const matchedSub = subCatSlug && Array.isArray(catRes.data.subcategories)
              ? catRes.data.subcategories.find(s => subcategorySlugMatches(s.slug, subCatSlug)) || { slug: subCatSlug }
              : (subCatSlug ? { slug: subCatSlug } : null);
            applyCategoryMeta(parentCatSlug || currentCatSlug, catRes.data, matchedSub);
            if (isCategoryPage) {
              const parentProds = cachedProductsList.filter(p => categorySlugMatches(p.categorySlug || p.category, catRes.data.slug || parentCatSlug));
              renderSubcategoryBar(catRes.data, subCatSlug, parentProds);
            }
          }
        }).catch((err) => {
          const isGenericDetail = isCategoryPage && (
            /\/category\/detail/i.test(window.location.pathname) ||
            docSlug === 'detail' ||
            !STATIC_CATEGORY_SLUGS.has(String(parentCatSlug || '').toLowerCase())
          );
          if (isGenericDetail && err && /not found|404/i.test(String(err.message || ''))) {
            categoryNotFound = true;
            document.title = '404 — Category Not Found | The Lane4 Performance Store';
            const metaRobots = document.createElement('meta');
            metaRobots.name = 'robots';
            metaRobots.content = 'noindex';
            document.head.appendChild(metaRobots);
            const hero = document.querySelector('.hero-shop') || document.querySelector('.section');
            if (hero) {
              hero.innerHTML = `
                <div style="max-width:540px;margin:48px auto;padding:44px 28px;border:1px solid #dcdcdc;background:#fafafa;text-align:center;font-family:'Generalsans','General Sans',sans-serif;">
                  <div style="font-size:11px;font-weight:500;letter-spacing:1.2px;text-transform:uppercase;color:#64748b;margin-bottom:10px;">Error 404</div>
                  <h1 class="title-h1" style="margin:0 0 12px;font-size:32px;line-height:1.15;font-weight:500;color:#111111;">Category Not Found</h1>
                  <p style="font-size:14.5px;line-height:1.6;color:#555555;margin:0 0 24px;">This category is unavailable or has been removed from our catalog.</p>
                  <a href="/shop.html" style="display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:12px 24px;background:#000000;color:#ffffff;text-decoration:none;font-size:12px;font-weight:500;letter-spacing:0.8px;text-transform:uppercase;">Browse Shop</a>
                </div>
              `;
            }
            const catRowSec = document.querySelector('.category-row')?.closest('.section');
            if (catRowSec) catRowSec.style.display = 'none';
            const discSec = document.getElementById('lane4-discover-other-section');
            if (discSec) discSec.remove();
            const ctaSec = document.querySelector('.categories-cta')?.closest('.section');
            if (ctaSec) ctaSec.style.display = 'none';
          }
        });
      } catch (_) { }
    }

    try {
      const res = await window.lane4ApiRequest('/products?limit=200');
      if (categoryNotFound) return;
      if (!res || res.success === false) return;
      const products = (res.data && Array.isArray(res.data.products) ? res.data.products : null) ||
        (Array.isArray(res.data) ? res.data : null);
      if (!Array.isArray(products)) return;
      cachedProductsList = products;

      const productMap = new Map();
      products.forEach(p => {
        if (p.slug) productMap.set(p.slug.toLowerCase(), p);
        if (p.name) productMap.set(p.name.toLowerCase().trim(), p);
      });

      function matchesCat(p) {
        if (!currentCatSlug) return true;
        const pCat = p.categorySlug || p.category;
        const pSub = p.subcategorySlug || p.subcategory;

        if (subCatSlug) {
          if (!pSub || !subcategorySlugMatches(pSub, subCatSlug)) return false;
          if (parentCatSlug && pCat) {
            return categorySlugMatches(pCat, parentCatSlug);
          }
          return true;
        }

        return categorySlugMatches(pCat, currentCatSlug) || (Boolean(pSub) && subcategorySlugMatches(pSub, currentCatSlug));
      }

      if (isCategoryPage && parentCatSlug) {
        const effectiveParentCat = resolvedParentCat || { slug: parentCatSlug, name: humanizeSlug(parentCatSlug), subcategories: [] };
        const parentProds = products.filter(p =>
          p.isPublished !== false && !p.isDeleted &&
          categorySlugMatches(p.categorySlug || p.category, effectiveParentCat.slug || parentCatSlug)
        );
        renderSubcategoryBar(effectiveParentCat, subCatSlug, parentProds);
      }

      const normalizedBrandParam = rawBrand ? normalizeSlugStr(rawBrand) : '';
      refreshActiveBrandsList();
      if (normalizedBrandParam && !STOREFRONT_BRANDS.some(b => b.slug === normalizedBrandParam)) {
        try {
          const cfgRes = (typeof window.LANE4.getPublicConfig === 'function')
            ? await window.LANE4.getPublicConfig()
            : await window.lane4ApiRequest('/config/public');
          const cfgBrands = cfgRes && cfgRes.data && cfgRes.data.store && cfgRes.data.store.showcase && cfgRes.data.store.showcase.brands;
          if (Array.isArray(cfgBrands) && cfgBrands.length) {
            STOREFRONT_BRANDS = cfgBrands;
            window.LANE4.BRANDS = cfgBrands;
          }
        } catch (_) { }
      }
      const activeBrandInfo = normalizedBrandParam
        ? STOREFRONT_BRANDS.find(b => b.slug === normalizedBrandParam) || null
        : null;
      const lowerSearchTerm = rawSearch ? rawSearch.toLowerCase() : '';

      function matchesShopFilters(p) {
        if (currentCatSlug && !matchesCat(p)) {
          return false;
        }
        if (normalizedBrandParam) {
          const cleanPBrand = normalizeSlugStr(p.brand);
          const rawPBrandLower = String(p.brand || '').toLowerCase().trim();
          const brandKw = activeBrandInfo ? String(activeBrandInfo.keyword || activeBrandInfo.name || '').toLowerCase() : rawBrand.toLowerCase();
          const brandFieldHit = Boolean(cleanPBrand && (cleanPBrand === normalizedBrandParam || (brandKw && rawPBrandLower.includes(brandKw))));
          const nameHit = p.name && brandKw && p.name.toLowerCase().includes(brandKw);
          const slugHit = p.slug && normalizeSlugStr(p.slug).includes(normalizedBrandParam);
          if (!(brandFieldHit || nameHit || slugHit)) {
            return false;
          }
        }
        if (lowerSearchTerm) {
          const hay = [
            p.name,
            p.shortDescription,
            p.description,
            p.brand,
            p.categoryName || p.category,
            p.categorySlug,
            p.sku
          ].filter(Boolean).join(' ').toLowerCase();
          if (!hay.includes(lowerSearchTerm)) return false;
        }
        return true;
      }

      if (isShopPage && (normalizedBrandParam || lowerSearchTerm || currentCatSlug)) {
        const filteredShopProducts = products.filter(p => p.isPublished !== false && !p.isDeleted && matchesShopFilters(p));
        renderShopFilterBanner(activeBrandInfo, rawBrand, rawSearch, currentCatSlug, filteredShopProducts.length, isInSubfolder);
      }

      // Remove legacy "Discover other products" section if present in cached DOM
      const staleDiscoverSec = document.getElementById('lane4-discover-other-section');
      if (staleDiscoverSec) staleDiscoverSec.remove();

      // Find all product grids across storefront (Shop grid and Category grid)
      const allGrids = document.querySelectorAll(
        '.collection-list-category.w-dyn-items, .collection-list.w-dyn-items, .collection-list-wrapper-category .w-dyn-items'
      );
      if (!allGrids.length) return;

      allGrids.forEach(productGrid => {
        const isCategoryGrid = Boolean(currentCatSlug) && (
          productGrid.classList.contains('collection-list-category') ||
          Boolean(productGrid.closest('.collection-list-wrapper-category'))
        );

        // 1. Live update any existing cards in the grid (Shop or Category catalog cards)
        const matchedProductSlugsInGrid = new Set();
        const existingItems = productGrid.querySelectorAll('.w-dyn-item, .collection-item');

        existingItems.forEach(item => {
          const link = item.querySelector('a[href*="product/"], a[href$=".html"]');
          if (!link) return;
          const href = link.getAttribute('href') || '';
          const match = href.match(/product\/([a-zA-Z0-9_-]+)(?:\.html)?/i) || href.match(/([a-zA-Z0-9_-]+)\.html/i);
          const slug = match ? match[1].toLowerCase() : null;
          const titleEl = item.querySelector('.paragraph-14px, .product-title, .sp-content .paragraph-14px');
          const name = titleEl ? titleEl.textContent.trim().toLowerCase() : '';

          const p = (slug && productMap.get(slug)) || (name && productMap.get(name));

          // Remove hardcoded static template products not present in Firestore or filtered out by active shop/category query
          if (!p || p.isPublished === false || p.isDeleted === true || (isCategoryGrid && !matchesCat(p)) || (!isCategoryGrid && !matchesShopFilters(p))) {
            item.remove();
            return;
          }

          if (p) {
            matchedProductSlugsInGrid.add(p.slug.toLowerCase());

            item.style.display = '';
            item.style.opacity = '1';

            const imgUrl = resolveProductImageUrl(p, isInSubfolder);
            const imgEl = item.querySelector('img');
            if (imgEl && imgUrl) {
              imgEl.src = imgUrl;
              imgEl.alt = p.name;
              if (imgEl.hasAttribute('srcset')) imgEl.removeAttribute('srcset');
              imgEl.style.opacity = '1';
            }

            if (titleEl && p.name) titleEl.textContent = p.name;

            const shortDescEl = item.querySelector('.paragraph-13px.grey, .paragraph-13px');
            if (shortDescEl) shortDescEl.textContent = p.shortDescription || 'Multiple options available';

            const priceEl = item.querySelector('.paragraph-16px, [data-wf-sku-bindings*="f_price_"]');
            if (priceEl) priceEl.innerHTML = formatProductPriceHtml(p);

            const linkHref = buildProductHref(p.slug, isInSubfolder);
            if (link) link.setAttribute('href', linkHref);
          }
        });

        // 2. Append newly created products that belong here (Shop or Category grid)
        {
          const eligibleProducts = isCategoryGrid
            ? products.filter(p => p.isPublished !== false && !p.isDeleted && matchesCat(p))
            : products.filter(p => p.isPublished !== false && !p.isDeleted && matchesShopFilters(p));

          eligibleProducts.forEach(p => {
            if (matchedProductSlugsInGrid.has(p.slug.toLowerCase())) return;

            let itemEl;
            if (isCategoryGrid) {
              const imgUrl = resolveProductImageUrl(p, isInSubfolder);
              const priceHtml = formatProductPriceHtml(p);
              const linkHref = buildProductHref(p.slug, isInSubfolder);

              itemEl = document.createElement('div');
              itemEl.setAttribute('role', 'listitem');
              itemEl.className = 'w-dyn-item';
              itemEl.setAttribute('data-category', p.categorySlug || p.category || '');
              itemEl.innerHTML = `
                <div class="cr-grid">
                  <div class="product-card" style="opacity: 1;">
                    <a href="${linkHref}" class="sp-image-wrapper w-inline-block">
                      <img alt="${escapeHtml(p.name)}" src="${escapeHtml(imgUrl)}" class="image" style="width:100%;height:100%;object-fit:cover;" />
                    </a>
                    <div class="product-text-wrapper">
                      <div class="paragraph-14px">${escapeHtml(p.name)}</div>
                      <div class="paragraph-13px grey">${escapeHtml(p.shortDescription || 'Pool-tested performance gear')}</div>
                      <div class="paragraph-16px">${priceHtml}</div>
                    </div>
                  </div>
                </div>
              `;
            } else {
              itemEl = createShopProductItem(p, isInSubfolder, 'collection-item w-dyn-item');
            }
            productGrid.appendChild(itemEl);
            matchedProductSlugsInGrid.add(p.slug.toLowerCase());
          });

          // Empty state on category or shop pages when Firestore has 0 matching published products
          if (productGrid.children.length === 0) {
            if (isCategoryGrid) {
              renderCategoryEmptyState(productGrid, isInSubfolder);
            } else if (normalizedBrandParam || lowerSearchTerm || currentCatSlug) {
              renderShopFilteredEmptyState(productGrid, activeBrandInfo, rawBrand, rawSearch, currentCatSlug, isInSubfolder);
            } else {
              const emptyEl = document.createElement('div');
              emptyEl.style.cssText = 'text-align:center;padding:48px 20px;grid-column:1/-1;color:#525252;font-size:14px;width:100%;border:1px solid #e5e5e5;background:#fafafa;border-radius:0px;';
              emptyEl.innerHTML = `
                <p style="font-weight:500;font-size:16px;color:#111111;margin-bottom:8px;letter-spacing:0.2px;">No products available yet</p>
                <p style="margin:0;color:#64748b;">New swimming gear is being added soon. Please check back shortly.</p>
              `;
              productGrid.appendChild(emptyEl);
            }
          }
        }

        // Ensure all cards are visible
        productGrid.querySelectorAll('.shop-product, .product-card').forEach(el => {
          el.style.opacity = '1';
        });
      });

    } catch (err) {
      console.warn('Could not hydrate dynamic catalog:', err);
    }
  }

  // Real-time category dropdown, category pill bar & footer categories sync
  async function hydrateCategories() {
    const dropdownList = document.querySelector('.dropdown-list .collection-list-wrapper .w-dyn-items');
    const categoryBarList = document.querySelector('.collection-list-categories.w-dyn-items');
    const hasFooterCategories = Array.from(document.querySelectorAll('.footer-content .link-column .paragraph-14px.white'))
      .some(el => el.textContent.trim().toLowerCase() === 'categories');
    const hasHomeCategoryCards = Boolean(document.querySelector('.home-category .hc-card'));
    if (!dropdownList && !categoryBarList && !hasFooterCategories && !hasHomeCategoryCards) return;

    const catPrefix = getCategoryPrefix();
    const isCatPath = /\/category\//i.test(window.location.pathname);
    const sp = new URLSearchParams(window.location.search);
    const queryCatSlug = isCatPath ? sp.get('slug') : sp.get('category');
    const subCatBarMatch = window.location.pathname.match(/\/category\/([^/?#]+)\/([^/?#]+)(?:\.html?)?$/i);
    const catMatch = window.location.pathname.match(/\/category\/([^/?#]+)(?:\.html?)?$/i);
    const matchedSeg = subCatBarMatch ? decodeSlugSegment(subCatBarMatch[1]) : (catMatch ? decodeSlugSegment(catMatch[1]) : null);
    const activeSlug = (matchedSeg && matchedSeg !== 'detail' && matchedSeg !== 'index') ? matchedSeg : queryCatSlug;

    try {
      const res = await window.lane4ApiRequest('/categories');
      if (!res || res.success === false || !Array.isArray(res.data)) return;
      const categories = res.data;

      if (dropdownList) {
        dropdownList.innerHTML = '';
        if (!categories.length) {
          const emptyDrop = document.createElement('div');
          emptyDrop.setAttribute('role', 'listitem');
          emptyDrop.className = 'w-dyn-item';
          emptyDrop.innerHTML = `<div class="shop-dropdown w-inline-block"><p class="paragraph-14px" style="color:#64748b;">No categories available</p></div>`;
          dropdownList.appendChild(emptyDrop);
        } else {
          categories.forEach(cat => {
            const slugKey = (cat.slug || '').toLowerCase();
            if (!slugKey) return;
            const itemEl = document.createElement('div');
            itemEl.setAttribute('role', 'listitem');
            itemEl.className = 'w-dyn-item';
            itemEl.innerHTML = `
              <a href="${buildCategoryHref(cat.slug, catPrefix)}" class="shop-dropdown w-inline-block">
                <p class="paragraph-14px">${escapeHtml(cat.name)}</p>
              </a>
            `;
            dropdownList.appendChild(itemEl);
          });
        }
      }

      if (categoryBarList) {
        categoryBarList.innerHTML = '';
        categories.forEach(cat => {
          const slugKey = (cat.slug || '').toLowerCase();
          if (!slugKey) return;
          const isCurrent = Boolean(activeSlug) && categorySlugMatches(slugKey, decodeURIComponent(activeSlug));
          const itemEl = document.createElement('div');
          itemEl.setAttribute('role', 'listitem');
          itemEl.className = 'w-dyn-item';
          itemEl.innerHTML = `
            <a href="${buildCategoryHref(cat.slug, catPrefix)}" class="categories-link w-inline-block${isCurrent ? ' w--current' : ''}"><p>${escapeHtml(cat.name)}</p></a>
          `;
          categoryBarList.appendChild(itemEl);
        });
      }

      // Sync homepage "Gear for Every Lane" cards with live category slugs (Swimwear / Racing Suits, Goggles, Racing Caps)
      function syncHomeCategoryCards() {
        document.querySelectorAll('.home-category .hc-card').forEach(card => {
          const titleNode = card.querySelector('.paragraph-20px');
          const cardTitle = (titleNode ? titleNode.textContent : '').toLowerCase();
          const rawExplicit = (card.getAttribute('data-category-slug') || '').trim();
          if (/^https?:\/\/|^\/|\.html|[?#]/i.test(rawExplicit)) return;
          const explicitSlug = normalizeSlugStr(rawExplicit);
          const matchCat =
            categories.find(cat => {
              const cSlug = normalizeSlugStr(cat.slug);
              if (explicitSlug) return cSlug === explicitSlug;
              if (cardTitle.includes('goggle')) return cSlug === 'swimming-goggles' || cSlug === 'goggles';
              if (cardTitle.includes('cap')) return cSlug === 'racing-caps' || cSlug === 'racing-cap';
              if (cardTitle.includes('swimwear')) return cSlug === 'swimwear';
              return false;
            }) ||
            categories.find(cat => {
              const cSlug = normalizeSlugStr(cat.slug);
              if (explicitSlug) return categorySlugMatches(cSlug, explicitSlug);
              if (cardTitle.includes('goggle')) return categorySlugMatches(cSlug, 'goggles');
              if (cardTitle.includes('cap')) return categorySlugMatches(cSlug, 'racing-caps');
              if (cardTitle.includes('swimwear')) return categorySlugMatches(cSlug, 'swimwear');
              return false;
            });
          if (matchCat) {
            card.setAttribute('href', buildCategoryHref(matchCat.slug, catPrefix));
          }
        });
      }

      window.LANE4.refreshHomeCategoryLinks = syncHomeCategoryCards;
      syncHomeCategoryCards();

      // Keep footer Categories column synced with live Firestore categories
      document.querySelectorAll('.footer-content .link-column').forEach(col => {
        const heading = col.querySelector('.paragraph-14px.white');
        if (heading && heading.textContent.trim().toLowerCase() === 'categories') {
          const linksWrap = col.querySelector('.links');
          if (linksWrap) {
            linksWrap.innerHTML = categories.map(cat =>
              `<a href="${buildCategoryHref(cat.slug, catPrefix)}" class="footer-link">${escapeHtml(cat.name)}</a>`
            ).join('');
          }
        }
      });
    } catch (e) {
      console.warn('Could not hydrate categories:', e);
    }
  }

  function runCatalogHydration() {
    hydrateCatalog();
    hydrateCategories();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runCatalogHydration);
  } else {
    runCatalogHydration();
  }
})();
