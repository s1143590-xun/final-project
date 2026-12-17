/**
 * 台灣油電／電動車碳排比較器 — 互動控制器、Chart.js 圖表重繪與 SVG 能量流向控制
 */

(function () {
  const DATA = window.TW_CARBON_DATA;
  const CALC = window.TWCarbonCalculator;
  const IS_EN = (document.documentElement.lang || '').toLowerCase().startsWith('en');

  const txt = (obj, field) => (obj ? (IS_EN && obj[`${field}En`] != null ? obj[`${field}En`] : obj[field]) : '');

  function sfIcon(name, extraClass = '') {
    const id = `sf-${name.replace(/\./g, '-')}`;
    const cls = extraClass ? `sf-icon ${extraClass}` : 'sf-icon';
    return `<svg class="${cls}" aria-hidden="true"><use href="#${id}"></use></svg>`;
  }

  // 應用程式狀態
  const state = {
    activeTab: 'home',
    theme: 'dark',
    iceId: 'cc_gas',
    hevId: 'cc_hybrid',
    bevId: 'model_y',
    annualKm: 15000,
    years: 8,
    cityRatio: 60,
    gasPrice: 29.5,
    homeElecPrice: 3.5,
    fastElecPrice: 9.0,
    homeChargeRatio: 75,
    touEnabled: false,
    touOffPeakRatio: 80,
    realWorldFlags: {
      summerAc: false,
      mountain: false,
      fullLoad: false
    },
    batteryMfgFactor: 80,
    bevBatteryKwh: 60.0,
    gridFactor: DATA.constants.gridFactor2026,
    roadMode: 'city'
  };

  let carbonBarChart = null;
  let costBarChart = null;
  let tcoBreakdownChart = null;
  let lcaLineChart = null;
  let lcaEvalCache = null;
  const lcaScrub = { hoverWanKm: null, pinnedWanKm: null };
  let toastTimer = null;
  let hasCompletedInitialRender = false;
  let isProgrammaticScroll = false;
  let programmaticScrollTimer = null;
  let windowScrollRaf = null;
  let syncScrollNow = null;
  const numberAnimState = new Map();
  const chartEntrance = {
    kpiEntered: false,
    barsEntered: false,
    barsAnimating: false,
    lcaEntered: false,
    lcaProgress: 0,
    lcaRafId: null
  };
  let latestCalcSnapshot = null;
  let triggerMobileStoryAutoplay = null;
  let updateArchPkSummary = null;
  let stopStepFlowPlayback = null;

  function renderVehicleMedia(vehicle) {
    if (vehicle && vehicle.image) {
      return `<img class="car-studio-img" src="${escapeHtml(vehicle.image)}" alt="${escapeHtml(txt(vehicle, 'name'))}" decoding="async" />`;
    }
    return renderCarSilhouetteSvg(vehicle?.bodyStyle, vehicle?.category || 'ice');
  }

  // Bespoke Dark-Studio Vehicle Side-Profile SVG Illustrations
  function renderCarSilhouetteSvg(bodyStyle, category) {
    const accent = category === 'bev'
      ? '#30d158'
      : (category === 'hev' ? '#2997ff' : '#98989d');
    const style = bodyStyle || (category === 'bev' ? 'fastback' : (category === 'hev' ? 'crossover' : 'suv'));
    const profiles = {
      crossover: {
        body: 'M 20 44 L 22 33 C 24 28 31 25 46 23 L 68 13 C 80 10 108 10 124 14 L 146 24 C 158 25 164 29 165 36 L 165 44 Z',
        glass: 'M 54 23 L 72 15 C 83 13 106 13 119 16 L 136 24 Z',
        wheels: [48, 134]
      },
      suv: {
        body: 'M 18 44 L 20 32 C 22 27 30 24 46 22 L 62 11 C 78 9 116 9 136 12 L 154 22 C 162 24 166 29 166 36 L 166 44 Z',
        glass: 'M 52 22 L 66 13 C 80 12 114 12 132 14 L 146 22 Z',
        wheels: [46, 136]
      },
      sedan: {
        body: 'M 16 44 L 18 35 C 21 30 32 27 50 25 L 74 15 C 88 12 112 13 128 18 L 148 26 C 160 28 166 32 166 38 L 166 44 Z',
        glass: 'M 58 25 L 78 17 C 90 15 110 16 124 20 L 138 25 Z',
        wheels: [48, 135]
      },
      'compact-suv': {
        body: 'M 24 44 L 26 33 C 28 28 35 25 48 23 L 68 13 C 82 11 108 11 124 15 L 142 24 C 154 26 160 30 160 36 L 160 44 Z',
        glass: 'M 55 23 L 72 15 C 84 14 106 14 120 17 L 134 24 Z',
        wheels: [51, 130]
      },
      fastback: {
        body: 'M 17 44 L 19 34 C 22 29 33 25 50 23 L 76 12 C 92 9 114 11 134 19 L 154 25 C 162 27 166 31 166 37 L 166 44 Z',
        glass: 'M 56 23 L 78 14 C 93 12 112 14 130 20 L 144 24 Z',
        wheels: [47, 135]
      },
      'ev-suv': {
        body: 'M 18 44 L 20 33 C 23 27 32 24 47 22 L 66 12 C 82 10 116 10 134 14 L 152 23 C 161 25 166 30 166 36 L 166 44 Z',
        glass: 'M 53 22 L 70 14 C 84 12 114 13 130 16 L 144 23 Z',
        wheels: [47, 136]
      }
    };
    const p = profiles[style] || profiles.crossover;
    const [w1, w2] = p.wheels;
    return `
      <svg class="car-sil-svg" viewBox="0 0 180 60" fill="none" aria-hidden="true">
        <line x1="16" y1="52" x2="164" y2="52" stroke="${accent}" stroke-opacity="0.28" stroke-width="1.2" stroke-linecap="round"/>
        <path d="${p.body}" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-opacity="0.58" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="${p.glass}" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-opacity="0.48" stroke-width="1.15" stroke-linejoin="round"/>
        <line x1="21" y1="33" x2="31" y2="32" stroke="${accent}" stroke-width="2.2" stroke-linecap="round"/>
        <line x1="154" y1="31" x2="164" y2="32" stroke="${accent}" stroke-opacity="0.72" stroke-width="1.8" stroke-linecap="round"/>
        <circle cx="${w1}" cy="44" r="9.2" fill="var(--bg-body, #0d0d10)" stroke="currentColor" stroke-opacity="0.78" stroke-width="2.2"/>
        <circle cx="${w1}" cy="44" r="3.6" fill="${accent}" fill-opacity="0.88"/>
        <circle cx="${w2}" cy="44" r="9.2" fill="var(--bg-body, #0d0d10)" stroke="currentColor" stroke-opacity="0.78" stroke-width="2.2"/>
        <circle cx="${w2}" cy="44" r="3.6" fill="${accent}" fill-opacity="0.88"/>
      </svg>`;
  }

  function renderForestAnalogy(elId, savedKg, trees) {
    const el = document.getElementById(elId);
    if (!el) return;
    const totalSlots = 7;
    const filled = savedKg <= 0 ? 0 : Math.min(totalSlots, Math.max(1, Math.round(trees / 22)));
    const hsrTrips = Math.max(0, Math.round(savedKg / 11)); // ~11 kg CO2e per Taipei-Kaohsiung HSR single trip
    let icons = '';
    for (let i = 0; i < totalSlots; i++) {
      icons += `<span class="${i < filled ? '' : 'tree-dim'}">${sfIcon('tree.fill')}</span>`;
    }
    const analogyText = IS_EN
      ? (hsrTrips > 0 ? `≈ ${formatNum(hsrTrips)} HSR trips` : 'Baseline parity')
      : (hsrTrips > 0 ? `≈ 高鐵北高 ${formatNum(hsrTrips)} 趟` : '與基準相當');
    el.innerHTML = `<span class="kpi-forest-icons">${icons}</span><span class="kpi-analogy-text">${analogyText}</span>`;
  }

  function finishLcaEntranceImmediately() {
    if (chartEntrance.lcaRafId) {
      cancelAnimationFrame(chartEntrance.lcaRafId);
      chartEntrance.lcaRafId = null;
    }
    chartEntrance.lcaEntered = true;
    chartEntrance.lcaProgress = 1;
  }

  function getVehicleById(id) {
    return DATA.vehicles.find(v => v.id === id) || DATA.vehicles[0];
  }

  function formatNum(num, digits = 0) {
    return Number(num).toLocaleString(IS_EN ? 'en-US' : 'zh-TW', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    });
  }

  function formatCompactKmEn(kmVal) {
    const k = kmVal / 1000;
    return Number.isInteger(Math.round(k * 10) / 10) && Math.abs(k - Math.round(k)) < 0.05
      ? `${Math.round(k)}k km`
      : `${k.toFixed(1)}k km`;
  }

  function animateElNumber(el, stateKey, targetValue, formatter, opts = false) {
    if (!el) return;
    const isObj = opts && typeof opts === 'object';
    const instant = isObj ? Boolean(opts.instant) : Boolean(opts);
    const duration = isObj && Number.isFinite(opts.duration) ? opts.duration : 260;
    const fromZero = isObj && Boolean(opts.fromZero);

    const prev = numberAnimState.get(stateKey) || { current: targetValue, rafId: null };
    if (prev.rafId) {
      cancelAnimationFrame(prev.rafId);
      prev.rafId = null;
    }

    if (instant || (!hasCompletedInitialRender && !fromZero) || prefersReducedMotion()) {
      prev.current = targetValue;
      numberAnimState.set(stateKey, prev);
      el.textContent = formatter(targetValue);
      return;
    }

    const startVal = fromZero ? 0 : (Number.isFinite(prev.current) ? prev.current : targetValue);
    const diff = targetValue - startVal;
    if (Math.abs(diff) < 0.0005 || (!fromZero && Math.abs(diff) < 0.5)) {
      prev.current = targetValue;
      numberAnimState.set(stateKey, prev);
      el.textContent = formatter(targetValue);
      return;
    }

    const startTime = performance.now();

    function tick(now) {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = startVal + diff * eased;
      prev.current = val;
      el.textContent = formatter(val);
      if (t < 1) {
        prev.rafId = requestAnimationFrame(tick);
      } else {
        prev.current = targetValue;
        prev.rafId = null;
        el.textContent = formatter(targetValue);
      }
    }

    numberAnimState.set(stateKey, prev);
    prev.rafId = requestAnimationFrame(tick);
  }

  function animateNumber(id, targetValue, formatter, opts = false) {
    animateElNumber(document.getElementById(id), id, targetValue, formatter, opts);
  }

  let toastHideTimer = null;

  function showToast(msg) {
    const el = document.getElementById('appToast');
    const textEl = document.getElementById('appToastText');
    if (!el || !textEl) return;
    if (typeof window.liquidGlass === 'function') {
      el.classList.add('lg-glass');
      ensureGlassActive(el, PILL_GLASS_OPTS);
    }
    textEl.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    clearTimeout(toastHideTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove('show');
      toastHideTimer = setTimeout(() => {
        glassInstances.get(el)?.pause?.();
      }, 360);
    }, 2800);
  }

  // 取得目前 CSS 主題對應之 Apple Midnight Hardware Gallery 圖表色彩
  function getChartThemeColors() {
    const isLight = state.theme === 'light';
    return {
      ice: isLight ? '#6e6e73' : '#86868b',
      iceFill: isLight ? 'rgba(110, 110, 115, 0.72)' : 'rgba(134, 134, 139, 0.72)',
      hev: isLight ? '#0066cc' : '#2997ff',
      hevFill: isLight ? 'rgba(0, 102, 204, 0.78)' : 'rgba(41, 151, 255, 0.78)',
      bev: isLight ? '#1d8348' : '#30d158',
      bevFill: isLight ? 'rgba(29, 131, 72, 0.80)' : 'rgba(48, 209, 88, 0.80)',
      grid: isLight ? 'rgba(29, 29, 31, 0.07)' : 'rgba(255, 255, 255, 0.07)',
      tick: isLight ? '#515154' : '#86868b',
      amber: isLight ? '#b25000' : '#ffd500'
    };
  }

  // ==========================================================================
  // Apple Preferences & Liquid Glass / Spring Motion Helpers
  // ==========================================================================
  const glassInstances = new Map();
  const glassPendingOpts = new WeakMap();
  const reducedMotionMql = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reducedTransparencyMql = window.matchMedia ? window.matchMedia('(prefers-reduced-transparency: reduce)') : null;

  function prefersReducedMotion() {
    return Boolean(reducedMotionMql && reducedMotionMql.matches);
  }

  function prefersReducedTransparency() {
    return Boolean(reducedTransparencyMql && reducedTransparencyMql.matches);
  }

  const PILL_GLASS_OPTS = {
    scale: -168,
    chroma: 2,
    border: 0.11,
    mapBlur: 11,
    blur: 2,
    saturate: 1.15,
    fallbackBlur: 22,
    fallbackSaturate: 1.65
  };

  const CARD_GLASS_OPTS = {
    scale: -156,
    chroma: 2,
    border: 0.08,
    mapBlur: 14,
    blur: 2.5,
    saturate: 1.15,
    fallbackBlur: 18,
    fallbackSaturate: 1.55
  };

  function ensureGlassActive(el, opts) {
    if (!el || typeof window.liquidGlass !== 'function') return null;
    let inst = glassInstances.get(el);
    if (!inst) {
      inst = window.liquidGlass(el, opts);
      glassInstances.set(el, inst);
    } else if (typeof inst.resume === 'function') {
      inst.resume();
    }
    return inst;
  }

  const glassVisibleEls = new Set();

  const glassViewportObserver = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(entries => {
        entries.forEach(entry => {
          const el = entry.target;
          if (entry.isIntersecting) {
            glassVisibleEls.add(el);
            if (!document.hidden) {
              const opts = glassPendingOpts.get(el);
              if (opts) ensureGlassActive(el, opts);
              else glassInstances.get(el)?.resume?.();
            }
          } else {
            glassVisibleEls.delete(el);
            glassInstances.get(el)?.pause?.();
          }
        });
      }, {
        rootMargin: '120px 0px',
        threshold: 0
      })
    : null;

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      glassInstances.forEach(inst => inst.pause?.());
    } else {
      glassInstances.forEach((inst, el) => {
        if (!glassViewportObserver || glassVisibleEls.has(el) || el.classList.contains('nav-container')) {
          inst.resume?.();
        }
      });
    }
  });

  function attachLiquidGlass(elements, opts, immediate = false) {
    if (typeof window.liquidGlass !== 'function') return;
    elements.forEach(el => {
      if (!el) return;
      el.classList.add('lg-glass');
      glassPendingOpts.set(el, opts);
      if (immediate || !glassViewportObserver) {
        ensureGlassActive(el, opts);
      } else {
        glassViewportObserver.observe(el);
      }
    });
  }

  function destroyGlassIn(container) {
    if (!container) return;
    container.querySelectorAll('.lg-glass').forEach(el => {
      if (glassViewportObserver) glassViewportObserver.unobserve(el);
      glassPendingOpts.delete(el);
      const inst = glassInstances.get(el);
      if (inst) {
        inst.destroy();
        glassInstances.delete(el);
      }
    });
  }

  function refreshGlassIn(container) {
    if (!container) return;
    container.querySelectorAll('.lg-glass').forEach(el => {
      const inst = glassInstances.get(el);
      if (inst) inst.refresh();
    });
  }

  function initAllLiquidGlass() {
    attachLiquidGlass(
      document.querySelectorAll('.nav-container'),
      PILL_GLASS_OPTS,
      true
    );
    attachLiquidGlass(
      document.querySelectorAll('.handoff-pill, .pricing-capsule, .tco-years-badge, .myth-score-pill, .visual-live-pill'),
      PILL_GLASS_OPTS
    );
    attachLiquidGlass(
      document.querySelectorAll(
        '.story-stage-card, .scenario-bar, .controls-panel, .kpi-card, .tco-card, .tco-table-card, .chart-card, .verdict-banner, .report-export-bar, .visual-co2-card, .gw-detector, .vehicle-card, .arch-flow-card, .arch-pk-bar, .myth-card, .lca-top-controls .card, .crossover-badge-card, .formula-grid .card'
      ),
      CARD_GLASS_OPTS
    );
  }

  const DROPLET_LENS_OPTS = {
    scale: -28,
    chroma: 3,
    border: 0.12,
    mapBlur: 3.8,
    blur: 0.12,
    saturate: 1.45,
    interiorAlpha: 0.995,
    useLayoutBox: true,
    fallbackBlur: 0,
    skipFallbackBackdrop: true
  };

  const SLIDER_GLASS_OPTS = {
    scale: -52,
    chroma: 5,
    border: 0.15,
    mapBlur: 4.5,
    blur: 0.15,
    saturate: 1.55,
    interiorAlpha: 0.98,
    useLayoutBox: true,
    fallbackBlur: 0,
    skipFallbackBackdrop: true
  };

  // iOS 26-style Liquid Glass droplet spring + 1:1 drag scrubbing for segmented capsules
  function createSegmentedSpring(containerEl, indicatorElOrNull, activeSelector, itemSelector) {
    if (!containerEl) {
      return { update: () => {}, refresh: () => {} };
    }

    containerEl.classList.add('has-spring');

    let indicatorEl = indicatorElOrNull || containerEl.querySelector(':scope > .seg-indicator');
    if (!indicatorEl) {
      indicatorEl = document.createElement('span');
      indicatorEl.className = 'seg-indicator';
      indicatorEl.setAttribute('aria-hidden', 'true');
      containerEl.prepend(indicatorEl);
    }

    let lensEl = containerEl.querySelector(':scope > .seg-lens');
    if (!lensEl) {
      lensEl = document.createElement('span');
      lensEl.className = 'seg-lens';
      lensEl.setAttribute('aria-hidden', 'true');
      containerEl.appendChild(lensEl);
    }

    const lensGlass = typeof window.liquidGlass === 'function'
      ? window.liquidGlass(lensEl, DROPLET_LENS_OPTS)
      : null;

    const damping = 0.78;
    const response = 0.36;
    const omega = (2 * Math.PI) / response;

    const liftDamping = 0.86;
    const liftOmega = (2 * Math.PI) / 0.22;

    const dragDamping = 0.94;
    const dragOmega = (2 * Math.PI) / 0.085;

    const s = { x: 0, y: 0, w: 0, h: 0, vx: 0, vy: 0, vw: 0, vh: 0 };
    const t = { x: 0, y: 0, w: 0, h: 0 };
    let lift = 0;
    let vLift = 0;
    let ready = false;
    let hasActive = false;
    let currentActiveEl = null;
    let rafId = null;
    let lastTime = 0;
    let lastLensW = 0;
    let lastLensH = 0;
    let liftHoldUntil = 0;
    let isPressed = false;
    let isDragging = false;
    let dragCandidateEl = null;
    let subtleFlight = false;
    let suppressNextClickUntil = 0;

    function getItems() {
      return Array.from(containerEl.querySelectorAll(itemSelector));
    }

    function measureBox(el) {
      return {
        x: el.offsetLeft,
        y: el.offsetTop,
        w: el.offsetWidth,
        h: el.offsetHeight
      };
    }

    function syncLensLayoutSize(w, h) {
      // Size lens DOM box to lifted droplet footprint so Chromium SVG map
      // stays aligned on all 4 edges with clear legible interior text.
      const targetW = Math.max(24, Math.round(w * 1.12));
      const targetH = Math.max(20, Math.round(h * 1.18));
      if (Math.abs(targetW - lastLensW) > 1 || Math.abs(targetH - lastLensH) > 1) {
        lastLensW = targetW;
        lastLensH = targetH;
        lensEl.style.width = `${targetW}px`;
        lensEl.style.height = `${targetH}px`;
        if (lensGlass && typeof lensGlass.refresh === 'function') {
          lensGlass.refresh();
        }
      }
    }

    let magnifiedItemEl = null;
    function syncFallbackMagnification(targetEl, magAmount) {
      if (lensGlass && lensGlass.supported) return;
      if (!targetEl || magAmount <= 0.004) {
        if (magnifiedItemEl) {
          magnifiedItemEl.style.removeProperty('--lens-mag');
          magnifiedItemEl.classList.remove('is-lens-magnified');
          magnifiedItemEl = null;
        }
        return;
      }
      if (magnifiedItemEl && magnifiedItemEl !== targetEl) {
        magnifiedItemEl.style.removeProperty('--lens-mag');
        magnifiedItemEl.classList.remove('is-lens-magnified');
      }
      magnifiedItemEl = targetEl;
      targetEl.classList.add('is-lens-magnified');
      targetEl.style.setProperty('--lens-mag', (1 + 0.075 * magAmount).toFixed(4));
    }

    function setLensTargetHighlight(el) {
      getItems().forEach(item => {
        item.classList.toggle('is-lens-target', Boolean(el && item === el));
      });
    }

    function applyStyles() {
      const safeLift = Math.max(0, Math.min(1.15, lift));
      const showPill = hasActive || isDragging || isPressed || safeLift > 0.004;

      containerEl.classList.toggle('has-active', showPill);

      indicatorEl.style.setProperty('--seg-x', `${s.x.toFixed(2)}px`);
      indicatorEl.style.setProperty('--seg-y', `${s.y.toFixed(2)}px`);
      indicatorEl.style.setProperty('--seg-w', `${s.w.toFixed(2)}px`);
      indicatorEl.style.setProperty('--seg-h', `${s.h.toFixed(2)}px`);

      const restAlpha = showPill ? Math.max(0.08, 1 - Math.min(1, safeLift) * 0.9) : 0;
      indicatorEl.style.setProperty('--seg-rest-alpha', restAlpha.toFixed(3));

      if (!lastLensW || !lastLensH) {
        lensEl.classList.remove('is-active');
        lensEl.style.opacity = '0';
        lensEl.style.visibility = 'hidden';
        syncFallbackMagnification(null, 0);
        return;
      }

      const lensOpacity = Math.max(0, Math.min(1, safeLift));
      if (lensOpacity <= 0.004) {
        lensEl.classList.remove('is-active');
        lensEl.style.opacity = '0';
        lensEl.style.visibility = 'hidden';
        lensGlass?.pause?.();
        syncFallbackMagnification(null, 0);
        return;
      }

      lensEl.classList.add('is-active');
      lensGlass?.resume?.();
      syncFallbackMagnification(dragCandidateEl || currentActiveEl, lensOpacity);

      const vxNorm = Math.min(1, Math.abs(s.vx) / 1300);
      const vyNorm = Math.min(1, Math.abs(s.vy) / 950);
      const desiredW = s.w * (1 + 0.12 * lensOpacity + 0.11 * vxNorm - 0.03 * vyNorm);
      const desiredH = s.h * (1 + 0.18 * lensOpacity + 0.06 * vyNorm - 0.05 * vxNorm);

      const scaleX = Math.max(0.3, Math.min(2.2, desiredW / lastLensW));
      const scaleY = Math.max(0.5, Math.min(2.0, desiredH / lastLensH));

      const cx = s.x + s.w * 0.5;
      const cy = s.y + s.h * 0.5;
      const tx = cx - lastLensW * 0.5;
      const ty = cy - lastLensH * 0.5;

      lensEl.style.visibility = 'visible';
      lensEl.style.opacity = lensOpacity.toFixed(3);
      lensEl.style.transform =
        `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) ` +
        `scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)})`;
    }

    function stepSpring(val, vel, target, kOmega, kDamping, dt) {
      const acc = -2 * kDamping * kOmega * vel - kOmega * kOmega * (val - target);
      const nextVel = vel + acc * dt;
      const nextVal = val + nextVel * dt;
      return [nextVal, nextVel];
    }

    function findNearestItem(cx, cy) {
      const items = getItems();
      let best = null;
      let bestDist = Infinity;
      for (const item of items) {
        if (item.offsetWidth === 0) continue;
        const icx = item.offsetLeft + item.offsetWidth * 0.5;
        const icy = item.offsetTop + item.offsetHeight * 0.5;
        const dyWeight = Math.abs(cy - icy) > item.offsetHeight * 0.65 ? 2.4 : 0.35;
        const d = Math.hypot(cx - icx, (cy - icy) * dyWeight);
        if (d < bestDist) {
          bestDist = d;
          best = item;
        }
      }
      return best;
    }

    function rubberbandOffset(dist, dim = 40) {
      return (dist * dim * 0.55) / (dist + dim * 0.55);
    }

    function tick(now) {
      const rawDt = Math.min((now - lastTime) / 1000, 0.032);
      lastTime = now;
      const subSteps = Math.max(1, Math.ceil(rawDt / 0.01));
      const dt = rawDt / subSteps;

      const curOmega = isDragging ? dragOmega : omega;
      const curDamping = isDragging ? dragDamping : damping;

      const geomSettled =
        Math.abs(s.x - t.x) < 0.3 && Math.abs(s.vx) < 2.5 &&
        Math.abs(s.y - t.y) < 0.3 && Math.abs(s.vy) < 2.5 &&
        Math.abs(s.w - t.w) < 0.3 && Math.abs(s.vw) < 2.5 &&
        Math.abs(s.h - t.h) < 0.3 && Math.abs(s.vh) < 2.5;

      const movingVisibly =
        Math.abs(s.x - t.x) > 3 || Math.abs(s.y - t.y) > 3 ||
        Math.hypot(s.vx, s.vy) > 36;

      const wantsLift =
        isDragging ||
        isPressed ||
        now < liftHoldUntil ||
        (!subtleFlight && movingVisibly);
      const targetLift = wantsLift ? 1 : 0;

      for (let i = 0; i < subSteps; i++) {
        [s.x, s.vx] = stepSpring(s.x, s.vx, t.x, curOmega, curDamping, dt);
        [s.y, s.vy] = stepSpring(s.y, s.vy, t.y, curOmega, curDamping, dt);
        [s.w, s.vw] = stepSpring(s.w, s.vw, t.w, curOmega, curDamping, dt);
        [s.h, s.vh] = stepSpring(s.h, s.vh, t.h, curOmega, curDamping, dt);
        [lift, vLift] = stepSpring(lift, vLift, targetLift, liftOmega, liftDamping, dt);
      }

      applyStyles();

      const liftSettled =
        Math.abs(lift - targetLift) < 0.008 && Math.abs(vLift) < 0.05;

      if (!isDragging && !isPressed && now >= liftHoldUntil && geomSettled && liftSettled) {
        s.x = t.x; s.y = t.y; s.w = t.w; s.h = t.h;
        s.vx = s.vy = s.vw = s.vh = 0;
        lift = targetLift;
        vLift = 0;
        subtleFlight = false;
        applyStyles();
        rafId = null;
      } else {
        rafId = requestAnimationFrame(tick);
      }
    }

    function ensureLoop() {
      if (!rafId) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    }

    function update(immediate = false, opts = {}) {
      const targetEl = containerEl.querySelector(activeSelector);
      if (!targetEl || targetEl.offsetWidth === 0) {
        hasActive = false;
        currentActiveEl = null;
        if (immediate || prefersReducedMotion()) {
          if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = null;
          }
          lift = 0;
          vLift = 0;
          isPressed = false;
          isDragging = false;
          applyStyles();
        } else if (!isDragging && !isPressed) {
          liftHoldUntil = 0;
          ensureLoop();
        }
        return;
      }

      const prevActiveEl = currentActiveEl;
      const box = measureBox(targetEl);
      const prevWasNone = !hasActive;
      hasActive = true;
      currentActiveEl = targetEl;

      const boxMoved =
        Math.abs(box.x - t.x) > 0.5 || Math.abs(box.y - t.y) > 0.5 ||
        Math.abs(box.w - t.w) > 0.5 || Math.abs(box.h - t.h) > 0.5;

      if (!immediate && ready && prevActiveEl === targetEl && !boxMoved && !isPressed) {
        return;
      }

      t.x = box.x;
      t.y = box.y;
      t.w = box.w;
      t.h = box.h;
      syncLensLayoutSize(t.w, t.h);

      if (immediate) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        s.x = t.x; s.y = t.y; s.w = t.w; s.h = t.h;
        s.vx = s.vy = s.vw = s.vh = 0;
        lift = 0;
        vLift = 0;
        subtleFlight = false;
        ready = true;
        applyStyles();
        return;
      }

      if (!ready || prevWasNone) {
        s.x = t.x; s.y = t.y; s.w = t.w; s.h = t.h;
        s.vx = s.vy = s.vw = s.vh = 0;
        ready = true;
      }

      subtleFlight = Boolean(opts.subtle);
      if (!subtleFlight) {
        liftHoldUntil = performance.now() + 340;
      }
      ensureLoop();
    }

    containerEl.addEventListener('pointerdown', e => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const isScrollableTrack = containerEl.scrollWidth > containerEl.clientWidth + 6;

      const downBtn = e.target.closest(itemSelector);
      if (!downBtn || !containerEl.contains(downBtn)) return;

      const items = getItems().filter(el => el.offsetWidth > 0);
      if (items.length === 0) return;

      const pointerId = e.pointerId;
      const startClientX = e.clientX;
      const startClientY = e.clientY;
      const cachedRect = containerEl.getBoundingClientRect();
      const samples = [{ x: e.clientX, y: e.clientY, time: performance.now() }];
      let startedDrag = false;
      let capturedPointer = false;

      if (!ready || !hasActive) {
        const downBox = measureBox(downBtn);
        t.x = downBox.x; t.y = downBox.y; t.w = downBox.w; t.h = downBox.h;
        s.x = downBox.x; s.y = downBox.y; s.w = downBox.w; s.h = downBox.h;
        s.vx = s.vy = s.vw = s.vh = 0;
        ready = true;
        syncLensLayoutSize(t.w, t.h);
      } else {
        syncLensLayoutSize(t.w, t.h);
      }

      isPressed = true;
      subtleFlight = false;
      liftHoldUntil = performance.now() + 180;
      ensureLoop();

      function computeBounds() {
        let minCx = Infinity, maxCx = -Infinity, minCy = Infinity, maxCy = -Infinity;
        for (const el of items) {
          const cx = el.offsetLeft + el.offsetWidth * 0.5;
          const cy = el.offsetTop + el.offsetHeight * 0.5;
          if (cx < minCx) minCx = cx;
          if (cx > maxCx) maxCx = cx;
          if (cy < minCy) minCy = cy;
          if (cy > maxCy) maxCy = cy;
        }
        return { minCx, maxCx, minCy, maxCy };
      }

      function onMove(ev) {
        if (ev.pointerId !== pointerId) return;
        const dx = ev.clientX - startClientX;
        const dy = ev.clientY - startClientY;

        if (!startedDrag) {
          if (Math.hypot(dx, dy) < 5) return;
          if (isScrollableTrack || (e.pointerType !== 'mouse' && Math.abs(dy) > Math.abs(dx) * 1.15)) {
            cleanup();
            isPressed = false;
            ensureLoop();
            return;
          }
          startedDrag = true;
          isDragging = true;
          if (containerEl.setPointerCapture) {
            try {
              containerEl.setPointerCapture(pointerId);
              capturedPointer = true;
            } catch (_) {}
          }
        }

        const now = performance.now();
        samples.push({ x: ev.clientX, y: ev.clientY, time: now });
        while (samples.length > 6 && now - samples[0].time > 90) {
          samples.shift();
        }

        const rawCx = ev.clientX - cachedRect.left + containerEl.scrollLeft;
        const rawCy = ev.clientY - cachedRect.top + containerEl.scrollTop;
        const bounds = computeBounds();

        let cx = rawCx;
        if (cx < bounds.minCx) cx = bounds.minCx - rubberbandOffset(bounds.minCx - cx, 42);
        else if (cx > bounds.maxCx) cx = bounds.maxCx + rubberbandOffset(cx - bounds.maxCx, 42);

        let cy = rawCy;
        if (cy < bounds.minCy) cy = bounds.minCy - rubberbandOffset(bounds.minCy - cy, 24);
        else if (cy > bounds.maxCy) cy = bounds.maxCy + rubberbandOffset(cy - bounds.maxCy, 24);

        const nearest = findNearestItem(cx, cy) || downBtn;
        dragCandidateEl = nearest;
        setLensTargetHighlight(nearest);

        t.w = nearest.offsetWidth;
        t.h = nearest.offsetHeight;
        t.x = cx - t.w * 0.5;
        t.y = nearest.offsetTop;
        syncLensLayoutSize(t.w, t.h);
        ensureLoop();
      }

      function cleanup() {
        if (capturedPointer && containerEl.releasePointerCapture) {
          try { containerEl.releasePointerCapture(pointerId); } catch (_) {}
          capturedPointer = false;
        }
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      }

      function onUp(ev) {
        if (ev.pointerId !== pointerId) return;
        cleanup();
        isPressed = false;

        if (!startedDrag) {
          dragCandidateEl = null;
          setLensTargetHighlight(null);
          ensureLoop();
          return;
        }

        isDragging = false;
        setLensTargetHighlight(null);

        const now = performance.now();
        const oldest = samples[0];
        const dtMs = Math.max(16, now - oldest.time);
        const vxRelease = Math.max(-1800, Math.min(1800, ((ev.clientX - oldest.x) / dtMs) * 1000));

        const rawCx = ev.clientX - cachedRect.left + containerEl.scrollLeft;
        const rawCy = ev.clientY - cachedRect.top + containerEl.scrollTop;
        const projectedCx = rawCx + (vxRelease / 1000) * 95;

        const landingEl = findNearestItem(projectedCx, rawCy) || dragCandidateEl || downBtn;
        dragCandidateEl = null;

        suppressNextClickUntil = now + 120;
        s.vx = vxRelease * 0.45;
        liftHoldUntil = now + 260;

        if (landingEl) {
          const box = measureBox(landingEl);
          t.x = box.x; t.y = box.y; t.w = box.w; t.h = box.h;
          syncLensLayoutSize(t.w, t.h);
          if (landingEl !== currentActiveEl || !hasActive) {
            landingEl.click();
          } else {
            ensureLoop();
          }
        }
      }

      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerup', onUp, { passive: true });
      window.addEventListener('pointercancel', onUp, { passive: true });
    });

    containerEl.addEventListener('click', e => {
      if (performance.now() < suppressNextClickUntil) {
        if (!e.isTrusted) return;
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);

    if (typeof ResizeObserver === 'function') {
      let lastContainerW = containerEl.offsetWidth;
      let lastContainerH = containerEl.offsetHeight;
      const ro = new ResizeObserver(() => {
        const cw = containerEl.offsetWidth;
        const ch = containerEl.offsetHeight;
        const changed = Math.abs(cw - lastContainerW) > 1 || Math.abs(ch - lastContainerH) > 1;
        lastContainerW = cw;
        lastContainerH = ch;
        if (isDragging || isPressed) return;
        // Never abort an active droplet flight or hold window; only refresh target geometry.
        if (rafId !== null || performance.now() < liftHoldUntil) {
          const activeEl = containerEl.querySelector(activeSelector);
          if (activeEl && activeEl.offsetWidth > 0) {
            const box = measureBox(activeEl);
            t.x = box.x; t.y = box.y; t.w = box.w; t.h = box.h;
            syncLensLayoutSize(t.w, t.h);
          }
          return;
        }
        if (changed) {
          update(true);
        }
      });
      ro.observe(containerEl);
    }

    return {
      update,
      refresh: () => lensGlass?.refresh?.()
    };
  }

  let navSpring = null;
  let storyJumpSpring = null;
  let scenarioSpring = null;
  let roadSpring = null;
  let archViewSpring = null;
  let gridPresetSpring = null;

  function updateSliderFill(el) {
    if (!el) return;
    const min = parseFloat(el.min || '0');
    const max = parseFloat(el.max || '100');
    const val = parseFloat(el.value || '0');
    const ratio = max > min ? Math.min(1, Math.max(0, (val - min) / (max - min))) : 0;
    const pct = `${(ratio * 100).toFixed(2)}%`;
    el.style.setProperty('--fill-pct', pct);
    const wrap = el.closest('.lg-slider-wrap');
    if (wrap) {
      wrap.style.setProperty('--fill-pct', pct);
      wrap.style.setProperty('--fill-ratio', ratio.toFixed(5));
    }
  }

  function initLiquidGlassSliders() {
    document.querySelectorAll('input[type="range"]').forEach(input => {
      if (input.closest('.lg-slider-wrap')) return;
      const wrap = document.createElement('div');
      wrap.className = 'lg-slider-wrap';

      const track = document.createElement('div');
      track.className = 'lg-slider-track';
      track.setAttribute('aria-hidden', 'true');
      const fill = document.createElement('div');
      fill.className = 'lg-slider-fill';
      track.appendChild(fill);

      const thumb = document.createElement('div');
      thumb.className = 'lg-slider-thumb';
      thumb.setAttribute('aria-hidden', 'true');

      const droplet = document.createElement('div');
      droplet.className = 'lg-slider-droplet';
      droplet.setAttribute('aria-hidden', 'true');

      input.parentNode.insertBefore(wrap, input);
      wrap.appendChild(track);
      wrap.appendChild(thumb);
      wrap.appendChild(droplet);
      wrap.appendChild(input);

      const dropletGlass = typeof window.liquidGlass === 'function'
        ? window.liquidGlass(droplet, SLIDER_GLASS_OPTS)
        : null;
      dropletGlass?.pause?.();

      let lift = 0;
      let vLift = 0;
      let stretch = 0;
      let vStretch = 0;
      let pressed = false;
      let holdUntil = 0;
      let rafId = null;
      let lastTime = 0;
      let prevVal = parseFloat(input.value || '0');
      let prevInputTime = performance.now();

      const liftOmega = (2 * Math.PI) / 0.22;
      const liftDamp = 0.78;
      const stretchOmega = (2 * Math.PI) / 0.24;
      const stretchDamp = 0.72;

      function apply() {
        const clampedLift = Math.max(0, Math.min(1.18, lift));
        const op = Math.max(0, Math.min(1, clampedLift));
        wrap.classList.toggle('is-lifted', pressed || op > 0.25);
        wrap.style.setProperty('--thumb-rest-alpha', Math.max(0, 1 - op * 1.35).toFixed(3));

        if (op <= 0.004) {
          droplet.classList.remove('is-active');
          droplet.style.opacity = '0';
          droplet.style.visibility = 'hidden';
          dropletGlass?.pause?.();
          return;
        }

        droplet.classList.add('is-active');
        dropletGlass?.resume?.();
        const sx = (0.72 + 0.28 * op) * (1 + stretch);
        const sy = (0.68 + 0.32 * op) * (1 - stretch * 0.45);
        droplet.style.visibility = 'visible';
        droplet.style.opacity = op.toFixed(3);
        droplet.style.transform = `translate(-50%, -50%) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
      }

      function tick(now) {
        const dt = Math.min((now - lastTime) / 1000, 0.032);
        lastTime = now;
        const targetLift = pressed || now < holdUntil ? 1 : 0;

        const accLift = -2 * liftDamp * liftOmega * vLift - liftOmega * liftOmega * (lift - targetLift);
        vLift += accLift * dt;
        lift += vLift * dt;

        const accStretch = -2 * stretchDamp * stretchOmega * vStretch - stretchOmega * stretchOmega * stretch;
        vStretch += accStretch * dt;
        stretch += vStretch * dt;

        apply();

        const settled =
          !pressed &&
          now >= holdUntil &&
          Math.abs(lift - targetLift) < 0.005 &&
          Math.abs(vLift) < 0.04 &&
          Math.abs(stretch) < 0.004 &&
          Math.abs(vStretch) < 0.04;

        if (settled) {
          lift = targetLift;
          vLift = 0;
          stretch = 0;
          vStretch = 0;
          apply();
          rafId = null;
        } else {
          rafId = requestAnimationFrame(tick);
        }
      }

      function kick() {
        if (!rafId) {
          lastTime = performance.now();
          rafId = requestAnimationFrame(tick);
        }
      }

      input.addEventListener('pointerdown', () => {
        pressed = true;
        holdUntil = performance.now() + 240;
        prevVal = parseFloat(input.value || '0');
        prevInputTime = performance.now();
        kick();
      });

      const release = () => {
        if (!pressed) return;
        pressed = false;
        holdUntil = performance.now() + 240;
        kick();
      };
      window.addEventListener('pointerup', release, { passive: true });
      window.addEventListener('pointercancel', release, { passive: true });

      input.addEventListener('input', () => {
        const now = performance.now();
        const curVal = parseFloat(input.value || '0');
        const min = parseFloat(input.min || '0');
        const max = parseFloat(input.max || '100');
        const span = Math.max(1e-6, max - min);
        const dt = Math.max(0.012, (now - prevInputTime) / 1000);
        const normVel = Math.abs((curVal - prevVal) / span) / dt;
        prevVal = curVal;
        prevInputTime = now;
        vStretch += Math.min(2.4, normVel * 0.85);
        holdUntil = Math.max(holdUntil, now + 180);
        kick();
      });

      updateSliderFill(input);
    });
  }

  function syncAllSliderFills() {
    document.querySelectorAll('input[type="range"]').forEach(updateSliderFill);
  }

  function cancelWindowScroll() {
    if (windowScrollRaf !== null) {
      cancelAnimationFrame(windowScrollRaf);
      windowScrollRaf = null;
    }
    isProgrammaticScroll = false;
    clearTimeout(programmaticScrollTimer);
  }

  function animateWindowScrollTo(targetY, { immediate = false, duration = 680 } = {}) {
    cancelWindowScroll();
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - (window.innerHeight || 800));
    const destY = Math.min(maxScroll, Math.max(0, targetY));

    if (immediate || prefersReducedMotion()) {
      window.scrollTo(0, destY);
      if (syncScrollNow) syncScrollNow(true);
      return;
    }

    const startY = window.scrollY || window.pageYOffset || 0;
    const diff = destY - startY;
    if (Math.abs(diff) < 2) {
      window.scrollTo(0, destY);
      if (syncScrollNow) syncScrollNow();
      return;
    }

    isProgrammaticScroll = true;
    const startTime = performance.now();

    function step(now) {
      if (windowScrollRaf === null) return;
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 5);
      window.scrollTo(0, startY + diff * eased);
      if (syncScrollNow) syncScrollNow();
      if (t < 1 && windowScrollRaf !== null) {
        windowScrollRaf = requestAnimationFrame(step);
      } else {
        windowScrollRaf = null;
        isProgrammaticScroll = false;
      }
    }

    windowScrollRaf = requestAnimationFrame(step);
  }

  // 平滑捲動至指定章節並同步膠囊導覽指示器
  function switchTab(tabId, opts = {}) {
    state.activeTab = tabId;
    document.querySelectorAll('.nav-tab').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tabId);
    });
    if (navSpring) navSpring.update(Boolean(opts.immediate));

    const targetView = document.getElementById(`view-${tabId}`);
    if (targetView) {
      const headerOffset = tabId === 'home' ? 24 : 84;
      const targetTop = Math.max(0, targetView.getBoundingClientRect().top + window.scrollY - headerOffset);
      animateWindowScrollTo(targetTop, { immediate: Boolean(opts.immediate) });
    }
  }

  const CUSTOM_VEHICLES_KEY = 'tw_carbon_custom_vehicles_v1';
  let openCustomVehicleModal = null;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function buildCustomVehicleRecord({ id, category, name, cityEff, hwyEff, batteryKwh, priceWanNum }) {
    const isBev = category === 'bev';
    const isHev = category === 'hev';
    const cleanName = String(name || '').trim();
    const cEff = Math.round(Number(cityEff) * 100) / 100;
    const hEff = Math.round(Number(hwyEff) * 100) / 100;
    const batt = isBev || isHev ? Math.max(0, Math.round(Number(batteryKwh || 0) * 100) / 100) : 0;
    const defaultPriceWan = isBev ? 145 : (isHev ? 95 : 85);
    const parsedPriceWan = Number(priceWanNum);
    const validPriceWan = Number.isFinite(parsedPriceWan) && parsedPriceWan >= 20 && parsedPriceWan <= 1000
      ? Math.round(parsedPriceWan * 10) / 10
      : defaultPriceWan;
    const priceNtd = Math.round(validPriceWan * 10000);
    return {
      id: id || `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      category,
      isCustom: true,
      bodyStyle: isBev ? 'fastback' : (isHev ? 'crossover' : 'suv'),
      badge: isBev ? '自訂純電 BEV' : isHev ? '自訂油電 HEV' : '自訂純油 ICE',
      badgeEn: isBev ? 'Custom BEV' : isHev ? 'Custom HEV' : 'Custom ICE',
      name: cleanName,
      nameEn: cleanName,
      archName: isBev
        ? `使用者自訂純電車 · ${batt} kWh 電池`
        : isHev
          ? `使用者自訂油電車 · ${batt} kWh 電池`
          : '使用者自訂純油內燃機車款',
      archNameEn: isBev
        ? `Custom BEV · ${batt} kWh battery`
        : isHev
          ? `Custom Hybrid · ${batt} kWh battery`
          : 'Custom Gasoline ICE Vehicle',
      cityEff: cEff,
      hwyEff: hEff,
      effUnit: isBev ? 'km/kWh' : 'km/L',
      batteryKwh: batt,
      priceWanNum: validPriceWan,
      priceNtd,
      annualTaxNtd: isBev ? 0 : 11920,
      annualMaintNtd: isBev ? 6500 : (isHev ? 11500 : 13000),
      residualRate8Yr: isBev ? 0.36 : (isHev ? 0.45 : 0.42),
      priceWan: `約 ${validPriceWan} 萬`,
      priceEn: `~NT$ ${(validPriceWan / 100).toFixed(2)}M`,
      highlight: `自訂實測能效（市區 ${cEff} / 高速 ${hEff} ${isBev ? 'km/kWh' : 'km/L'}），已即時納入碳排、TCO 與黃金交叉試算。`,
      highlightEn: `User-entered specs (City ${cEff} / Hwy ${hEff} ${isBev ? 'km/kWh' : 'km/L'}), live in carbon, TCO & LCA models.`
    };
  }

  function loadCustomVehicles() {
    try {
      const raw = localStorage.getItem(CUSTOM_VEHICLES_KEY);
      if (!raw) return;
      const list = JSON.parse(raw);
      if (!Array.isArray(list)) return;
      list.forEach(item => {
        if (!item || !['ice', 'hev', 'bev'].includes(item.category)) return;
        if (!item.name || !(Number(item.cityEff) > 0) || !(Number(item.hwyEff) > 0)) return;
        if (DATA.vehicles.some(v => v.id === item.id)) return;
        DATA.vehicles.push(buildCustomVehicleRecord(item));
      });
    } catch (_) {}
  }

  function saveCustomVehicles() {
    try {
      const customOnly = DATA.vehicles
        .filter(v => v.isCustom)
        .map(v => ({
          id: v.id,
          category: v.category,
          name: v.name,
          cityEff: v.cityEff,
          hwyEff: v.hwyEff,
          batteryKwh: v.batteryKwh,
          priceWanNum: v.priceWanNum
        }));
      localStorage.setItem(CUSTOM_VEHICLES_KEY, JSON.stringify(customOnly));
    } catch (_) {}
  }

  function syncCustomCarBadges() {
    const customCount = DATA.vehicles.filter(v => v.isCustom).length;
    document.querySelectorAll('.custom-car-count').forEach(el => {
      if (customCount > 0) {
        el.textContent = String(customCount);
        el.hidden = false;
      } else {
        el.hidden = true;
      }
    });
    const shelfCaption = document.querySelector('.shelf-caption');
    if (shelfCaption) {
      const total = DATA.vehicles.length;
      shelfCaption.textContent = IS_EN
        ? `Swipe or use arrows to browse ${total} models${customCount ? ` (incl. ${customCount} custom)` : ''} — click to load into calculator`
        : `左右拖曳或點擊箭頭瀏覽 ${total} 款車型${customCount ? `（含 ${customCount} 款自訂）` : ''}，點擊一鍵帶入比較器`;
    }
  }

  function populateVehicleSelectors() {
    const iceSelect = document.getElementById('selectIce');
    const hevSelect = document.getElementById('selectHev');
    const bevSelect = document.getElementById('selectBev');

    const populate = (selectEl, category, selectedId) => {
      if (!selectEl) return;
      selectEl.innerHTML = '';
      DATA.vehicles.filter(v => v.category === category).forEach(v => {
        const opt = document.createElement('option');
        opt.value = v.id;
        opt.textContent = IS_EN ? txt(v, 'name') : v.name;
        if (v.id === selectedId) opt.selected = true;
        selectEl.appendChild(opt);
      });
    };

    populate(iceSelect, 'ice', state.iceId);
    populate(hevSelect, 'hev', state.hevId);
    populate(bevSelect, 'bev', state.bevId);
    syncCustomCarBadges();
  }

  // 初始化車款下拉選單與模組三車款卡片
  function initVehicleSelectorsAndCards() {
    const iceSelect = document.getElementById('selectIce');
    const hevSelect = document.getElementById('selectHev');
    const bevSelect = document.getElementById('selectBev');

    populateVehicleSelectors();

    iceSelect?.addEventListener('change', e => {
      state.iceId = e.target.value;
      renderVehiclePresetCards();
      updateAllCalculationsAndUI();
    });
    hevSelect?.addEventListener('change', e => {
      state.hevId = e.target.value;
      renderVehiclePresetCards();
      updateAllCalculationsAndUI();
    });
    bevSelect?.addEventListener('change', e => {
      state.bevId = e.target.value;
      const bev = getVehicleById(state.bevId);
      state.bevBatteryKwh = bev.batteryKwh;
      const battSlider = document.getElementById('sliderBevKwh');
      if (battSlider) {
        battSlider.value = state.bevBatteryKwh;
        updateSliderFill(battSlider);
      }
      renderVehiclePresetCards();
      updateAllCalculationsAndUI();
    });

    renderVehiclePresetCards(true);
  }

  function renderVehiclePresetCards(forceRebuild = false) {
    const grid = document.getElementById('vehiclePresetGrid');
    if (!grid) return;

    if (forceRebuild || !grid.dataset.rendered) {
      destroyGlassIn(grid);
      grid.innerHTML = DATA.vehicles.map(v => {
        const isSelected =
          v.id === state.iceId || v.id === state.hevId || v.id === state.bevId;
        const badgeLabel = escapeHtml(txt(v, 'badge'));
        const priceLabel = escapeHtml(IS_EN ? (v.priceEn || v.priceWan) : v.priceWan);
        const carName = escapeHtml(txt(v, 'name'));
        const archLabel = escapeHtml(txt(v, 'archName'));
        const descLabel = escapeHtml(txt(v, 'highlight'));
        const customTag = v.isCustom
          ? `<span class="v-custom-tag">${IS_EN ? 'Custom' : '自訂'}</span>`
          : `<span class="mono" style="font-size:0.8rem;color:var(--text-muted);">${priceLabel}</span>`;
        const applyBtn = `
          <button type="button" class="btn-apply-car" data-car-id="${escapeHtml(v.id)}">
            ${isSelected ? sfIcon('checkmark.circle.fill') : sfIcon('arrow.right.circle')}
            ${isSelected
              ? (IS_EN ? 'Active in Calculator (Inspect)' : '目前比較中（點此前往比較器）')
              : (IS_EN ? 'Load into Calculator' : '一鍵帶入比較器')}
          </button>`;
        const actionRow = v.isCustom
          ? `<div class="v-card-actions">${applyBtn}<button type="button" class="btn-edit-custom-car" data-edit-car-id="${escapeHtml(v.id)}">${IS_EN ? 'Edit' : '編輯'}</button></div>`
          : applyBtn;
        return `
          <article class="vehicle-card ${isSelected ? 'selected-model' : ''}" data-car-id="${escapeHtml(v.id)}" data-selected="${isSelected ? '1' : '0'}">
            <div>
              <div class="v-top">
                <span class="v-badge ${v.category}">${badgeLabel}</span>
                ${customTag}
              </div>
              <div class="v-car-visual">${renderVehicleMedia(v)}</div>
              <h3 class="v-name">${carName}</h3>
              <p class="v-arch">${archLabel}</p>
            </div>
            <div class="v-specs">
              <div class="v-spec-item">
                <span class="v-spec-label">${IS_EN ? 'City Eff.' : '市區能效'}</span>
                <span class="v-spec-val">${v.cityEff} <small>${v.effUnit}</small></span>
              </div>
              <div class="v-spec-item">
                <span class="v-spec-label">${IS_EN ? 'Hwy Eff.' : '高速能效'}</span>
                <span class="v-spec-val">${v.hwyEff} <small>${v.effUnit}</small></span>
              </div>
              <div class="v-spec-item">
                <span class="v-spec-label">${IS_EN ? 'Battery' : '動力電池'}</span>
                <span class="v-spec-val">${v.batteryKwh} <small>kWh</small></span>
              </div>
            </div>
            <p class="v-desc">${descLabel}</p>
            ${actionRow}
          </article>
        `;
      }).join('');

      grid.dataset.rendered = '1';
      attachLiquidGlass(grid.querySelectorAll('.vehicle-card'), CARD_GLASS_OPTS);

      if (typeof updateShelfButtons === 'function') {
        requestAnimationFrame(updateShelfButtons);
      }

      if (!grid.dataset.clickBound) {
        grid.dataset.clickBound = '1';
        grid.addEventListener('click', e => {
          const editBtn = e.target.closest('.btn-edit-custom-car');
          if (editBtn && grid.contains(editBtn)) {
            if (typeof openCustomVehicleModal === 'function') {
              openCustomVehicleModal(editBtn.dataset.editCarId, editBtn);
            }
            return;
          }
          const btn = e.target.closest('.btn-apply-car');
          if (!btn || !grid.contains(btn)) return;
          const carId = btn.dataset.carId;
          const car = getVehicleById(carId);
          if (car.category === 'ice') {
            state.iceId = car.id;
            document.getElementById('selectIce').value = car.id;
          } else if (car.category === 'hev') {
            state.hevId = car.id;
            document.getElementById('selectHev').value = car.id;
          } else if (car.category === 'bev') {
            state.bevId = car.id;
            state.bevBatteryKwh = car.batteryKwh;
            document.getElementById('selectBev').value = car.id;
            const battSlider = document.getElementById('sliderBevKwh');
            if (battSlider) {
              battSlider.value = state.bevBatteryKwh;
              updateSliderFill(battSlider);
            }
          }
          renderVehiclePresetCards();
          updateAllCalculationsAndUI();
          switchTab('comparator');
          showToast(IS_EN
            ? `Loaded "${txt(car, 'name')}" into the live calculator & LCA curve.`
            : `已帶入「${car.name}」至即時比較器與黃金交叉分析！`);
        });
      }
      return;
    }

    grid.querySelectorAll('.vehicle-card[data-car-id]').forEach(card => {
      const carId = card.dataset.carId;
      const isSelected =
        carId === state.iceId || carId === state.hevId || carId === state.bevId;
      const nextFlag = isSelected ? '1' : '0';
      if (card.dataset.selected === nextFlag) return;
      card.dataset.selected = nextFlag;
      card.classList.toggle('selected-model', isSelected);
      const btn = card.querySelector('.btn-apply-car');
      if (btn) {
        btn.innerHTML = `
          ${isSelected ? sfIcon('checkmark.circle.fill') : sfIcon('arrow.right.circle')}
          ${isSelected
            ? (IS_EN ? 'Active in Calculator (Inspect)' : '目前比較中（點此前往比較器）')
            : (IS_EN ? 'Load into Calculator' : '一鍵帶入比較器')}
        `;
      }
    });
  }

  const chartVisibility = { bars: true, tco: true, lca: true };
  const dirtyCharts = { bars: false, tco: false, lca: false };
  let calcRafId = null;
  let calcPendingInteractive = false;

  function scheduleCalcUpdate(interactive = false) {
    if (!interactive) calcPendingInteractive = false;
    else if (calcRafId === null) calcPendingInteractive = true;
    if (calcRafId !== null) return;
    calcRafId = requestAnimationFrame(() => {
      const isInter = calcPendingInteractive;
      calcRafId = null;
      calcPendingInteractive = false;
      updateAllCalculationsAndUI({ interactive: isInter });
    });
  }

  function syncSliderReadout(stateKey) {
    const rHome = state.homeChargeRatio / 100;
    const blendedElecPrice = rHome * state.homeElecPrice + (1 - rHome) * state.fastElecPrice;
    const setTxt = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };
    if (stateKey === 'annualKm' || stateKey === 'years') {
      setTxt('valAnnualKm', `${formatNum(state.annualKm)} km`);
      setTxt('valYears', IS_EN
        ? `${state.years} yrs (${formatNum(state.annualKm * state.years)} km total)`
        : `${state.years} 年 (總計 ${(state.annualKm * state.years / 10000).toFixed(1)} 萬km)`);
    } else if (stateKey === 'cityRatio') {
      setTxt('valCityRatio', IS_EN
        ? `City ${state.cityRatio}% / Hwy ${100 - state.cityRatio}%`
        : `市區 ${state.cityRatio}% / 高速 ${100 - state.cityRatio}%`);
    } else if (stateKey === 'gasPrice') {
      setTxt('valGasPrice', `NT$ ${state.gasPrice.toFixed(1)} / L`);
      setTxt('advancedParamsSummary', IS_EN
        ? `Gas $${state.gasPrice.toFixed(1)} · Home ${state.homeChargeRatio}%`
        : `油價 $${state.gasPrice.toFixed(1)} · 家充 ${state.homeChargeRatio}%`);
    } else if (stateKey === 'homeElecPrice' || stateKey === 'fastElecPrice' || stateKey === 'homeChargeRatio') {
      setTxt('valHomeElec', `NT$ ${state.homeElecPrice.toFixed(1)} / kWh`);
      setTxt('valFastElec', `NT$ ${state.fastElecPrice.toFixed(1)} / kWh`);
      setTxt('valHomeRatio', IS_EN
        ? `Home ${state.homeChargeRatio}% (Avg NT$${blendedElecPrice.toFixed(2)}/kWh)`
        : `家充 ${state.homeChargeRatio}% (均價 $${blendedElecPrice.toFixed(2)}/度)`);
      setTxt('advancedParamsSummary', IS_EN
        ? `Gas $${state.gasPrice.toFixed(1)} · Home ${state.homeChargeRatio}%`
        : `油價 $${state.gasPrice.toFixed(1)} · 家充 ${state.homeChargeRatio}%`);
    } else if (stateKey === 'batteryMfgFactor') {
      setTxt('valBattMfg', `${state.batteryMfgFactor} kg CO2e / kWh`);
    } else if (stateKey === 'bevBatteryKwh') {
      setTxt('valBevKwh', `${Number(state.bevBatteryKwh).toFixed(1)} kWh`);
    }
  }

  // 綁定所有滑桿與快速情境按鈕
  function initControls() {
    const bindSlider = (id, stateKey, parser = Number) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.value = state[stateKey];
      updateSliderFill(el);
      el.addEventListener('input', e => {
        state[stateKey] = parser(e.target.value);
        updateSliderFill(e.target);
        syncSliderReadout(stateKey);
        // 當手動調整滑桿時，取消情境按鈕高亮
        if (['annualKm', 'years', 'cityRatio', 'gasPrice', 'homeElecPrice', 'fastElecPrice', 'homeChargeRatio'].includes(stateKey)) {
          const activeSc = document.querySelector('.scenario-buttons .scenario-btn.active');
          if (activeSc) {
            document.querySelectorAll('.scenario-buttons .scenario-btn').forEach(b => b.classList.remove('active'));
            if (scenarioSpring) scenarioSpring.update(false);
          }
        }
        scheduleCalcUpdate(true);
      });
    };

    bindSlider('sliderAnnualKm', 'annualKm');
    bindSlider('sliderYears', 'years');
    bindSlider('sliderCityRatio', 'cityRatio');
    bindSlider('sliderGasPrice', 'gasPrice');
    bindSlider('sliderHomeElec', 'homeElecPrice');
    bindSlider('sliderFastElec', 'fastElecPrice');
    bindSlider('sliderHomeRatio', 'homeChargeRatio');
    bindSlider('sliderBattMfg', 'batteryMfgFactor');
    bindSlider('sliderBevKwh', 'bevBatteryKwh');

    // 快速情境按鈕
    document.querySelectorAll('.scenario-buttons .scenario-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const sc = DATA.scenarios[btn.dataset.scenario];
        if (!sc) return;
        document.querySelectorAll('.scenario-buttons .scenario-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        if (scenarioSpring) scenarioSpring.update(false);

        state.annualKm = sc.annualKm;
        state.years = sc.years;
        state.cityRatio = sc.cityRatio;
        state.gasPrice = sc.gasPrice;
        state.homeElecPrice = sc.homeElecPrice;
        state.fastElecPrice = sc.fastElecPrice;
        state.homeChargeRatio = sc.homeChargeRatio;

        document.getElementById('sliderAnnualKm').value = state.annualKm;
        document.getElementById('sliderYears').value = state.years;
        document.getElementById('sliderCityRatio').value = state.cityRatio;
        document.getElementById('sliderGasPrice').value = state.gasPrice;
        document.getElementById('sliderHomeElec').value = state.homeElecPrice;
        document.getElementById('sliderFastElec').value = state.fastElecPrice;
        document.getElementById('sliderHomeRatio').value = state.homeChargeRatio;
        syncAllSliderFills();

        updateAllCalculationsAndUI();
        showToast(IS_EN
          ? `Preset applied: ${txt(sc, 'name')} (${formatNum(sc.annualKm)} km/yr · ${sc.cityRatio}% city)`
          : `已套用情境：${sc.name}（年跑 ${formatNum(sc.annualKm)} km / 市區 ${sc.cityRatio}%）`);
      });
    });

    // 電網係數情境按鈕 (Module 4)
    document.querySelectorAll('.grid-preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.grid-preset-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        if (gridPresetSpring) gridPresetSpring.update(false);
        state.gridFactor = Number(btn.dataset.grid);
        updateAllCalculationsAndUI();
      });
    });

    // 台灣真實氣候與負載耗能修正開關
    document.querySelectorAll('#realWorldToggles .rw-chip[data-mod]').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.mod;
        if (!key || !(key in state.realWorldFlags)) return;
        state.realWorldFlags[key] = !state.realWorldFlags[key];
        btn.classList.toggle('active', state.realWorldFlags[key]);
        btn.setAttribute('aria-pressed', state.realWorldFlags[key] ? 'true' : 'false');
        updateAllCalculationsAndUI();
      });
    });

    // 台電電動車專用「時間電價」排程模擬
    const touCheck = document.getElementById('toggleTouMode');
    const touWrap = document.getElementById('touScheduleWrap');
    const touSlider = document.getElementById('sliderTouOffPeak');
    const homeElecSlider = document.getElementById('sliderHomeElec');
    const syncTouRate = () => {
      if (!state.touEnabled) return;
      const rate = CALC.calcTouHomeRate(state.touOffPeakRatio);
      state.homeElecPrice = rate;
      if (homeElecSlider) {
        homeElecSlider.value = String(Math.min(6.5, Math.max(2.2, rate)));
        updateSliderFill(homeElecSlider);
      }
      const valEl = document.getElementById('valTouOffPeak');
      if (valEl) {
        valEl.textContent = IS_EN
          ? `Off-Peak ${state.touOffPeakRatio}% ($${rate.toFixed(2)}/kWh)`
          : `離峰 ${state.touOffPeakRatio}% ($${rate.toFixed(2)}/度)`;
      }
    };
    if (touCheck && touWrap) {
      touCheck.addEventListener('change', () => {
        state.touEnabled = touCheck.checked;
        touWrap.hidden = !state.touEnabled;
        if (homeElecSlider) homeElecSlider.disabled = state.touEnabled;
        if (state.touEnabled) {
          syncTouRate();
          showToast(IS_EN
            ? `Taipower EV Time-of-Use enabled (${state.touOffPeakRatio}% off-peak · NT$${state.homeElecPrice.toFixed(2)}/kWh)`
            : `已啟用台電 EV 時間電價（離峰 ${state.touOffPeakRatio}% · 均價 $${state.homeElecPrice.toFixed(2)}/度）`);
        }
        updateAllCalculationsAndUI();
        requestAnimationFrame(() => {
          syncAllSliderFills();
          const panel = touCheck.closest('.controls-panel');
          if (panel) {
            glassInstances.get(panel)?.refresh?.();
            refreshGlassIn(panel);
          }
        });
      });
    }
    if (touSlider) {
      touSlider.value = String(state.touOffPeakRatio);
      updateSliderFill(touSlider);
      touSlider.addEventListener('input', e => {
        state.touOffPeakRatio = Number(e.target.value);
        updateSliderFill(e.target);
        syncTouRate();
        scheduleCalcUpdate(true);
      });
    }

    // 進階油電價格與充電設定摺疊面板
    const advToggleBtn = document.getElementById('btnToggleAdvancedParams');
    const advBody = document.getElementById('advancedParamsBody');
    if (advToggleBtn && advBody) {
      advToggleBtn.addEventListener('click', () => {
        const willOpen = advBody.hidden;
        advBody.hidden = !willOpen;
        advToggleBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        requestAnimationFrame(() => {
          syncAllSliderFills();
          const panel = advToggleBtn.closest('.controls-panel');
          if (panel) {
            glassInstances.get(panel)?.refresh?.();
            refreshGlassIn(panel);
          }
        });
      });
    }

    // 路況能量流向切換按鈕 (Module 3)
    document.querySelectorAll('.road-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (typeof stopStepFlowPlayback === 'function') stopStepFlowPlayback();
        document.querySelectorAll('.road-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.roadMode = btn.dataset.road;
        if (roadSpring) roadSpring.update(false);
        updateEnergyFlowDiagram();
      });
    });
  }

  // 更新模組三四大動力架構 SVG 能量流向、節點狀態、離合器鎖定標記、效率損耗 % 與說明
  function updateEnergyFlowDiagram() {
    const modeData = DATA.roadModes[state.roadMode];
    if (!modeData) return;

    const sections = ['series', 'ths', 'ehev', 'bev'];
    const activeLines = new Set();
    const activeNodes = new Set();

    sections.forEach(key => {
      const cfg = modeData[key];
      if (!cfg) return;
      (cfg.activeLines || []).forEach(id => activeLines.add(id));
      (cfg.activeNodes || []).forEach(id => activeNodes.add(id));
    });

    document.querySelectorAll('.flow-svg .flow-line[id]').forEach(el => {
      el.classList.toggle('inactive', !activeLines.has(el.id));
    });

    document.querySelectorAll('.flow-svg .svg-node[id]').forEach(el => {
      const isRef = el.classList.contains('is-ref');
      const isActive = activeNodes.has(el.id);
      el.classList.toggle('is-active', isActive);
      el.classList.toggle('is-idle', !isRef && !isActive);
    });

    const tagMap = {
      series: 'mode-tag-series',
      ths: 'mode-tag-ths',
      ehev: 'mode-tag-ehev',
      bev: 'mode-tag-bev'
    };
    const noteMap = {
      series: 'arch-note-series',
      ths: 'arch-note-ths',
      ehev: 'arch-note-ehev',
      bev: 'arch-note-bev'
    };
    const teleMap = {
      series: 'arch-telemetry-series',
      ths: 'arch-telemetry-ths',
      ehev: 'arch-telemetry-ehev',
      bev: 'arch-telemetry-bev'
    };

    sections.forEach(key => {
      const cfg = modeData[key];
      if (!cfg) return;
      const tagEl = document.getElementById(tagMap[key]);
      if (tagEl && txt(cfg, 'modeTag')) tagEl.textContent = txt(cfg, 'modeTag');
      const noteEl = document.getElementById(noteMap[key]);
      if (noteEl && txt(cfg, 'note')) noteEl.textContent = txt(cfg, 'note');
      const teleEl = document.getElementById(teleMap[key]);
      if (teleEl && cfg.effPct != null) {
        const steps = (IS_EN && Array.isArray(cfg.stepsEn) ? cfg.stepsEn : cfg.steps) || [];
        const lossTxt = txt(cfg, 'lossLabel');
        const effClass = cfg.effPct < 70 ? 'arch-eff-pill is-mid' : 'arch-eff-pill';
        const effLabel = IS_EN
          ? `${state.roadMode === 'regen' ? 'Recovery' : 'Path Eff.'} ${cfg.effPct}%`
          : `${state.roadMode === 'regen' ? '回收效率' : '路徑效率'} ${cfg.effPct}%`;
        const stepsHtml = steps.map((st, i) => `
          <button type="button" class="arch-step-chip" data-arch-key="${key}" data-step-idx="${i}"><span class="arch-step-num">${i + 1}</span>${escapeHtml(st)}</button>
          ${i < steps.length - 1 ? '<span class="arch-step-arrow" aria-hidden="true">→</span>' : ''}
        `).join('');
        teleEl.innerHTML = `
          <div class="arch-telemetry-top">
            <span class="${effClass}">${sfIcon('gauge.with.needle.fill', 'sf-sm')} ${effLabel}</span>
            <span class="arch-loss-pill">${escapeHtml(lossTxt)}</span>
          </div>
          ${steps.length ? `<div class="arch-steps-row">${stepsHtml}</div>` : ''}
        `;
      }
    });

    const clutchTextEl = document.getElementById('svg-ehev-clutch-state');
    const clutchNodeEl = document.getElementById('node-ehev-clutch');
    if (clutchTextEl && txt(modeData.ehev, 'clutchText')) {
      clutchTextEl.textContent = txt(modeData.ehev, 'clutchText');
    }
    if (clutchNodeEl) {
      clutchNodeEl.classList.toggle('is-locked', Boolean(modeData.ehev?.clutchLocked));
    }

    if (typeof updateArchPkSummary === 'function') {
      updateArchPkSummary();
    }
    if (typeof syncArchZoomModal === 'function') {
      syncArchZoomModal();
    }
  }

  let cachedSansFontStack = '';

  function getSansFontStack() {
    if (!cachedSansFontStack) {
      const cssFont = getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim();
      cachedSansFontStack = cssFont || '"SF Pro", "SF Pro Text", "PingFang TC", "Inter", "Noto Sans TC", "Segoe UI", "Microsoft JhengHei", sans-serif';
    }
    return cachedSansFontStack;
  }

  // 初始化 Chart.js 三張圖表
  function initCharts() {
    const colors = getChartThemeColors();
    if (window.Chart) {
      Chart.defaults.font.family = getSansFontStack();
      Chart.defaults.devicePixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    }

    const ctxCarbon = document.getElementById('chartAnnualCarbon')?.getContext('2d');
    if (ctxCarbon) {
      carbonBarChart = new Chart(ctxCarbon, {
        type: 'bar',
        data: {
          labels: IS_EN ? ['Gasoline ICE', 'Hybrid HEV', 'Electric BEV'] : ['純油車 ICE', '油電車 HEV', '純電車 BEV'],
          datasets: [{
            label: IS_EN ? 'Annual Driving CO2 (kg CO2e)' : '年度行駛碳排量 (kg CO2e)',
            data: [0, 0, 0],
            backgroundColor: [colors.iceFill, colors.hevFill, colors.bevFill],
            borderColor: [colors.ice, colors.hev, colors.bev],
            borderWidth: 2,
            borderRadius: 8,
            maxBarThickness: 64
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: {
            duration: () => (prefersReducedMotion() ? 0 : (chartEntrance.barsAnimating ? 780 : 260)),
            easing: 'easeOutQuart',
            delay: ctx => (chartEntrance.barsAnimating && ctx.type === 'data' && ctx.mode === 'default'
              ? ctx.dataIndex * 95
              : 0)
          },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: ctx => ` ${formatNum(ctx.parsed.y)} ${IS_EN ? 'kg CO2e / yr' : 'kg CO2e / 年'}`
              }
            }
          },
          scales: {
            x: {
              ticks: { color: colors.tick, font: { weight: '700', size: 13 } },
              grid: { display: false }
            },
            y: {
              beginAtZero: true,
              ticks: {
                color: colors.tick,
                callback: v => `${formatNum(v)} kg`
              },
              grid: { color: colors.grid }
            }
          }
        }
      });
    }

    const ctxCost = document.getElementById('chartAnnualCost')?.getContext('2d');
    if (ctxCost) {
      costBarChart = new Chart(ctxCost, {
        type: 'bar',
        data: {
          labels: IS_EN ? ['Gasoline ICE', 'Hybrid HEV', 'Electric BEV'] : ['純油車 ICE', '油電車 HEV', '純電車 BEV'],
          datasets: [{
            label: IS_EN ? 'Annual Fuel / Charging Cost (NT$)' : '年度油資／充電花費 (NT$)',
            data: [0, 0, 0],
            backgroundColor: [colors.iceFill, colors.hevFill, colors.bevFill],
            borderColor: [colors.ice, colors.hev, colors.bev],
            borderWidth: 2,
            borderRadius: 8,
            maxBarThickness: 64
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: {
            duration: () => (prefersReducedMotion() ? 0 : (chartEntrance.barsAnimating ? 780 : 260)),
            easing: 'easeOutQuart',
            delay: ctx => (chartEntrance.barsAnimating && ctx.type === 'data' && ctx.mode === 'default'
              ? 140 + ctx.dataIndex * 95
              : 0)
          },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: ctx => ` NT$ ${formatNum(ctx.parsed.y)} ${IS_EN ? '/ yr' : '/ 年'}`
              }
            }
          },
          scales: {
            x: {
              ticks: { color: colors.tick, font: { weight: '700', size: 13 } },
              grid: { display: false }
            },
            y: {
              beginAtZero: true,
              ticks: {
                color: colors.tick,
                callback: v => `$${formatNum(v)}`
              },
              grid: { color: colors.grid }
            }
          }
        }
      });
    }

    const ctxTco = document.getElementById('chartTcoBreakdown')?.getContext('2d');
    if (ctxTco) {
      tcoBreakdownChart = new Chart(ctxTco, {
        type: 'bar',
        data: {
          labels: IS_EN ? ['Gasoline ICE', 'Hybrid HEV', 'Electric BEV'] : ['純油車 ICE', '油電車 HEV', '純電車 BEV'],
          datasets: [
            {
              label: IS_EN ? 'Depreciation' : '預估折舊',
              data: [0, 0, 0],
              backgroundColor: 'rgba(142, 142, 147, 0.80)',
              borderColor: '#8e8e93',
              borderWidth: 1,
              borderRadius: 4,
              maxBarThickness: 64
            },
            {
              label: IS_EN ? 'Energy (Fuel/Elec)' : '能源花費',
              data: [0, 0, 0],
              backgroundColor: 'rgba(41, 151, 255, 0.82)',
              borderColor: '#2997ff',
              borderWidth: 1,
              borderRadius: 4,
              maxBarThickness: 64
            },
            {
              label: IS_EN ? 'License & Fuel Tax' : '牌照／燃料稅',
              data: [0, 0, 0],
              backgroundColor: 'rgba(255, 180, 48, 0.82)',
              borderColor: '#ffb430',
              borderWidth: 1,
              borderRadius: 4,
              maxBarThickness: 64
            },
            {
              label: IS_EN ? 'Maintenance' : '保養與耗材',
              data: [0, 0, 0],
              backgroundColor: 'rgba(48, 209, 88, 0.78)',
              borderColor: '#30d158',
              borderWidth: 1,
              borderRadius: 6,
              maxBarThickness: 64
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: {
            duration: () => (prefersReducedMotion() ? 0 : 280)
          },
          plugins: {
            legend: {
              position: 'bottom',
              labels: {
                color: colors.tick,
                usePointStyle: true,
                pointStyle: 'circle',
                boxWidth: 7,
                boxHeight: 7,
                padding: 14,
                font: { weight: '600', size: 12 }
              }
            },
            tooltip: {
              callbacks: {
                label: ctx => IS_EN
                  ? ` ${ctx.dataset.label}: NT$ ${formatNum(Math.round(ctx.parsed.y * 10000))}`
                  : ` ${ctx.dataset.label}：${ctx.parsed.y.toFixed(1)} 萬元 (NT$ ${formatNum(Math.round(ctx.parsed.y * 10000))})`
              }
            }
          },
          scales: {
            x: {
              stacked: true,
              ticks: { color: colors.tick, font: { weight: '700', size: 13 } },
              grid: { display: false }
            },
            y: {
              stacked: true,
              beginAtZero: true,
              ticks: {
                color: colors.tick,
                callback: v => IS_EN ? `${v}0k` : `${v}萬`
              },
              grid: { color: colors.grid }
            }
          }
        }
      });
    }

    // 全生命週期曲線左至右漸進裁切繪製插件（兼顧游標即時中斷與平滑領航點）
    const lcaProgressiveClipPlugin = {
      id: 'lcaProgressiveClip',
      beforeDatasetsDraw(chart) {
        const progress = prefersReducedMotion() ? 1 : chartEntrance.lcaProgress;
        if (progress >= 0.999) {
          chart._hasLcaClip = false;
          return;
        }
        const { ctx, chartArea } = chart;
        if (!chartArea) return;
        const { left, right, top, bottom } = chartArea;
        const clipWidth = Math.max(0, (right - left + 4) * Math.max(0, progress));
        ctx.save();
        ctx.beginPath();
        ctx.rect(left - 2, top - 16, clipWidth, (bottom - top) + 32);
        ctx.clip();
        chart._hasLcaClip = true;
      },
      afterDatasetsDraw(chart) {
        if (chart._hasLcaClip) {
          chart.ctx.restore();
          chart._hasLcaClip = false;
        }
        const progress = prefersReducedMotion() ? 1 : chartEntrance.lcaProgress;
        if (progress > 0.005 && progress < 0.999 && lcaEvalCache && chart.chartArea) {
          const { ctx, scales: { x, y } } = chart;
          const px0 = x.getPixelForValue(0);
          const px20 = x.getPixelForValue(20);
          if (!Number.isFinite(px0) || !Number.isFinite(px20) || px20 <= px0) return;
          const wan = progress * 20;
          const xLead = px0 + (wan / 20) * (px20 - px0);
          const pt = evaluateAtWanKm(wan);
          const colors = getChartThemeColors();
          const isLight = state.theme === 'light';
          if (!pt) return;
          ctx.save();
          [
            { yVal: y.getPixelForValue(pt.iceCo2), color: colors.ice },
            { yVal: y.getPixelForValue(pt.hevCo2), color: colors.hev },
            { yVal: y.getPixelForValue(pt.bevCo2), color: colors.bev }
          ].forEach(d => {
            if (!Number.isFinite(d.yVal)) return;
            ctx.beginPath();
            ctx.arc(xLead, d.yVal, 4, 0, Math.PI * 2);
            ctx.fillStyle = d.color;
            ctx.fill();
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = isLight ? '#ffffff' : '#000000';
            ctx.stroke();
          });
          ctx.restore();
        }
      }
    };

    // 自訂全生命週期視覺指標插件 (極簡單一黃金交叉參考線、靜謐交會點與滑鼠即時浮動讀數卡)
    const lcaOverlayPlugin = {
      id: 'crossoverMarker',
      afterDatasetsDraw(chart) {
        const meta = chart.options.plugins.crossoverMarker;
        if (!meta) return;
        const { ctx, chartArea: { left, right, top, bottom }, scales: { x, y } } = chart;
        const px0 = x.getPixelForValue(0);
        const px20 = x.getPixelForValue(20);
        if (!Number.isFinite(px0) || !Number.isFinite(px20) || px20 <= px0) return;

        const wanToX = w => px0 + (w / 20) * (px20 - px0);
        const colors = getChartThemeColors();
        const isLight = state.theme === 'light';
        const fontStack = getSansFontStack();
        const isReduced = prefersReducedMotion();
        const effectiveProgress = isReduced ? 1 : (chartEntrance.lcaEntered ? chartEntrance.lcaProgress : 0);
        const revealWan = effectiveProgress * 20;
        const milestoneAlpha = targetWan => {
          if (effectiveProgress >= 0.999) return 1;
          if (effectiveProgress <= 0 || targetWan == null) return 0;
          return Math.min(1, Math.max(0, (revealWan - targetWan) / 1.2));
        };

        function drawPill(text, centerX, boxY, bg, fg, borderColor) {
          ctx.save();
          ctx.font = `600 11.5px ${fontStack}`;
          const padX = 10;
          const boxH = 22;
          const boxW = ctx.measureText(text).width + padX * 2;
          const boxX = Math.min(Math.max(centerX - boxW / 2, left + 4), right - boxW - 4);
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.roundRect(boxX, boxY, boxW, boxH, 999);
          ctx.fill();
          if (borderColor) {
            ctx.strokeStyle = borderColor;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
          ctx.fillStyle = fg;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(text, boxX + boxW / 2, boxY + boxH / 2 + 0.5);
          ctx.restore();
        }

        // 1. BEV vs ICE 超越純油靜謐圓點 (隨曲線繪製抵達時淡入)
        if (meta.crossIceWanKm != null && meta.crossIceWanKm >= 0 && meta.crossIceWanKm <= 20 && lcaEvalCache) {
          const alphaIce = milestoneAlpha(meta.crossIceWanKm);
          if (alphaIce > 0.01) {
            const xIce = wanToX(meta.crossIceWanKm);
            const ptIce = evaluateAtWanKm(meta.crossIceWanKm);
            const yDot = y.getPixelForValue(ptIce.iceCo2);
            if (Number.isFinite(yDot)) {
              ctx.save();
              ctx.globalAlpha = alphaIce;
              ctx.beginPath();
              ctx.arc(xIce, yDot, 4, 0, Math.PI * 2);
              ctx.fillStyle = colors.hev;
              ctx.fill();
              ctx.lineWidth = 1.5;
              ctx.strokeStyle = isLight ? '#ffffff' : '#000000';
              ctx.stroke();
              ctx.restore();
            }
          }
        }

        // 2. BEV vs HEV 主黃金交叉細虛線與柔和標籤 (隨曲線抵達淡入)
        if (meta.crossHevWanKm != null && meta.crossHevWanKm >= 0 && meta.crossHevWanKm <= 20) {
          const alphaHev = milestoneAlpha(meta.crossHevWanKm);
          if (alphaHev > 0.01) {
            const xHev = wanToX(meta.crossHevWanKm);
            ctx.save();
            ctx.globalAlpha = alphaHev;
            ctx.beginPath();
            ctx.setLineDash([4, 4]);
            ctx.lineWidth = 1.2;
            ctx.strokeStyle = isLight ? 'rgba(178, 80, 0, 0.65)' : 'rgba(255, 213, 0, 0.65)';
            ctx.moveTo(xHev, top + 30);
            ctx.lineTo(xHev, bottom);
            ctx.stroke();

            if (lcaEvalCache) {
              const ptHev = evaluateAtWanKm(meta.crossHevWanKm);
              const yDot = y.getPixelForValue(ptHev.hevCo2);
              if (Number.isFinite(yDot)) {
                ctx.setLineDash([]);
                ctx.beginPath();
                ctx.arc(xHev, yDot, 4.5, 0, Math.PI * 2);
                ctx.fillStyle = colors.amber;
                ctx.fill();
                ctx.lineWidth = 1.5;
                ctx.strokeStyle = isLight ? '#ffffff' : '#000000';
                ctx.stroke();
              }
            }
            drawPill(
              IS_EN
                ? `Break-Even ${formatCompactKmEn(meta.crossHevWanKm * 10000)}`
                : `黃金交叉 ${meta.crossHevWanKm.toFixed(1)} 萬km`,
              xHev,
              top + 6,
              isLight ? 'rgba(255, 255, 255, 0.96)' : 'rgba(14, 14, 14, 0.92)',
              colors.amber,
              isLight ? 'rgba(178, 80, 0, 0.42)' : 'rgba(255, 213, 0, 0.42)'
            );
            ctx.restore();
          }
        }

        // 3. 互動式 Scrubber 十字細線與極簡浮動讀數卡
        const activeScrubWan = lcaScrub.pinnedWanKm != null ? lcaScrub.pinnedWanKm : lcaScrub.hoverWanKm;
        if (activeScrubWan != null && lcaEvalCache) {
          const pt = evaluateAtWanKm(activeScrubWan);
          const xScrub = wanToX(activeScrubWan);
          const yIce = y.getPixelForValue(pt.iceCo2);
          const yHev = y.getPixelForValue(pt.hevCo2);
          const yBev = y.getPixelForValue(pt.bevCo2);

          ctx.save();
          ctx.beginPath();
          ctx.setLineDash([]);
          ctx.lineWidth = 1;
          ctx.strokeStyle = isLight ? 'rgba(29, 29, 31, 0.28)' : 'rgba(245, 245, 247, 0.30)';
          ctx.moveTo(xScrub, top);
          ctx.lineTo(xScrub, bottom);
          ctx.stroke();

          const dots = [
            { key: 'ice', yVal: yIce, color: colors.ice },
            { key: 'hev', yVal: yHev, color: colors.hev },
            { key: 'bev', yVal: yBev, color: colors.bev }
          ];
          dots.forEach(d => {
            if (!Number.isFinite(d.yVal)) return;
            if (d.key === pt.winner) {
              ctx.beginPath();
              ctx.arc(xScrub, d.yVal, 8.5, 0, Math.PI * 2);
              ctx.fillStyle = isLight ? 'rgba(29, 29, 31, 0.08)' : 'rgba(245, 245, 247, 0.12)';
              ctx.fill();
            }
            ctx.beginPath();
            ctx.arc(xScrub, d.yVal, 4.5, 0, Math.PI * 2);
            ctx.fillStyle = d.color;
            ctx.fill();
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = isLight ? '#ffffff' : '#000000';
            ctx.stroke();
          });

          const cardW = IS_EN ? 236 : 224;
          const cardH = 104;
          const cardX = (xScrub + 14 + cardW <= right - 6)
            ? xScrub + 14
            : Math.max(left + 6, xScrub - cardW - 14);
          const midY = (yIce + yHev + yBev) / 3;
          const cardY = Math.min(Math.max(midY - cardH / 2, top + 12), bottom - cardH - 12);

          ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.98)' : 'rgba(14, 14, 14, 0.94)';
          ctx.shadowColor = 'transparent';
          ctx.shadowBlur = 0;
          ctx.shadowOffsetY = 0;
          ctx.beginPath();
          ctx.roundRect(cardX, cardY, cardW, cardH, 14);
          ctx.fill();

          ctx.strokeStyle = isLight ? 'rgba(0, 0, 0, 0.12)' : '#333336';
          ctx.lineWidth = 1;
          ctx.stroke();

          const yrs = (pt.km / state.annualKm).toFixed(1);
          const headerText = IS_EN
            ? `${lcaScrub.pinnedWanKm != null ? 'Pinned' : 'Inspect'} ${formatCompactKmEn(activeScrubWan * 10000)} · Year ${yrs}`
            : `${lcaScrub.pinnedWanKm != null ? '已鎖定' : '預覽'} ${activeScrubWan.toFixed(1)} 萬km · 第 ${yrs} 年`;
          ctx.font = `600 11.5px ${fontStack}`;
          ctx.fillStyle = isLight ? '#1d1d1f' : '#f5f5f7';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillText(headerText, cardX + 12, cardY + 10);

          const rows = [
            { key: 'ice', label: IS_EN ? 'Gasoline ICE' : '純油 ICE', co2: pt.iceCo2, color: colors.ice },
            { key: 'hev', label: IS_EN ? 'Hybrid HEV' : '油電 HEV', co2: pt.hevCo2, color: colors.hev },
            { key: 'bev', label: IS_EN ? 'Electric BEV' : '純電 BEV', co2: pt.bevCo2, color: colors.bev }
          ];
          rows.forEach((r, idx) => {
            const ry = cardY + 33 + idx * 22;
            ctx.beginPath();
            ctx.arc(cardX + 16, ry + 6, 3.5, 0, Math.PI * 2);
            ctx.fillStyle = r.color;
            ctx.fill();

            ctx.font = `500 11.5px ${fontStack}`;
            ctx.fillStyle = isLight ? '#515154' : '#86868b';
            ctx.textAlign = 'left';
            ctx.fillText(r.label, cardX + 25, ry);

            const tonsText = IS_EN
              ? `${(r.co2 / 1000).toFixed(2)} t`
              : `${(r.co2 / 1000).toFixed(2)} 噸`;
            const diffText = r.key === pt.winner
              ? (IS_EN ? 'Lowest ✓' : '最低碳 ✓')
              : `+${formatNum(Math.round(r.co2 - pt.minCo2))} kg`;
            ctx.textAlign = 'right';
            ctx.font = `600 11.5px ${fontStack}`;
            ctx.fillStyle = isLight ? '#1d1d1f' : '#f5f5f7';
            ctx.fillText(tonsText, cardX + (IS_EN ? 152 : 144), ry);

            ctx.font = `600 11px ${fontStack}`;
            ctx.fillStyle = r.key === pt.winner ? r.color : '#6e6e73';
            ctx.fillText(diffText, cardX + cardW - 12, ry);
          });

          ctx.restore();
        }
      }
    };

    const ctxLca = document.getElementById('chartLifecycleCurve')?.getContext('2d');
    if (ctxLca) {
      lcaLineChart = new Chart(ctxLca, {
        type: 'line',
        plugins: [lcaProgressiveClipPlugin, lcaOverlayPlugin],
        data: {
          labels: [],
          datasets: [
            {
              label: '純油車 (ICE)',
              data: [],
              borderColor: colors.ice,
              backgroundColor: colors.ice,
              borderWidth: 2.2,
              pointRadius: 0,
              pointHoverRadius: 0,
              tension: 0
            },
            {
              label: '油電車 (HEV)',
              data: [],
              borderColor: colors.hev,
              backgroundColor: colors.hev,
              borderWidth: 2.2,
              pointRadius: 0,
              pointHoverRadius: 0,
              tension: 0
            },
            {
              label: '純電車 (BEV - 含大電池製造碳債)',
              data: [],
              borderColor: colors.bev,
              backgroundColor: colors.bev,
              borderWidth: 2.6,
              pointRadius: 0,
              pointHoverRadius: 0,
              tension: 0
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: {
            duration: () => (prefersReducedMotion() ? 0 : 260)
          },
          interaction: {
            mode: 'index',
            intersect: false
          },
          plugins: {
            crossoverMarker: { crossHevWanKm: null, crossIceWanKm: null, plannedWanKm: null },
            legend: {
              labels: {
                color: colors.tick,
                usePointStyle: true,
                pointStyle: 'circle',
                boxWidth: 7,
                boxHeight: 7,
                padding: 18,
                font: { weight: '600', size: 12.5 }
              }
            },
            tooltip: {
              enabled: false
            }
          },
          scales: {
            x: {
              ticks: { color: colors.tick, font: { weight: '600' } },
              grid: { color: colors.grid }
            },
            y: {
              ticks: {
                color: colors.tick,
                callback: v => `${(v / 1000).toFixed(0)} ${IS_EN ? 't' : '噸'}`
              },
              grid: { color: colors.grid },
              title: {
                display: true,
                text: IS_EN ? 'Cumulative Manufacturing + Driving CO2 (tonnes CO2e)' : '製造＋行駛累積碳排量 (公噸 CO2e)',
                color: colors.tick,
                font: { weight: '700' }
              }
            }
          }
        }
      });

      let lcaCanvasRect = null;
      let lcaScrubRaf = null;

      window.addEventListener('resize', () => { lcaCanvasRect = null; }, { passive: true });
      ctxLca.canvas.addEventListener('pointerenter', () => {
        lcaCanvasRect = ctxLca.canvas.getBoundingClientRect();
      });

      function pointerToWanKm(clientX) {
        if (!lcaLineChart || !lcaLineChart.chartArea || !lcaLineChart.scales?.x) return null;
        const rect = lcaCanvasRect || (lcaCanvasRect = ctxLca.canvas.getBoundingClientRect());
        const xPx = clientX - rect.left;
        const { left, right } = lcaLineChart.chartArea;
        if (xPx < left - 12 || xPx > right + 12) return null;

        const px0 = lcaLineChart.scales.x.getPixelForValue(0);
        const px20 = lcaLineChart.scales.x.getPixelForValue(20);
        if (!Number.isFinite(px0) || !Number.isFinite(px20) || px20 <= px0) return null;

        const rawWan = ((xPx - px0) / (px20 - px0)) * 20;
        let wan = Math.min(20, Math.max(0, Math.round(rawWan * 10) / 10));

        const meta = lcaLineChart.options.plugins.crossoverMarker;
        if (meta) {
          if (meta.crossHevWanKm != null && meta.crossHevWanKm >= 0 && meta.crossHevWanKm <= 20 && Math.abs(rawWan - meta.crossHevWanKm) <= 0.12) {
            wan = Math.round(meta.crossHevWanKm * 10) / 10;
          } else if (meta.crossIceWanKm != null && meta.crossIceWanKm >= 0 && meta.crossIceWanKm <= 20 && Math.abs(rawWan - meta.crossIceWanKm) <= 0.12) {
            wan = Math.round(meta.crossIceWanKm * 10) / 10;
          }
        }
        return wan;
      }

      ctxLca.canvas.addEventListener('pointermove', e => {
        if (lcaScrub.pinnedWanKm != null) return;
        const wan = pointerToWanKm(e.clientX);
        if (wan === lcaScrub.hoverWanKm) return;
        if (chartEntrance.lcaRafId || !chartEntrance.lcaEntered) {
          finishLcaEntranceImmediately();
        }
        lcaScrub.hoverWanKm = wan;
        if (!lcaScrubRaf) {
          lcaScrubRaf = requestAnimationFrame(() => {
            lcaScrubRaf = null;
            updateLcaInspectorUI();
            if (lcaLineChart) lcaLineChart.draw();
          });
        }
      });

      ctxLca.canvas.addEventListener('pointerleave', () => {
        lcaCanvasRect = null;
        if (lcaScrubRaf) {
          cancelAnimationFrame(lcaScrubRaf);
          lcaScrubRaf = null;
        }
        if (lcaScrub.hoverWanKm == null) return;
        lcaScrub.hoverWanKm = null;
        if (lcaScrub.pinnedWanKm == null) {
          updateLcaInspectorUI();
          lcaLineChart.draw();
        }
      });

      ctxLca.canvas.addEventListener('click', e => {
        lcaCanvasRect = ctxLca.canvas.getBoundingClientRect();
        if (lcaScrubRaf) {
          cancelAnimationFrame(lcaScrubRaf);
          lcaScrubRaf = null;
        }
        if (chartEntrance.lcaRafId || !chartEntrance.lcaEntered) {
          finishLcaEntranceImmediately();
        }
        if (lcaScrub.pinnedWanKm != null) {
          lcaScrub.pinnedWanKm = null;
          lcaScrub.hoverWanKm = pointerToWanKm(e.clientX);
        } else {
          const wan = pointerToWanKm(e.clientX);
          if (wan == null) return;
          lcaScrub.pinnedWanKm = wan;
        }
        updateLcaInspectorUI();
        lcaLineChart.draw();
      });
    }
  }

  function evaluateAtWanKm(wanKm) {
    if (!lcaEvalCache) return null;
    const { iceRes, hevRes, bevRes } = lcaEvalCache;
    const base = DATA.constants.baseVehicleBodyCarbon;
    const km = wanKm * 10000;
    const iceCo2 = base + iceRes.batteryMfgCo2 + iceRes.co2PerKm * km;
    const hevCo2 = base + hevRes.batteryMfgCo2 + hevRes.co2PerKm * km;
    const bevCo2 = base + bevRes.batteryMfgCo2 + bevRes.co2PerKm * km;
    const minCo2 = Math.min(iceCo2, hevCo2, bevCo2);
    let winner = 'ice';
    if (bevCo2 <= hevCo2 && bevCo2 <= iceCo2) winner = 'bev';
    else if (hevCo2 <= iceCo2) winner = 'hev';
    return { wanKm, km, iceCo2, hevCo2, bevCo2, minCo2, winner };
  }

  function updateLcaInspectorUI() {
    if (!lcaEvalCache) return;
    const { hevRes, bevRes, crossVsHev, crossVsIce } = lcaEvalCache;
    const plannedWanKm = Math.min(20, Math.max(0, (state.annualKm * state.years) / 10000));
    const isPinned = lcaScrub.pinnedWanKm != null;
    const isHover = !isPinned && lcaScrub.hoverWanKm != null;
    const activeWanKm = isPinned ? lcaScrub.pinnedWanKm : (isHover ? lcaScrub.hoverWanKm : plannedWanKm);
    const pt = evaluateAtWanKm(activeWanKm);
    if (!pt) return;

    let debtPct = 0;
    if (crossVsHev.status === 'immediate') {
      debtPct = 100;
    } else if (crossVsHev.status === 'valid' && crossVsHev.km > 0) {
      debtPct = Math.min(100, Math.max(0, (pt.km / crossVsHev.km) * 100));
    } else {
      const initialDiff = Math.max(1, bevRes.batteryMfgCo2 - hevRes.batteryMfgCo2);
      const recovered = Math.max(0, (hevRes.co2PerKm - bevRes.co2PerKm) * pt.km);
      debtPct = Math.min(99, Math.max(0, (recovered / initialDiff) * 100));
    }

    const modeEl = document.getElementById('lcaInspMode');
    if (modeEl) {
      modeEl.className = 'lca-mode-pill';
      if (isPinned) {
        modeEl.innerHTML = `${sfIcon('pin.fill', 'sf-sm')} ${IS_EN ? 'Pinned · Click chart to unlock' : '已鎖定預覽 · 點擊圖表任一處解除'}`;
        modeEl.classList.add('is-pinned');
      } else if (isHover) {
        modeEl.innerHTML = `${sfIcon('scope', 'sf-sm')} ${IS_EN ? 'Live Scrub · Click chart to pin mileage' : '即時圖表預覽 · 點擊可鎖定此里程'}`;
        modeEl.classList.add('is-scrubbing');
      } else {
        modeEl.innerHTML = `${sfIcon('circle.fill', 'sf-dot')} ${IS_EN ? 'Default Preview · Your Total Mileage' : '預設預覽 · 您的設定總里程'}`;
      }
    }

    const kmEl = document.getElementById('lcaInspKm');
    if (kmEl) {
      kmEl.textContent = IS_EN
        ? `${formatNum(Math.round(pt.km))} km`
        : `${activeWanKm.toFixed(1)} 萬公里`;
    }

    const yrsEl = document.getElementById('lcaInspYears');
    if (yrsEl) {
      yrsEl.textContent = IS_EN
        ? `Approx. Year ${(pt.km / state.annualKm).toFixed(1)}`
        : `約第 ${(pt.km / state.annualKm).toFixed(1)} 年`;
    }

    const winnerEl = document.getElementById('lcaInspWinner');
    if (winnerEl) {
      winnerEl.className = `lca-winner-pill ${pt.winner}`;
      if (IS_EN) {
        winnerEl.textContent = pt.winner === 'bev'
          ? 'Lowest Carbon Here: Electric BEV'
          : (pt.winner === 'hev' ? 'Lowest Carbon Here: Hybrid HEV' : 'Lowest Carbon Here: Gasoline ICE');
      } else {
        winnerEl.textContent = pt.winner === 'bev'
          ? '此里程最低碳：純電車 BEV'
          : (pt.winner === 'hev' ? '此里程最低碳：油電車 HEV' : '此里程最低碳：純油車 ICE');
      }
    }

    const summaryEl = document.getElementById('lcaInspSummary');
    if (summaryEl) {
      if (IS_EN) {
        if (pt.winner === 'bev') {
          summaryEl.textContent = `Battery debt cleared! BEV saves ${formatNum(Math.round(pt.hevCo2 - pt.bevCo2))} kg CO₂e vs. HEV and ${formatNum(Math.round(pt.iceCo2 - pt.bevCo2))} kg vs. ICE.`;
        } else if (crossVsHev.status === 'valid' && pt.km < crossVsHev.km) {
          const remainEn = formatNum(Math.round(crossVsHev.km - pt.km));
          if (crossVsIce.status === 'valid' && pt.km >= crossVsIce.km) {
            summaryEl.textContent = `BEV beats ICE by ${formatNum(Math.round(pt.iceCo2 - pt.bevCo2))} kg, yet HEV stays ${formatNum(Math.round(pt.bevCo2 - pt.hevCo2))} kg ahead without battery debt (${remainEn} km to BEV break-even).`;
          } else {
            summaryEl.textContent = `BEV is still paying back battery manufacturing carbon; HEV emits ${formatNum(Math.round(pt.bevCo2 - pt.hevCo2))} kg CO₂e less (${remainEn} km to break-even).`;
          }
        } else {
          summaryEl.textContent = `HEV holds the lowest lifecycle carbon footprint, saving ${formatNum(Math.round(pt.bevCo2 - pt.hevCo2))} kg CO₂e compared with BEV.`;
        }
      } else if (pt.winner === 'bev') {
        summaryEl.textContent = `已跨越電池製造碳債門檻！累計較油電車少 ${formatNum(Math.round(pt.hevCo2 - pt.bevCo2))} kg、較純油車少 ${formatNum(Math.round(pt.iceCo2 - pt.bevCo2))} kg CO₂e。`;
      } else if (crossVsHev.status === 'valid' && pt.km < crossVsHev.km) {
        const remainWan = ((crossVsHev.km - pt.km) / 10000).toFixed(1);
        if (crossVsIce.status === 'valid' && pt.km >= crossVsIce.km) {
          summaryEl.textContent = `純電車已領先純油車 ${formatNum(Math.round(pt.iceCo2 - pt.bevCo2))} kg，但油電車仍因無大電池碳債領先純電車 ${formatNum(Math.round(pt.bevCo2 - pt.hevCo2))} kg（距黃金交叉還差 ${remainWan} 萬km）。`;
        } else {
          summaryEl.textContent = `純電車仍在償還電池製造碳債，油電車較純電車少 ${formatNum(Math.round(pt.bevCo2 - pt.hevCo2))} kg CO₂e（純電車距超越油電還差 ${remainWan} 萬km）。`;
        }
      } else {
        summaryEl.textContent = `油電車維持最低全生命週期碳排，較純電車少 ${formatNum(Math.round(pt.bevCo2 - pt.hevCo2))} kg CO₂e。`;
      }
    }

    const chips = [
      { key: 'ice', chipId: 'lcaChipIce', valId: 'lcaValIce', gapId: 'lcaGapIce', co2: pt.iceCo2 },
      { key: 'hev', chipId: 'lcaChipHev', valId: 'lcaValHev', gapId: 'lcaGapHev', co2: pt.hevCo2 },
      { key: 'bev', chipId: 'lcaChipBev', valId: 'lcaValBev', gapId: 'lcaGapBev', co2: pt.bevCo2 }
    ];
    chips.forEach(c => {
      const chipEl = document.getElementById(c.chipId);
      const valEl = document.getElementById(c.valId);
      const gapEl = document.getElementById(c.gapId);
      const isLeader = c.key === pt.winner;
      if (chipEl) chipEl.classList.toggle('is-leader', isLeader);
      if (valEl) valEl.textContent = `${(c.co2 / 1000).toFixed(2)} ${IS_EN ? 't' : '噸'}`;
      if (gapEl) {
        gapEl.textContent = isLeader
          ? (IS_EN ? 'Lowest ✓' : '最低碳 ✓')
          : `+${formatNum(Math.round(c.co2 - pt.minCo2))} kg`;
      }
    });

    const debtPctEl = document.getElementById('lcaDebtPct');
    const debtFillEl = document.getElementById('lcaDebtFill');
    const holdDebtBar = !chartEntrance.lcaEntered && !prefersReducedMotion();
    if (debtPctEl) {
      debtPctEl.textContent = debtPct >= 100
        ? (IS_EN ? '100% Paid Back ✓' : '100% 已回本 ✓')
        : `${Math.round(debtPct)}%`;
    }
    if (debtFillEl) {
      debtFillEl.classList.toggle('is-instant', isHover || isPinned || prefersReducedMotion());
      debtFillEl.style.width = holdDebtBar ? '0%' : `${debtPct.toFixed(1)}%`;
      debtFillEl.classList.toggle('is-paid', debtPct >= 100);
    }
  }

  // 同步年度碳排與年度能源費用長條圖（支援離屏歸零預備與進場錯峰動畫）
  function syncBarCharts(snapshot, holdAtZero = false, instant = false) {
    if (!snapshot) return;
    dirtyCharts.bars = false;
    const { iceRes, hevRes, bevRes } = snapshot;
    const colors = getChartThemeColors();
    const carbonVals = [
      Math.round(iceRes.annualCo2),
      Math.round(hevRes.annualCo2),
      Math.round(bevRes.annualCo2)
    ];
    const costVals = [
      Math.round(iceRes.annualCost),
      Math.round(hevRes.annualCost),
      Math.round(bevRes.annualCost)
    ];
    const updateMode = (holdAtZero || instant) ? 'none' : undefined;

    if (carbonBarChart) {
      const maxCarbon = Math.max(...carbonVals, 100);
      carbonBarChart.data.datasets[0].data = holdAtZero ? [0, 0, 0] : carbonVals;
      carbonBarChart.data.datasets[0].backgroundColor = [colors.iceFill, colors.hevFill, colors.bevFill];
      carbonBarChart.data.datasets[0].borderColor = [colors.ice, colors.hev, colors.bev];
      carbonBarChart.options.scales.x.ticks.color = colors.tick;
      carbonBarChart.options.scales.y.ticks.color = colors.tick;
      carbonBarChart.options.scales.y.grid.color = colors.grid;
      carbonBarChart.options.scales.y.suggestedMax = holdAtZero
        ? Math.ceil((maxCarbon * 1.15) / 100) * 100
        : undefined;
      carbonBarChart.update(updateMode);
    }

    if (costBarChart) {
      const maxCost = Math.max(...costVals, 1000);
      costBarChart.data.datasets[0].data = holdAtZero ? [0, 0, 0] : costVals;
      costBarChart.data.datasets[0].backgroundColor = [colors.iceFill, colors.hevFill, colors.bevFill];
      costBarChart.data.datasets[0].borderColor = [colors.ice, colors.hev, colors.bev];
      costBarChart.options.scales.x.ticks.color = colors.tick;
      costBarChart.options.scales.y.ticks.color = colors.tick;
      costBarChart.options.scales.y.grid.color = colors.grid;
      costBarChart.options.scales.y.suggestedMax = holdAtZero
        ? Math.ceil((maxCost * 1.15) / 1000) * 1000
        : undefined;
      costBarChart.update(updateMode);
    }
  }

  function syncTcoChart(snapshot, instant = false) {
    if (!tcoBreakdownChart || !snapshot || !snapshot.iceTco) return;
    dirtyCharts.tco = false;
    const { iceTco, hevTco, bevTco } = snapshot;
    const colors = getChartThemeColors();
    const toWan = v => Math.round((v / 10000) * 10) / 10;

    tcoBreakdownChart.data.datasets[0].data = [toWan(iceTco.netDepreciation), toWan(hevTco.netDepreciation), toWan(bevTco.netDepreciation)];
    tcoBreakdownChart.data.datasets[1].data = [toWan(iceTco.totalEnergyCost), toWan(hevTco.totalEnergyCost), toWan(bevTco.totalEnergyCost)];
    tcoBreakdownChart.data.datasets[2].data = [toWan(iceTco.totalTaxCost), toWan(hevTco.totalTaxCost), toWan(bevTco.totalTaxCost)];
    tcoBreakdownChart.data.datasets[3].data = [toWan(iceTco.totalMaintCost), toWan(hevTco.totalMaintCost), toWan(bevTco.totalMaintCost)];

    tcoBreakdownChart.options.plugins.legend.labels.color = colors.tick;
    tcoBreakdownChart.options.scales.x.ticks.color = colors.tick;
    tcoBreakdownChart.options.scales.y.ticks.color = colors.tick;
    tcoBreakdownChart.options.scales.y.grid.color = colors.grid;
    tcoBreakdownChart.update(instant ? 'none' : undefined);
  }

  function syncLcaChart(instant = false) {
    if (!lcaLineChart || !lcaEvalCache) return;
    dirtyCharts.lca = false;
    const { iceCar, hevCar, bevCar, iceRes, hevRes, bevRes, crossVsHev, crossVsIce } = lcaEvalCache;
    const colors = getChartThemeColors();
    const iceCarName = txt(iceCar, 'name');
    const hevCarName = txt(hevCar, 'name');
    const bevCarName = txt(bevCar, 'name');
    const totalPlannedKm = state.annualKm * state.years;

    const series = CALC.buildLifecycleSeries(iceRes, hevRes, bevRes);
    lcaLineChart.data.labels = series.stepsWanKm;
    lcaLineChart.data.datasets[0].label = IS_EN ? `ICE: ${iceCarName}` : `純油車：${iceCar.name}`;
    lcaLineChart.data.datasets[0].data = series.iceCurve;
    lcaLineChart.data.datasets[0].borderColor = colors.ice;
    lcaLineChart.data.datasets[0].backgroundColor = colors.ice;

    lcaLineChart.data.datasets[1].label = IS_EN ? `HEV: ${hevCarName}` : `油電車：${hevCar.name}`;
    lcaLineChart.data.datasets[1].data = series.hevCurve;
    lcaLineChart.data.datasets[1].borderColor = colors.hev;
    lcaLineChart.data.datasets[1].backgroundColor = colors.hev;

    lcaLineChart.data.datasets[2].label = IS_EN
      ? `BEV: ${bevCarName} (${state.bevBatteryKwh} kWh)`
      : `純電車：${bevCar.name} (${state.bevBatteryKwh}kWh)`;
    lcaLineChart.data.datasets[2].data = series.bevCurve;
    lcaLineChart.data.datasets[2].borderColor = colors.bev;
    lcaLineChart.data.datasets[2].backgroundColor = colors.bev;

    const plannedWanKm = Math.min(20, Math.max(0, totalPlannedKm / 10000));
    lcaLineChart.options.plugins.crossoverMarker.crossHevWanKm =
      crossVsHev.status === 'valid' ? (crossVsHev.km / 10000)
        : (crossVsHev.status === 'immediate' ? 0 : null);
    lcaLineChart.options.plugins.crossoverMarker.crossIceWanKm =
      crossVsIce.status === 'valid' ? (crossVsIce.km / 10000)
        : (crossVsIce.status === 'immediate' ? 0 : null);
    lcaLineChart.options.plugins.crossoverMarker.plannedWanKm = plannedWanKm;

    lcaLineChart.options.plugins.legend.labels.color = colors.tick;
    lcaLineChart.options.scales.x.ticks.color = colors.tick;
    lcaLineChart.options.scales.x.grid.color = colors.grid;
    lcaLineChart.options.scales.y.ticks.color = colors.tick;
    lcaLineChart.options.scales.y.grid.color = colors.grid;
    lcaLineChart.options.scales.y.title.color = colors.tick;

    if (!chartEntrance.lcaEntered && !prefersReducedMotion()) {
      chartEntrance.lcaProgress = 0;
      lcaLineChart.update('none');
    } else {
      if (chartEntrance.lcaRafId) finishLcaEntranceImmediately();
      lcaLineChart.update(instant ? 'none' : undefined);
    }
  }

  // 主計算與介面同步更新
  function updateAllCalculationsAndUI(opts = {}) {
    const interactive = Boolean(opts && opts.interactive);
    const rHome = state.homeChargeRatio / 100;
    const blendedElecPrice = rHome * state.homeElecPrice + (1 - rHome) * state.fastElecPrice;

    // 更新滑桿數值顯示
    const setTxt = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    setTxt('valAnnualKm', `${formatNum(state.annualKm)} km`);
    setTxt('valYears', IS_EN
      ? `${state.years} yrs (${formatNum(state.annualKm * state.years)} km total)`
      : `${state.years} 年 (總計 ${(state.annualKm * state.years / 10000).toFixed(1)} 萬km)`);
    setTxt('valCityRatio', IS_EN
      ? `City ${state.cityRatio}% / Hwy ${100 - state.cityRatio}%`
      : `市區 ${state.cityRatio}% / 高速 ${100 - state.cityRatio}%`);
    setTxt('valGasPrice', `NT$ ${state.gasPrice.toFixed(1)} / L`);
    setTxt('valHomeElec', `NT$ ${state.homeElecPrice.toFixed(1)} / kWh`);
    setTxt('valFastElec', `NT$ ${state.fastElecPrice.toFixed(1)} / kWh`);
    setTxt('valHomeRatio', IS_EN
      ? `Home ${state.homeChargeRatio}% (Avg NT$${blendedElecPrice.toFixed(2)}/kWh)`
      : `家充 ${state.homeChargeRatio}% (均價 $${blendedElecPrice.toFixed(2)}/度)`);
    setTxt('advancedParamsSummary', IS_EN
      ? `Gas $${state.gasPrice.toFixed(1)} · Home ${state.homeChargeRatio}%`
      : `油價 $${state.gasPrice.toFixed(1)} · 家充 ${state.homeChargeRatio}%`);
    setTxt('valBattMfg', `${state.batteryMfgFactor} kg CO2e / kWh`);
    setTxt('valBevKwh', `${Number(state.bevBatteryKwh).toFixed(1)} kWh`);
    setTxt('valActiveGrid', `${state.gridFactor.toFixed(3)} kg CO2e/kWh`);

    const calcParams = {
      annualKm: state.annualKm,
      years: state.years,
      cityRatio: state.cityRatio,
      gasPrice: state.gasPrice,
      blendedElecPrice,
      gridFactor: state.gridFactor,
      gasolineFactor: DATA.constants.gasolineFactor,
      batteryMfgFactor: state.batteryMfgFactor,
      bevBatteryKwhOverride: state.bevBatteryKwh,
      realWorldFlags: state.realWorldFlags
    };

    // 同步真實路況耗能修正徽章
    const rwBadge = document.getElementById('realWorldModBadge');
    if (rwBadge) {
      const activeMods = Object.keys(state.realWorldFlags).filter(k => state.realWorldFlags[k]);
      rwBadge.classList.toggle('is-active', activeMods.length > 0);
      if (activeMods.length === 0) {
        rwBadge.textContent = IS_EN ? 'Standard Lab Base' : '標準測試基準';
      } else {
        const icePen = Math.round(CALC.calcRealWorldPenalty('ice', state.realWorldFlags) * 100);
        const bevPen = Math.round(CALC.calcRealWorldPenalty('bev', state.realWorldFlags) * 100);
        rwBadge.textContent = IS_EN
          ? `ICE +${icePen}% · BEV +${bevPen}%`
          : `油 +${icePen}% · 電 +${bevPen}%`;
      }
    }

    const iceCar = getVehicleById(state.iceId);
    const hevCar = getVehicleById(state.hevId);
    const bevCar = getVehicleById(state.bevId);

    const iceRes = CALC.evaluateVehicle(iceCar, calcParams);
    const hevRes = CALC.evaluateVehicle(hevCar, calcParams);
    const bevRes = CALC.evaluateVehicle(bevCar, calcParams);
    const iceTco = CALC.evaluateTCO(iceCar, iceRes, calcParams);
    const hevTco = CALC.evaluateTCO(hevCar, hevRes, calcParams);
    const bevTco = CALC.evaluateTCO(bevCar, bevRes, calcParams);
    latestCalcSnapshot = { iceRes, hevRes, bevRes, iceTco, hevTco, bevTco };

    // 更新 KPI 卡片與首頁動態排碳舞台之實車視覺圖
    const iceVis = document.getElementById('kpiIceVisual');
    const hevVis = document.getElementById('kpiHevVisual');
    const bevVis = document.getElementById('kpiBevVisual');
    if (iceVis && iceVis.dataset.carId !== iceCar.id) {
      iceVis.dataset.carId = iceCar.id;
      iceVis.innerHTML = renderVehicleMedia(iceCar);
    }
    if (hevVis && hevVis.dataset.carId !== hevCar.id) {
      hevVis.dataset.carId = hevCar.id;
      hevVis.innerHTML = renderVehicleMedia(hevCar);
    }
    if (bevVis && bevVis.dataset.carId !== bevCar.id) {
      bevVis.dataset.carId = bevCar.id;
      bevVis.innerHTML = renderVehicleMedia(bevCar);
    }

    const stageIce = document.getElementById('visualCarIce');
    const stageHev = document.getElementById('visualCarHev');
    const stageBev = document.getElementById('visualCarBev');
    if (stageIce && stageIce.dataset.carId !== iceCar.id) {
      stageIce.dataset.carId = iceCar.id;
      stageIce.innerHTML = renderVehicleMedia(iceCar);
    }
    if (stageHev && stageHev.dataset.carId !== hevCar.id) {
      stageHev.dataset.carId = hevCar.id;
      stageHev.innerHTML = renderVehicleMedia(hevCar);
    }
    if (stageBev && stageBev.dataset.carId !== bevCar.id) {
      stageBev.dataset.carId = bevCar.id;
      stageBev.innerHTML = renderVehicleMedia(bevCar);
    }
    const visualMeters = document.querySelectorAll('.visual-meter-pill');
    if (visualMeters.length >= 3) {
      visualMeters[0].textContent = IS_EN ? `~${formatNum(Math.round(iceRes.annualCo2))} kg CO₂/yr` : `年排碳 ~${formatNum(Math.round(iceRes.annualCo2))} kg`;
      visualMeters[1].textContent = IS_EN ? `~${formatNum(Math.round(hevRes.annualCo2))} kg CO₂/yr` : `年排碳 ~${formatNum(Math.round(hevRes.annualCo2))} kg`;
      visualMeters[2].textContent = IS_EN ? `~${formatNum(Math.round(bevRes.annualCo2))} kg CO₂/yr` : `年排碳 ~${formatNum(Math.round(bevRes.annualCo2))} kg`;
    }

    // 更新 Module 2 KPI 卡片（離屏先保持 0，進入視窗後從 0 滾動進場）
    const holdKpi = !chartEntrance.kpiEntered && !prefersReducedMotion();
    const hevSavedCo2 = Math.max(0, iceRes.annualCo2 - hevRes.annualCo2);
    const hevTrees = hevSavedCo2 / DATA.constants.treeAbsorptionPerYear;
    const bevSavedCo2 = Math.max(0, iceRes.annualCo2 - bevRes.annualCo2);
    const bevTrees = bevSavedCo2 / DATA.constants.treeAbsorptionPerYear;

    const iceCarName = txt(iceCar, 'name');
    const hevCarName = txt(hevCar, 'name');
    const bevCarName = txt(bevCar, 'name');

    setTxt('kpiIceName', iceCarName);
    setTxt('kpiIceEff', `${iceRes.weightedEff.toFixed(1)} km/L`);
    setTxt('kpiHevName', hevCarName);
    setTxt('kpiHevEff', `${hevRes.weightedEff.toFixed(1)} km/L`);
    setTxt('kpiHevTrees', IS_EN
      ? `Annual CO₂ reduction ≈ planting ${Math.round(hevTrees)} trees`
      : `年減碳省下 ≈ 種植 ${Math.round(hevTrees)} 棵樹`);
    renderForestAnalogy('kpiHevForest', hevSavedCo2, hevTrees);
    setTxt('kpiBevName', bevCarName);
    setTxt('kpiBevEff', `${bevRes.weightedEff.toFixed(2)} km/kWh`);
    setTxt('kpiBevTrees', IS_EN
      ? `Annual CO₂ reduction ≈ planting ${Math.round(bevTrees)} trees`
      : `年減碳省下 ≈ 種植 ${Math.round(bevTrees)} 棵樹`);
    renderForestAnalogy('kpiBevForest', bevSavedCo2, bevTrees);

    if (holdKpi) {
      ['kpiIceCo2', 'kpiHevCo2', 'kpiBevCo2'].forEach(id => {
        numberAnimState.set(id, { current: 0, rafId: null });
        setTxt(id, '0 kg');
      });
      ['kpiIceCost', 'kpiHevCost', 'kpiBevCost'].forEach(id => {
        numberAnimState.set(id, { current: 0, rafId: null });
        setTxt(id, 'NT$ 0');
      });
    } else {
      const numOpts = interactive ? { instant: true } : false;
      animateNumber('kpiIceCo2', iceRes.annualCo2, v => `${formatNum(Math.round(v))} kg`, numOpts);
      animateNumber('kpiIceCost', iceRes.annualCost, v => `NT$ ${formatNum(Math.round(v))}`, numOpts);
      animateNumber('kpiHevCo2', hevRes.annualCo2, v => `${formatNum(Math.round(v))} kg`, numOpts);
      animateNumber('kpiHevCost', hevRes.annualCost, v => `NT$ ${formatNum(Math.round(v))}`, numOpts);
      animateNumber('kpiBevCo2', bevRes.annualCo2, v => `${formatNum(Math.round(v))} kg`, numOpts);
      animateNumber('kpiBevCost', bevRes.annualCost, v => `NT$ ${formatNum(Math.round(v))}`, numOpts);
    }
    hasCompletedInitialRender = true;

    // 智慧結論橫幅 (Module 2)
    const crossVsHev = CALC.calcCrossoverKm(hevRes, bevRes);
    const crossVsIce = CALC.calcCrossoverKm(iceRes, bevRes);
    const totalPlannedKm = state.annualKm * state.years;
    const totalCostSavedBevVsIce = Math.round(iceRes.totalEnergyCost - bevRes.totalEnergyCost);
    const totalCostSavedHevVsIce = Math.round(iceRes.totalEnergyCost - hevRes.totalEnergyCost);

    const verdictEl = document.getElementById('comparatorVerdict');
    if (verdictEl) {
      if (IS_EN) {
        if (crossVsHev.status === 'valid' && totalPlannedKm < crossVsHev.km) {
          verdictEl.innerHTML = `
            <strong>Counter-Intuitive Finding (Low/Mid Mileage):</strong> Over <strong>${state.years} years</strong> (<strong>${formatNum(totalPlannedKm)} km</strong>), the BEV has not yet reached its carbon break-even point vs. the HEV (<strong>${formatNum(Math.round(crossVsHev.km))} km</strong>). Under this profile, <strong>${hevCarName}</strong> produces <strong>${formatNum(Math.round(bevRes.lifecycleTotalCo2 - hevRes.lifecycleTotalCo2))} kg CO2e</strong> less across the full lifecycle while saving <strong>NT$ ${formatNum(totalCostSavedHevVsIce)}</strong> in fuel vs. gasoline.
          `;
        } else if (crossVsHev.status === 'valid') {
          const yearsToCross = (crossVsHev.km / state.annualKm).toFixed(1);
          verdictEl.innerHTML = `
            <strong>High-Mileage EV Advantage:</strong> Over <strong>${state.years} years</strong> (<strong>${formatNum(totalPlannedKm)} km</strong>), you cross the battery break-even point around <strong>Year ${yearsToCross} (${formatNum(Math.round(crossVsHev.km))} km)</strong>. <strong>${bevCarName}</strong> achieves the lowest total lifecycle carbon and saves <strong>NT$ ${formatNum(totalCostSavedBevVsIce)}</strong> in energy vs. gasoline.
          `;
        } else {
          verdictEl.innerHTML = `
            <strong>Urban Commute Verdict:</strong> With current grid intensity and urban traffic efficiency, <strong>${hevCarName}</strong> matches per-km carbon closely without home charging hardware or heavy battery carbon debt.
          `;
        }
      } else if (crossVsHev.status === 'valid' && totalPlannedKm < crossVsHev.km) {
        verdictEl.innerHTML = `
          <strong>反直覺洞察（低／中里程情境）：</strong>您設定 ${state.years} 年共行駛 <strong>${(totalPlannedKm / 10000).toFixed(1)} 萬公里</strong>，尚未達純電車超越油電車的電池碳債黃金交叉點（<strong>${(crossVsHev.km / 10000).toFixed(1)} 萬公里</strong>）。在此用車習慣下，<strong>${hevCar.name}</strong> 的全生命週期總碳排反而比純電車低 <strong>${formatNum(Math.round(bevRes.lifecycleTotalCo2 - hevRes.lifecycleTotalCo2))} kg CO2e</strong>，且 ${state.years} 年仍可省下 <strong>NT$ ${formatNum(totalCostSavedHevVsIce)}</strong> 油資。
        `;
      } else if (crossVsHev.status === 'valid') {
        const yearsToCross = (crossVsHev.km / state.annualKm).toFixed(1);
        verdictEl.innerHTML = `
          <strong>高里程純電優勢顯現：</strong>您設定 ${state.years} 年共行駛 <strong>${(totalPlannedKm / 10000).toFixed(1)} 萬公里</strong>，約在第 <strong>${yearsToCross} 年（${(crossVsHev.km / 10000).toFixed(1)} 萬公里）</strong>即跨越電池製造碳債黃金交叉點。持有期間 <strong>${bevCar.name}</strong> 全生命週期總碳排最低，能源花費較純油車省下 <strong>NT$ ${formatNum(totalCostSavedBevVsIce)}</strong>。
        `;
      } else {
        verdictEl.innerHTML = `
          <strong>都會通勤情境：</strong>在目前高效率油電與電網係數下，<strong>${hevCar.name}</strong> 每公里排碳與純電車極為接近，免充電樁且幾乎無大電池製造碳債，為都會低速通勤穩健選擇。
        `;
      }
    }

    // 更新 Module 2 長條圖（若暫離視窗則標記 dirty，進視窗立即補繪）
    const holdBarsAtZero = !chartEntrance.barsEntered && !prefersReducedMotion();
    if (chartVisibility.bars) {
      syncBarCharts(latestCalcSnapshot, holdBarsAtZero, interactive);
    } else {
      dirtyCharts.bars = true;
    }

    // 更新 Module 2 財務與全持有成本 (TCO) 儀表板
    const tcoHevPayback = CALC.calcFinancialPayback(iceTco, hevTco);
    const tcoBevPayback = CALC.calcFinancialPayback(iceTco, bevTco);
    const minNetTco = Math.min(iceTco.netTco, hevTco.netTco, bevTco.netTco);
    const tcoWinner = bevTco.netTco <= hevTco.netTco && bevTco.netTco <= iceTco.netTco
      ? 'bev'
      : (hevTco.netTco <= iceTco.netTco ? 'hev' : 'ice');

    setTxt('tcoYearsBadge', IS_EN
      ? `${state.years} yrs · ${formatNum(totalPlannedKm)} km`
      : `持有 ${state.years} 年 · ${(totalPlannedKm / 10000).toFixed(1)} 萬 km`);

    const fmtWan = v => IS_EN ? `NT$ ${formatNum(Math.round(v / 1000))}k` : `${(v / 10000).toFixed(1)} 萬元`;
    const fmtCurrency = v => `NT$ ${formatNum(Math.round(v))}`;
    const fmtPaybackPill = pb => {
      if (pb.status === 'cheaper') return IS_EN ? 'Lower MSRP' : '車價更親民';
      if (pb.status === 'valid') return IS_EN ? `Payback ~${pb.years.toFixed(1)} yrs` : `價差約 ${pb.years.toFixed(1)} 年回本`;
      return IS_EN ? 'Longer Payback' : '價差不易回本';
    };

    const tcoCards = [
      { key: 'ice', suffix: 'Ice', name: iceCarName, tco: iceTco, pb: null },
      { key: 'hev', suffix: 'Hev', name: hevCarName, tco: hevTco, pb: tcoHevPayback },
      { key: 'bev', suffix: 'Bev', name: bevCarName, tco: bevTco, pb: tcoBevPayback }
    ];
    tcoCards.forEach(item => {
      const cardEl = document.getElementById(`tcoCard${item.suffix}`);
      const badgeEl = document.getElementById(`tcoBadge${item.suffix}`);
      const isWinner = item.key === tcoWinner;
      if (cardEl) cardEl.classList.toggle('is-best-tco', isWinner);
      setTxt(`tcoName${item.suffix}`, item.name);
      setTxt(`tcoNet${item.suffix}`, IS_EN ? fmtCurrency(item.tco.netTco) : fmtWan(item.tco.netTco));
      setTxt(`tcoMsrp${item.suffix}`, fmtWan(item.tco.purchasePrice));
      setTxt(`tcoMonthly${item.suffix}`, `${fmtCurrency(item.tco.monthlyNetCost)}${IS_EN ? '/mo' : '/月'}`);
      setTxt(`tcoAnnualOp${item.suffix}`, `${fmtCurrency(item.tco.annualOperatingCost)}${IS_EN ? '/yr' : '/年'}`);
      setTxt(`tcoResale${item.suffix}`, fmtWan(item.tco.estimatedResale));
      if (badgeEl) {
        badgeEl.className = 'tco-status-pill';
        if (isWinner) {
          badgeEl.classList.add('is-best');
          badgeEl.textContent = IS_EN ? 'Lowest Net TCO ✓' : '最低淨成本 ✓';
        } else if (item.pb) {
          badgeEl.classList.add('is-payback');
          badgeEl.textContent = fmtPaybackPill(item.pb);
        } else {
          badgeEl.textContent = IS_EN ? 'Baseline' : '基準對照';
        }
      }
    });

    const tcoTableBody = document.getElementById('tcoTableBody');
    if (tcoTableBody) {
      const rowBest = (vals) => {
        const mn = Math.min(...vals);
        return vals.map(v => v <= mn + 1 ? ' class="tco-best-cell"' : '');
      };
      const depCls = rowBest([iceTco.netDepreciation, hevTco.netDepreciation, bevTco.netDepreciation]);
      const eneCls = rowBest([iceTco.totalEnergyCost, hevTco.totalEnergyCost, bevTco.totalEnergyCost]);
      const taxCls = rowBest([iceTco.totalTaxCost, hevTco.totalTaxCost, bevTco.totalTaxCost]);
      const mntCls = rowBest([iceTco.totalMaintCost, hevTco.totalMaintCost, bevTco.totalMaintCost]);
      const totCls = rowBest([iceTco.netTco, hevTco.netTco, bevTco.netTco]);
      tcoTableBody.innerHTML = `
        <tr>
          <td>${IS_EN ? 'Est. Purchase Price' : '新車參考售價'}</td>
          <td>${fmtCurrency(iceTco.purchasePrice)}</td>
          <td>${fmtCurrency(hevTco.purchasePrice)}</td>
          <td>${fmtCurrency(bevTco.purchasePrice)}</td>
        </tr>
        <tr>
          <td>${IS_EN ? `Est. Resale (${state.years} yr)` : `${state.years} 年預估殘值`}</td>
          <td>−${fmtCurrency(iceTco.estimatedResale)}</td>
          <td>−${fmtCurrency(hevTco.estimatedResale)}</td>
          <td>−${fmtCurrency(bevTco.estimatedResale)}</td>
        </tr>
        <tr>
          <td>${IS_EN ? 'Net Depreciation' : '預估折舊成本'}</td>
          <td${depCls[0]}>${fmtCurrency(iceTco.netDepreciation)}</td>
          <td${depCls[1]}>${fmtCurrency(hevTco.netDepreciation)}</td>
          <td${depCls[2]}>${fmtCurrency(bevTco.netDepreciation)}</td>
        </tr>
        <tr>
          <td>${IS_EN ? `Energy (${state.years} yrs)` : `${state.years} 年能源總花費`}</td>
          <td${eneCls[0]}>${fmtCurrency(iceTco.totalEnergyCost)}</td>
          <td${eneCls[1]}>${fmtCurrency(hevTco.totalEnergyCost)}</td>
          <td${eneCls[2]}>${fmtCurrency(bevTco.totalEnergyCost)}</td>
        </tr>
        <tr>
          <td>${IS_EN ? `License & Fuel Tax` : `${state.years} 年牌照／燃料稅`}</td>
          <td${taxCls[0]}>${fmtCurrency(iceTco.totalTaxCost)}</td>
          <td${taxCls[1]}>${fmtCurrency(hevTco.totalTaxCost)}</td>
          <td${taxCls[2]}>${fmtCurrency(bevTco.totalTaxCost)}</td>
        </tr>
        <tr>
          <td>${IS_EN ? `Routine Maintenance` : `${state.years} 年保養與耗材`}</td>
          <td${mntCls[0]}>${fmtCurrency(iceTco.totalMaintCost)}</td>
          <td${mntCls[1]}>${fmtCurrency(hevTco.totalMaintCost)}</td>
          <td${mntCls[2]}>${fmtCurrency(bevTco.totalMaintCost)}</td>
        </tr>
        <tr class="tco-row-total">
          <td>${IS_EN ? `Net ${state.years}-Yr TCO` : `${state.years} 年淨持有總成本`}</td>
          <td${totCls[0]}>${fmtCurrency(iceTco.netTco)}</td>
          <td${totCls[1]}>${fmtCurrency(hevTco.netTco)}</td>
          <td${totCls[2]}>${fmtCurrency(bevTco.netTco)}</td>
        </tr>
        <tr class="tco-row-payback">
          <td>${IS_EN ? 'Price Gap Payback vs. ICE' : '對比純油車價差回本'}</td>
          <td>—</td>
          <td>${fmtPaybackPill(tcoHevPayback)}</td>
          <td>${fmtPaybackPill(tcoBevPayback)}</td>
        </tr>
      `;
    }

    const tcoVerdictEl = document.getElementById('tcoVerdict');
    if (tcoVerdictEl) {
      const winnerObj = tcoWinner === 'bev'
        ? { name: bevCarName, tco: bevTco }
        : (tcoWinner === 'hev' ? { name: hevCarName, tco: hevTco } : { name: iceCarName, tco: iceTco });
      const runnerUpTco = [iceTco.netTco, hevTco.netTco, bevTco.netTco].sort((a, b) => a - b)[1];
      const saveVsNext = Math.round(runnerUpTco - minNetTco);
      const bevAnnualSave = Math.round(iceTco.annualOperatingCost - bevTco.annualOperatingCost);
      const hevAnnualSave = Math.round(iceTco.annualOperatingCost - hevTco.annualOperatingCost);
      if (IS_EN) {
        tcoVerdictEl.innerHTML = `
          <strong>${winnerObj.name}</strong> delivers the lowest ${state.years}-year net TCO at <strong>${fmtCurrency(winnerObj.tco.netTco)}</strong> (<strong>${fmtCurrency(winnerObj.tco.monthlyNetCost)}/mo</strong>), saving <strong>${fmtCurrency(saveVsNext)}</strong> vs. the runner-up. Annual running costs (energy + tax + maintenance) are <strong>${fmtCurrency(Math.max(0, hevAnnualSave))}</strong>/yr lower for HEV and <strong>${fmtCurrency(Math.max(0, bevAnnualSave))}</strong>/yr lower for BEV vs. gasoline.
        `;
      } else {
        tcoVerdictEl.innerHTML = `
          計入折舊、能源、稅金與保養後，${state.years} 年淨持有成本最低為 <strong>${winnerObj.name}</strong>（總計 <strong>${fmtWan(winnerObj.tco.netTco)}</strong>，平均每月 <strong>${fmtCurrency(winnerObj.tco.monthlyNetCost)}</strong>），較次佳方案再省 <strong>${fmtCurrency(saveVsNext)}</strong>。日常養車支出（能源＋稅金＋保養）油電車每年較純油省 <strong>${fmtCurrency(Math.max(0, hevAnnualSave))}</strong>，純電車年省 <strong>${fmtCurrency(Math.max(0, bevAnnualSave))}</strong>。
        `;
      }
    }

    if (tcoBreakdownChart) {
      if (chartVisibility.tco) {
        syncTcoChart(latestCalcSnapshot, interactive);
      } else {
        dirtyCharts.tco = true;
      }
    }

    // 更新 Module 4 黃金交叉指標與折線圖
    const crossHevTitle = document.getElementById('crossHevValue');
    const crossHevSub = document.getElementById('crossHevDesc');
    if (crossHevTitle && crossHevSub) {
      if (crossVsHev.status === 'valid') {
        const wanKm = (crossVsHev.km / 10000).toFixed(1);
        const yrs = (crossVsHev.km / state.annualKm).toFixed(1);
        crossHevTitle.textContent = IS_EN
          ? `After ${formatNum(Math.round(crossVsHev.km))} km`
          : `開滿 ${wanKm} 萬公里`;
        crossHevSub.textContent = IS_EN
          ? `BEV (${bevCarName}) drops below HEV (${hevCarName}) in cumulative lifecycle CO₂—roughly ${yrs} years at ${formatNum(state.annualKm)} km/yr.`
          : `純電車 (${bevCar.name}) 總碳排正式低於油電車 (${hevCar.name})，以年跑 ${formatNum(state.annualKm)} km 計約需 ${yrs} 年。`;
      } else if (crossVsHev.status === 'never') {
        crossHevTitle.textContent = IS_EN ? 'No Crossover < 200k km' : '20 萬公里內未交叉';
        crossHevSub.textContent = IS_EN
          ? `At grid intensity ${state.gridFactor} and urban speeds, top HEVs hold lower lifecycle CO₂ across all 200,000 km.`
          : `目前電網係數 (${state.gridFactor}) 與市區路況下，頂級油電車每公里碳排極低，油電車全週期維持領先。`;
      }
    }

    const crossIceTitle = document.getElementById('crossIceValue');
    const crossIceSub = document.getElementById('crossIceDesc');
    if (crossIceTitle && crossIceSub) {
      if (crossVsIce.status === 'valid') {
        const wanKmIce = (crossVsIce.km / 10000).toFixed(1);
        const yrsIce = (crossVsIce.km / state.annualKm).toFixed(1);
        crossIceTitle.textContent = IS_EN
          ? `After ${formatNum(Math.round(crossVsIce.km))} km`
          : `開滿 ${wanKmIce} 萬公里`;
        crossIceSub.textContent = IS_EN
          ? `BEV officially overtakes the gasoline baseline (${iceCarName}), clearing battery debt in just ~${yrsIce} years.`
          : `純電車正式超越純油基準車 (${iceCar.name})，以目前年里程計算僅需約 ${yrsIce} 年即可攤平電池製造碳排。`;
      }
    }

    lcaEvalCache = { iceCar, hevCar, bevCar, iceRes, hevRes, bevRes, crossVsHev, crossVsIce };
    if (lcaLineChart) {
      if (chartVisibility.lca) {
        syncLcaChart(interactive);
      } else {
        dirtyCharts.lca = true;
      }
    }
    updateLcaInspectorUI();
  }

  // 主題切換（教室投影高對比深色／亮色）
  function initThemeToggle() {
    const btn = document.getElementById('btnThemeToggle');
    if (!btn) return;
    btn.addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', state.theme);
      btn.innerHTML = state.theme === 'dark'
        ? (IS_EN ? `${sfIcon('sun.max.fill', 'sf-sm')} Light` : `${sfIcon('sun.max.fill', 'sf-sm')} 亮色投影`)
        : (IS_EN ? `${sfIcon('moon.stars.fill', 'sf-sm')} Dark` : `${sfIcon('moon.stars.fill', 'sf-sm')} 深色科技`);
      updateAllCalculationsAndUI();
    });
  }

  // 更新水平車款陳列架左右捲動按鈕狀態（供 renderVehiclePresetCards 呼叫）
  function updateShelfButtons() {
    const grid = document.getElementById('vehiclePresetGrid');
    const prevBtn = document.getElementById('btnShelfPrev');
    const nextBtn = document.getElementById('btnShelfNext');
    if (!grid || !prevBtn || !nextBtn) return;
    prevBtn.disabled = grid.scrollLeft <= 4;
    nextBtn.disabled = grid.scrollLeft + grid.clientWidth >= grid.scrollWidth - 4;
  }

  // Apple 水平車款陳列架：箭頭按鈕捲動＋桌機指標拖曳（保留點擊門檻不誤觸）
  function initVehicleShelf() {
    const grid = document.getElementById('vehiclePresetGrid');
    const prevBtn = document.getElementById('btnShelfPrev');
    const nextBtn = document.getElementById('btnShelfNext');
    if (!grid) return;

    const stepPx = 350;
    prevBtn?.addEventListener('click', () => {
      grid.scrollBy({ left: -stepPx, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    });
    nextBtn?.addEventListener('click', () => {
      grid.scrollBy({ left: stepPx, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    });

    grid.addEventListener('scroll', updateShelfButtons, { passive: true });
    window.addEventListener('resize', updateShelfButtons, { passive: true });

    let isDown = false;
    let isDragging = false;
    let startX = 0;
    let startScrollLeft = 0;
    let suppressNextClick = false;

    grid.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch' || e.button !== 0) return;
      isDown = true;
      isDragging = false;
      suppressNextClick = false;
      startX = e.clientX;
      startScrollLeft = grid.scrollLeft;
    });

    grid.addEventListener('pointermove', e => {
      if (!isDown) return;
      const dx = e.clientX - startX;
      if (!isDragging && Math.abs(dx) > 6) {
        isDragging = true;
        suppressNextClick = true;
        grid.classList.add('is-dragging');
        if (grid.setPointerCapture) {
          try { grid.setPointerCapture(e.pointerId); } catch (_) {}
        }
      }
      if (isDragging) {
        grid.scrollLeft = startScrollLeft - dx;
      }
    });

    const endDrag = e => {
      if (!isDown) return;
      isDown = false;
      if (isDragging) {
        isDragging = false;
        grid.classList.remove('is-dragging');
        if (grid.releasePointerCapture && e.pointerId != null) {
          try { grid.releasePointerCapture(e.pointerId); } catch (_) {}
        }
        setTimeout(() => { suppressNextClick = false; }, 40);
      }
    };

    grid.addEventListener('pointerup', endDrag);
    grid.addEventListener('pointercancel', endDrag);
    grid.addEventListener('click', e => {
      if (suppressNextClick) {
        e.preventDefault();
        e.stopPropagation();
        suppressNextClick = false;
      }
    }, true);

    updateShelfButtons();
  }

  // Apple 官網式連續捲動導演引擎（快取幾何＋髒檢查零重排、Hero 退場、黏著劇場、Scroll-Spy）
  function initScrollDirector() {
    document.documentElement.classList.add('has-scroll-anim');

    const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
    const progressLine = document.getElementById('scrollProgressLine');
    const scrollEdgeMask = document.getElementById('scrollEdgeMask');
    const heroCopy = document.getElementById('heroCopy');
    const heroScrollCueFill = document.getElementById('heroScrollCueFill');
    const storySection = document.getElementById('scrollStorySection');
    const storyStageCard = document.querySelector('.story-stage-card');
    const storyBeatsWrap = document.querySelector('.story-beats');
    const storyBeatEls = Array.from(document.querySelectorAll('.story-beat')).map(el => ({
      el,
      beatNum: Number(el.dataset.beat)
    }));
    const storyRange = document.getElementById('storyRangeInput');
    const storyKmEl = document.getElementById('storyKmValue');
    const storyYrEl = document.getElementById('storyYearBadge');
    const storyClipRect = document.getElementById('storyClipRect');
    const storyPlayhead = document.getElementById('storyPlayhead');
    const storyDotIce = document.getElementById('storyDotIce');
    const storyDotHev = document.getElementById('storyDotHev');
    const storyDotBev = document.getElementById('storyDotBev');
    const storyMarkIceCross = document.getElementById('storyMarkIceCross');
    const storyMarkHevCross = document.getElementById('storyMarkHevCross');
    const storyJumpBtns = Array.from(document.querySelectorAll('.story-jump-btn')).map(el => ({
      el,
      wan: Number(el.dataset.storyKm)
    }));
    const storyBarRows = [
      {
        key: 'ice',
        row: document.getElementById('storyRowIce'),
        bar: document.getElementById('storyBarIce'),
        txtEl: document.getElementById('storyValIce'),
        tag: document.getElementById('storyLeaderIce')
      },
      {
        key: 'hev',
        row: document.getElementById('storyRowHev'),
        bar: document.getElementById('storyBarHev'),
        txtEl: document.getElementById('storyValHev'),
        tag: document.getElementById('storyLeaderHev')
      },
      {
        key: 'bev',
        row: document.getElementById('storyRowBev'),
        bar: document.getElementById('storyBarBev'),
        txtEl: document.getElementById('storyValBev'),
        tag: document.getElementById('storyLeaderBev')
      }
    ];

    const navTabIds = ['home', 'comparator', 'powertrains', 'lifecycle', 'roadmap'];
    const navTabButtons = Array.from(document.querySelectorAll('.nav-tab'));
    const navSections = navTabIds
      .map(id => ({ id, el: document.getElementById(`view-${id}`), docTop: 0 }))
      .filter(s => s.el);

    const storyItems = Array.from(document.querySelectorAll('[data-scroll-item]')).map(el => ({
      el,
      isSectionHeader: el.classList.contains('section-header'),
      docTop: 0,
      lastMode: '',
      lastVal: -1
    }));
    const handoffs = Array.from(document.querySelectorAll('.chapter-handoff')).map(el => ({
      el,
      fill: el.querySelector('.handoff-fill'),
      pill: el.querySelector('.handoff-pill'),
      docTop: 0,
      lastP: -1
    }));

    function getDocumentTop(el) {
      let top = 0;
      let cur = el;
      while (cur) {
        top += cur.offsetTop;
        cur = cur.offsetParent;
      }
      return top;
    }

    let cachedVh = window.innerHeight || 800;
    let cachedMaxScroll = Math.max(1, document.documentElement.scrollHeight - cachedVh);
    let storyDocTop = 0;
    let storyHeight = 0;

    function measureScrollGeometry() {
      cachedVh = window.innerHeight || 800;
      cachedMaxScroll = Math.max(1, document.documentElement.scrollHeight - cachedVh);
      if (storySection) {
        storyDocTop = getDocumentTop(storySection);
        storyHeight = storySection.offsetHeight;
      }
      navSections.forEach(s => { s.docTop = getDocumentTop(s.el); });
      storyItems.forEach(item => { item.docTop = getDocumentTop(item.el); });
      handoffs.forEach(h => { h.docTop = getDocumentTop(h.el); });
    }

    window.addEventListener('wheel', () => {
      if (windowScrollRaf !== null) cancelWindowScroll();
    }, { passive: true });
    window.addEventListener('touchstart', e => {
      if (windowScrollRaf !== null && !e.target.closest('[data-tab], [data-tab-jump], .story-jump-btn')) {
        cancelWindowScroll();
      }
    }, { passive: true });
    window.addEventListener('pointerdown', e => {
      if (windowScrollRaf !== null && !e.target.closest('[data-tab], [data-tab-jump], .story-jump-btn')) {
        cancelWindowScroll();
      }
    }, { passive: true });
    window.addEventListener('keydown', e => {
      if (windowScrollRaf !== null && ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', ' ', 'Home', 'End'].includes(e.key)) {
        cancelWindowScroll();
      }
    });

    // 預先以系統基準參數計算 0–20 萬公里黏著劇場曲線
    const storyIceCar = getVehicleById('cc_gas');
    const storyHevCar = getVehicleById('cc_hybrid');
    const storyBevCar = getVehicleById('model_y');
    const storyParams = {
      annualKm: 15000,
      years: 8,
      cityRatio: 60,
      gasPrice: 29.5,
      blendedElecPrice: 3.5 * 0.75 + 9.0 * 0.25,
      gridFactor: DATA.constants.gridFactor2026,
      gasolineFactor: DATA.constants.gasolineFactor,
      batteryMfgFactor: 80,
      bevBatteryKwhOverride: storyBevCar.batteryKwh
    };
    const sIce = CALC.evaluateVehicle(storyIceCar, storyParams);
    const sHev = CALC.evaluateVehicle(storyHevCar, storyParams);
    const sBev = CALC.evaluateVehicle(storyBevCar, storyParams);
    const baseBodyCo2 = DATA.constants.baseVehicleBodyCarbon;

    const cIceCross = CALC.calcCrossoverKm(sIce, sBev);
    const cHevCross = CALC.calcCrossoverKm(sHev, sBev);
    const crossIceWan = cIceCross.status === 'valid' ? cIceCross.km / 10000 : 5.3;
    const crossHevWan = cHevCross.status === 'valid' ? cHevCross.km / 10000 : 17.3;

    const svgX0 = 44;
    const svgX20 = 536;
    const svgY0 = 162;
    const svgYTop = 18;
    const maxCo2 = 42000;
    const wanToSvgX = w => svgX0 + (w / 20) * (svgX20 - svgX0);
    const co2ToSvgY = c => Math.max(svgYTop, Math.min(svgY0, svgY0 - (c / maxCo2) * (svgY0 - svgYTop)));

    const evalStory = wan => {
      const km = wan * 10000;
      const ice = baseBodyCo2 + sIce.batteryMfgCo2 + sIce.co2PerKm * km;
      const hev = baseBodyCo2 + sHev.batteryMfgCo2 + sHev.co2PerKm * km;
      const bev = baseBodyCo2 + sBev.batteryMfgCo2 + sBev.co2PerKm * km;
      return { ice, hev, bev };
    };

    const p0 = evalStory(0);
    const p20 = evalStory(20);
    const setLinePath = (id, y0Kg, y20Kg) => {
      const el = document.getElementById(id);
      if (el) {
        el.setAttribute('d', `M ${svgX0} ${co2ToSvgY(y0Kg).toFixed(1)} L ${svgX20} ${co2ToSvgY(y20Kg).toFixed(1)}`);
      }
    };
    setLinePath('storyBgIce', p0.ice, p20.ice);
    setLinePath('storyBgHev', p0.hev, p20.hev);
    setLinePath('storyBgBev', p0.bev, p20.bev);
    setLinePath('storyFgIce', p0.ice, p20.ice);
    setLinePath('storyFgHev', p0.hev, p20.hev);
    setLinePath('storyFgBev', p0.bev, p20.bev);

    const placeMilestone = (lineId, dotId, labelId, wanVal, yCo2Kg) => {
      const mx = wanToSvgX(wanVal).toFixed(1);
      const my = co2ToSvgY(yCo2Kg).toFixed(1);
      const line = document.getElementById(lineId);
      const dot = document.getElementById(dotId);
      const lbl = document.getElementById(labelId);
      if (line) { line.setAttribute('x1', mx); line.setAttribute('x2', mx); }
      if (dot) { dot.setAttribute('cx', mx); dot.setAttribute('cy', my); }
      if (lbl) lbl.setAttribute('x', mx);
    };
    placeMilestone('storyMarkIceLine', 'storyMarkIceDot', 'storyMarkIceLabel', crossIceWan, evalStory(crossIceWan).ice);
    placeMilestone('storyMarkHevLine', 'storyMarkHevDot', 'storyMarkHevLabel', crossHevWan, evalStory(crossHevWan).hev);

    let storyTargetWan = 0;
    let storyCurrentWan = 0;
    let lastRenderedWan = -1;
    let lastBeatActive = -1;
    let isDraggingRange = false;
    let storyJumpLockTargetWan = null;
    let storyJumpLockUntil = 0;
    let lastStoryJumpActiveEl = document.querySelector('.story-jump-btn.active');
    let smoothSy = window.scrollY || window.pageYOffset || 0;
    let isSmoothInitialized = false;
    let rafId = null;

    let lastScrollPct = -1;
    let lastMaskVisible = null;
    let lastHeroP = -1;
    let lastHeroActive = null;
    let lastCueP = -1;
    let lastStageScale = -1;

    const isDesktopStickyStory = () => window.innerWidth > 860 && window.innerHeight > 610 && !prefersReducedMotion();

    function renderStoryAtWanKm(wanKm) {
      const wan = Math.min(20, Math.max(0, wanKm));
      if (Math.abs(wan - lastRenderedWan) < 0.005) return;
      lastRenderedWan = wan;

      const vals = evalStory(wan);
      if (storyKmEl) storyKmEl.textContent = IS_EN ? (wan * 10).toFixed(1) : wan.toFixed(1);
      if (storyYrEl) {
        if (IS_EN) {
          storyYrEl.textContent = wan < 0.1
            ? 'Factory Rollout · 0 km'
            : `Approx. Year ${((wan * 10000) / storyParams.annualKm).toFixed(1)}`;
        } else {
          storyYrEl.textContent = wan < 0.1
            ? '新車出廠 0 km'
            : `約第 ${((wan * 10000) / storyParams.annualKm).toFixed(1)} 年`;
        }
      }
      if (storyRange && !isDraggingRange) {
        storyRange.value = wan.toFixed(1);
        updateSliderFill(storyRange);
      }
      if (storyBeatsWrap) {
        storyBeatsWrap.style.setProperty('--story-pct', (wan / 20).toFixed(4));
      }

      const activeBeatNum = wan < crossIceWan ? 0 : (wan < crossHevWan ? 1 : 2);
      if (activeBeatNum !== lastBeatActive) {
        lastBeatActive = activeBeatNum;
        storyBeatEls.forEach(b => {
          b.el.classList.toggle('is-active', b.beatNum === activeBeatNum);
          b.el.classList.toggle('is-passed', b.beatNum < activeBeatNum);
        });
      }

      if (
        storyJumpLockTargetWan !== null &&
        (performance.now() > storyJumpLockUntil || Math.abs(wan - storyJumpLockTargetWan) <= 0.35)
      ) {
        storyJumpLockTargetWan = null;
      }

      let nextActiveJump = null;
      storyJumpBtns.forEach(item => {
        const isMatch = storyJumpLockTargetWan !== null
          ? Math.abs(storyJumpLockTargetWan - item.wan) < 0.05
          : Math.abs(wan - item.wan) <= 0.4;
        item.el.classList.toggle('active', isMatch);
        if (isMatch) nextActiveJump = item.el;
      });

      if (nextActiveJump !== lastStoryJumpActiveEl) {
        const isLockedJump = storyJumpLockTargetWan !== null;
        lastStoryJumpActiveEl = nextActiveJump;
        if (storyJumpSpring && !isLockedJump) {
          storyJumpSpring.update(false, { subtle: true });
        }
      }

      const leaderKey = vals.bev <= vals.hev && vals.bev <= vals.ice
        ? 'bev'
        : (vals.hev <= vals.ice ? 'hev' : 'ice');

      storyBarRows.forEach(r => {
        const val = vals[r.key];
        const isLeader = r.key === leaderKey;
        if (r.row) r.row.classList.toggle('is-leader', isLeader);
        if (r.bar) r.bar.style.transform = `scaleX(${Math.min(1, Math.max(0.03, val / maxCo2)).toFixed(4)})`;
        if (r.txtEl) r.txtEl.textContent = `${(val / 1000).toFixed(2)} ${IS_EN ? 't' : '噸'}`;
        if (r.tag) r.tag.textContent = isLeader ? (IS_EN ? 'Lowest CO₂' : '目前最低碳') : '';
      });

      const px = wanToSvgX(wan);
      const pxStr = px.toFixed(1);
      if (storyClipRect) storyClipRect.setAttribute('width', pxStr);
      if (storyPlayhead) {
        storyPlayhead.setAttribute('x1', pxStr);
        storyPlayhead.setAttribute('x2', pxStr);
      }

      if (storyDotIce) {
        storyDotIce.setAttribute('cx', pxStr);
        storyDotIce.setAttribute('cy', co2ToSvgY(vals.ice).toFixed(1));
      }
      if (storyDotHev) {
        storyDotHev.setAttribute('cx', pxStr);
        storyDotHev.setAttribute('cy', co2ToSvgY(vals.hev).toFixed(1));
      }
      if (storyDotBev) {
        storyDotBev.setAttribute('cx', pxStr);
        storyDotBev.setAttribute('cy', co2ToSvgY(vals.bev).toFixed(1));
      }

      storyMarkIceCross?.classList.toggle('is-reached', wan >= crossIceWan);
      storyMarkHevCross?.classList.toggle('is-reached', wan >= crossHevWan);
    }

    function scrollToStoryWanKm(targetWan) {
      const clamped = Math.min(20, Math.max(0, targetWan));
      if (!isDesktopStickyStory() || !storySection) {
        storyTargetWan = clamped;
        storyCurrentWan = clamped;
        renderStoryAtWanKm(clamped);
        return;
      }
      const trackLen = Math.max(1, storyHeight - cachedVh);
      const targetScroll = storyDocTop + (clamped / 20) * trackLen;
      window.scrollTo({ top: targetScroll, behavior: 'auto' });
      storyTargetWan = clamped;
      storyCurrentWan = clamped;
      renderStoryAtWanKm(clamped);
    }

    let mobileAutoplayRaf = null;
    function cancelMobileAutoplay() {
      if (mobileAutoplayRaf) {
        cancelAnimationFrame(mobileAutoplayRaf);
        mobileAutoplayRaf = null;
      }
    }

    triggerMobileStoryAutoplay = () => {
      if (isDesktopStickyStory() || prefersReducedMotion()) return;
      cancelMobileAutoplay();
      const targetEnd = Math.min(18.5, crossHevWan + 1.2);
      const startTime = performance.now();
      const duration = 1350;

      function step(now) {
        if (isDraggingRange || isDesktopStickyStory()) {
          mobileAutoplayRaf = null;
          return;
        }
        const t = Math.min(1, (now - startTime) / duration);
        const eased = 1 - Math.pow(1 - t, 4);
        const val = targetEnd * eased;
        storyTargetWan = val;
        storyCurrentWan = val;
        renderStoryAtWanKm(val);
        if (t < 1) {
          mobileAutoplayRaf = requestAnimationFrame(step);
        } else {
          mobileAutoplayRaf = null;
        }
      }

      mobileAutoplayRaf = requestAnimationFrame(step);
    };

    if (storyRange) {
      updateSliderFill(storyRange);
      storyRange.addEventListener('pointerdown', () => {
        isDraggingRange = true;
        storyJumpLockTargetWan = null;
        cancelMobileAutoplay();
      });
      window.addEventListener('pointerup', () => { isDraggingRange = false; }, { passive: true });
      storyRange.addEventListener('input', e => {
        isDraggingRange = true;
        storyJumpLockTargetWan = null;
        cancelMobileAutoplay();
        updateSliderFill(storyRange);
        scrollToStoryWanKm(Number(e.target.value));
      });
      storyRange.addEventListener('change', () => { isDraggingRange = false; });
    }

    storyJumpBtns.forEach(item => {
      item.el.addEventListener('click', () => {
        cancelMobileAutoplay();
        const targetWan = item.wan;
        storyJumpBtns.forEach(b => {
          b.el.classList.toggle('active', b.el === item.el);
        });
        lastStoryJumpActiveEl = item.el;
        storyJumpLockTargetWan = targetWan;
        storyJumpLockUntil = performance.now() + 850;
        if (storyJumpSpring) storyJumpSpring.update(false);

        if (!isDesktopStickyStory() || !storySection) {
          storyTargetWan = targetWan;
          storyCurrentWan = targetWan;
          renderStoryAtWanKm(targetWan);
          return;
        }
        measureScrollGeometry();
        const trackLen = Math.max(1, storyHeight - cachedVh);
        const targetScroll = storyDocTop + (targetWan / 20) * trackLen;
        animateWindowScrollTo(targetScroll, { duration: 640 });
      });
    });

    function updateScrollFrame() {
      const sy = window.scrollY || window.pageYOffset || 0;
      const vh = cachedVh;
      const maxScroll = cachedMaxScroll;
      const reduced = prefersReducedMotion();
      let needsAnotherFrame = false;

      if (!isSmoothInitialized || reduced) {
        smoothSy = sy;
        isSmoothInitialized = true;
      } else {
        const syDiff = sy - smoothSy;
        if (Math.abs(syDiff) > 0.25) {
          smoothSy += syDiff * 0.2;
          needsAnotherFrame = true;
        } else {
          smoothSy = sy;
        }
      }

      const scrollPct = clamp(smoothSy / maxScroll, 0, 1);

      if (progressLine && Math.abs(scrollPct - lastScrollPct) > 0.0004) {
        lastScrollPct = scrollPct;
        progressLine.style.setProperty('--scroll-pct', scrollPct.toFixed(4));
      }
      if (scrollEdgeMask) {
        const isMaskVisible = sy > 12;
        if (isMaskVisible !== lastMaskVisible) {
          lastMaskVisible = isMaskVisible;
          scrollEdgeMask.classList.toggle('visible', isMaskVisible);
        }
      }

      // Hero 舞台輕量退場與底部引導細線拉長
      if (heroCopy && !reduced) {
        const isHeroActive = smoothSy <= 560;
        if (isHeroActive !== lastHeroActive) {
          lastHeroActive = isHeroActive;
          heroCopy.classList.toggle('is-hero-active', isHeroActive);
        }
        const heroProgress = clamp(smoothSy / 520, 0, 1);
        if (Math.abs(heroProgress - lastHeroP) > 0.001) {
          lastHeroP = heroProgress;
          const shiftY = -heroProgress * 22;
          const scale = 1 - heroProgress * 0.038;
          const fade = 1 - heroProgress * 0.82;
          heroCopy.style.transform = `translate3d(0, ${shiftY.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
          heroCopy.style.opacity = fade.toFixed(3);
        }
      }
      if (heroScrollCueFill && !reduced) {
        const cueProgress = clamp((smoothSy - 60) / 340, 0, 1);
        if (Math.abs(cueProgress - lastCueP) > 0.001) {
          lastCueP = cueProgress;
          heroScrollCueFill.style.transform = `scaleY(${cueProgress.toFixed(4)})`;
        }
      }

      // 章節過渡細線與敘事膠囊雙向連貫延伸
      if (!reduced && handoffs.length) {
        handoffs.forEach(h => {
          const rTop = h.docTop - smoothSy;
          const p = clamp((vh * 0.88 - rTop) / (vh * 0.54), 0, 1);
          if (Math.abs(p - h.lastP) <= 0.001) return;
          h.lastP = p;
          if (h.fill) {
            h.fill.style.transform = `scaleY(${p.toFixed(4)})`;
          }
          if (h.pill) {
            const eased = 1 - Math.pow(1 - p, 2);
            h.pill.style.opacity = (0.35 + 0.65 * eased).toFixed(3);
            h.pill.style.transform = p >= 0.999
              ? 'none'
              : `translate3d(0, ${((1 - eased) * 14).toFixed(1)}px, 0)`;
          }
        });
      }

      // 連續雙向進出場包絡（僅更新實際移動中元件與其 will-change）
      if (!reduced) {
        storyItems.forEach(item => {
          const rTop = item.docTop - smoothSy;
          if (rTop >= vh * 0.98) {
            if (item.lastMode !== 'below') {
              item.lastMode = 'below';
              item.lastVal = 0;
              item.el.style.opacity = '0';
              item.el.style.transform = 'translate3d(0, 28px, 0) scale(0.986)';
              item.el.classList.remove('is-settled', 'is-animating');
            }
          } else if (rTop > vh * 0.68) {
            const p = clamp((vh * 0.98 - rTop) / (vh * 0.30), 0, 1);
            if (item.lastMode !== 'enter' || Math.abs(p - item.lastVal) > 0.002) {
              item.lastMode = 'enter';
              item.lastVal = p;
              const eased = 1 - Math.pow(1 - p, 3);
              item.el.classList.add('is-animating');
              item.el.classList.remove('is-settled');
              item.el.style.opacity = eased.toFixed(3);
              item.el.style.transform = `translate3d(0, ${((1 - eased) * 28).toFixed(1)}px, 0) scale(${(0.986 + 0.014 * eased).toFixed(4)})`;
            }
          } else if (item.isSectionHeader && rTop < 72 && rTop > -220) {
            const exitP = clamp((72 - rTop) / 220, 0, 1);
            if (item.lastMode !== 'headerExit' || Math.abs(exitP - item.lastVal) > 0.002) {
              item.lastMode = 'headerExit';
              item.lastVal = exitP;
              item.el.classList.add('is-animating');
              item.el.classList.remove('is-settled');
              item.el.style.opacity = (1 - exitP * 0.65).toFixed(3);
              item.el.style.transform = `translate3d(0, ${(-exitP * 14).toFixed(1)}px, 0)`;
            }
          } else {
            if (item.lastMode !== 'settled') {
              item.lastMode = 'settled';
              item.lastVal = 1;
              item.el.style.opacity = '1';
              item.el.style.transform = 'none';
              item.el.classList.add('is-settled');
              item.el.classList.remove('is-animating');
            }
          }
        });
      }

      // 黏著捲動劇場進度插值與舞台進場緩衝
      if (storySection && isDesktopStickyStory()) {
        const sTop = storyDocTop - smoothSy;
        const trackLen = Math.max(1, storyHeight - vh);
        const sProgress = clamp(-sTop / trackLen, 0, 1);
        storyTargetWan = sProgress * 20;
        const diff = storyTargetWan - storyCurrentWan;
        if (Math.abs(diff) > 0.015) {
          storyCurrentWan += diff * 0.18;
          needsAnotherFrame = true;
        } else {
          storyCurrentWan = storyTargetWan;
        }
        renderStoryAtWanKm(storyCurrentWan);

        if (storyStageCard) {
          let nextScale = 1;
          if (sTop > 0 && sTop < vh * 0.6) {
            const inP = 1 - clamp(sTop / (vh * 0.6), 0, 1);
            const easedIn = 1 - Math.pow(1 - inP, 3);
            nextScale = Number((0.968 + 0.032 * easedIn).toFixed(4));
          } else if (sTop >= vh * 0.6) {
            nextScale = 0.968;
          }
          if (Math.abs(nextScale - lastStageScale) > 0.0002) {
            lastStageScale = nextScale;
            storyStageCard.style.transform = nextScale >= 0.9999 ? 'none' : `scale(${nextScale})`;
          }
        }
      } else if (storyStageCard && lastStageScale !== 1) {
        lastStageScale = 1;
        storyStageCard.style.transform = 'none';
      }

      // Scroll-Spy 同步頂部膠囊導覽
      if (!isProgrammaticScroll) {
        const absThreshold = sy + vh * 0.36;
        let currentSection = 'home';
        navSections.forEach(s => {
          if (s.docTop <= absThreshold) {
            currentSection = s.id;
          }
        });
        if (currentSection !== state.activeTab) {
          state.activeTab = currentSection;
          navTabButtons.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === currentSection);
          });
          if (navSpring) navSpring.update(false);
        }
      }

      rafId = needsAnotherFrame ? requestAnimationFrame(updateScrollFrame) : null;
    }

    function scheduleScrollUpdate(snap = false) {
      if (snap === true) isSmoothInitialized = false;
      if (!rafId) {
        rafId = requestAnimationFrame(updateScrollFrame);
      }
    }

    syncScrollNow = scheduleScrollUpdate;
    window.addEventListener('scroll', () => scheduleScrollUpdate(false), { passive: true });

    let geoDebounceTimer = null;
    const debouncedRemeasure = () => {
      clearTimeout(geoDebounceTimer);
      geoDebounceTimer = setTimeout(() => {
        measureScrollGeometry();
        scheduleScrollUpdate(false);
      }, 80);
    };

    window.addEventListener('resize', debouncedRemeasure, { passive: true });

    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(debouncedRemeasure);
      ro.observe(document.body);
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        measureScrollGeometry();
        scheduleScrollUpdate(false);
      });
    }

    measureScrollGeometry();
    renderStoryAtWanKm(0);
    updateScrollFrame();
  }

  function startLcaEntranceAnimation() {
    if (!lcaLineChart) return;
    chartEntrance.lcaEntered = true;
    if (prefersReducedMotion()) {
      finishLcaEntranceImmediately();
      lcaLineChart.update('none');
      updateLcaInspectorUI();
      return;
    }
    if (chartEntrance.lcaRafId) cancelAnimationFrame(chartEntrance.lcaRafId);
    chartEntrance.lcaProgress = 0;
    const startTime = performance.now();
    const duration = 1150;

    function tick(now) {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 4);
      chartEntrance.lcaProgress = eased;
      if (lcaLineChart) lcaLineChart.draw();
      if (t < 1) {
        chartEntrance.lcaRafId = requestAnimationFrame(tick);
      } else {
        chartEntrance.lcaProgress = 1;
        chartEntrance.lcaRafId = null;
        if (lcaLineChart) lcaLineChart.draw();
      }
    }

    updateLcaInspectorUI();
    chartEntrance.lcaRafId = requestAnimationFrame(tick);
  }

  // 視窗交會進場動畫觀察器（每個圖表／儀表首次進入視窗時觸發一次）
  function initChartEntranceObserver() {
    const targets = [
      { el: document.querySelector('.baseline-strip'), key: 'baseline' },
      { el: document.getElementById('scrollStorySection'), key: 'story' },
      { el: document.querySelector('.kpi-trio'), key: 'kpi' },
      { el: document.querySelector('.charts-duo'), key: 'bars' },
      { el: document.querySelector('.vehicle-shelf-wrap'), key: 'shelf' },
      { el: document.querySelector('.arch-cards-grid'), key: 'arch' },
      { el: document.querySelector('.lca-chart-box'), key: 'lca' }
    ].filter(item => item.el);

    const activate = ({ el, key }) => {
      if (el.dataset.chartEntered === '1') return;
      el.dataset.chartEntered = '1';
      el.classList.add('is-chart-entered');

      if (key === 'baseline' && !prefersReducedMotion()) {
        el.querySelectorAll('.baseline-num[data-count-target]').forEach((numEl, idx) => {
          const target = parseFloat(numEl.dataset.countTarget);
          const decimals = parseInt(numEl.dataset.decimals || '0', 10);
          if (!Number.isFinite(target)) return;
          animateElNumber(numEl, `baseline-${idx}`, target, v => v.toFixed(decimals), {
            fromZero: true,
            duration: 780
          });
        });
      } else if (key === 'story') {
        if (typeof triggerMobileStoryAutoplay === 'function') {
          triggerMobileStoryAutoplay();
        }
      } else if (key === 'kpi') {
        chartEntrance.kpiEntered = true;
        if (latestCalcSnapshot) {
          const { iceRes, hevRes, bevRes } = latestCalcSnapshot;
          const opts = prefersReducedMotion() ? { instant: true } : { fromZero: true, duration: 700 };
          animateNumber('kpiIceCo2', iceRes.annualCo2, v => `${formatNum(Math.round(v))} kg`, opts);
          animateNumber('kpiIceCost', iceRes.annualCost, v => `NT$ ${formatNum(Math.round(v))}`, opts);
          animateNumber('kpiHevCo2', hevRes.annualCo2, v => `${formatNum(Math.round(v))} kg`, opts);
          animateNumber('kpiHevCost', hevRes.annualCost, v => `NT$ ${formatNum(Math.round(v))}`, opts);
          animateNumber('kpiBevCo2', bevRes.annualCo2, v => `${formatNum(Math.round(v))} kg`, opts);
          animateNumber('kpiBevCost', bevRes.annualCost, v => `NT$ ${formatNum(Math.round(v))}`, opts);
        }
      } else if (key === 'bars') {
        chartEntrance.barsEntered = true;
        chartEntrance.barsAnimating = !prefersReducedMotion();
        if (latestCalcSnapshot) {
          syncBarCharts(latestCalcSnapshot, false);
        }
        if (chartEntrance.barsAnimating) {
          setTimeout(() => { chartEntrance.barsAnimating = false; }, 1100);
        }
      } else if (key === 'lca') {
        startLcaEntranceAnimation();
      }
    };

    if (prefersReducedMotion() || typeof IntersectionObserver !== 'function') {
      targets.forEach(activate);
      return;
    }

    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const matched = targets.find(t => t.el === entry.target);
        if (matched) {
          activate(matched);
          observer.unobserve(entry.target);
        }
      });
    }, {
      threshold: 0.12,
      rootMargin: '0px 0px -6% 0px'
    });

    targets.forEach(t => observer.observe(t.el));
  }

  // ==========================================================================
  // 模組三：互動傳動拓撲圖放大檢視（支援縮放、拖曳平移與即時工況切換）
  // ==========================================================================
  let syncArchZoomModal = null;

  function initArchZoomModal() {
    const cards = Array.from(document.querySelectorAll('.arch-flow-card'));
    if (!cards.length) return;

    const modal = document.createElement('div');
    modal.id = 'archZoomModal';
    modal.className = 'arch-zoom-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-hidden', 'true');

    const lblZoomIn = IS_EN ? 'Zoom in' : '放大';
    const lblZoomOut = IS_EN ? 'Zoom out' : '縮小';
    const lblReset = IS_EN ? 'Reset zoom' : '重設比例';
    const lblPrev = IS_EN ? 'Previous architecture' : '上一個架構';
    const lblNext = IS_EN ? 'Next architecture' : '下一個架構';
    const lblClose = IS_EN ? 'Close' : '關閉';
    const lblHint = IS_EN
      ? 'Scroll or +/- to zoom · Drag to pan · Double-click to toggle · ←/→ switch'
      : '滾輪或 ＋/－ 縮放 · 放大後可拖曳平移 · 雙擊切換比例 · ←/→ 切換架構';

    modal.innerHTML = `
      <div class="arch-zoom-dialog">
        <div class="arch-zoom-header">
          <div class="arch-zoom-title-wrap">
            <div class="arch-zoom-title-row" id="archZoomTitle"></div>
            <span class="arch-mode-pill" id="archZoomModePill"></span>
          </div>
          <div class="arch-zoom-toolbar">
            <div class="arch-zoom-pill-group">
              <button type="button" class="arch-zoom-ctrl" id="archZoomPrev" aria-label="${lblPrev}" title="${lblPrev}"><svg class="sf-icon sf-sm" aria-hidden="true"><use href="#sf-chevron-left"></use></svg></button>
              <button type="button" class="arch-zoom-ctrl" id="archZoomNext" aria-label="${lblNext}" title="${lblNext}"><svg class="sf-icon sf-sm" aria-hidden="true"><use href="#sf-chevron-right"></use></svg></button>
            </div>
            <div class="arch-zoom-pill-group">
              <button type="button" class="arch-zoom-ctrl" id="archZoomOut" aria-label="${lblZoomOut}" title="${lblZoomOut}">−</button>
              <button type="button" class="arch-zoom-ctrl" id="archZoomReset" aria-label="${lblReset}" title="${lblReset}">100%</button>
              <button type="button" class="arch-zoom-ctrl" id="archZoomIn" aria-label="${lblZoomIn}" title="${lblZoomIn}">+</button>
            </div>
            <button type="button" class="arch-zoom-close" id="archZoomClose" aria-label="${lblClose}" title="${lblClose}">×</button>
          </div>
        </div>
        <div class="arch-zoom-stage" id="archZoomStage">
          <div class="arch-zoom-panwrap" id="archZoomPanwrap"></div>
          <span class="arch-zoom-hint">${lblHint}</span>
        </div>
        <div class="arch-zoom-footer">
          <div class="arch-zoom-road-bar" id="archZoomRoadBar"></div>
          <div class="arch-telemetry-bar arch-zoom-telemetry" id="archZoomTelemetry"></div>
          <div class="arch-spec-strip" id="archZoomSpecs"></div>
          <p class="arch-zoom-note" id="archZoomNote"></p>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const dialogEl = modal.querySelector('.arch-zoom-dialog');
    const titleEl = modal.querySelector('#archZoomTitle');
    const modePillEl = modal.querySelector('#archZoomModePill');
    const stageEl = modal.querySelector('#archZoomStage');
    const panwrapEl = modal.querySelector('#archZoomPanwrap');
    const roadBarEl = modal.querySelector('#archZoomRoadBar');
    const telemetryEl = modal.querySelector('#archZoomTelemetry');
    const specsEl = modal.querySelector('#archZoomSpecs');
    const noteEl = modal.querySelector('#archZoomNote');
    const resetBtn = modal.querySelector('#archZoomReset');

    // Mirror main road-mode buttons inside modal with Liquid Glass segmented droplet
    const sourceRoadBtns = Array.from(document.querySelectorAll('.road-mode-btns .road-btn'));
    sourceRoadBtns.forEach(srcBtn => {
      const mBtn = document.createElement('button');
      mBtn.type = 'button';
      mBtn.className = 'arch-zoom-road-btn' + (srcBtn.classList.contains('active') ? ' active' : '');
      mBtn.dataset.road = srcBtn.dataset.road;
      mBtn.innerHTML = srcBtn.innerHTML;
      mBtn.addEventListener('click', () => {
        srcBtn.click();
      });
      roadBarEl.appendChild(mBtn);
    });
    const zoomRoadSpring = createSegmentedSpring(
      roadBarEl,
      null,
      '.arch-zoom-road-btn.active',
      '.arch-zoom-road-btn'
    );

    let activeIdx = -1;
    let activeSvg = null;
    let activeBox = null;
    let placeholderEl = null;
    let lastTriggerEl = null;
    let zoom = 1;
    let panX = 0;
    let panY = 0;
    const MIN_ZOOM = 1;
    const MAX_ZOOM = 2.4;

    function clampPan() {
      if (zoom <= 1.01) {
        panX = 0;
        panY = 0;
        return;
      }
      const rect = stageEl.getBoundingClientRect();
      const maxX = rect.width * (zoom - 1) * 0.52;
      const maxY = rect.height * (zoom - 1) * 0.52;
      panX = Math.max(-maxX, Math.min(maxX, panX));
      panY = Math.max(-maxY, Math.min(maxY, panY));
    }

    function applyZoomTransform() {
      clampPan();
      panwrapEl.style.transform = `translate3d(${panX.toFixed(1)}px, ${panY.toFixed(1)}px, 0) scale(${zoom.toFixed(3)})`;
      resetBtn.textContent = `${Math.round(zoom * 100)}%`;
      stageEl.classList.toggle('is-pannable', zoom > 1.01);
    }

    function setZoom(nextZoom) {
      zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom));
      applyZoomTransform();
    }

    function restoreSvg() {
      if (activeSvg && activeBox) {
        if (placeholderEl && placeholderEl.parentNode === activeBox) {
          activeBox.replaceChild(activeSvg, placeholderEl);
        } else {
          activeBox.appendChild(activeSvg);
        }
      }
      activeSvg = null;
      activeBox = null;
      placeholderEl = null;
    }

    function syncMetadata() {
      if (activeIdx < 0 || activeIdx >= cards.length) return;
      const card = cards[activeIdx];
      const titleSrc = card.querySelector('.arch-flow-title');
      const modeSrc = card.querySelector('.arch-mode-pill');
      const teleSrc = card.querySelector('.arch-telemetry-bar');
      const specsSrc = card.querySelector('.arch-spec-strip');
      const noteSrc = card.querySelector('.arch-note');
      if (titleSrc) titleEl.innerHTML = titleSrc.innerHTML;
      if (modeSrc) modePillEl.textContent = modeSrc.textContent;
      if (teleSrc && telemetryEl) telemetryEl.innerHTML = teleSrc.innerHTML;
      if (specsSrc) specsEl.innerHTML = specsSrc.innerHTML;
      if (noteSrc) noteEl.textContent = noteSrc.textContent;
      roadBarEl.querySelectorAll('.arch-zoom-road-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.road === state.roadMode);
      });
      zoomRoadSpring.update(false);
    }

    syncArchZoomModal = syncMetadata;

    function mountCard(idx) {
      restoreSvg();
      activeIdx = (idx + cards.length) % cards.length;
      const card = cards[activeIdx];
      const box = card.querySelector('.flow-svg-box');
      const svg = box?.querySelector('.flow-svg');
      if (!box || !svg) return;

      const svgRect = svg.getBoundingClientRect();
      placeholderEl = document.createElement('div');
      placeholderEl.style.width = '100%';
      placeholderEl.style.height = `${Math.max(120, Math.round(svgRect.height))}px`;
      box.replaceChild(placeholderEl, svg);

      panwrapEl.innerHTML = '';
      panwrapEl.appendChild(svg);
      activeSvg = svg;
      activeBox = box;

      zoom = 1;
      panX = 0;
      panY = 0;
      applyZoomTransform();
      syncMetadata();
    }

    function openModal(idx, triggerEl) {
      lastTriggerEl = triggerEl || null;
      mountCard(idx);
      modal.classList.add('is-open');
      modal.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      requestAnimationFrame(() => zoomRoadSpring.update(true));
      if (typeof window.liquidGlass === 'function') {
        dialogEl.classList.add('lg-glass');
        ensureGlassActive(dialogEl, CARD_GLASS_OPTS);
      }
    }

    function closeModal() {
      if (!modal.classList.contains('is-open')) return;
      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      glassInstances.get(dialogEl)?.pause?.();
      restoreSvg();
      activeIdx = -1;
      if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
        lastTriggerEl.focus();
      }
    }

    // Add SF Symbol expand button & click-to-zoom on each of the 4 cards
    cards.forEach((card, idx) => {
      const box = card.querySelector('.flow-svg-box');
      if (!box) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'arch-zoom-btn';
      btn.setAttribute('aria-label', IS_EN ? 'Enlarge diagram' : '放大檢視拓撲圖');
      btn.innerHTML = `<svg class="sf-icon sf-sm" aria-hidden="true"><use href="#sf-arrow-up-left-and-arrow-down-right"></use></svg><span>${IS_EN ? 'Zoom' : '放大'}</span>`;
      btn.addEventListener('click', e => {
        e.stopPropagation();
        openModal(idx, btn);
      });
      box.appendChild(btn);
      box.addEventListener('click', () => openModal(idx, btn));
    });

    modal.querySelector('#archZoomClose').addEventListener('click', closeModal);
    modal.querySelector('#archZoomPrev').addEventListener('click', () => mountCard(activeIdx - 1));
    modal.querySelector('#archZoomNext').addEventListener('click', () => mountCard(activeIdx + 1));
    modal.querySelector('#archZoomIn').addEventListener('click', () => setZoom(zoom + 0.25));
    modal.querySelector('#archZoomOut').addEventListener('click', () => setZoom(zoom - 0.25));
    resetBtn.addEventListener('click', () => {
      zoom = 1; panX = 0; panY = 0;
      applyZoomTransform();
    });

    modal.addEventListener('click', e => {
      if (e.target === modal) closeModal();
    });

    // Wheel zoom inside enlarged stage
    stageEl.addEventListener('wheel', e => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.16 : -0.16;
      setZoom(zoom + delta);
    }, { passive: false });

    // Double-click to toggle 100% <-> 175%
    stageEl.addEventListener('dblclick', () => {
      if (zoom > 1.05) {
        zoom = 1; panX = 0; panY = 0;
      } else {
        zoom = 1.75;
      }
      applyZoomTransform();
    });

    // Drag-to-pan + 2-finger pinch zoom inside stage
    const pointers = new Map();
    let panStartX = 0;
    let panStartY = 0;
    let panOriginX = 0;
    let panOriginY = 0;
    let pinchStartDist = 0;
    let pinchStartZoom = 1;

    stageEl.addEventListener('pointerdown', e => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { stageEl.setPointerCapture(e.pointerId); } catch (_) {}
      if (pointers.size === 1 && zoom > 1.01) {
        stageEl.classList.add('is-panning');
        panStartX = e.clientX;
        panStartY = e.clientY;
        panOriginX = panX;
        panOriginY = panY;
      } else if (pointers.size === 2) {
        stageEl.classList.add('is-panning');
        const pts = Array.from(pointers.values());
        pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
        pinchStartZoom = zoom;
      }
    });

    stageEl.addEventListener('pointermove', e => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const pts = Array.from(pointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        setZoom(pinchStartZoom * (dist / pinchStartDist));
      } else if (pointers.size === 1 && stageEl.classList.contains('is-panning')) {
        panX = panOriginX + (e.clientX - panStartX);
        panY = panOriginY + (e.clientY - panStartY);
        applyZoomTransform();
      }
    });

    const endStagePointer = e => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinchStartDist = 0;
      if (pointers.size === 0) stageEl.classList.remove('is-panning');
    };
    stageEl.addEventListener('pointerup', endStagePointer);
    stageEl.addEventListener('pointercancel', endStagePointer);

    // Keyboard shortcuts when zoom lightbox is open
    window.addEventListener('keydown', e => {
      if (!modal.classList.contains('is-open')) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        closeModal();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        mountCard(activeIdx + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        mountCard(activeIdx - 1);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setZoom(zoom + 0.25);
      } else if (e.key === '-') {
        e.preventDefault();
        setZoom(zoom - 0.25);
      } else if (e.key === '0') {
        e.preventDefault();
        zoom = 1; panX = 0; panY = 0;
        applyZoomTransform();
      }
    });
  }

  function initFlowAnimationPause() {
    const grid = document.querySelector('.arch-cards-grid');
    if (!grid) return;
    let isGridInView = false;
    const syncAnimState = () => {
      grid.classList.toggle('is-anim-paused', document.hidden || !isGridInView);
    };
    grid.classList.add('is-anim-paused');
    if (typeof IntersectionObserver === 'function') {
      const io = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          isGridInView = entry.isIntersecting;
          syncAnimState();
        });
      }, {
        rootMargin: '150px 0px',
        threshold: 0
      });
      io.observe(grid);
    } else {
      isGridInView = true;
      syncAnimState();
    }
    document.addEventListener('visibilitychange', syncAnimState);
  }

  function initChartVisibilityObserver() {
    const barsWrap = document.querySelector('.charts-duo');
    const tcoWrap = document.querySelector('.tco-chart-card');
    const lcaWrap = document.querySelector('.lca-chart-box');
    if (typeof IntersectionObserver !== 'function') return;
    const io = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.target === barsWrap) {
          chartVisibility.bars = entry.isIntersecting;
          if (entry.isIntersecting && dirtyCharts.bars && latestCalcSnapshot) {
            const holdBars = !chartEntrance.barsEntered && !prefersReducedMotion();
            syncBarCharts(latestCalcSnapshot, holdBars, true);
          }
        } else if (entry.target === tcoWrap) {
          chartVisibility.tco = entry.isIntersecting;
          if (entry.isIntersecting && dirtyCharts.tco && latestCalcSnapshot) {
            syncTcoChart(latestCalcSnapshot, true);
          }
        } else if (entry.target === lcaWrap) {
          chartVisibility.lca = entry.isIntersecting;
          if (entry.isIntersecting && dirtyCharts.lca && lcaLineChart && lcaEvalCache) {
            syncLcaChart(true);
          }
        }
      });
    }, {
      rootMargin: '250px 0px',
      threshold: 0
    });
    if (barsWrap) io.observe(barsWrap);
    if (tcoWrap) io.observe(tcoWrap);
    if (lcaWrap) io.observe(lcaWrap);
  }

  function initCustomVehicleModal() {
    const triggers = document.querySelectorAll('[data-open-custom-vehicle]');
    if (!triggers.length) return;

    const modal = document.createElement('div');
    modal.id = 'customVehicleModal';
    modal.className = 'custom-car-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-hidden', 'true');
    modal.setAttribute('aria-labelledby', 'customCarTitle');
    modal.innerHTML = `
      <div class="custom-car-dialog">
        <div class="custom-car-header">
          <div>
            <h3 id="customCarTitle" class="custom-car-title">
              ${sfIcon('slider.horizontal.3')}
              <span id="customCarTitleText">${IS_EN ? 'Add Custom Vehicle' : '自訂我的車款數據'}</span>
            </h3>
            <p class="custom-car-subtitle">${IS_EN
              ? 'Enter your vehicle’s real-world or official fuel/energy economy to compare carbon emissions, costs, and lifecycle break-even mileage.'
              : '輸入您的愛車平均或市區／高速油耗（或電耗），立即帶入碳排、花費與 0–20 萬公里黃金交叉分析。'}</p>
          </div>
          <button type="button" id="customCarClose" class="arch-zoom-close" aria-label="${IS_EN ? 'Close' : '關閉'}">×</button>
        </div>

        <form id="customCarForm" class="custom-car-form" novalidate>
          <div class="custom-car-seg-wrap">
            <span class="custom-car-label">${IS_EN ? 'Powertrain Category' : '動力類型'}</span>
            <div id="customCarCatBar" class="custom-car-seg" role="radiogroup" aria-label="${IS_EN ? 'Powertrain Category' : '動力類型'}">
              <button type="button" class="custom-car-seg-btn active" data-cat="ice"><span class="dot ice"></span> ${IS_EN ? 'Gasoline ICE' : '純油 ICE'}</button>
              <button type="button" class="custom-car-seg-btn" data-cat="hev"><span class="dot hev"></span> ${IS_EN ? 'Hybrid HEV' : '油電 HEV'}</button>
              <button type="button" class="custom-car-seg-btn" data-cat="bev"><span class="dot bev"></span> ${IS_EN ? 'Electric BEV' : '純電 BEV'}</button>
            </div>
          </div>

          <div class="custom-car-field">
            <label class="custom-car-label" for="customCarName">${IS_EN ? 'Vehicle Name' : '車款名稱'}</label>
            <input type="text" id="customCarName" class="custom-car-input" maxlength="48" autocomplete="off" required />
          </div>

          <div class="custom-car-seg-wrap">
            <span class="custom-car-label">${IS_EN ? 'Efficiency Input Mode' : '能效填寫方式'}</span>
            <div id="customCarModeBar" class="custom-car-seg" role="radiogroup" aria-label="${IS_EN ? 'Efficiency Input Mode' : '能效填寫方式'}">
              <button type="button" class="custom-car-seg-btn active" data-mode="combined">${IS_EN ? 'Combined Avg (Quick)' : '填平均能效（最簡單）'}</button>
              <button type="button" class="custom-car-seg-btn" data-mode="split">${IS_EN ? 'City & Highway Split' : '分別填市區與高速'}</button>
            </div>
          </div>

          <div id="customCarCombinedRow" class="custom-car-field">
            <label class="custom-car-label" for="customCarCombined">
              <span id="customCarCombinedLabel">${IS_EN ? 'Average Fuel Economy' : '平均綜合油耗'}</span>
            </label>
            <div class="custom-car-input-wrap">
              <input type="number" id="customCarCombined" class="custom-car-input has-unit" step="0.1" min="1" max="60" inputmode="decimal" />
              <span class="custom-car-unit" data-eff-unit>km/L</span>
            </div>
            <span id="customCarCombinedHint" class="custom-car-hint"></span>
          </div>

          <div id="customCarSplitRow" class="custom-car-grid" hidden>
            <div class="custom-car-field">
              <label class="custom-car-label" for="customCarCity">
                <span id="customCarCityLabel">${IS_EN ? 'City Efficiency' : '市區油耗'}</span>
              </label>
              <div class="custom-car-input-wrap">
                <input type="number" id="customCarCity" class="custom-car-input has-unit" step="0.1" min="1" max="60" inputmode="decimal" />
                <span class="custom-car-unit" data-eff-unit>km/L</span>
              </div>
            </div>
            <div class="custom-car-field">
              <label class="custom-car-label" for="customCarHwy">
                <span id="customCarHwyLabel">${IS_EN ? 'Highway Efficiency' : '高速油耗'}</span>
              </label>
              <div class="custom-car-input-wrap">
                <input type="number" id="customCarHwy" class="custom-car-input has-unit" step="0.1" min="1" max="60" inputmode="decimal" />
                <span class="custom-car-unit" data-eff-unit>km/L</span>
              </div>
            </div>
          </div>

          <div id="customCarBatteryRow" class="custom-car-field" hidden>
            <label class="custom-car-label" for="customCarBattery">
              <span>${IS_EN ? 'Traction Battery Capacity' : '動力電池容量'}</span>
            </label>
            <div class="custom-car-input-wrap">
              <input type="number" id="customCarBattery" class="custom-car-input has-unit" step="0.1" min="0" max="200" inputmode="decimal" />
              <span class="custom-car-unit">kWh</span>
            </div>
            <span id="customCarBatteryHint" class="custom-car-hint"></span>
          </div>

          <div class="custom-car-field">
            <label class="custom-car-label" for="customCarPriceWan">
              <span>${IS_EN ? 'Est. Purchase Price (Optional, for TCO)' : '參考車價（選填，用於全持有成本 TCO）'}</span>
            </label>
            <div class="custom-car-input-wrap">
              <input type="number" id="customCarPriceWan" class="custom-car-input has-unit" step="1" min="20" max="900" inputmode="decimal" />
              <span class="custom-car-unit">${IS_EN ? '10k NT$' : '萬元'}</span>
            </div>
          </div>

          <div class="custom-car-preview" aria-live="polite">
            <div class="custom-car-preview-item">
              <span>${IS_EN ? 'City / Highway' : '帶入市區／高速'}</span>
              <strong id="customPrevEff">—</strong>
            </div>
            <div class="custom-car-preview-item">
              <span>${IS_EN ? 'Est. Tailpipe / Grid CO₂' : '每公里行駛排碳'}</span>
              <strong id="customPrevCo2">—</strong>
            </div>
            <div class="custom-car-preview-item">
              <span>${IS_EN ? 'Battery Carbon Debt' : '預估電池碳債'}</span>
              <strong id="customPrevDebt">—</strong>
            </div>
          </div>

          <p id="customCarError" class="custom-car-error" role="alert" hidden></p>

          <div class="custom-car-actions">
            <button type="button" id="customCarCancel" class="custom-car-btn-secondary">${IS_EN ? 'Cancel' : '取消'}</button>
            <button type="submit" id="customCarSubmit" class="custom-car-btn-primary">
              ${sfIcon('checkmark.circle.fill')}
              <span id="customCarSubmitText">${IS_EN ? 'Add & Compare Now' : '加入並立即試算'}</span>
            </button>
          </div>
        </form>

        <div id="customCarSavedSection" class="custom-car-saved" hidden>
          <span class="custom-car-label">${IS_EN ? 'Your Saved Custom Vehicles' : '已儲存的自訂車款'}</span>
          <div id="customCarSavedList" class="custom-car-saved-list"></div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const dialogEl = modal.querySelector('.custom-car-dialog');
    const titleTextEl = modal.querySelector('#customCarTitleText');
    const formEl = modal.querySelector('#customCarForm');
    const catBarEl = modal.querySelector('#customCarCatBar');
    const modeBarEl = modal.querySelector('#customCarModeBar');
    const nameInput = modal.querySelector('#customCarName');
    const combinedRow = modal.querySelector('#customCarCombinedRow');
    const splitRow = modal.querySelector('#customCarSplitRow');
    const combinedLabel = modal.querySelector('#customCarCombinedLabel');
    const combinedInput = modal.querySelector('#customCarCombined');
    const combinedHint = modal.querySelector('#customCarCombinedHint');
    const cityLabel = modal.querySelector('#customCarCityLabel');
    const hwyLabel = modal.querySelector('#customCarHwyLabel');
    const cityInput = modal.querySelector('#customCarCity');
    const hwyInput = modal.querySelector('#customCarHwy');
    const batteryRow = modal.querySelector('#customCarBatteryRow');
    const batteryInput = modal.querySelector('#customCarBattery');
    const batteryHint = modal.querySelector('#customCarBatteryHint');
    const priceWanInput = modal.querySelector('#customCarPriceWan');
    const unitEls = modal.querySelectorAll('[data-eff-unit]');
    const prevEffEl = modal.querySelector('#customPrevEff');
    const prevCo2El = modal.querySelector('#customPrevCo2');
    const prevDebtEl = modal.querySelector('#customPrevDebt');
    const errorEl = modal.querySelector('#customCarError');
    const submitTextEl = modal.querySelector('#customCarSubmitText');
    const savedSection = modal.querySelector('#customCarSavedSection');
    const savedList = modal.querySelector('#customCarSavedList');

    const catSpring = createSegmentedSpring(catBarEl, null, '.custom-car-seg-btn.active', '.custom-car-seg-btn');
    const modeSpring = createSegmentedSpring(modeBarEl, null, '.custom-car-seg-btn.active', '.custom-car-seg-btn');

    const CAT_DEFAULTS = {
      ice: {
        placeholder: IS_EN ? 'e.g. Toyota RAV4 2.0 / Mazda CX-5' : '例如：Toyota RAV4 2.0、Mazda CX-5、Altis 1.8',
        combined: 14.8,
        city: 12.2,
        hwy: 17.5,
        battery: 0,
        ratioK: 0.72,
        unit: 'km/L'
      },
      hev: {
        placeholder: IS_EN ? 'e.g. Lexus NX 350h / Toyota Camry Hybrid' : '例如：Lexus NX 350h、RAV4 Hybrid、Prius',
        combined: 22.0,
        city: 24.0,
        hwy: 20.3,
        battery: 1.1,
        ratioK: 1.18,
        unit: 'km/L'
      },
      bev: {
        placeholder: IS_EN ? 'e.g. Hyundai IONIQ 5 / Volvo EX30 / Model 3' : '例如：Hyundai IONIQ 5、Tesla Model 3、Volvo EX30',
        combined: 6.4,
        city: 7.0,
        hwy: 5.9,
        battery: 64.0,
        ratioK: 1.18,
        unit: 'km/kWh'
      }
    };

    let activeCat = 'ice';
    let inputMode = 'combined';
    let editingId = null;
    let lastTriggerEl = null;

    function splitFromCombined(avgEff, cat) {
      const k = CAT_DEFAULTS[cat].ratioK;
      const city = Math.round(((avgEff * (1 + k)) / 2) * 10) / 10;
      const hwy = Math.round(((avgEff * (1 + k)) / (2 * k)) * 10) / 10;
      return { city, hwy };
    }

    function resolveCurrentValues() {
      const unit = CAT_DEFAULTS[activeCat].unit;
      let cityEff = NaN;
      let hwyEff = NaN;
      if (inputMode === 'combined') {
        const avg = parseFloat(combinedInput.value);
        if (avg > 0) {
          const s = splitFromCombined(avg, activeCat);
          cityEff = s.city;
          hwyEff = s.hwy;
        }
      } else {
        cityEff = parseFloat(cityInput.value);
        hwyEff = parseFloat(hwyInput.value);
      }
      const batteryKwh = activeCat === 'ice' ? 0 : Math.max(0, parseFloat(batteryInput.value) || 0);
      return { cityEff, hwyEff, batteryKwh, unit };
    }

    function updatePreview() {
      const { cityEff, hwyEff, batteryKwh, unit } = resolveCurrentValues();
      const isBev = activeCat === 'bev';

      if (inputMode === 'combined') {
        const avg = parseFloat(combinedInput.value);
        if (avg > 0) {
          const bevExtra = isBev
            ? (IS_EN
              ? ` · ≈ ${(100 / avg).toFixed(1)} kWh/100km (${Math.round(1000 / avg)} Wh/km)`
              : ` · 約 ${(100 / avg).toFixed(1)} kWh/100km（${Math.round(1000 / avg)} Wh/km）`)
            : '';
          combinedHint.textContent = IS_EN
            ? `Auto-split: City ${cityEff} / Hwy ${hwyEff} ${unit}${bevExtra}`
            : `系統依動力特性推估：市區 ${cityEff} ／ 高速 ${hwyEff} ${unit}${bevExtra}`;
        } else {
          combinedHint.textContent = isBev
            ? (IS_EN ? 'Enter km per kWh (typically 5.0–7.5 km/kWh).' : '請輸入每度電可行駛公里數（常見純電車約 5.0–7.5 km/kWh）。')
            : (IS_EN ? 'Enter average fuel economy in km/L (from dashboard or brochure).' : '直接填入儀表板平均油耗或能源署測試值即可（km/L）。');
        }
      }

      if (cityEff > 0 && hwyEff > 0) {
        prevEffEl.textContent = `${cityEff} / ${hwyEff} ${unit}`;
        const weighted = CALC.calcWeightedEfficiency(cityEff, hwyEff, state.cityRatio);
        const factor = isBev ? state.gridFactor : DATA.constants.gasolineFactor;
        const gPerKm = (1 / weighted) * factor * 1000;
        prevCo2El.textContent = `${Math.round(gPerKm)} g/km`;
      } else {
        prevEffEl.textContent = '—';
        prevCo2El.textContent = '—';
      }

      const debtTons = (batteryKwh * state.batteryMfgFactor) / 1000;
      prevDebtEl.textContent = batteryKwh > 0
        ? (IS_EN ? `${debtTons.toFixed(2)} t CO₂e` : `${debtTons.toFixed(2)} 噸`)
        : (IS_EN ? '0.00 t (No HV Pack)' : '0 噸（無大電池）');
    }

    function applyCategoryUI(cat, resetNumericValues = false, immediateSpring = false) {
      activeCat = cat;
      const cfg = CAT_DEFAULTS[cat];
      const isBev = cat === 'bev';
      const isIce = cat === 'ice';

      catBarEl.querySelectorAll('.custom-car-seg-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.cat === cat);
      });
      catSpring.update(immediateSpring);

      nameInput.placeholder = cfg.placeholder;
      unitEls.forEach(el => { el.textContent = cfg.unit; });

      combinedLabel.textContent = isBev
        ? (IS_EN ? 'Average Energy Efficiency' : '平均綜合電耗')
        : (IS_EN ? 'Average Fuel Economy' : '平均綜合油耗');
      cityLabel.textContent = isBev
        ? (IS_EN ? 'City Efficiency' : '市區電耗')
        : (IS_EN ? 'City Fuel Economy' : '市區油耗');
      hwyLabel.textContent = isBev
        ? (IS_EN ? 'Highway Efficiency' : '高速電耗')
        : (IS_EN ? 'Highway Fuel Economy' : '高速油耗');

      batteryRow.hidden = isIce;
      if (!isIce) {
        batteryHint.textContent = isBev
          ? (IS_EN ? 'Typical BEV pack: 55–85 kWh (syncs with LCA break-even carbon debt).' : '台灣常見純電車電池約 55–85 kWh，帶入比較器時會同步更新電池碳債計算。')
          : (IS_EN ? 'Typical HEV pack: 0.9–2.1 kWh (lightweight buffer battery).' : '一般油電車動力電池約 0.9–2.1 kWh，若不確定維持預設 1.1 kWh 即可。');
      }

      if (resetNumericValues) {
        combinedInput.value = String(cfg.combined);
        cityInput.value = String(cfg.city);
        hwyInput.value = String(cfg.hwy);
        batteryInput.value = String(cfg.battery);
        if (priceWanInput) {
          priceWanInput.placeholder = cat === 'bev' ? '145' : (cat === 'hev' ? '95' : '85');
          priceWanInput.value = '';
        }
      }

      errorEl.hidden = true;
      updatePreview();
    }

    function applyModeUI(mode, immediateSpring = false) {
      const prevMode = inputMode;
      inputMode = mode;
      modeBarEl.querySelectorAll('.custom-car-seg-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.mode === mode);
      });
      modeSpring.update(immediateSpring);

      if (mode === 'split' && prevMode === 'combined') {
        const avg = parseFloat(combinedInput.value);
        if (avg > 0) {
          const s = splitFromCombined(avg, activeCat);
          cityInput.value = String(s.city);
          hwyInput.value = String(s.hwy);
        }
      } else if (mode === 'combined' && prevMode === 'split') {
        const c = parseFloat(cityInput.value);
        const h = parseFloat(hwyInput.value);
        if (c > 0 && h > 0) {
          const avg = CALC.calcWeightedEfficiency(c, h, 50);
          combinedInput.value = (Math.round(avg * 10) / 10).toFixed(1);
        }
      }

      combinedRow.hidden = mode !== 'combined';
      splitRow.hidden = mode !== 'split';
      errorEl.hidden = true;
      updatePreview();
    }

    function renderSavedList() {
      const customCars = DATA.vehicles.filter(v => v.isCustom);
      savedSection.hidden = customCars.length === 0;
      if (!customCars.length) {
        savedList.innerHTML = '';
        return;
      }
      savedList.innerHTML = customCars.map(v => `
        <div class="custom-car-saved-row" data-saved-id="${escapeHtml(v.id)}">
          <div class="custom-car-saved-info">
            <span class="custom-car-saved-name"><span class="dot ${v.category}"></span> ${escapeHtml(v.name)}</span>
            <span class="custom-car-saved-meta">${IS_EN ? 'City' : '市區'} ${v.cityEff} / ${IS_EN ? 'Hwy' : '高速'} ${v.hwyEff} ${v.effUnit}${v.batteryKwh > 0 ? ` · ${v.batteryKwh} kWh` : ''}</span>
          </div>
          <div class="custom-car-saved-btns">
            <button type="button" class="custom-car-mini-btn" data-action="edit" data-id="${escapeHtml(v.id)}">${IS_EN ? 'Edit' : '編輯'}</button>
            <button type="button" class="custom-car-mini-btn danger" data-action="delete" data-id="${escapeHtml(v.id)}">${IS_EN ? 'Delete' : '刪除'}</button>
          </div>
        </div>
      `).join('');
    }

    function applyVehicleToCalculator(car) {
      if (car.category === 'ice') {
        state.iceId = car.id;
      } else if (car.category === 'hev') {
        state.hevId = car.id;
      } else if (car.category === 'bev') {
        state.bevId = car.id;
        state.bevBatteryKwh = car.batteryKwh;
        const battSlider = document.getElementById('sliderBevKwh');
        if (battSlider) {
          battSlider.value = state.bevBatteryKwh;
          updateSliderFill(battSlider);
        }
      }
      populateVehicleSelectors();
      renderVehiclePresetCards(true);
      updateAllCalculationsAndUI();
    }

    function openModal(editCarId = null, triggerEl = null) {
      lastTriggerEl = triggerEl || null;
      const existing = editCarId ? DATA.vehicles.find(v => v.id === editCarId && v.isCustom) : null;

      if (existing) {
        editingId = existing.id;
        titleTextEl.textContent = IS_EN ? 'Edit Custom Vehicle' : '編輯自訂車款數據';
        submitTextEl.textContent = IS_EN ? 'Save & Update Comparison' : '儲存並更新試算';
        nameInput.value = existing.name;
        cityInput.value = String(existing.cityEff);
        hwyInput.value = String(existing.hwyEff);
        combinedInput.value = (Math.round(CALC.calcWeightedEfficiency(existing.cityEff, existing.hwyEff, 50) * 10) / 10).toFixed(1);
        batteryInput.value = String(existing.batteryKwh);
        if (priceWanInput) priceWanInput.value = existing.priceWanNum ? String(existing.priceWanNum) : '';
        applyCategoryUI(existing.category, false, true);
        applyModeUI('split', true);
      } else {
        editingId = null;
        titleTextEl.textContent = IS_EN ? 'Add Custom Vehicle' : '自訂我的車款數據';
        submitTextEl.textContent = IS_EN ? 'Add & Compare Now' : '加入並立即試算';
        nameInput.value = '';
        applyCategoryUI('ice', true, true);
        applyModeUI('combined', true);
      }

      renderSavedList();
      errorEl.hidden = true;
      modal.classList.add('is-open');
      modal.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';

      requestAnimationFrame(() => {
        catSpring.update(true);
        modeSpring.update(true);
        nameInput.focus();
      });

      if (typeof window.liquidGlass === 'function') {
        dialogEl.classList.add('lg-glass');
        ensureGlassActive(dialogEl, CARD_GLASS_OPTS);
      }
    }

    function closeModal() {
      if (!modal.classList.contains('is-open')) return;
      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      const dialogGlass = glassInstances.get(dialogEl);
      if (dialogGlass && typeof dialogGlass.pause === 'function') {
        dialogGlass.pause();
      }
      if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
        lastTriggerEl.focus();
      }
    }

    openCustomVehicleModal = openModal;

    triggers.forEach(btn => {
      btn.addEventListener('click', () => openModal(null, btn));
    });

    catBarEl.querySelectorAll('.custom-car-seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextCat = btn.dataset.cat;
        if (nextCat && nextCat !== activeCat) {
          applyCategoryUI(nextCat, !editingId, false);
        }
      });
    });

    modeBarEl.querySelectorAll('.custom-car-seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.mode;
        if (nextMode && nextMode !== inputMode) {
          applyModeUI(nextMode, false);
        }
      });
    });

    [combinedInput, cityInput, hwyInput, batteryInput].forEach(inp => {
      inp.addEventListener('input', () => {
        errorEl.hidden = true;
        updatePreview();
      });
    });

    modal.querySelector('#customCarClose').addEventListener('click', closeModal);
    modal.querySelector('#customCarCancel').addEventListener('click', closeModal);
    modal.addEventListener('click', e => {
      if (e.target === modal) closeModal();
    });

    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && modal.classList.contains('is-open')) {
        closeModal();
      }
    });

    savedList.addEventListener('click', e => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;
      if (action === 'edit') {
        openModal(id, lastTriggerEl);
      } else if (action === 'delete') {
        const idx = DATA.vehicles.findIndex(v => v.id === id && v.isCustom);
        if (idx === -1) return;
        const removed = DATA.vehicles[idx];
        DATA.vehicles.splice(idx, 1);
        saveCustomVehicles();

        if (state.iceId === id) {
          state.iceId = DATA.vehicles.find(v => v.category === 'ice')?.id || 'cc_gas';
        }
        if (state.hevId === id) {
          state.hevId = DATA.vehicles.find(v => v.category === 'hev')?.id || 'cc_hybrid';
        }
        if (state.bevId === id) {
          const fallbackBev = DATA.vehicles.find(v => v.category === 'bev') || DATA.vehicles[0];
          state.bevId = fallbackBev.id;
          state.bevBatteryKwh = fallbackBev.batteryKwh;
          const battSlider = document.getElementById('sliderBevKwh');
          if (battSlider) {
            battSlider.value = state.bevBatteryKwh;
            updateSliderFill(battSlider);
          }
        }
        if (editingId === id) {
          editingId = null;
          titleTextEl.textContent = IS_EN ? 'Add Custom Vehicle' : '自訂我的車款數據';
          submitTextEl.textContent = IS_EN ? 'Add & Compare Now' : '加入並立即試算';
          nameInput.value = '';
        }

        populateVehicleSelectors();
        renderVehiclePresetCards(true);
        updateAllCalculationsAndUI();
        renderSavedList();
        showToast(IS_EN
          ? `Removed custom vehicle "${removed.name}".`
          : `已刪除自訂車款「${removed.name}」`);
      }
    });

    formEl.addEventListener('submit', e => {
      e.preventDefault();
      const name = nameInput.value.trim();
      const { cityEff, hwyEff, batteryKwh, unit } = resolveCurrentValues();

      if (!name) {
        errorEl.textContent = IS_EN ? 'Please enter a vehicle name.' : '請輸入車款名稱（例如：RAV4 2.0 或 IONIQ 5）。';
        errorEl.hidden = false;
        nameInput.focus();
        return;
      }

      const maxEff = activeCat === 'bev' ? 25 : 60;
      const minEff = activeCat === 'bev' ? 1.5 : 3;
      if (!(cityEff >= minEff && cityEff <= maxEff) || !(hwyEff >= minEff && hwyEff <= maxEff)) {
        errorEl.textContent = IS_EN
          ? `Please enter a valid efficiency between ${minEff} and ${maxEff} ${unit}.`
          : `請輸入合理的能效數值（${minEff}–${maxEff} ${unit}）。`;
        errorEl.hidden = false;
        (inputMode === 'combined' ? combinedInput : cityInput).focus();
        return;
      }

      if (activeCat === 'bev' && !(batteryKwh >= 5 && batteryKwh <= 250)) {
        errorEl.textContent = IS_EN
          ? 'Please enter a valid BEV battery capacity (5–250 kWh).'
          : '請輸入合理的純電車電池容量（5–250 kWh）。';
        errorEl.hidden = false;
        batteryInput.focus();
        return;
      }

      const priceWanNum = priceWanInput ? parseFloat(priceWanInput.value) : NaN;
      const record = buildCustomVehicleRecord({
        id: editingId,
        category: activeCat,
        name,
        cityEff,
        hwyEff,
        batteryKwh,
        priceWanNum
      });

      const isUpdate = Boolean(editingId);
      if (isUpdate) {
        const idx = DATA.vehicles.findIndex(v => v.id === editingId);
        if (idx >= 0) DATA.vehicles[idx] = record;
        else DATA.vehicles.push(record);
      } else {
        DATA.vehicles.push(record);
      }

      saveCustomVehicles();
      applyVehicleToCalculator(record);
      closeModal();

      if (state.activeTab !== 'comparator') {
        switchTab('comparator');
      }

      showToast(IS_EN
        ? `${isUpdate ? 'Updated' : 'Added'} "${record.name}" (${cityEff}/${hwyEff} ${unit}) in the live calculator!`
        : `${isUpdate ? '已更新' : '已新增'}自訂車款「${record.name}」，並立即帶入比較器與黃金交叉分析！`);
    });
  }

  // ==========================================================================
  // 模組三：兩兩並排 PK 切換控制器（支援全部 4 款 / 任意兩架構並排對比）
  // ==========================================================================
  function initArchCompareMode() {
    const viewSwitch = document.getElementById('archViewSwitch');
    const pkBar = document.getElementById('archPkBar');
    const grid = document.getElementById('archCardsGrid');
    const selectA = document.getElementById('pkSelectA');
    const selectB = document.getElementById('pkSelectB');
    const summaryEl = document.getElementById('pkSummaryBar');
    if (!viewSwitch || !pkBar || !grid || !selectA || !selectB) return;

    const archNames = {
      series: IS_EN ? 'Series e-POWER' : '串聯式 e-POWER',
      ths: IS_EN ? '5th-Gen Toyota THS' : 'Toyota 第 5 代 THS',
      ehev: IS_EN ? 'Honda e:HEV' : 'Honda e:HEV',
      bev: IS_EN ? 'Pure BEV' : '純電動 BEV'
    };

    let currentView = 'all';

    function renderPkState() {
      const isPk = currentView === 'pk';
      pkBar.hidden = !isPk;
      grid.classList.toggle('is-pk-mode', isPk);

      const valA = selectA.value;
      const valB = selectB.value;

      grid.querySelectorAll('.arch-flow-card[data-arch]').forEach(card => {
        const key = card.dataset.arch;
        const hidden = isPk && key !== valA && key !== valB;
        card.classList.toggle('is-pk-hidden', hidden);
        if (isPk && !hidden) {
          card.style.order = key === valA ? '1' : '2';
        } else {
          card.style.order = '';
        }
      });

      updatePkSummary();
      requestAnimationFrame(() => {
        refreshGlassIn(grid);
        if (isPk) glassInstances.get(pkBar)?.refresh?.();
      });
    }

    function updatePkSummary() {
      if (!summaryEl || currentView !== 'pk') return;
      const modeData = DATA.roadModes[state.roadMode];
      if (!modeData) return;
      const aKey = selectA.value;
      const bKey = selectB.value;
      const cfgA = modeData[aKey];
      const cfgB = modeData[bKey];
      if (!cfgA || !cfgB) return;
      const modeTitle = txt(modeData, 'label');
      const diff = (cfgA.effPct || 0) - (cfgB.effPct || 0);
      if (IS_EN) {
        const leaderText = Math.abs(diff) <= 1
          ? `Virtually tied in path efficiency (${cfgA.effPct}% vs ${cfgB.effPct}%)`
          : (diff > 0
            ? `<strong>${archNames[aKey]}</strong> leads by <strong>+${diff}%</strong> (${cfgA.effPct}% vs ${cfgB.effPct}%)`
            : `<strong>${archNames[bKey]}</strong> leads by <strong>+${Math.abs(diff)}%</strong> (${cfgB.effPct}% vs ${cfgA.effPct}%)`);
        summaryEl.innerHTML = `<strong>${escapeHtml(modeTitle)}</strong> · ${leaderText} — ${escapeHtml(txt(cfgA, 'lossLabel'))} vs. ${escapeHtml(txt(cfgB, 'lossLabel'))}`;
      } else {
        const leaderText = Math.abs(diff) <= 1
          ? `兩者在路徑效率幾乎打平（${cfgA.effPct}% vs ${cfgB.effPct}%）`
          : (diff > 0
            ? `<strong>${archNames[aKey]}</strong> 路徑效率領先 <strong>+${diff}%</strong>（${cfgA.effPct}% vs ${cfgB.effPct}%）`
            : `<strong>${archNames[bKey]}</strong> 路徑效率領先 <strong>+${Math.abs(diff)}%</strong>（${cfgB.effPct}% vs ${cfgA.effPct}%）`);
        summaryEl.innerHTML = `<strong>${escapeHtml(modeTitle)}</strong>：${leaderText}｜${escapeHtml(txt(cfgA, 'lossLabel'))} vs ${escapeHtml(txt(cfgB, 'lossLabel'))}`;
      }
    }

    updateArchPkSummary = updatePkSummary;

    viewSwitch.querySelectorAll('.arch-view-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextView = btn.dataset.archView || 'all';
        if (nextView === currentView) return;
        currentView = nextView;
        viewSwitch.querySelectorAll('.arch-view-btn').forEach(b => {
          b.classList.toggle('active', b === btn);
        });
        archViewSpring?.update(false);
        renderPkState();
      });
    });

    let prevA = selectA.value;
    let prevB = selectB.value;
    selectA.addEventListener('change', () => {
      if (selectA.value === selectB.value) {
        selectB.value = prevA;
      }
      prevA = selectA.value;
      prevB = selectB.value;
      renderPkState();
    });
    selectB.addEventListener('change', () => {
      if (selectB.value === selectA.value) {
        selectA.value = prevB;
      }
      prevA = selectA.value;
      prevB = selectB.value;
      renderPkState();
    });
  }

  // ==========================================================================
  // 章節 01：3 題互動「減碳迷思 10 秒快測」
  // ==========================================================================
  function initMythBuster() {
    const grid = document.getElementById('mythQuizGrid');
    const scorePill = document.getElementById('mythScorePill');
    if (!grid || !Array.isArray(DATA.myths)) return;

    const answers = new Map();

    grid.innerHTML = DATA.myths.map((m, idx) => `
      <article class="myth-card" data-myth-id="${escapeHtml(m.id)}">
        <div>
          <span class="myth-num">Q0${idx + 1} · ${IS_EN ? 'FACT OR MYTH' : '觀念快檢'}</span>
          <h3 class="myth-statement">${escapeHtml(txt(m, 'statement'))}</h3>
        </div>
        <div>
          <div class="myth-actions">
            <button type="button" class="myth-choice-btn" data-choice="true">${IS_EN ? 'Fact (True)' : '正確'}</button>
            <button type="button" class="myth-choice-btn" data-choice="false">${IS_EN ? 'Myth (False)' : '迷思'}</button>
          </div>
          <div class="myth-feedback" hidden>
            <span class="myth-verdict-tag"></span>
            <p class="myth-explain">${escapeHtml(txt(m, 'explain'))}</p>
            <button type="button" class="myth-jump-btn" data-tab-jump="${escapeHtml(m.jumpTab || 'lifecycle')}">
              ${IS_EN ? 'Verify in live model ›' : '前往模型親自驗證 ›'}
            </button>
          </div>
        </div>
      </article>
    `).join('');

    attachLiquidGlass(grid.querySelectorAll('.myth-card'), CARD_GLASS_OPTS);

    function syncScore() {
      if (!scorePill) return;
      const total = DATA.myths.length;
      const answered = answers.size;
      let correct = 0;
      answers.forEach(v => { if (v) correct++; });
      if (answered === total) {
        scorePill.classList.add('is-complete');
        scorePill.textContent = IS_EN
          ? `Score: ${correct} / ${total} Correct ✓`
          : `測驗完成：答對 ${correct} / ${total} 題 ✓`;
      } else {
        scorePill.textContent = IS_EN
          ? `Answered ${answered} / ${total}`
          : `已作答 ${answered} / ${total}`;
      }
    }

    grid.addEventListener('click', e => {
      const jumpBtn = e.target.closest('.myth-jump-btn[data-tab-jump]');
      if (jumpBtn) {
        switchTab(jumpBtn.dataset.tabJump);
        return;
      }
      const btn = e.target.closest('.myth-choice-btn');
      if (!btn) return;
      const card = btn.closest('.myth-card');
      if (!card) return;
      const mythId = card.dataset.mythId;
      if (answers.has(mythId)) return;
      const myth = DATA.myths.find(x => x.id === mythId);
      if (!myth) return;

      const picked = btn.dataset.choice === 'true';
      const truth = Boolean(myth.answer);
      const isRight = picked === truth;
      answers.set(mythId, isRight);

      card.querySelectorAll('.myth-choice-btn').forEach(b => {
        b.disabled = true;
        const bVal = b.dataset.choice === 'true';
        if (bVal === truth) {
          b.classList.add('is-correct');
        } else if (b === btn && !isRight) {
          b.classList.add('is-wrong');
        }
      });

      const fb = card.querySelector('.myth-feedback');
      const tag = card.querySelector('.myth-verdict-tag');
      if (tag) {
        const headline = txt(myth, 'verdict');
        tag.classList.add(isRight ? 'is-correct' : 'is-wrong');
        tag.innerHTML = isRight
          ? `${sfIcon('checkmark.circle.fill', 'sf-sm')} ${IS_EN ? 'Correct! ' : '答對了！'}${escapeHtml(headline)}`
          : `${escapeHtml(headline)}`;
      }
      if (fb) fb.hidden = false;
      syncScore();
      requestAnimationFrame(() => glassInstances.get(card)?.refresh?.());
    });
  }

  // ==========================================================================
  // 全站右下角：本機智慧購車顧問（零後端、直接呼叫實證引擎＋一鍵套入比較器）
  // ==========================================================================
  function initCarAdvisor() {
    const fab = document.createElement('button');
    fab.type = 'button';
    fab.id = 'advisorFab';
    fab.className = 'advisor-fab';
    fab.setAttribute('aria-expanded', 'false');
    fab.setAttribute('aria-controls', 'advisorPanel');
    fab.innerHTML = `
      <span class="advisor-fab-dot" aria-hidden="true"></span>
      ${sfIcon('bolt.car.fill', 'sf-sm')}
      <span>${IS_EN ? 'Smart Car Advisor' : '智慧購車顧問'}</span>
    `;

    const panel = document.createElement('aside');
    panel.id = 'advisorPanel';
    panel.className = 'advisor-panel';
    panel.setAttribute('aria-label', IS_EN ? 'Smart Car Buying Advisor' : '智慧購車顧問');
    panel.hidden = true;
    panel.innerHTML = `
      <div class="advisor-head">
        <div class="advisor-head-title">
          <strong>${sfIcon('bolt.car.fill', 'sf-sm')} ${IS_EN ? 'Smart Car Advisor' : '台灣智慧購車顧問'}</strong>
          <span>${IS_EN ? 'Live LCA + TCO Engine · Instant Local Recommendation' : '即時連動碳排 LCA 與財務 TCO 模型 · 3 步找最適車款'}</span>
        </div>
        <button type="button" id="advisorClose" class="advisor-close-btn" aria-label="${IS_EN ? 'Close advisor' : '關閉顧問'}">×</button>
      </div>
      <div class="advisor-body">
        <div>
          <div class="advisor-block-label">${IS_EN ? '1. Annual Mileage' : '1. 您一年大概開幾公里？'}</div>
          <div class="advisor-chip-group" data-adv-group="km">
            <button type="button" class="advisor-chip" data-val="8000">${IS_EN ? '≤10k km (Light)' : '1 萬 km 以下'}</button>
            <button type="button" class="advisor-chip active" data-val="16000">${IS_EN ? '15k–20k km' : '1.5–2 萬 km'}</button>
            <button type="button" class="advisor-chip" data-val="30000">${IS_EN ? '≥25k km (Heavy)' : '2.5 萬 km 以上'}</button>
          </div>
        </div>
        <div>
          <div class="advisor-block-label">${IS_EN ? '2. Home Charging Access' : '2. 家裡可以安裝充電樁嗎？'}</div>
          <div class="advisor-chip-group" data-adv-group="charge">
            <button type="button" class="advisor-chip active" data-val="85">${IS_EN ? 'Yes (Home AC)' : '可以（家充為主）'}</button>
            <button type="button" class="advisor-chip" data-val="45">${IS_EN ? 'Mixed' : '偶爾外充'}</button>
            <button type="button" class="advisor-chip" data-val="10">${IS_EN ? 'Public DC Only' : '不行（全靠外充）'}</button>
          </div>
        </div>
        <div>
          <div class="advisor-block-label">${IS_EN ? '3. Primary Roads' : '3. 平常最常開哪種路況？'}</div>
          <div class="advisor-chip-group" data-adv-group="city">
            <button type="button" class="advisor-chip active" data-val="75">${IS_EN ? 'Mostly City' : '市區塞車居多'}</button>
            <button type="button" class="advisor-chip" data-val="50">${IS_EN ? '50/50 Mix' : '市區高速各半'}</button>
            <button type="button" class="advisor-chip" data-val="25">${IS_EN ? 'Mostly Freeway' : '國道長途為主'}</button>
          </div>
        </div>

        <div id="advisorRecBox" class="advisor-rec-box"></div>

        <div>
          <div class="advisor-block-label">${IS_EN ? 'Quick Questions' : '快速問答'}</div>
          <div class="advisor-chip-group" id="advisorFaqChips">
            <button type="button" class="advisor-chip" data-faq="debt">${IS_EN ? 'Battery debt?' : '電池碳債怎麼算？'}</button>
            <button type="button" class="advisor-chip" data-faq="charge">${IS_EN ? 'Home vs. DC?' : '家充 vs 快充差多少？'}</button>
            <button type="button" class="advisor-chip" data-faq="hybrid">${IS_EN ? 'THS vs. e:HEV?' : 'THS 與 e:HEV 差在哪？'}</button>
            <button type="button" class="advisor-chip" data-faq="tco">${IS_EN ? 'Is EV cheaper?' : '電動車比較省錢嗎？'}</button>
            <button type="button" class="advisor-chip" data-faq="dealer">${IS_EN ? 'Where to test drive?' : '去哪裡試乘賞車？'}</button>
          </div>
        </div>
        <div id="advisorChatLog" class="advisor-chat-log" hidden></div>
      </div>
      <form id="advisorQaForm" class="advisor-input-row">
        <input type="text" id="advisorQaInput" class="advisor-input" placeholder="${IS_EN ? 'Ask about battery, tax, THS, Model Y...' : '輸入關鍵字提問（如：碳債、快充、稅金、省錢）'}" autocomplete="off" />
        <button type="submit" class="advisor-send-btn">${IS_EN ? 'Ask' : '查詢'}</button>
      </form>
    `;

    document.body.appendChild(fab);
    document.body.appendChild(panel);
    attachLiquidGlass([fab], PILL_GLASS_OPTS, true);

    const advState = { km: 16000, charge: 85, city: 75 };
    const recBox = panel.querySelector('#advisorRecBox');
    const chatLogEl = panel.querySelector('#advisorChatLog');
    const advisorBodyEl = panel.querySelector('.advisor-body');
    const qaInput = panel.querySelector('#advisorQaInput');

    function computeAdvice() {
      const rHome = advState.charge / 100;
      const blendedElecPrice = rHome * state.homeElecPrice + (1 - rHome) * state.fastElecPrice;
      const p = {
        annualKm: advState.km,
        years: 8,
        cityRatio: advState.city,
        gasPrice: state.gasPrice,
        blendedElecPrice,
        gridFactor: state.gridFactor,
        gasolineFactor: DATA.constants.gasolineFactor,
        batteryMfgFactor: state.batteryMfgFactor
      };

      const evals = DATA.vehicles.map(v => {
        const res = CALC.evaluateVehicle(v, p);
        const tco = CALC.evaluateTCO(v, res, p);
        return { v, res, tco };
      });

      const bestCarbon = [...evals].sort((a, b) => a.res.lifecycleTotalCo2 - b.res.lifecycleTotalCo2)[0];
      const bestTco = [...evals].sort((a, b) => a.tco.netTco - b.tco.netTco)[0];
      const bestHev = evals.filter(x => x.v.category === 'hev').sort((a, b) => a.res.lifecycleTotalCo2 - b.res.lifecycleTotalCo2)[0];
      const bestBev = evals.filter(x => x.v.category === 'bev').sort((a, b) => a.res.lifecycleTotalCo2 - b.res.lifecycleTotalCo2)[0];
      const cross = bestHev && bestBev ? CALC.calcCrossoverKm(bestHev.res, bestBev.res) : { status: 'never' };
      const total8YrKm = advState.km * 8;

      const recCategory = bestCarbon.v.category;
      const crossTxt = cross.status === 'valid'
        ? (IS_EN ? `${formatNum(Math.round(cross.km))} km` : `${(cross.km / 10000).toFixed(1)} 萬 km`)
        : (IS_EN ? '> 200k km' : '超過 20 萬 km');

      if (IS_EN) {
        recBox.innerHTML = `
          <div class="advisor-rec-badges">
            <span class="advisor-rec-pill">Lowest 8-Yr Carbon: ${escapeHtml(txt(bestCarbon.v, 'name'))}</span>
            <span class="advisor-rec-pill is-tco">Lowest 8-Yr TCO: ${escapeHtml(txt(bestTco.v, 'name'))}</span>
          </div>
          <p class="advisor-rec-text">
            At <strong>${formatNum(advState.km)} km/yr</strong> (${formatNum(total8YrKm)} km over 8 yrs), BEV vs. HEV carbon break-even is <strong>${crossTxt}</strong>.
            ${recCategory === 'bev'
              ? `Your mileage repays battery debt cleanly—<strong>${escapeHtml(txt(bestCarbon.v, 'name'))}</strong> cuts total lifecycle CO₂ lowest${advState.charge < 40 ? ', though public DC raises charging bills' : ' with low home AC cost'}.`
              : `Without big-battery debt, <strong>${escapeHtml(txt(bestCarbon.v, 'name'))}</strong> delivers the lowest 8-year carbon (${(bestCarbon.res.lifecycleTotalCo2 / 1000).toFixed(1)}t) and avoids charging hassles.`}
          </p>
          <button type="button" id="advisorApplyBtn" class="advisor-apply-btn">Apply to Calculator &amp; TCO ›</button>
        `;
      } else {
        recBox.innerHTML = `
          <div class="advisor-rec-badges">
            <span class="advisor-rec-pill">8 年最低碳：${escapeHtml(bestCarbon.v.name)}</span>
            <span class="advisor-rec-pill is-tco">8 年最低 TCO：${escapeHtml(bestTco.v.name)}</span>
          </div>
          <p class="advisor-rec-text">
            以年開 <strong>${formatNum(advState.km)} km</strong>（8 年共 ${(total8YrKm / 10000).toFixed(1)} 萬 km）計，純電超越油電的碳債交叉點約 <strong>${crossTxt}</strong>。
            ${recCategory === 'bev'
              ? `您的里程足以攤平大電池碳債，<strong>${escapeHtml(bestCarbon.v.name)}</strong> 總碳排最低${advState.charge < 40 ? '；但全靠外充會墊高電費，建議同步檢視 TCO。' : '，搭配家充長期最省。'}`
              : `在此里程下，免背大電池碳債的 <strong>${escapeHtml(bestCarbon.v.name)}</strong> 8 年總碳排僅 ${(bestCarbon.res.lifecycleTotalCo2 / 1000).toFixed(1)} 噸，兼顧低持有成本與補能彈性。`}
          </p>
          <button type="button" id="advisorApplyBtn" class="advisor-apply-btn">一鍵套入比較器與 TCO ›</button>
        `;
      }

      const applyBtn = recBox.querySelector('#advisorApplyBtn');
      applyBtn?.addEventListener('click', () => {
        state.annualKm = advState.km;
        state.years = 8;
        state.cityRatio = advState.city;
        state.homeChargeRatio = advState.charge;
        if (bestHev) state.hevId = bestHev.v.id;
        if (bestBev) {
          state.bevId = bestBev.v.id;
          state.bevBatteryKwh = bestBev.v.batteryKwh;
        }
        const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
        setVal('sliderAnnualKm', state.annualKm);
        setVal('sliderYears', state.years);
        setVal('sliderCityRatio', state.cityRatio);
        setVal('sliderHomeRatio', state.homeChargeRatio);
        setVal('sliderBevKwh', state.bevBatteryKwh);
        populateVehicleSelectors();
        syncAllSliderFills();
        renderVehiclePresetCards();
        updateAllCalculationsAndUI();
        closePanel();
        switchTab('comparator');
        showToast(IS_EN
          ? `Applied your ${formatNum(advState.km)} km/yr profile to the live calculator & TCO!`
          : `已將您的個人條件（年跑 ${formatNum(advState.km)} km／家充 ${advState.charge}%）套入比較器！`);
      });
    }

    function answerFaq(topicOrQuery, displayLabel = '') {
      const q = String(topicOrQuery || '').trim().toLowerCase();
      if (!q) return;
      let html = '';
      if (q === 'debt' || /碳債|電池|battery|debt|交叉|break-?even|lca/.test(q)) {
        html = IS_EN
          ? `<strong>Battery Carbon Debt (IEA/ICCT):</strong> Producing a 60 kWh EV battery emits ~<strong>4.8 tonnes CO₂e</strong> (80 kg/kWh), while a 5th-Gen HEV’s 0.91 kWh pack adds just ~<strong>0.07 tonnes</strong>. Under Taiwan’s 2026 grid (0.467 kg/kWh), an EV beats gasoline around 50k km and overtakes a top hybrid around 143k km.`
          : `<strong>電池製造碳債（IEA/ICCT 基準）：</strong>製造一顆 60 kWh 純電電池約產生 <strong>4.8 公噸 CO₂e</strong>（80 kg/kWh），而第 5 代油電 0.91 kWh 小鋰電僅約 <strong>0.07 公噸</strong>。在台灣 2026 電網（0.467）下，Model Y 約 5 萬 km 贏純油、約 14.3 萬 km 才超越 Corolla Cross Hybrid。`;
      } else if (q === 'charge' || /充|電費|快充|家充|時間電價|tou|charg|home|dc|ac/.test(q)) {
        html = IS_EN
          ? `<strong>Home AC vs. Public DC &amp; TOU:</strong> With Taipower EV Time-of-Use off-peak (NT$2.2/kWh), 15,000 km/yr costs ~<strong>NT$5,000/yr</strong>! On 100% public DC (NT$9/kWh), it jumps to ~<strong>NT$20,500/yr</strong>—nearly matching a hybrid’s fuel bill.`
          : `<strong>家充、時間電價 vs 外面快充：</strong>搭配台電 EV 時間電價離峰（$2.2/度），Model Y 年開 1.5 萬 km 年電費最低僅約 <strong>NT$ 5,000</strong>；若全靠商用 DC 快充（$9/度）則升至約 <strong>NT$ 20,500</strong>，幾乎與油電車油錢打平！`;
      } else if (q === 'hybrid' || /ths|ehev|e:hev|e-?power|油電|串聯|離合器|傳動|toyota|honda|nissan/.test(q)) {
        html = IS_EN
          ? `<strong>3 Hybrid Topologies:</strong> <strong>e-POWER</strong> is 100% electric-driven (engine only generates). <strong>5th-Gen THS</strong> continuously splits ~72% mechanical + parallel-shaft motor (balanced & lowest battery debt). <strong>e:HEV</strong> drives electrically in town and locks an overdrive clutch on highways for 21.4 km/L.`
          : `<strong>三大油電傳動差異：</strong><strong>e-POWER</strong> 全時電驅、引擎只發電；<strong>第 5 代 THS</strong> 無離合器行星齒分流＋平行軸減速齒（全速域均衡、電池碳債最低）；<strong>Honda e:HEV</strong> 中低速純電驅、高速鎖定離合器直連，高速 21.4 km/L。`;
      } else if (q === 'tco' || /錢|省|貴|價|稅|保養|折舊|tco|cost|price|tax|cheap/.test(q)) {
        const snap = latestCalcSnapshot;
        const extra = snap && snap.bevTco && snap.hevTco
          ? (IS_EN
            ? ` Under your current settings (${state.years} yrs), HEV net TCO is <strong>NT$ ${formatNum(Math.round(snap.hevTco.netTco))}</strong> vs. BEV <strong>NT$ ${formatNum(Math.round(snap.bevTco.netTco))}</strong>.`
            : ` 依目前試算（${state.years} 年），油電車淨 TCO 約 <strong>${(snap.hevTco.netTco / 10000).toFixed(1)} 萬</strong>、純電車約 <strong>${(snap.bevTco.netTco / 10000).toFixed(1)} 萬</strong>。`)
          : '';
        html = (IS_EN
          ? `<strong>Does an EV really save money?</strong> BEVs currently enjoy zero Taiwan license/fuel tax and minimal servicing, cutting annual running bills sharply. However, higher MSRP & depreciation mean lower-mileage drivers often pay less net TCO with an HEV.`
          : `<strong>電動車真的比較省錢嗎？</strong>純電車享現行免牌照／燃料稅且無須換機油，每年養車支出明顯低於純油；但因新車價差與折舊較高，低中里程族群往往由油電車拿下最低淨持有成本。`) + extra;
      } else if (q === 'dealer' || /試駕|試乘|展間|據點|哪裡買|店|shop|dealer|showroom|map/.test(q)) {
        html = IS_EN
          ? `<strong>Taiwan Test-Drive Showrooms:</strong> Check the <strong>Taiwan Dealerships Locator</strong> in Section 03 (Lineup &amp; Tech) to filter Toyota, Honda, Nissan, Tesla, and Luxgen flagship showrooms across North, Central, South, and East Taiwan with 1-click Google Maps links!`
          : `<strong>全台實體賞車與試乘據點：</strong>可前往章節 03「車款與傳動」最下方的<strong>台灣賞車試乘據點查詢</strong>，依北／中／南／東部與五大品牌篩選旗艦展間，點擊即可開啟 Google Maps 導航！`;
      } else if (/冷氣|山區|爬坡|滿載|夏天|a\/c|summer|hill|climate/.test(q)) {
        html = IS_EN
          ? `<strong>Taiwan Climate &amp; Load Impact:</strong> Toggle <strong>Summer A/C (+11–16%)</strong>, <strong>Mountain Grades</strong>, or <strong>Full Load</strong> inside Section 02’s control panel to see how real-world conditions shift CO₂, TCO, and break-even mileage.`
          : `<strong>台灣夏季冷氣與負載修正：</strong>可在章節 02 左側控制面板開啟「<strong>☀ 夏季冷氣</strong>」「<strong>⛰ 山區爬坡</strong>」「<strong>👥 滿載 4–5 人</strong>」，系統會依動力類型即時重算碳排、能源費與黃金交叉里程。`;
      } else if (/漂綠|廣告|話術|greenwash/.test(q)) {
        html = IS_EN
          ? `<strong>Greenwashing Check:</strong> Try our interactive <strong>Greenwashing Detector</strong> in Section 01 (Overview) to audit common EV/hybrid marketing slogans like “100% zero carbon” or “self-charging EV”.`
          : `<strong>廣告話術漂綠體檢：</strong>歡迎使用章節 01 下方的「<strong>漂綠話術檢測器</strong>」，點選或輸入任何車廠環保標語，立即檢查背後的電池碳債與發電端盲點！`;
      } else {
        html = IS_EN
          ? `Try asking about <strong>battery debt</strong>, <strong>TOU charging</strong>, <strong>THS vs. e:HEV</strong>, <strong>TCO</strong>, <strong>summer A/C</strong>, or <strong>Taiwan showrooms</strong>—or tap the 3 steps above!`
          : `您可以詢問「<strong>電池碳債</strong>」、「<strong>時間電價／快充</strong>」、「<strong>THS 與 e:HEV</strong>」、「<strong>TCO 省錢</strong>」、「<strong>夏季冷氣</strong>」或「<strong>賞車據點</strong>」，或直接點選上方 3 步條件取得專屬推薦！`;
      }

      if (chatLogEl) {
        chatLogEl.hidden = false;
        const userLabel = displayLabel || topicOrQuery;
        const userDiv = document.createElement('div');
        userDiv.className = 'advisor-msg user';
        userDiv.textContent = userLabel;
        const botDiv = document.createElement('div');
        botDiv.className = 'advisor-msg bot';
        botDiv.innerHTML = html;
        chatLogEl.appendChild(userDiv);
        chatLogEl.appendChild(botDiv);
        while (chatLogEl.children.length > 8) {
          chatLogEl.removeChild(chatLogEl.firstChild);
        }
        if (advisorBodyEl) {
          advisorBodyEl.scrollTop = advisorBodyEl.scrollHeight;
        }
      }
      requestAnimationFrame(() => glassInstances.get(panel)?.refresh?.());
    }

    function openPanel() {
      panel.hidden = false;
      fab.classList.add('is-hidden');
      fab.setAttribute('aria-expanded', 'true');
      computeAdvice();
      if (typeof window.liquidGlass === 'function') {
        panel.classList.add('lg-glass');
        ensureGlassActive(panel, CARD_GLASS_OPTS);
      }
    }

    function closePanel() {
      if (panel.hidden) return;
      panel.hidden = true;
      fab.classList.remove('is-hidden');
      fab.setAttribute('aria-expanded', 'false');
      glassInstances.get(panel)?.pause?.();
    }

    fab.addEventListener('click', openPanel);
    panel.querySelector('#advisorClose')?.addEventListener('click', closePanel);
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !panel.hidden) closePanel();
    });

    panel.querySelectorAll('[data-adv-group]').forEach(group => {
      const key = group.dataset.advGroup;
      group.addEventListener('click', e => {
        const chip = e.target.closest('.advisor-chip');
        if (!chip) return;
        group.querySelectorAll('.advisor-chip').forEach(c => c.classList.toggle('active', c === chip));
        advState[key] = Number(chip.dataset.val);
        computeAdvice();
      });
    });

    panel.querySelector('#advisorFaqChips')?.addEventListener('click', e => {
      const chip = e.target.closest('.advisor-chip[data-faq]');
      if (!chip) return;
      answerFaq(chip.dataset.faq, chip.textContent.trim());
    });

    panel.querySelector('#advisorQaForm')?.addEventListener('submit', e => {
      e.preventDefault();
      const raw = (qaInput?.value || '').trim();
      if (!raw) return;
      answerFaq(raw, raw);
      if (qaInput) qaInput.value = '';
    });
  }

  // ==========================================================================
  // 章節 01：漂綠話術檢測器 (Greenwashing Detector)
  // ==========================================================================
  function initGreenwashingDetector() {
    const chipsWrap = document.getElementById('gwPresetChips');
    const form = document.getElementById('gwCustomForm');
    const input = document.getElementById('gwCustomInput');
    const resultCard = document.getElementById('gwResultCard');
    if (!chipsWrap || !resultCard || !Array.isArray(DATA.greenwashingClaims)) return;

    chipsWrap.innerHTML = DATA.greenwashingClaims.map((c, idx) => `
      <button type="button" class="gw-chip ${idx === 0 ? 'active' : ''}" data-gw-id="${escapeHtml(c.id)}">${escapeHtml(txt(c, 'label'))}</button>
    `).join('');

    function renderResult({ claimText, risk, level, redFlags, truth }) {
      const cls = risk >= 72 ? 'is-high' : (risk >= 45 ? 'is-mid' : 'is-low');
      const fillBg = risk >= 72 ? '#ff6b6b' : (risk >= 45 ? '#ffb430' : '#30d158');
      resultCard.innerHTML = `
        <div class="gw-meter-head">
          <strong style="font-size:0.96rem;">${escapeHtml(claimText)}</strong>
          <span class="gw-risk-badge ${cls} mono">${escapeHtml(level)} · ${risk}%</span>
        </div>
        <div class="gw-meter-track">
          <div class="gw-meter-fill" style="width:${risk}%;background:${fillBg};"></div>
        </div>
        <div class="gw-flags">
          ${redFlags.map(f => `<span class="gw-flag-pill">⚠ ${escapeHtml(f)}</span>`).join('')}
        </div>
        <p class="gw-truth"><strong>${IS_EN ? 'Empirical Reality Check: ' : '實證核對：'}</strong>${escapeHtml(truth)}</p>
      `;
    }

    function selectPreset(id) {
      const item = DATA.greenwashingClaims.find(c => c.id === id) || DATA.greenwashingClaims[0];
      if (!item) return;
      chipsWrap.querySelectorAll('.gw-chip').forEach(b => b.classList.toggle('active', b.dataset.gwId === item.id));
      renderResult({
        claimText: txt(item, 'label'),
        risk: item.risk,
        level: txt(item, 'level'),
        redFlags: (IS_EN && item.redFlagsEn) ? item.redFlagsEn : item.redFlags,
        truth: txt(item, 'truth')
      });
    }

    function analyzeCustomClaim(text) {
      const q = text.toLowerCase();
      chipsWrap.querySelectorAll('.gw-chip').forEach(b => b.classList.remove('active'));
      if (/零碳|零排|零污染|100%.*環保|zero\s*(carbon|emission|footprint)/.test(q)) {
        const ref = DATA.greenwashingClaims[0];
        renderResult({ claimText: `「${text}」`, risk: ref.risk, level: txt(ref, 'level'), redFlags: IS_EN ? ref.redFlagsEn : ref.redFlags, truth: txt(ref, 'truth') });
      } else if (/免插電|自充|self.?charg|不用充電/.test(q)) {
        const ref = DATA.greenwashingClaims[1];
        renderResult({ claimText: `「${text}」`, risk: ref.risk, level: txt(ref, 'level'), redFlags: IS_EN ? ref.redFlagsEn : ref.redFlags, truth: txt(ref, 'truth') });
      } else if (/省.*80|便宜|免費|賺|cheap|save\s*80/.test(q)) {
        const ref = DATA.greenwashingClaims[2];
        renderResult({ claimText: `「${text}」`, risk: ref.risk, level: txt(ref, 'level'), redFlags: IS_EN ? ref.redFlagsEn : ref.redFlags, truth: txt(ref, 'truth') });
      } else if (/一桶油|1000|1200|續航|神車|tank|range/.test(q)) {
        const ref = DATA.greenwashingClaims[3];
        renderResult({ claimText: `「${text}」`, risk: ref.risk, level: txt(ref, 'level'), redFlags: IS_EN ? ref.redFlagsEn : ref.redFlags, truth: txt(ref, 'truth') });
      } else {
        renderResult({
          claimText: `「${text}」`,
          risk: 48,
          level: IS_EN ? 'Needs Verification' : '需查核條件前提',
          redFlags: IS_EN
            ? ['Check whether grid emissions & battery manufacturing debt are included', 'Verify against real-world city/highway mix & A/C load']
            : ['確認是否同時納入發電端碳排與動力電池製造碳債', '檢查數據是否僅為理想實驗室測試，未計入冷氣與實際路況'],
          truth: IS_EN
            ? 'Bring the car’s exact city/highway km/L or km/kWh and battery kWh into our Section 02 calculator to verify its full lifecycle carbon & TCO.'
            : '建議將該車款實際市區／高速油耗（或電耗）與電池容量輸入章節 02 自訂車款功能，直接以台灣 0.467 電網驗證真實碳排與 TCO。'
        });
      }
    }

    chipsWrap.addEventListener('click', e => {
      const btn = e.target.closest('.gw-chip[data-gw-id]');
      if (!btn) return;
      selectPreset(btn.dataset.gwId);
    });

    form?.addEventListener('submit', e => {
      e.preventDefault();
      const val = (input?.value || '').trim();
      if (!val) return;
      analyzeCustomClaim(val);
      if (input) input.value = '';
    });

    selectPreset(DATA.greenwashingClaims[0].id);
  }

  // ==========================================================================
  // 章節 03：互動逐步能量流播放控制器 (Step-by-Step Power-Flow Animation)
  // ==========================================================================
  function initStepFlowPlayback() {
    const playBtn = document.getElementById('btnPlayStepFlow');
    const grid = document.getElementById('archCardsGrid');
    if (!playBtn || !grid) return;

    let timerId = null;
    let activeStep = -1;
    let focusedArch = null; // null = all cards

    function clearStepHighlights() {
      grid.querySelectorAll('.flow-svg').forEach(svg => {
        svg.classList.remove('is-step-mode');
        svg.querySelectorAll('.is-step-focus').forEach(el => el.classList.remove('is-step-focus'));
      });
      grid.querySelectorAll('.arch-step-chip.is-step-active').forEach(c => c.classList.remove('is-step-active'));
    }

    function highlightStep(stepIdx, onlyArch = null) {
      const modeData = DATA.roadModes[state.roadMode];
      if (!modeData) return;
      clearStepHighlights();

      const targets = onlyArch ? [onlyArch] : ['series', 'ths', 'ehev', 'bev'];
      targets.forEach(key => {
        const cfg = modeData[key];
        const card = grid.querySelector(`.arch-flow-card[data-arch="${key}"]`);
        if (!cfg || !card) return;
        const svg = card.querySelector('.flow-svg');
        if (!svg) return;

        const lines = cfg.activeLines || [];
        const nodes = cfg.activeNodes || [];
        const lineChunk = Math.max(1, Math.ceil(lines.length / 3));
        const nodeChunk = Math.max(1, Math.ceil(nodes.length / 3));

        const lStart = Math.min(lines.length - 1, stepIdx * lineChunk);
        const lEnd = stepIdx === 2 ? lines.length : Math.min(lines.length, (stepIdx + 1) * lineChunk);
        const nStart = Math.min(nodes.length - 1, stepIdx * nodeChunk);
        const nEnd = stepIdx === 2 ? nodes.length : Math.min(nodes.length, (stepIdx + 1) * nodeChunk + 1);

        svg.classList.add('is-step-mode');
        lines.slice(lStart, lEnd).forEach(id => {
          const el = svg.querySelector(`#${id}`);
          if (el) el.classList.add('is-step-focus');
        });
        nodes.slice(nStart, nEnd).forEach(id => {
          const el = svg.querySelector(`#${id}`);
          if (el) el.classList.add('is-step-focus');
        });

        const chip = card.querySelector(`.arch-step-chip[data-step-idx="${stepIdx}"]`);
        if (chip) chip.classList.add('is-step-active');
      });
    }

    function stopPlayback() {
      if (timerId) {
        clearInterval(timerId);
        timerId = null;
      }
      activeStep = -1;
      focusedArch = null;
      clearStepHighlights();
      playBtn.classList.remove('is-playing');
      playBtn.setAttribute('aria-pressed', 'false');
      const span = playBtn.querySelector('span');
      if (span) span.textContent = IS_EN ? 'Play Step-by-Step' : '逐步動畫播放';
    }

    stopStepFlowPlayback = stopPlayback;

    playBtn.addEventListener('click', () => {
      if (timerId) {
        stopPlayback();
        return;
      }
      focusedArch = null;
      activeStep = 0;
      playBtn.classList.add('is-playing');
      playBtn.setAttribute('aria-pressed', 'true');
      const span = playBtn.querySelector('span');
      if (span) span.textContent = IS_EN ? 'Stop Step Play' : '停止逐步播放';
      highlightStep(activeStep);
      timerId = setInterval(() => {
        activeStep = (activeStep + 1) % 3;
        highlightStep(activeStep);
      }, 1350);
    });

    grid.addEventListener('click', e => {
      const chip = e.target.closest('.arch-step-chip[data-step-idx]');
      if (!chip) return;
      const stepIdx = Number(chip.dataset.stepIdx);
      const archKey = chip.dataset.archKey;
      if (timerId) {
        clearInterval(timerId);
        timerId = null;
        playBtn.classList.remove('is-playing');
        playBtn.setAttribute('aria-pressed', 'false');
        const span = playBtn.querySelector('span');
        if (span) span.textContent = IS_EN ? 'Play Step-by-Step' : '逐步動畫播放';
      }
      if (activeStep === stepIdx && focusedArch === archKey) {
        activeStep = -1;
        focusedArch = null;
        clearStepHighlights();
      } else {
        activeStep = stepIdx;
        focusedArch = archKey;
        highlightStep(stepIdx, archKey);
      }
    });
  }

  // ==========================================================================
  // 章節 03：台灣實體賞車與試乘據點查詢 (Taiwan Dealership Locator)
  // ==========================================================================
  function initDealershipLocator() {
    const grid = document.getElementById('dealershipGrid');
    const regionWrap = document.getElementById('dealerRegionFilter');
    const brandSelect = document.getElementById('dealerBrandFilter');
    if (!grid || !Array.isArray(DATA.dealerships)) return;

    let activeRegion = 'all';
    let activeBrand = 'all';

    function renderDealers() {
      destroyGlassIn(grid);
      const filtered = DATA.dealerships.filter(d => {
        const okRegion = activeRegion === 'all' || d.region === activeRegion;
        const okBrand = activeBrand === 'all' || d.brand === activeBrand;
        return okRegion && okBrand;
      });
      if (!filtered.length) {
        grid.innerHTML = `<div class="dealer-card"><p style="color:var(--text-secondary);font-size:0.9rem;">${IS_EN ? 'No flagship showroom matches this filter—try switching to All Taiwan.' : '此地區暫無該品牌旗艦示範點，請切換「全台灣」檢視其他縣市據點。'}</p></div>`;
        return;
      }
      grid.innerHTML = filtered.map(d => {
        const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(d.mapQuery)}`;
        return `
          <article class="dealer-card">
            <div>
              <div class="dealer-card-top">
                <span class="v-badge ${d.category}">${escapeHtml(d.brand)}</span>
                <span class="dealer-region-tag">${escapeHtml(txt(d, 'regionLabel'))}</span>
              </div>
              <h4 class="dealer-name">${escapeHtml(txt(d, 'name'))}</h4>
              <p class="dealer-addr">${escapeHtml(txt(d, 'address'))}</p>
              <p class="dealer-models">${escapeHtml(txt(d, 'models'))}</p>
            </div>
            <a class="dealer-map-link" href="${mapsUrl}" target="_blank" rel="noopener noreferrer">
              ${sfIcon('pin.fill', 'sf-sm')}
              <span>${IS_EN ? 'Open in Google Maps ›' : '開啟 Google Maps 導航 ›'}</span>
            </a>
          </article>
        `;
      }).join('');
      attachLiquidGlass(grid.querySelectorAll('.dealer-card'), CARD_GLASS_OPTS);
    }

    regionWrap?.addEventListener('click', e => {
      const btn = e.target.closest('.dealer-chip[data-region]');
      if (!btn) return;
      activeRegion = btn.dataset.region || 'all';
      regionWrap.querySelectorAll('.dealer-chip').forEach(b => b.classList.toggle('active', b === btn));
      renderDealers();
    });

    brandSelect?.addEventListener('change', () => {
      activeBrand = brandSelect.value || 'all';
      renderDealers();
    });

    renderDealers();
  }

  // ==========================================================================
  // 章節 02：個人化購車減碳診斷書匯出（高解析 PNG 圖卡 + 分享參數 URL）
  // ==========================================================================
  function buildShareUrl() {
    const url = new URL(window.location.href);
    const sp = url.searchParams;
    sp.set('ice', state.iceId);
    sp.set('hev', state.hevId);
    sp.set('bev', state.bevId);
    sp.set('km', String(state.annualKm));
    sp.set('yrs', String(state.years));
    sp.set('city', String(state.cityRatio));
    sp.set('home', String(state.homeChargeRatio));
    sp.set('grid', state.gridFactor.toFixed(3));
    if (state.realWorldFlags.summerAc) sp.set('ac', '1'); else sp.delete('ac');
    if (state.realWorldFlags.mountain) sp.set('hill', '1'); else sp.delete('hill');
    if (state.realWorldFlags.fullLoad) sp.set('load', '1'); else sp.delete('load');
    if (state.touEnabled) {
      sp.set('tou', '1');
      sp.set('touOff', String(state.touOffPeakRatio));
    } else {
      sp.delete('tou');
      sp.delete('touOff');
    }
    url.hash = 'comparator';
    return url.toString();
  }

  function applyUrlStateParams(params) {
    let applied = false;
    const hasCar = (id, cat) => DATA.vehicles.some(v => v.id === id && v.category === cat);
    if (params.get('ice') && hasCar(params.get('ice'), 'ice')) { state.iceId = params.get('ice'); applied = true; }
    if (params.get('hev') && hasCar(params.get('hev'), 'hev')) { state.hevId = params.get('hev'); applied = true; }
    if (params.get('bev') && hasCar(params.get('bev'), 'bev')) {
      state.bevId = params.get('bev');
      state.bevBatteryKwh = getVehicleById(state.bevId).batteryKwh;
      applied = true;
    }
    const numParam = (k, min, max, setter) => {
      const v = parseFloat(params.get(k));
      if (Number.isFinite(v) && v >= min && v <= max) { setter(v); applied = true; }
    };
    numParam('km', 3000, 40000, v => { state.annualKm = v; });
    numParam('yrs', 1, 15, v => { state.years = Math.round(v); });
    numParam('city', 0, 100, v => { state.cityRatio = v; });
    numParam('home', 0, 100, v => { state.homeChargeRatio = v; });
    numParam('grid', 0.1, 0.8, v => { state.gridFactor = v; });
    if (params.get('ac') === '1') { state.realWorldFlags.summerAc = true; applied = true; }
    if (params.get('hill') === '1') { state.realWorldFlags.mountain = true; applied = true; }
    if (params.get('load') === '1') { state.realWorldFlags.fullLoad = true; applied = true; }
    if (params.get('tou') === '1') {
      state.touEnabled = true;
      numParam('touOff', 0, 100, v => { state.touOffPeakRatio = v; });
      state.homeElecPrice = CALC.calcTouHomeRate(state.touOffPeakRatio);
      applied = true;
    }
    if (!applied) return;

    const setEl = (id, v) => { const el = document.getElementById(id); if (el) el.value = String(v); };
    populateVehicleSelectors();
    setEl('sliderAnnualKm', state.annualKm);
    setEl('sliderYears', state.years);
    setEl('sliderCityRatio', state.cityRatio);
    setEl('sliderHomeRatio', state.homeChargeRatio);
    setEl('sliderHomeElec', Math.min(6.5, Math.max(2.2, state.homeElecPrice)));
    setEl('sliderBevKwh', state.bevBatteryKwh);
    document.querySelectorAll('#realWorldToggles .rw-chip[data-mod]').forEach(b => {
      const on = Boolean(state.realWorldFlags[b.dataset.mod]);
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const touCheck = document.getElementById('toggleTouMode');
    const touWrap = document.getElementById('touScheduleWrap');
    if (touCheck && touWrap && state.touEnabled) {
      touCheck.checked = true;
      touWrap.hidden = false;
      setEl('sliderTouOffPeak', state.touOffPeakRatio);
    }
    syncAllSliderFills();
  }

  function initReportExport() {
    const pngBtn = document.getElementById('btnDownloadReportPng');
    const urlBtn = document.getElementById('btnCopyShareUrl');

    urlBtn?.addEventListener('click', async () => {
      const shareUrl = buildShareUrl();
      try { window.history.replaceState(null, '', shareUrl); } catch (_) {}
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(shareUrl);
        }
      } catch (_) {}
      showToast(IS_EN
        ? 'Shareable diagnosis URL copied to clipboard!'
        : '已複製專屬參數分享連結，貼上即可重現您的完整試算！');
    });

    pngBtn?.addEventListener('click', () => {
      if (!latestCalcSnapshot || !latestCalcSnapshot.iceTco) return;
      const { iceRes, hevRes, bevRes, iceTco, hevTco, bevTco } = latestCalcSnapshot;
      const crossHev = CALC.calcCrossoverKm(hevRes, bevRes);
      const crossIce = CALC.calcCrossoverKm(iceRes, bevRes);

      const canvas = document.createElement('canvas');
      canvas.width = 1600;
      canvas.height = 920;
      const ctx = canvas.getContext('2d');
      const font = getSansFontStack();

      // Background
      const bgGrad = ctx.createLinearGradient(0, 0, 1600, 920);
      bgGrad.addColorStop(0, '#0a0b10');
      bgGrad.addColorStop(1, '#141722');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, 1600, 920);

      // Subtle header glow
      const glow = ctx.createRadialGradient(800, 40, 20, 800, 40, 760);
      glow.addColorStop(0, 'rgba(41, 151, 255, 0.16)');
      glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, 1600, 500);

      // Header text
      ctx.fillStyle = '#86868b';
      ctx.font = `600 20px ${font}`;
      ctx.fillText(
        IS_EN ? 'TAIWAN SUSTAINABLE MOBILITY · PERSONALIZED LCA + TCO DIAGNOSIS' : '台灣永續交通碳排與 TCO 個人化購車診斷書',
        72, 76
      );
      ctx.fillStyle = '#f5f5f7';
      ctx.font = `700 42px ${font}`;
      ctx.fillText(
        IS_EN ? 'Hybrid vs. EV Full-Lifecycle Scorecard' : '純油 · 油電 · 純電 全生命週期與財務總覽',
        72, 132
      );

      // Active parameters strip
      const modLabels = [];
      if (state.realWorldFlags.summerAc) modLabels.push(IS_EN ? 'Summer A/C' : '夏季冷氣');
      if (state.realWorldFlags.mountain) modLabels.push(IS_EN ? 'Mountain' : '山區爬坡');
      if (state.realWorldFlags.fullLoad) modLabels.push(IS_EN ? 'Full Load' : '滿載');
      const paramLine = IS_EN
        ? `${formatNum(state.annualKm)} km/yr · ${state.years} yrs · City ${state.cityRatio}% · Home Charge ${state.homeChargeRatio}% · Grid ${state.gridFactor.toFixed(3)} kg/kWh${modLabels.length ? ' · ' + modLabels.join(' + ') : ''}`
        : `年開 ${formatNum(state.annualKm)} km · 持有 ${state.years} 年 · 市區 ${state.cityRatio}% · 家充 ${state.homeChargeRatio}% · 電網 ${state.gridFactor.toFixed(3)} kg/度${modLabels.length ? ' · ' + modLabels.join('＋') : ''}`;
      ctx.fillStyle = '#a1a1a6';
      ctx.font = `500 22px ${font}`;
      ctx.fillText(paramLine, 72, 174);

      // 3 Cards
      const minCo2 = Math.min(iceRes.lifecycleTotalCo2, hevRes.lifecycleTotalCo2, bevRes.lifecycleTotalCo2);
      const minTco = Math.min(iceTco.netTco, hevTco.netTco, bevTco.netTco);
      const cards = [
        { tag: IS_EN ? 'GASOLINE · ICE' : '純油基準 ICE', color: '#86868b', res: iceRes, tco: iceTco },
        { tag: IS_EN ? 'HYBRID · HEV' : '油電混合 HEV', color: '#2997ff', res: hevRes, tco: hevTco },
        { tag: IS_EN ? 'ELECTRIC · BEV' : '純電動車 BEV', color: '#30d158', res: bevRes, tco: bevTco }
      ];

      cards.forEach((c, idx) => {
        const x = 72 + idx * 498;
        const y = 216;
        const w = 464;
        const h = 420;
        const isBestTco = c.tco.netTco <= minTco + 1;
        const isBestCo2 = c.res.lifecycleTotalCo2 <= minCo2 + 1;

        ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 28);
        ctx.fill();
        ctx.strokeStyle = isBestTco ? 'rgba(48, 209, 88, 0.55)' : 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = isBestTco ? 2 : 1.2;
        ctx.stroke();

        ctx.fillStyle = c.color;
        ctx.font = `700 18px ${font}`;
        ctx.fillText(c.tag, x + 32, y + 48);

        if (isBestCo2 || isBestTco) {
          const bTxt = isBestCo2 && isBestTco
            ? (IS_EN ? 'Lowest CO₂ & TCO ✓' : '最低碳＋最低成本 ✓')
            : (isBestTco ? (IS_EN ? 'Lowest TCO ✓' : '最低淨成本 ✓') : (IS_EN ? 'Lowest LCA CO₂ ✓' : '全週期最低碳 ✓'));
          ctx.fillStyle = 'rgba(48, 209, 88, 0.18)';
          ctx.beginPath();
          ctx.roundRect(x + w - 210, y + 24, 182, 34, 17);
          ctx.fill();
          ctx.fillStyle = '#6ee799';
          ctx.font = `700 15px ${font}`;
          ctx.textAlign = 'center';
          ctx.fillText(bTxt, x + w - 119, y + 46);
          ctx.textAlign = 'left';
        }

        ctx.fillStyle = '#f5f5f7';
        ctx.font = `700 24px ${font}`;
        const cName = txt(c.res.vehicle, 'name');
        ctx.fillText(cName.length > 26 ? cName.slice(0, 25) + '…' : cName, x + 32, y + 92);

        ctx.fillStyle = '#86868b';
        ctx.font = `500 16px ${font}`;
        ctx.fillText(IS_EN ? 'Annual Driving CO₂' : '年度行駛排碳', x + 32, y + 138);
        ctx.fillStyle = '#f5f5f7';
        ctx.font = `700 40px ${font}`;
        ctx.fillText(`${formatNum(Math.round(c.res.annualCo2))} kg`, x + 32, y + 184);

        ctx.fillStyle = '#86868b';
        ctx.font = `500 16px ${font}`;
        ctx.fillText(IS_EN ? `${state.years}-Yr Net TCO (incl. Depreciation)` : `${state.years} 年淨持有總成本（含折舊）`, x + 32, y + 236);
        ctx.fillStyle = c.color;
        ctx.font = `700 36px ${font}`;
        ctx.fillText(IS_EN ? `NT$ ${formatNum(Math.round(c.tco.netTco))}` : `${(c.tco.netTco / 10000).toFixed(1)} 萬元`, x + 32, y + 280);

        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        ctx.fillRect(x + 32, y + 306, w - 64, 1);

        ctx.fillStyle = '#d1d1d6';
        ctx.font = `600 17px ${font}`;
        ctx.fillText(
          `${IS_EN ? 'Monthly Net' : '月均淨成本'}：NT$ ${formatNum(c.tco.monthlyNetCost)}`,
          x + 32, y + 342
        );
        ctx.fillText(
          `${IS_EN ? `${state.years}-Yr Total LCA` : `${state.years} 年全生命週期碳排`}：${(c.res.lifecycleTotalCo2 / 1000).toFixed(2)} ${IS_EN ? 't' : '公噸'}`,
          x + 32, y + 378
        );
      });

      // Bottom summary banner
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.beginPath();
      ctx.roundRect(72, 672, 1456, 174, 24);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      const crossHevStr = crossHev.status === 'valid'
        ? (IS_EN ? `${formatNum(Math.round(crossHev.km))} km` : `${(crossHev.km / 10000).toFixed(1)} 萬公里`)
        : (IS_EN ? '> 200k km' : '20 萬公里內未交叉');
      const crossIceStr = crossIce.status === 'valid'
        ? (IS_EN ? `${formatNum(Math.round(crossIce.km))} km` : `${(crossIce.km / 10000).toFixed(1)} 萬公里`)
        : '—';

      ctx.fillStyle = '#2997ff';
      ctx.font = `700 20px ${font}`;
      ctx.fillText(IS_EN ? 'KEY BREAK-EVEN & BUYING VERDICT' : '黃金交叉與專屬決策結論', 106, 718);

      ctx.fillStyle = '#f5f5f7';
      ctx.font = `600 24px ${font}`;
      ctx.fillText(
        IS_EN
          ? `BEV vs. HEV Carbon Break-Even: ${crossHevStr}   |   BEV vs. ICE Break-Even: ${crossIceStr}`
          : `純電超越油電黃金交叉：${crossHevStr}   ｜   純電超越純油：${crossIceStr}`,
        106, 762
      );

      const bestTcoName = bevTco.netTco <= hevTco.netTco && bevTco.netTco <= iceTco.netTco
        ? txt(bevRes.vehicle, 'name')
        : (hevTco.netTco <= iceTco.netTco ? txt(hevRes.vehicle, 'name') : txt(iceRes.vehicle, 'name'));
      const bestCo2Name = bevRes.lifecycleTotalCo2 <= hevRes.lifecycleTotalCo2 && bevRes.lifecycleTotalCo2 <= iceRes.lifecycleTotalCo2
        ? txt(bevRes.vehicle, 'name')
        : (hevRes.lifecycleTotalCo2 <= iceRes.lifecycleTotalCo2 ? txt(hevRes.vehicle, 'name') : txt(iceRes.vehicle, 'name'));

      ctx.fillStyle = '#a1a1a6';
      ctx.font = `500 20px ${font}`;
      ctx.fillText(
        IS_EN
          ? `Lowest ${state.years}-Yr Lifecycle Carbon: ${bestCo2Name}   ·   Lowest ${state.years}-Yr Net TCO: ${bestTcoName}`
          : `${state.years} 年最低全生命週期碳排：${bestCo2Name}   ·   最低淨持有成本：${bestTcoName}`,
        106, 808
      );

      ctx.fillStyle = '#6e6e73';
      ctx.font = `500 16px ${font}`;
      ctx.fillText(
        `Taiwan Hybrid / EV Carbon Comparator · Generated ${new Date().toISOString().slice(0, 10)}`,
        72, 888
      );

      const link = document.createElement('a');
      link.download = `taiwan-ev-diagnosis-${state.annualKm}km-${state.years}yr.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      showToast(IS_EN
        ? 'Downloaded high-DPI PNG diagnosis scorecard!'
        : '已下載 1600×920 高解析個人化購車診斷書 (PNG)！');
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    // 頂部導覽與章節快速跳轉
    document.querySelectorAll('[data-tab-jump], .nav-tab').forEach(el => {
      el.addEventListener('click', e => {
        if (el.tagName === 'A') e.preventDefault();
        const target = el.dataset.tab || el.dataset.tabJump;
        if (target) switchTab(target);
      });
    });

    // 支援 URL Hash 與 ?demo= 參數直開指定情境章節 (方便簡報 Live Demo 快速跳轉)
    const params = new URLSearchParams(window.location.search);
    const demoKey = params.get('demo');
    const hash = window.location.hash.replace('#', '');
    loadCustomVehicles();
    initVehicleSelectorsAndCards();
    initVehicleShelf();
    initAllLiquidGlass();
    initControls();
    initLiquidGlassSliders();
    initThemeToggle();
    initCharts();
    updateEnergyFlowDiagram();

    navSpring = createSegmentedSpring(
      document.querySelector('.nav-tabs'),
      document.getElementById('navTabIndicator'),
      '.nav-tab.active',
      '.nav-tab'
    );
    storyJumpSpring = createSegmentedSpring(
      document.querySelector('.story-jumps'),
      null,
      '.story-jump-btn.active',
      '.story-jump-btn'
    );
    scenarioSpring = createSegmentedSpring(
      document.querySelector('.scenario-buttons'),
      null,
      '.scenario-btn.active',
      '.scenario-btn'
    );
    roadSpring = createSegmentedSpring(
      document.querySelector('.road-mode-btns'),
      document.getElementById('roadModeIndicator'),
      '.road-btn.active',
      '.road-btn'
    );
    archViewSpring = createSegmentedSpring(
      document.getElementById('archViewSwitch'),
      document.getElementById('archViewIndicator'),
      '.arch-view-btn.active',
      '.arch-view-btn'
    );
    gridPresetSpring = createSegmentedSpring(
      document.querySelector('.grid-preset-group'),
      null,
      '.grid-preset-btn.active',
      '.grid-preset-btn'
    );
    navSpring.update(true);
    storyJumpSpring.update(true);
    scenarioSpring.update(true);
    roadSpring.update(true);
    archViewSpring.update(true);
    gridPresetSpring.update(true);

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        cachedSansFontStack = '';
        if (window.Chart) {
          Chart.defaults.font.family = getSansFontStack();
        }
        carbonBarChart?.update('none');
        costBarChart?.update('none');
        tcoBreakdownChart?.update('none');
        lcaLineChart?.update('none');
        navSpring?.update(true);
        storyJumpSpring?.update(true);
        scenarioSpring?.update(true);
        roadSpring?.update(true);
        archViewSpring?.update(true);
        gridPresetSpring?.update(true);
      });
    }

    if (demoKey && DATA.scenarios[demoKey]) {
      const btn = document.querySelector(`.scenario-btn[data-scenario="${demoKey}"]`);
      if (btn) btn.click();
    } else {
      applyUrlStateParams(params);
      updateAllCalculationsAndUI();
    }

    initScrollDirector();

    if (['home', 'comparator', 'powertrains', 'lifecycle', 'roadmap'].includes(hash)) {
      switchTab(hash, { immediate: true });
    }
    document.querySelectorAll('.lang-switch').forEach(link => {
      link.addEventListener('click', () => {
        const baseHref = link.getAttribute('href').split('#')[0];
        const targetHash = state.activeTab && state.activeTab !== 'home' ? `#${state.activeTab}` : '';
        link.setAttribute('href', `${baseHref}${targetHash}`);
      });
    });
    initChartEntranceObserver();
    initFlowAnimationPause();
    initArchCompareMode();
    initStepFlowPlayback();
    initArchZoomModal();
    initCustomVehicleModal();
    initMythBuster();
    initGreenwashingDetector();
    initDealershipLocator();
    initReportExport();
    initCarAdvisor();
    initChartVisibilityObserver();
  });
})();
