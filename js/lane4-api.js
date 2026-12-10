/**
 * LANE4 Client API Utilities
 */

(function () {
  window.LANE4 = window.LANE4 || {};

  window.LANE4.formatINR = function (paise) {
    const rupees = (paise || 0) / 100;
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(rupees);
  };

  window.LANE4.getGuestId = function () {
    let id = localStorage.getItem('lane4_guest_id');
    if (!id) {
      id = 'gst_' + Math.random().toString(36).substring(2, 12) + Date.now().toString(36);
      localStorage.setItem('lane4_guest_id', id);
    }
    return id;
  };

  window.LANE4.getUser = function () {
    try {
      const u = localStorage.getItem('lane4_user');
      return u ? JSON.parse(u) : null;
    } catch (e) {
      return null;
    }
  };

  window.LANE4.resolveAssetUrl = function (url) {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
      return url;
    }
    const cleanUrl = url.replace(/^(\.\.\/|\.\/|\/)+/, '');
    if (cleanUrl.startsWith('uploads/') && typeof window !== 'undefined' && window.LANE4_CONFIG && /^https?:\/\//i.test(window.LANE4_CONFIG.API_BASE_URL || '')) {
      try {
        return `${new URL(window.LANE4_CONFIG.API_BASE_URL).origin}/${cleanUrl}`;
      } catch (_) {}
    }
    if (typeof window !== 'undefined' && window.location && window.location.protocol !== 'file:') {
      return `/${cleanUrl}`;
    }
    const path = (typeof window !== 'undefined' && window.location && window.location.pathname) || '';
    const isSubfolder = /\/(product|category|blog|authors|utility-pages|category-blog|admin)(\/|$)/i.test(path);

    if (isSubfolder) {
      return `../${cleanUrl}`;
    }
    return cleanUrl;
  };

  window.LANE4.setUser = function (user, token) {
    if (user) {
      localStorage.setItem('lane4_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('lane4_user');
    }
    if (token) {
      localStorage.setItem('lane4_auth_token', token);
    } else if (token === null) {
      localStorage.removeItem('lane4_auth_token');
    }
    window.dispatchEvent(new CustomEvent('lane4:auth-changed', { detail: user }));
  };

  window.LANE4.logout = function () {
    window.LANE4.setUser(null, null);
    window.location.reload();
  };

  // Instant Zero-Wait Page Navigation Prefetcher
  function initLinkPrefetcher() {
    if (typeof window === 'undefined' || !window.fetch) return;
    const prefetched = new Set();

    function prefetchUrl(url) {
      if (!url || prefetched.has(url)) return;
      try {
        const u = new URL(url, window.location.href);
        if (u.origin !== window.location.origin) return;
        if (u.pathname.startsWith('/api') || (u.hash.length > 1 && u.pathname === window.location.pathname)) return;
        if (!u.pathname.endsWith('.html') && !u.pathname.endsWith('.htm') && !u.pathname.endsWith('/')) return;
        if (u.pathname === window.location.pathname) return;

        prefetched.add(url);
        const link = document.createElement('link');
        link.rel = 'prefetch';
        link.href = u.href;
        link.as = 'document';
        document.head.appendChild(link);
      } catch (e) {}
    }

    document.addEventListener('mouseover', function (e) {
      const a = e.target.closest('a[href]');
      if (a && a.href) prefetchUrl(a.href);
    }, { passive: true });

    document.addEventListener('touchstart', function (e) {
      const a = e.target.closest('a[href]');
      if (a && a.href) prefetchUrl(a.href);
    }, { passive: true });
  }

  function ensureNavModule() {
    if (window.__LANE4_NAV_INITIALIZED__ || document.querySelector('script[src*="lane4-nav.js"]')) return;
    try {
      const s = document.createElement('script');
      s.src = window.LANE4.resolveAssetUrl('js/lane4-nav.js?v=1.6');
      s.defer = true;
      document.head.appendChild(s);
    } catch (_) {}
  }

  const SHOWCASE_CACHE_KEY = 'lane4_showcase_cache';
  window.LANE4.getCachedShowcase = function () {
    try {
      const raw = typeof window !== 'undefined' && window.localStorage && window.localStorage.getItem(SHOWCASE_CACHE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  };
  window.LANE4.setCachedShowcase = function (showcase) {
    try {
      if (showcase && typeof showcase === 'object' && typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(SHOWCASE_CACHE_KEY, JSON.stringify(showcase));
      }
    } catch (_) {}
  };

  let publicConfigPromise = null;
  window.LANE4.getPublicConfig = function () {
    if (publicConfigPromise) return publicConfigPromise;
    const earlyPromise = typeof window !== 'undefined' ? window.__LANE4_HEAD_CONFIG_PROMISE__ : null;
    const fetchLiveConfig = () => (
      typeof window.lane4ApiRequest === 'function'
        ? window.lane4ApiRequest('/config/public').catch(() => null)
        : Promise.resolve(null)
    );
    publicConfigPromise = (earlyPromise ? earlyPromise.then((res) => (res && res.data ? res : fetchLiveConfig())) : fetchLiveConfig())
      .then((res) => {
        const sc = res && res.data && res.data.store && res.data.store.showcase;
        if (sc) window.LANE4.setCachedShowcase(sc);
        return res;
      });
    return publicConfigPromise;
  };

  function escShowcaseHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function resolveShowcaseHref(rawTarget) {
    const val = String(rawTarget || '').trim();
    if (!val) return 'shop.html';
    if (/^https?:\/\//i.test(val) || val.startsWith('/') || /\.html?(?:[?#]|$)/i.test(val)) {
      return val;
    }
    const clean = val.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const staticCats = new Set(['accessories', 'fins-and-flippers', 'goggles', 'hand-bands', 'racing-caps', 'swimwear', 'training-gear']);
    const prefix = window.location.protocol !== 'file:' ? '/' : '';
    if (staticCats.has(clean)) {
      return `${prefix}category/${clean}.html`;
    }
    return `${prefix}category/detail.html?slug=${encodeURIComponent(clean)}`;
  }

  function applyImageWithFallback(imgEl, nextUrl, defaultUrl, altText) {
    if (!imgEl || !nextUrl) return;
    const trimmed = String(nextUrl).trim();
    if (!trimmed) return;
    if (altText) imgEl.setAttribute('alt', altText);
    if (trimmed === defaultUrl) return;
    const resolved = window.LANE4.resolveAssetUrl(trimmed);
    imgEl.removeAttribute('srcset');
    imgEl.removeAttribute('sizes');
    imgEl.src = resolved;
  }

  function applyText(el, val) {
    if (!el || val === undefined || val === null) return;
    const str = String(val).trim();
    if (str) el.textContent = str;
  }

  function revealPendingShowcase() {
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.classList.remove('l4-showcase-pending');
    }
  }

  function waitForActiveHeroImg(heroEl, timeoutMs) {
    const img = heroEl
      ? heroEl.querySelector('.lane4-hc-slide.is-active img.lane4-hc-bg')
      : document.querySelector('.galleries.is-dynamic-gallery img.image');
    if (!img || img.complete) return Promise.resolve();
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        img.removeEventListener('load', done);
        img.removeEventListener('error', done);
        resolve();
      };
      img.addEventListener('load', done);
      img.addEventListener('error', done);
      setTimeout(done, timeoutMs || 150);
    });
  }

  function applyGalleryShowcase(gallery, galleryCtx) {
    if (!gallery || typeof gallery !== 'object' || !galleryCtx) return false;
    const { heroShopEl, containerEl, tabsEl } = galleryCtx;
    const hsContentEl = heroShopEl ? heroShopEl.querySelector('.hs-content') : null;
    if (hsContentEl) {
      hsContentEl.classList.add('is-dynamic-gallery');
      hsContentEl.style.opacity = '1';
    }
    const headingEl = heroShopEl ? heroShopEl.querySelector('.hs-content h1, .hs-content .title-h1') : null;
    if (gallery.heading) applyText(headingEl, gallery.heading);
    const subEl = heroShopEl ? heroShopEl.querySelector('.hs-content .hs-inner .paragraph-16px') : null;
    if (subEl && gallery.subtitle !== undefined) {
      const subText = String(gallery.subtitle ?? '').trim();
      subEl.textContent = subText;
      subEl.style.display = subText ? '' : 'none';
    }

    if (!tabsEl || !containerEl || !Array.isArray(gallery.sections) || !gallery.sections.length) {
      return false;
    }

    if (!tabsEl.dataset.l4GalleryTabsBound) {
      tabsEl.dataset.l4GalleryTabsBound = '1';
      tabsEl.addEventListener('click', (ev) => {
        const link = ev.target.closest('a.galleries-link[href^="#"]');
        if (!link) return;
        const targetId = link.getAttribute('href').slice(1);
        const targetSec = targetId ? document.getElementById(targetId) : null;
        if (targetSec) {
          ev.preventDefault();
          tabsEl.querySelectorAll('a.galleries-link').forEach((a) => a.classList.remove('w--current'));
          link.classList.add('w--current');
          targetSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
          try {
            if (window.history && typeof window.history.replaceState === 'function') {
              window.history.replaceState(null, '', `#${targetId}`);
            }
          } catch (_) {}
        }
      });
    }

    tabsEl.classList.add('is-dynamic-gallery');
    tabsEl.style.opacity = '1';

    const existingSecEls = Array.from(containerEl.querySelectorAll(':scope > .galleries'));
    const staticByImg = new Map();
    existingSecEls.forEach((secEl) => {
      secEl.querySelectorAll('img.image').forEach((img) => {
        const rawSrc = (img.getAttribute('src') || '').trim();
        if (!rawSrc) return;
        const meta = {
          srcset: img.getAttribute('srcset') || '',
          sizes: img.getAttribute('sizes') || ''
        };
        staticByImg.set(rawSrc, meta);
        staticByImg.set(window.LANE4.resolveAssetUrl(rawSrc), meta);
      });
    });

    const normSrc = (u) => String(window.LANE4.resolveAssetUrl(u || '') || u || '').trim().toLowerCase();
    const existingTabs = Array.from(tabsEl.querySelectorAll('a.galleries-link'));
    const tabsMatch = existingTabs.length === gallery.sections.length && gallery.sections.every((sec, idx) => {
      const a = existingTabs[idx];
      const hrefId = String((a && a.getAttribute('href')) || '').replace(/^#/, '');
      const label = (a ? a.textContent : '').replace(/\s+/g, ' ').trim();
      return hrefId === String(sec.id || '').trim() && label === String(sec.name || '').trim();
    });

    const secsMatch = existingSecEls.length === gallery.sections.length && gallery.sections.every((sec, idx) => {
      const el = existingSecEls[idx];
      if (!el || el.id !== String(sec.id || '').trim()) return false;
      const leadImg = el.querySelector('.galleries-wrapper img.image');
      const gridImgs = Array.from(el.querySelectorAll('.galleries-grid img.image'));
      const curImgs = (leadImg ? [leadImg] : []).concat(gridImgs);
      const nextPhotos = Array.isArray(sec.photos) ? sec.photos : [];
      if (curImgs.length !== nextPhotos.length) return false;
      return nextPhotos.every((p, pIdx) => {
        const curSrc = (curImgs[pIdx].getAttribute('src') || '').trim();
        return normSrc(curSrc) === normSrc(p.imageUrl);
      });
    });

    const getGalleryClasses = (count) => {
      const cls = ['galleries', 'is-dynamic-gallery'];
      if (count <= 1) cls.push('is-gallery-single');
      else if (count <= 3) {
        cls.push('is-gallery-compact');
        if (count === 2) cls.push('is-gallery-two');
      } else if (count > 5) {
        cls.push('is-gallery-multi');
      }
      return cls;
    };

    if (tabsMatch && secsMatch) {
      gallery.sections.forEach((sec, idx) => {
        const el = existingSecEls[idx];
        if (!el) return;
        const photos = Array.isArray(sec.photos) ? sec.photos.filter(p => p && p.imageUrl) : [];
        el.className = getGalleryClasses(photos.length).join(' ');
        const leadImg = el.querySelector('.galleries-wrapper img.image');
        const gridImgs = Array.from(el.querySelectorAll('.galleries-grid img.image'));
        const curImgs = (leadImg ? [leadImg] : []).concat(gridImgs);
        curImgs.forEach((img, pIdx) => {
          img.style.opacity = '1';
          if (photos[pIdx]) {
            img.setAttribute('alt', String(photos[pIdx].alt || sec.name || 'Lane4 Gallery').trim());
          }
        });
      });
      return false;
    }

    const activeHashId = typeof window !== 'undefined' ? String(window.location.hash || '').replace(/^#/, '') : '';
    tabsEl.innerHTML = gallery.sections.map((sec, idx) => {
      const secId = String(sec.id || `section-${idx + 1}`).trim();
      const isCurrent = activeHashId ? activeHashId === secId : false;
      return `<a href="#${escShowcaseHtml(secId)}" class="galleries-link w-inline-block${isCurrent ? ' w--current' : ''}"><p>${escShowcaseHtml(sec.name || '')}</p></a>`;
    }).join('');

    existingSecEls.forEach((el) => el.remove());

    const sectionsHtml = gallery.sections.map((sec, idx) => {
      const secId = String(sec.id || `section-${idx + 1}`).trim();
      const photos = Array.isArray(sec.photos) ? sec.photos.filter(p => p && p.imageUrl) : [];
      if (!photos.length) return '';

      const renderImg = (photo, isLead) => {
        const rawUrl = String(photo.imageUrl || '').trim();
        const resolved = window.LANE4.resolveAssetUrl(rawUrl);
        const preserved = staticByImg.get(rawUrl) || staticByImg.get(resolved);
        const srcsetAttr = preserved && preserved.srcset
          ? ` srcset="${escShowcaseHtml(preserved.srcset)}" sizes="${escShowcaseHtml(preserved.sizes)}"`
          : (isLead
            ? ' sizes="(max-width: 479px) 92vw, (max-width: 767px) 95vw, (max-width: 991px) 89vw, 43vw"'
            : ' sizes="(max-width: 479px) 43vw, (max-width: 767px) 45vw, (max-width: 991px) 43vw, 20vw"');
        const altText = String(photo.alt || sec.name || 'Lane4 Gallery').trim();
        return `<img class="image" src="${escShowcaseHtml(resolved)}" alt="${escShowcaseHtml(altText)}"${srcsetAttr}>`;
      };

      const leadHtml = `<div class="galleries-wrapper">${renderImg(photos[0], true)}</div>`;
      const gridPhotos = photos.slice(1);
      const gridHtml = gridPhotos.length
        ? `<div class="galleries-grid">${gridPhotos.map(p => renderImg(p, false)).join('')}</div>`
        : '';

      const extraClasses = getGalleryClasses(photos.length);
      const inner = (gridHtml && idx % 2 === 1) ? `${gridHtml}${leadHtml}` : `${leadHtml}${gridHtml}`;
      return `<div id="${escShowcaseHtml(secId)}" class="${extraClasses.join(' ')}">${inner}</div>`;
    }).join('');

    if (sectionsHtml && heroShopEl) {
      heroShopEl.insertAdjacentHTML('afterend', sectionsHtml);
      if (activeHashId) {
        const hashSec = document.getElementById(activeHashId);
        if (hashSec) setTimeout(() => { try { hashSec.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (_) {} }, 60);
      }
    }
    return true;
  }

  function applyShowcaseData(showcase, heroEl, homeCategoryEl, spotlightEl, storyEl, founderCards, galleryCtx) {
    if (!showcase || typeof showcase !== 'object') return false;
    let heroChanged = false;

    if (heroEl && showcase.heroBar && typeof showcase.heroBar === 'object') {
      const hb = showcase.heroBar;
      const pillEl = heroEl.querySelector('.lane4-hc-sale-pill');
      const pillLabelEl = pillEl ? pillEl.querySelector('span:last-child') : null;
      if (pillEl) {
        const pillTxt = String(hb.pillText !== undefined ? hb.pillText : 'LANE4 SALE').trim();
        if (pillLabelEl && pillTxt) pillLabelEl.textContent = pillTxt;
        pillEl.style.display = pillTxt ? '' : 'none';
      }
      const barLinkEl = heroEl.querySelector('.lane4-hc-sale-link');
      if (barLinkEl) {
        const ctaTxt = String(hb.ctaText !== undefined ? hb.ctaText : 'Shop Sale').trim();
        const ctaHref = String(hb.ctaHref || 'shop.html').trim();
        if (ctaTxt) {
          barLinkEl.innerHTML = `${escShowcaseHtml(ctaTxt)} &rarr;`;
          barLinkEl.setAttribute('href', ctaHref || 'shop.html');
          barLinkEl.style.display = '';
        } else {
          barLinkEl.style.display = 'none';
        }
      }
    }

    if (heroEl && Array.isArray(showcase.heroSlides) && showcase.heroSlides.length) {
      const trackEl = heroEl.querySelector('.lane4-hc-track');
      const dotsWrap = heroEl.querySelector('.lane4-hc-dots');
      const counterEl = document.getElementById('lane4-hc-counter');
      if (trackEl) {
        const getNormalizedTitle = (el) => {
          if (!el) return '';
          const clone = el.cloneNode(true);
          clone.querySelectorAll('br').forEach((br) => br.replaceWith(' '));
          return (clone.textContent || '').replace(/\s+/g, ' ').trim();
        };
        const existingSlides = Array.from(trackEl.querySelectorAll('.lane4-hc-slide'));
        const staticByImg = new Map();
        existingSlides.forEach(s => {
          const img = s.querySelector('img.lane4-hc-bg');
          const rawSrc = (img && img.getAttribute('src') || '').trim();
          if (rawSrc) {
            const meta = {
              srcset: img.getAttribute('srcset') || '',
              sizes: img.getAttribute('sizes') || ''
            };
            staticByImg.set(rawSrc, meta);
            staticByImg.set(window.LANE4.resolveAssetUrl(rawSrc), meta);
          }
        });

        const needsRebuild =
          existingSlides.length !== showcase.heroSlides.length ||
          showcase.heroSlides.some((sl, idx) => {
            const ex = existingSlides[idx];
            if (!ex) return true;
            const bgEl = ex.querySelector('img.lane4-hc-bg');
            const imgSrc = (bgEl?.getAttribute('src') || '').trim();
            const targetImgUrl = String(sl.imageUrl || '').trim();
            const resolvedTargetImg = window.LANE4.resolveAssetUrl(targetImgUrl);
            const imgMatches = imgSrc === targetImgUrl || imgSrc === resolvedTargetImg;
            const curTitle = getNormalizedTitle(ex.querySelector('.lane4-hc-title'));
            const nextTitle = String(sl.title || '').replace(/\s+/g, ' ').trim();
            const curBadge = (ex.querySelector('.lane4-hc-badge')?.textContent || '').replace(/\s+/g, ' ').trim();
            const curSub = (ex.querySelector('.lane4-hc-subtitle')?.textContent || '').replace(/\s+/g, ' ').trim();
            const curSlug = (ex.getAttribute('data-slug') || '').trim();
            const priceEl = ex.querySelector('[data-price]');
            const mrpEl = ex.querySelector('[data-mrp]');
            const saveEl = ex.querySelector('[data-save-label]');
            const curPrice = (priceEl?.textContent || '').trim();
            const curMrp = (mrpEl?.textContent || '').trim();
            const curSave = (saveEl?.textContent || '').trim();
            const nextPrice = String(sl.priceText || '').trim();
            const nextMrp = String(sl.mrpText || '').trim();
            const nextSave = String(sl.saveLabel || '').trim();
            const priceDiff = nextPrice ? curPrice !== nextPrice : priceEl?.getAttribute('data-custom-price') === '1';
            const mrpDiff = nextMrp ? curMrp !== nextMrp : mrpEl?.getAttribute('data-custom-mrp') === '1';
            const saveDiff = nextSave ? curSave !== nextSave : saveEl?.getAttribute('data-custom-save') === '1';
            const curPText = (ex.querySelector('.lane4-hc-btn-primary')?.childNodes[0]?.textContent || '').trim();
            const curPHref = (ex.querySelector('.lane4-hc-btn-primary')?.getAttribute('href') || '').trim();
            const curSText = (ex.querySelector('.lane4-hc-btn-secondary')?.textContent || '').trim();
            const curSHref = (ex.querySelector('.lane4-hc-btn-secondary')?.getAttribute('href') || '').trim();
            const curTicker = (ex.getAttribute('data-ticker') || '').replace(/\s+/g, ' ').trim();
            const curFocus = bgEl?.classList.contains('lane4-hc-bg--right')
              ? 'right'
              : (bgEl?.classList.contains('lane4-hc-bg--upper') ? 'upper' : 'center');
            const nextFocus = ['right', 'upper', 'center'].includes(sl.imageFocus)
              ? sl.imageFocus
              : (sl.alignRight ? 'right' : 'center');
            return (
              !imgMatches ||
              curTitle !== nextTitle ||
              curBadge !== String(sl.badge || '').replace(/\s+/g, ' ').trim() ||
              curSub !== String(sl.subtitle || '').replace(/\s+/g, ' ').trim() ||
              curSlug !== String(sl.productSlug || '').trim() ||
              priceDiff ||
              mrpDiff ||
              saveDiff ||
              curPText !== String(sl.primaryText || '').trim() ||
              curPHref !== String(sl.primaryHref || '').trim() ||
              curSText !== String(sl.secondaryText || '').trim() ||
              curSHref !== String(sl.secondaryHref || '').trim() ||
              curTicker !== String(sl.ticker || '').replace(/\s+/g, ' ').trim() ||
              curFocus !== nextFocus
            );
          });

        if (needsRebuild) {
          heroChanged = true;
          trackEl.innerHTML = showcase.heroSlides.map((sl, i) => {
            const imgUrl = String(sl.imageUrl || '').trim();
            const resolvedSrc = window.LANE4.resolveAssetUrl(imgUrl);
            const preserved = staticByImg.get(imgUrl) || staticByImg.get(resolvedSrc);
            const srcsetAttr = preserved && preserved.srcset ? ` srcset="${escShowcaseHtml(preserved.srcset)}" sizes="${escShowcaseHtml(preserved.sizes)}"` : '';
            const titleHtml = escShowcaseHtml(sl.title || '').replace(/\r?\n/g, '<br>');
            const hasSlug = Boolean(sl.productSlug);
            const priceText = String(sl.priceText || '').trim();
            const mrpText = String(sl.mrpText || '').trim();
            const saveLabel = String(sl.saveLabel || '').trim();
            const hasPriceRow = Boolean(hasSlug || priceText || mrpText || saveLabel);
            const hasActions = Boolean(sl.primaryText || sl.secondaryText);
            const hasCopy = Boolean(sl.badge || titleHtml || sl.subtitle || hasPriceRow || hasActions);
            const focusMode = ['right', 'upper', 'center'].includes(sl.imageFocus)
              ? sl.imageFocus
              : (sl.alignRight ? 'right' : 'center');
            const focusCls = focusMode === 'right'
              ? ' lane4-hc-bg--right'
              : (focusMode === 'upper' ? ' lane4-hc-bg--upper' : '');
            return `
              <div class="lane4-hc-slide${i === 0 ? ' is-active' : ''}" aria-hidden="${i === 0 ? 'false' : 'true'}"${hasSlug ? ` data-slug="${escShowcaseHtml(sl.productSlug)}"` : ''}${sl.ticker ? ` data-ticker="${escShowcaseHtml(sl.ticker)}"` : ''}>
                <img src="${escShowcaseHtml(resolvedSrc)}"${srcsetAttr} alt="${escShowcaseHtml((sl.title || 'Lane4 Slide').replace(/\s+/g, ' '))}" class="lane4-hc-bg${focusCls}" />
                ${hasCopy ? `
                  <div class="lane4-hc-scrim"></div>
                  <div class="lane4-hc-inner">
                    <div class="lane4-hc-copy">
                      ${sl.badge ? `<span class="lane4-hc-badge lane4-hc-badge--sale" data-badge data-custom-badge="1">${escShowcaseHtml(sl.badge)}</span>` : ''}
                      ${titleHtml ? `<h2 class="lane4-hc-title">${titleHtml}</h2>` : ''}
                      ${sl.subtitle ? `<p class="lane4-hc-subtitle">${escShowcaseHtml(sl.subtitle)}</p>` : ''}
                      ${hasPriceRow ? `
                        <div class="lane4-hc-price-line">
                          <span class="lane4-hc-price-now" data-price data-custom-price="${priceText ? '1' : '0'}"${priceText || hasSlug ? '' : ' style="display:none;"'}>${escShowcaseHtml(priceText)}</span>
                          <span class="lane4-hc-price-mrp" data-mrp data-custom-mrp="${mrpText ? '1' : '0'}" style="${mrpText ? '' : 'display:none;'}">${escShowcaseHtml(mrpText)}</span>
                          <span class="lane4-hc-price-tag" data-save-label data-custom-save="${saveLabel ? '1' : '0'}" style="${saveLabel ? '' : 'display:none;'}">${escShowcaseHtml(saveLabel)}</span>
                        </div>
                      ` : ''}
                      ${hasActions ? `
                        <div class="lane4-hc-actions">
                          ${sl.primaryText ? `<a href="${escShowcaseHtml(sl.primaryHref || 'shop.html')}" class="lane4-hc-btn-primary">${escShowcaseHtml(sl.primaryText)} <span class="lane4-hc-btn-arrow">&rarr;</span></a>` : ''}
                          ${sl.secondaryText ? `<a href="${escShowcaseHtml(sl.secondaryHref || 'shop.html')}" class="lane4-hc-btn-secondary">${escShowcaseHtml(sl.secondaryText)}</a>` : ''}
                        </div>
                      ` : ''}
                    </div>
                  </div>
                ` : ''}
              </div>
            `;
          }).join('');

          heroEl.classList.toggle('is-single-slide', showcase.heroSlides.length <= 1);
          if (dotsWrap) {
            dotsWrap.innerHTML = showcase.heroSlides.map((_, i) => `
              <button type="button" class="lane4-hc-dot${i === 0 ? ' is-active' : ''}" role="tab" aria-selected="${i === 0 ? 'true' : 'false'}" aria-label="Slide ${i + 1}"></button>
            `).join('');
          }
          if (counterEl) {
            const total = String(showcase.heroSlides.length).padStart(2, '0');
            counterEl.textContent = `01 / ${total}`;
          }
          if (typeof window.LANE4.refreshHeroCarousel === 'function') {
            window.LANE4.refreshHeroCarousel();
          }
        } else {
          heroEl.classList.toggle('is-single-slide', showcase.heroSlides.length <= 1);
        }
      }
    }

    if (homeCategoryEl && Array.isArray(showcase.categoryCards) && showcase.categoryCards.length) {
      const cards = showcase.categoryCards;
      const existingCards = Array.from(homeCategoryEl.querySelectorAll('.hc-card'));
      const cardsDiffer =
        existingCards.length !== cards.length ||
        cards.some((c, idx) => {
          const ex = existingCards[idx];
          if (!ex) return true;
          const curTitle = (ex.querySelector('.paragraph-20px')?.textContent || '').trim();
          const curCta = (ex.querySelector('.hc-button .paragraph-14px')?.textContent || '').trim();
          const curImg = (ex.querySelector('img.hc-image')?.getAttribute('src') || '').trim();
          const curSlug = (ex.getAttribute('data-category-slug') || '').trim();
          return (
            curTitle !== String(c.title || '').trim() ||
            curCta !== String(c.ctaText || 'Shop').trim() ||
            (curImg !== String(c.imageUrl || '').trim() && curImg !== window.LANE4.resolveAssetUrl(c.imageUrl)) ||
            (curSlug && curSlug !== String(c.categorySlug || '').trim())
          );
        });

      homeCategoryEl.classList.toggle('is-custom-cards', cards.length !== 3);
      if (cardsDiffer) {
        const arrowSvg = window.LANE4.resolveAssetUrl('6424266ea05809dff501d86e/6424266ea05809294c01d92c_Vectors-Wrapper.svg');
        homeCategoryEl.innerHTML = cards.map((card, i) => {
          const href = resolveShowcaseHref(card.categorySlug);
          const imgSrc = window.LANE4.resolveAssetUrl(card.imageUrl || '6424266ea05809dff501d86e/lane4-swimwear-800.jpg');
          const extraCls = (cards.length === 3 && i === 2) ? ' _2' : '';
          return `
            <a href="${escShowcaseHtml(href)}" data-category-slug="${escShowcaseHtml(card.categorySlug || '')}" class="hc-card${extraCls} w-inline-block">
              <div class="hc-image-wrapper">
                <img src="${escShowcaseHtml(imgSrc)}" alt="${escShowcaseHtml(card.title)}" width="424" height="530" class="hc-image" />
              </div>
              <div class="paragraph-20px">${escShowcaseHtml(card.title)}</div>
              <div class="hc-button">
                <div class="paragraph-14px">${escShowcaseHtml(card.ctaText || 'Shop')}</div>
                <img src="${escShowcaseHtml(arrowSvg)}" loading="lazy" width="13" height="10" alt="Arrow" class="arrow" />
              </div>
            </a>
          `;
        }).join('');
        if (typeof window.LANE4.refreshHomeCategoryLinks === 'function') {
          window.LANE4.refreshHomeCategoryLinks();
        }
      }
    }

    if (spotlightEl && showcase.spotlight) {
      const sp = showcase.spotlight;
      applyText(spotlightEl.querySelector(':scope > .hp-text-wrapper .title-h4'), sp.title);
      applyText(spotlightEl.querySelector('.hp-info .title-h5'), sp.badge);
      applyText(spotlightEl.querySelector('.hp-info .paragraph-14px'), sp.brandLabel);
      applyText(spotlightEl.querySelector('.hp-content .hp-text-wrapper .paragraph-16px'), sp.subtitle);
      applyText(spotlightEl.querySelector('.hp-button .hp-button-text > div'), sp.ctaText);
      const ctaLink = spotlightEl.querySelector('.hp-button');
      if (ctaLink && sp.ctaHref) {
        ctaLink.setAttribute('href', sp.ctaHref);
      }
      const spotImgEl = spotlightEl.querySelector('img.hp-image');
      const resolvedSpotUrl = String(sp.imageUrl || '6424266ea05809dff501d86e/lane4-goggles-banner.svg').trim();
      const isSvgGraphic = /\.svg(?:$|\?)/i.test(resolvedSpotUrl);
      spotlightEl.classList.toggle('has-custom-spotlight-photo', !isSvgGraphic);
      if (spotImgEl) spotImgEl.classList.toggle('lane4-spotlight-photo', !isSvgGraphic);
      applyImageWithFallback(
        spotImgEl,
        sp.imageUrl,
        '6424266ea05809dff501d86e/lane4-goggles-banner.svg',
        sp.title || 'Featured Brand Spotlight'
      );
    }

    if (storyEl && showcase.story) {
      const st = showcase.story;
      applyText(storyEl.querySelector('.ha-subheading .paragraph-14px'), st.label);
      applyText(storyEl.querySelector('.ha-content-text .title-h3'), st.headline);
      applyText(storyEl.querySelector('.ha-button .ha-button-text .paragraph-14px'), st.ctaText);
      const storyBtn = storyEl.querySelector('.ha-button');
      if (storyBtn && st.ctaHref) {
        storyBtn.setAttribute('href', st.ctaHref);
      }
      applyImageWithFallback(
        storyEl.querySelector('img.ha-image'),
        st.imageUrl,
        '6424266ea05809dff501d86e/lane4-story-800.jpg',
        st.headline || 'Our Story'
      );
    }

    if (founderCards.length && Array.isArray(showcase.founders)) {
      const defaultImgs = [
        '6424266ea05809dff501d86e/Yash-640w.jpeg',
        '6424266ea05809dff501d86e/lane4-mVXZfwNkZ68-640x960.jpg'
      ];
      founderCards.forEach((card, idx) => {
        const item = showcase.founders[idx];
        if (!item) return;
        applyText(card.querySelector('.at-name .paragraph-20px'), item.name);
        applyText(card.querySelector('.at-position .paragraph-16px'), item.role);
        applyText(card.querySelector('.at-contact .paragraph-16px'), item.bio);
        const altLabel = [item.name, item.role].filter(Boolean).join(' - ');
        applyImageWithFallback(
          card.querySelector('img.at-imag'),
          item.imageUrl,
          defaultImgs[idx] || '',
          altLabel || 'Lane4 Founder'
        );
      });
    }

    if (galleryCtx && showcase.gallery && typeof showcase.gallery === 'object') {
      const galChanged = applyGalleryShowcase(showcase.gallery, galleryCtx);
      if (galChanged) heroChanged = true;
    }

    return heroChanged;
  }

  async function hydrateShowcase() {
    const spotlightEl = document.querySelector('.home-product');
    const storyEl = document.querySelector('.home-about');
    const founderCards = document.querySelectorAll('.about-team .at-wrapper .at-card');
    const heroEl = document.getElementById('lane4-hero-carousel');
    const homeCategoryEl = document.querySelector('.home-category');
    const galleryHeroShopEl = document.querySelector('.hero-shop');
    const galleryTabsEl = galleryHeroShopEl ? galleryHeroShopEl.querySelector('.categories') : null;
    const galleryContainerEl = (galleryHeroShopEl && galleryTabsEl && document.querySelector('.galleries'))
      ? galleryHeroShopEl.parentElement
      : null;
    const galleryCtx = (galleryHeroShopEl && galleryTabsEl && galleryContainerEl)
      ? { heroShopEl: galleryHeroShopEl, tabsEl: galleryTabsEl, containerEl: galleryContainerEl }
      : null;
    if (!spotlightEl && !storyEl && !founderCards.length && !heroEl && !homeCategoryEl && !galleryCtx) {
      revealPendingShowcase();
      return;
    }

    const headJson = typeof window !== 'undefined' ? window.__LANE4_HEAD_CONFIG_JSON__ : null;
    const headShowcase = headJson && headJson.data && headJson.data.store && headJson.data.store.showcase;
    const cachedShowcase = window.LANE4.getCachedShowcase();
    let appliedInitial = false;

    if (headShowcase) {
      window.LANE4.setCachedShowcase(headShowcase);
      const changed = applyShowcaseData(headShowcase, heroEl, homeCategoryEl, spotlightEl, storyEl, founderCards, galleryCtx);
      if (changed) await waitForActiveHeroImg(heroEl, 120);
      revealPendingShowcase();
      return;
    }

    if (typeof window.lane4ApiRequest !== 'function') {
      if (cachedShowcase) {
        applyShowcaseData(cachedShowcase, heroEl, homeCategoryEl, spotlightEl, storyEl, founderCards, galleryCtx);
      }
      revealPendingShowcase();
      return;
    }

    try {
      const livePromise = window.LANE4.getPublicConfig();
      const raceWaitMs = cachedShowcase ? 140 : 1050;
      const firstResult = await Promise.race([
        livePromise,
        new Promise((resolve) => setTimeout(() => resolve('__TIMEOUT__'), raceWaitMs))
      ]);

      if (firstResult !== '__TIMEOUT__') {
        const liveShowcase = firstResult && firstResult.data && firstResult.data.store && firstResult.data.store.showcase;
        if (liveShowcase) {
          const changed = applyShowcaseData(liveShowcase, heroEl, homeCategoryEl, spotlightEl, storyEl, founderCards, galleryCtx);
          appliedInitial = true;
          if (changed) await waitForActiveHeroImg(heroEl, 120);
        }
        revealPendingShowcase();
        return;
      }

      if (cachedShowcase) {
        const changed = applyShowcaseData(cachedShowcase, heroEl, homeCategoryEl, spotlightEl, storyEl, founderCards, galleryCtx);
        appliedInitial = true;
        if (changed) await waitForActiveHeroImg(heroEl, 90);
      }
      revealPendingShowcase();

      const lateRes = await livePromise;
      const lateShowcase = lateRes && lateRes.data && lateRes.data.store && lateRes.data.store.showcase;
      if (lateShowcase && (!appliedInitial || JSON.stringify(lateShowcase) !== JSON.stringify(cachedShowcase))) {
        applyShowcaseData(lateShowcase, heroEl, homeCategoryEl, spotlightEl, storyEl, founderCards, galleryCtx);
      }
    } catch (_) {
      if (!appliedInitial && cachedShowcase) {
        applyShowcaseData(cachedShowcase, heroEl, homeCategoryEl, spotlightEl, storyEl, founderCards, galleryCtx);
      }
      revealPendingShowcase();
    }
  }

  function initOurStoryReveal() {
    const storyEl = document.querySelector('.home-about');
    if (!storyEl || storyEl.dataset.lane4StoryObserved) return;
    storyEl.dataset.lane4StoryObserved = '1';
    storyEl.classList.add('lane4-story-revealed');

    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let initialized = false;

    const current = {
      storyOp: 1,
      subOp: 1,
      subX: 0,
      textOp: 1,
      textX: 0,
      headingOp: 1,
      headingX: 0,
      imgScale: 1,
      imgRot: 0,
      imgY: 0,
      innerOp: 1,
      innerY: 0
    };

    const target = {
      storyOp: 1,
      subOp: 1,
      subX: 0,
      textOp: 1,
      textX: 0,
      headingOp: 1,
      headingX: 0,
      imgScale: 1,
      imgRot: 0,
      imgY: 0,
      innerOp: 1,
      innerY: 0
    };

    function clamp01(v) {
      return v < 0 ? 0 : (v > 1 ? 1 : v);
    }

    function easeOutSine(t) {
      return Math.sin(clamp01(t) * Math.PI * 0.5);
    }

    function easeOutCubic(t) {
      const k = 1 - clamp01(t);
      return 1 - k * k * k;
    }

    function computeTargets() {
      if (reducedMotion) {
        target.storyOp = 1;
        target.subOp = 1;
        target.subX = 0;
        target.textOp = 1;
        target.textX = 0;
        target.headingOp = 1;
        target.headingX = 0;
        target.imgScale = 1;
        target.imgRot = 0;
        target.imgY = 0;
        target.innerOp = 1;
        target.innerY = 0;
        return;
      }

      const vh = window.innerHeight || document.documentElement.clientHeight || 800;
      const rect = storyEl.getBoundingClientRect();
      const boxW = Math.max(300, rect.width || window.innerWidth || 360);

      // Phase 1: sweep cleanly from EXTREME opposite edges as the section scrolls from bottom to focal reading zone
      const enterStart = vh * 0.98;
      const enterEnd = vh * 0.18;
      const rawEnter = clamp01((enterStart - rect.top) / Math.max(260, enterStart - enterEnd));

      // Gentle entrance curve keeps motion visibly alive through mid-viewport instead of finishing off-screen
      const enterSlide = easeOutSine(rawEnter);
      const subSlide = easeOutCubic(clamp01(rawEnter / 0.55));
      const imgSettle = easeOutCubic(clamp01(rawEnter / 0.72));
      const innerSettle = easeOutCubic(clamp01((rawEnter - 0.14) / 0.65));

      // Phase 2: continuous subtle opposite parallax drift once section scrolls up through and past center
      const exitSpan = Math.max(320, rect.height * 0.68 + enterEnd);
      const rawExit = clamp01((enterEnd - rect.top) / exitSpan);

      const extremeRightOffset = boxW * 1.05;
      const extremeLeftOffset = -boxW * 1.05;
      const exitDrift = boxW * 0.22 * rawExit;

      target.storyOp = clamp01(0.35 + rawEnter * 2.8);
      target.subOp = clamp01(0.15 + rawEnter * 2.2);
      target.subX = (1 - subSlide) * (-boxW * 0.75);

      // "Performance / gear" glides in from extreme right -> focal lockup -> gentle left parallax on exit
      target.textX = (1 - enterSlide) * extremeRightOffset - exitDrift;
      target.textOp = clamp01(0.2 + rawEnter * 1.6);

      // "for you" glides in from extreme left -> focal lockup -> gentle right parallax on exit
      target.headingX = (1 - enterSlide) * extremeLeftOffset + exitDrift;
      target.headingOp = clamp01(0.2 + rawEnter * 1.6);

      // Refined photo unfolding + gentle vertical parallax depth
      target.imgScale = 0.88 + imgSettle * 0.12;
      target.imgRot = (1 - imgSettle) * -8;
      target.imgY = (rawEnter - 0.5) * -10 + rawExit * -16;

      target.innerOp = clamp01(0.1 + innerSettle * 0.9);
      target.innerY = (1 - innerSettle) * 26;
    }

    function applyCssVars() {
      storyEl.style.setProperty('--l4-story-op', current.storyOp.toFixed(3));
      storyEl.style.setProperty('--l4-sub-op', current.subOp.toFixed(3));
      storyEl.style.setProperty('--l4-sub-x', current.subX.toFixed(2) + 'px');
      storyEl.style.setProperty('--l4-text-op', current.textOp.toFixed(3));
      storyEl.style.setProperty('--l4-text-x', current.textX.toFixed(2) + 'px');
      storyEl.style.setProperty('--l4-heading-op', current.headingOp.toFixed(3));
      storyEl.style.setProperty('--l4-heading-x', current.headingX.toFixed(2) + 'px');
      storyEl.style.setProperty('--l4-img-scale', current.imgScale.toFixed(4));
      storyEl.style.setProperty('--l4-img-rot', current.imgRot.toFixed(2) + 'deg');
      storyEl.style.setProperty('--l4-img-y', current.imgY.toFixed(2) + 'px');
      storyEl.style.setProperty('--l4-inner-op', current.innerOp.toFixed(3));
      storyEl.style.setProperty('--l4-inner-y', current.innerY.toFixed(2) + 'px');
    }

    function tick() {
      rafId = 0;
      computeTargets();

      if (!initialized || reducedMotion) {
        Object.assign(current, target);
        initialized = true;
        applyCssVars();
        return;
      }

      const damping = 0.14;
      let needsAnotherFrame = false;
      const keys = Object.keys(current);
      for (let i = 0; i < keys.length; i += 1) {
        const k = keys[i];
        const diff = target[k] - current[k];
        if (Math.abs(diff) > 0.08 || ((k.endsWith('Op') || k === 'imgScale') && Math.abs(diff) > 0.002)) {
          current[k] += diff * damping;
          needsAnotherFrame = true;
        } else {
          current[k] = target[k];
        }
      }

      applyCssVars();

      if (needsAnotherFrame) {
        rafId = requestAnimationFrame(tick);
      }
    }

    function scheduleUpdate() {
      if (rafId) return;
      rafId = requestAnimationFrame(tick);
    }

    tick();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    document.addEventListener('scroll', scheduleUpdate, { passive: true, capture: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      initLinkPrefetcher();
      ensureNavModule();
      initOurStoryReveal();
      hydrateShowcase();
    });
  } else {
    initLinkPrefetcher();
    ensureNavModule();
    initOurStoryReveal();
    hydrateShowcase();
  }
})();

