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
      s.src = window.LANE4.resolveAssetUrl('js/lane4-nav.js?v=1.3');
      s.defer = true;
      document.head.appendChild(s);
    } catch (_) {}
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

  async function hydrateShowcase() {
    const spotlightEl = document.querySelector('.home-product');
    const storyEl = document.querySelector('.home-about');
    const founderCards = document.querySelectorAll('.about-team .at-wrapper .at-card');
    if (!spotlightEl && !storyEl && !founderCards.length) return;
    if (typeof window.lane4ApiRequest !== 'function') return;

    try {
      const res = await window.lane4ApiRequest('/config/public');
      const showcase = res && res.data && res.data.store && res.data.store.showcase;
      if (!showcase) return;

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
    } catch (_) {
      // Silently preserve static markup when API is unavailable
    }
  }

  function initOurStoryReveal() {
    const storyEl = document.querySelector('.home-about');
    if (!storyEl || storyEl.dataset.lane4StoryObserved) return;
    storyEl.dataset.lane4StoryObserved = '1';
    storyEl.classList.add('lane4-story-revealed');

    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafPending = false;

    function clamp01(v) {
      return v < 0 ? 0 : (v > 1 ? 1 : v);
    }

    function easeOutQuad(t) {
      return 1 - (1 - t) * (1 - t);
    }

    function updateStoryMotion() {
      rafPending = false;
      if (reducedMotion) {
        storyEl.style.setProperty('--l4-story-op', '1');
        storyEl.style.setProperty('--l4-text-x', '0%');
        storyEl.style.setProperty('--l4-heading-x', '0%');
        storyEl.style.setProperty('--l4-sub-x', '0%');
        storyEl.style.setProperty('--l4-img-scale', '1');
        storyEl.style.setProperty('--l4-img-rot', '0deg');
        return;
      }

      const vh = window.innerHeight || document.documentElement.clientHeight || 800;
      const vw = window.innerWidth || document.documentElement.clientWidth || 1200;
      const rect = storyEl.getBoundingClientRect();

      // Span full visible scroll travel through the section so motion stays active while reading
      const startTop = vh * 0.98;
      const endTop = -Math.max(320, rect.height * 0.55);
      const p = clamp01((startTop - rect.top) / Math.max(400, startTop - endTop));

      const glide = easeOutQuad(clamp01(p / 0.72));
      const drift = vw > 767 ? clamp01((p - 0.72) / 0.28) * -2.2 : 0;

      const op = clamp01(0.25 + p * 3.0);
      const textX = (1 - glide) * 22 + drift;
      const headingX = (1 - glide) * -32 + (drift * -0.8);
      const subX = (1 - easeOutQuad(clamp01(p / 0.45))) * -14;
      const imgScale = 0.88 + easeOutQuad(clamp01(p / 0.55)) * 0.12;
      const imgRot = (1 - easeOutQuad(clamp01(p / 0.55))) * -9;

      storyEl.style.setProperty('--l4-story-op', op.toFixed(3));
      storyEl.style.setProperty('--l4-text-x', textX.toFixed(2) + '%');
      storyEl.style.setProperty('--l4-heading-x', headingX.toFixed(2) + '%');
      storyEl.style.setProperty('--l4-sub-x', subX.toFixed(2) + '%');
      storyEl.style.setProperty('--l4-img-scale', imgScale.toFixed(4));
      storyEl.style.setProperty('--l4-img-rot', imgRot.toFixed(2) + 'deg');
    }

    function scheduleUpdate() {
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(updateStoryMotion);
    }

    updateStoryMotion();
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

