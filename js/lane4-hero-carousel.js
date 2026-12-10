/**
 * LANE4 Homepage Hero Sale & Featured Carousel
 * Smooth architectural transitions, real-time progress indicator,
 * touch swipe, keyboard controls, and live Firestore price sync.
 */
(function () {
  function formatInrShort(paise) {
    return `₹${Math.round(Number(paise || 0) / 100).toLocaleString('en-IN')}`;
  }

  function pad2(n) {
    return n < 10 ? `0${n}` : `${n}`;
  }

  let activeCarouselCleanup = null;

  function initHeroCarousel() {
    const root = document.getElementById('lane4-hero-carousel');
    if (!root) return;

    if (typeof activeCarouselCleanup === 'function') {
      activeCarouselCleanup();
      activeCarouselCleanup = null;
    }

    const abortCtrl = typeof AbortController === 'function' ? new AbortController() : null;
    const listenerOpts = abortCtrl ? { signal: abortCtrl.signal } : undefined;
    const slides = Array.from(root.querySelectorAll('.lane4-hc-slide'));
    const dots = Array.from(root.querySelectorAll('.lane4-hc-dot'));
    const prevBtn = root.querySelector('.lane4-hc-arrow--prev');
    const nextBtn = root.querySelector('.lane4-hc-arrow--next');
    const counterEl = document.getElementById('lane4-hc-counter');
    const saleTextEl = document.getElementById('lane4-hc-sale-ticker-text');
    if (!slides.length) return;
    root.classList.toggle('is-single-slide', slides.length <= 1);

    let current = 0;
    let timerId = null;
    const INTERVAL_MS = 5500;
    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function updateTickerForSlide(slideEl) {
      if (!saleTextEl || !slideEl) return;
      const ticker = slideEl.getAttribute('data-ticker');
      if (!ticker) return;
      const parts = ticker.split(' — ');
      saleTextEl.textContent = '';
      if (parts.length > 1) {
        const strong = document.createElement('strong');
        strong.textContent = parts[0];
        saleTextEl.appendChild(strong);
        saleTextEl.appendChild(document.createTextNode(` — ${parts.slice(1).join(' — ')}`));
      } else {
        saleTextEl.textContent = ticker;
      }
    }

    function goTo(index) {
      const nextIdx = ((index % slides.length) + slides.length) % slides.length;
      slides.forEach((s, i) => {
        const active = i === nextIdx;
        s.classList.toggle('is-active', active);
        s.setAttribute('aria-hidden', active ? 'false' : 'true');
      });
      dots.forEach((d, i) => {
        const active = i === nextIdx;
        d.classList.toggle('is-active', active);
        d.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      if (counterEl) {
        counterEl.textContent = `${pad2(nextIdx + 1)} / ${pad2(slides.length)}`;
      }
      updateTickerForSlide(slides[nextIdx]);
      current = nextIdx;
    }

    function stopAuto() {
      if (timerId) {
        clearInterval(timerId);
        timerId = null;
      }
    }

    function startAuto() {
      if (reducedMotion || slides.length <= 1) return;
      if (timerId) clearInterval(timerId);
      timerId = setInterval(() => {
        goTo(current + 1);
      }, INTERVAL_MS);
    }

    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        goTo(current - 1);
        startAuto();
      }, listenerOpts);
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        goTo(current + 1);
        startAuto();
      }, listenerOpts);
    }

    dots.forEach((dot, idx) => {
      dot.addEventListener('click', () => {
        goTo(idx);
        startAuto();
      }, listenerOpts);
    });

    root.addEventListener('mouseenter', stopAuto, listenerOpts);
    root.addEventListener('mouseleave', startAuto, listenerOpts);
    root.addEventListener('focusin', stopAuto, listenerOpts);
    root.addEventListener('focusout', startAuto, listenerOpts);

    root.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goTo(current - 1);
        startAuto();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goTo(current + 1);
        startAuto();
      }
    }, listenerOpts);

    let touchStartX = 0;
    let touchStartY = 0;
    const viewport = root.querySelector('.lane4-hc-viewport') || root;
    viewport.addEventListener('touchstart', (e) => {
      if (!e.touches || !e.touches[0]) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }, abortCtrl ? { passive: true, signal: abortCtrl.signal } : { passive: true });

    viewport.addEventListener('touchend', (e) => {
      if (!e.changedTouches || !e.changedTouches[0]) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) goTo(current + 1);
        else goTo(current - 1);
        startAuto();
      }
    }, abortCtrl ? { passive: true, signal: abortCtrl.signal } : { passive: true });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopAuto();
      else startAuto();
    }, listenerOpts);

    activeCarouselCleanup = () => {
      stopAuto();
      if (abortCtrl) abortCtrl.abort();
    };

    // Live-sync slide pricing & savings directly from Firestore via /api/products (non-blocking)
    if (typeof window.lane4ApiRequest === 'function') {
      window.lane4ApiRequest('/products?limit=200').then(res => {
        const products = (res && res.data && res.data.products) || (Array.isArray(res && res.data) ? res.data : []);
        if (!Array.isArray(products) || !products.length) return;

        const bySlug = new Map();
        products.forEach(p => {
          if (p && p.slug && p.isPublished !== false && !p.isDeleted) {
            bySlug.set(p.slug, p);
          }
        });

        slides.forEach(slide => {
          const slug = slide.getAttribute('data-slug');
          if (!slug) return;
          const p = bySlug.get(slug);
          if (!p) return;

          const isCustomEl = (el, attr) => Boolean(el && el.getAttribute(attr) === '1');

          // Keep Slide 2 combo summary formatted cleanly across both combo products
          if (slug === 'surge-orbit-cap-velocity-mirror-combo') {
            const clearCombo = bySlug.get('surge-orbit-cap-velocity-clear-combo');
            const minPaise = clearCombo
              ? Math.min(p.salePricePaise || p.regularPricePaise, clearCombo.salePricePaise || clearCombo.regularPricePaise)
              : (p.salePricePaise || p.regularPricePaise);
            const savePaise = Math.max(0, (p.regularPricePaise || 0) - (p.salePricePaise || 0));
            const priceEl = slide.querySelector('[data-price]');
            const mrpEl = slide.querySelector('[data-mrp]');
            const saveEl = slide.querySelector('[data-save-label]');
            if (priceEl && !isCustomEl(priceEl, 'data-custom-price') && minPaise > 0) {
              priceEl.textContent = `From ${formatInrShort(minPaise)}`;
              priceEl.style.display = '';
            }
            if (mrpEl && !isCustomEl(mrpEl, 'data-custom-mrp') && clearCombo && clearCombo.regularPricePaise) {
              mrpEl.textContent = formatInrShort(clearCombo.regularPricePaise);
              mrpEl.style.display = '';
            }
            if (saveEl && !isCustomEl(saveEl, 'data-custom-save') && savePaise > 0) {
              saveEl.textContent = `Bundle & Save ${formatInrShort(savePaise)}`;
              saveEl.style.display = '';
            }
            return;
          }

          const regPaise = p.regularPricePaise || 0;
          const salePaise = p.salePricePaise || regPaise;
          const hasDiscount = regPaise > 0 && salePaise > 0 && salePaise < regPaise;
          const priceEl = slide.querySelector('[data-price]');
          const mrpEl = slide.querySelector('[data-mrp]');
          const badgeEl = slide.querySelector('[data-badge]');
          const saveEl = slide.querySelector('[data-save-label]');

          if (priceEl && !isCustomEl(priceEl, 'data-custom-price') && salePaise > 0) {
            priceEl.textContent = formatInrShort(salePaise);
            priceEl.style.display = '';
          }
          if (mrpEl && !isCustomEl(mrpEl, 'data-custom-mrp')) {
            if (hasDiscount) {
              mrpEl.textContent = formatInrShort(regPaise);
              mrpEl.style.display = '';
            } else {
              mrpEl.style.display = 'none';
            }
          }
          if (hasDiscount) {
            const pct = Math.round(((regPaise - salePaise) / regPaise) * 100);
            const save = formatInrShort(regPaise - salePaise);
            if (badgeEl && !isCustomEl(badgeEl, 'data-custom-badge') && !badgeEl.textContent.trim()) {
              badgeEl.textContent = `LAUNCH OFFER · ${pct}% OFF`;
              badgeEl.style.display = '';
            }
            if (saveEl && !isCustomEl(saveEl, 'data-custom-save') && slug !== 'mirror-racing-goggles') {
              saveEl.textContent = `Save ${save} · Limited Launch Price`;
              saveEl.style.display = '';
            }
          }
        });
      }).catch(() => {});
    }

    goTo(0);
    startAuto();
  }

  window.LANE4 = window.LANE4 || {};
  window.LANE4.refreshHeroCarousel = initHeroCarousel;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initHeroCarousel);
  } else {
    initHeroCarousel();
  }
})();
