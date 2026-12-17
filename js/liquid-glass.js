/*!
 * liquid-glass.js — Apple-style liquid glass refraction for any element.
 *
 * Usage:
 *   <script src="liquid-glass.js"></script>
 *   const glass = liquidGlass(document.querySelector('.my-card'), { scale: -112 });
 *
 * Optimized for low-end & mobile GPUs with 100% preserved Liquid Glass optics:
 * - Reference-counted SVG <filter> deduplication across matching cards/pills
 * - Shared scratch <canvas> pool + smart downscaled smooth displacement maps
 * - Full WebKit/iOS/Firefox optical fallback & scaled-box alignment
 */
(function (global) {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const XLINK_NS = "http://www.w3.org/1999/xlink";
  let uid = 0;
  let svgDefs = null;
  let scratchCanvas = null;
  let scratchCtx = null;

  // Detect whether 2D canvas supports ctx.filter = "blur(...)" natively.
  const supportsCanvasFilter = (() => {
    try {
      const c = document.createElement("canvas");
      c.width = c.height = 8;
      const ctx = c.getContext("2d");
      if (!ctx || !("filter" in ctx)) return false;
      ctx.filter = "blur(2px)";
      ctx.fillStyle = "#fff";
      ctx.fillRect(3, 3, 2, 2);
      return ctx.getImageData(2, 3, 1, 1).data[3] > 0;
    } catch (_) {
      return false;
    }
  })();

  // Chromium (Blink) can apply SVG filters via backdrop-filter; ALL iOS/iPadOS
  // browsers (Safari, CriOS, EdgiOS, FxiOS, WKWebView), macOS Safari, and
  // Firefox cannot render SVG feDisplacementMap in backdrop-filter and must use
  // the frosted-blur + specular optical fallback instead.
  const supported = (() => {
    const nav = typeof navigator !== "undefined" ? navigator : {};
    const ua = nav.userAgent || "";
    const isIOS =
      /\b(iPad|iPhone|iPod)\b/.test(ua) ||
      (nav.platform === "MacIntel" && nav.maxTouchPoints > 1) ||
      /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
    const isFirefox = /Firefox\//.test(ua);
    const isWebKitNoBlink =
      /AppleWebKit/.test(ua) && !/(Chrome|Chromium)\//.test(ua);
    if (isIOS || isFirefox || isWebKitNoBlink) return false;
    if (
      typeof CSS === "undefined" ||
      !CSS.supports ||
      (!CSS.supports("backdrop-filter", "url(#lg)") &&
        !CSS.supports("-webkit-backdrop-filter", "url(#lg)"))
    ) {
      return false;
    }
    try {
      const c = document.createElement("canvas");
      c.width = c.height = 4;
      c.getContext("2d").getImageData(0, 0, 1, 1);
      return true;
    } catch (_) {
      return false;
    }
  })();

  if (typeof document !== "undefined" && document.documentElement) {
    document.documentElement.classList.add(
      supported ? "lg-refraction" : "lg-frosted-engine"
    );
  }

  function ensureDefs() {
    if (svgDefs) return svgDefs;
    const svg = document.createElementNS(SVG_NS, "svg");
    // width/height 0 keeps it renderable (display:none would break feImage)
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.setAttribute("aria-hidden", "true");
    svg.style.position = "absolute";
    svg.style.pointerEvents = "none";
    svgDefs = document.createElementNS(SVG_NS, "defs");
    svg.appendChild(svgDefs);
    document.body.appendChild(svg);
    return svgDefs;
  }

  function getScratchCanvas(w, h) {
    if (!scratchCanvas) {
      scratchCanvas = document.createElement("canvas");
      scratchCtx = scratchCanvas.getContext("2d");
    }
    scratchCanvas.width = w;
    scratchCanvas.height = h;
    return { canvas: scratchCanvas, ctx: scratchCtx };
  }

  function traceRoundRect(ctx, x, y, w, h, r) {
    const clampedR = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, w, h, clampedR);
      return;
    }
    ctx.moveTo(x + clampedR, y);
    ctx.arcTo(x + w, y, x + w, y + h, clampedR);
    ctx.arcTo(x + w, y + h, x, y + h, clampedR);
    ctx.arcTo(x, y + h, x, y, clampedR);
    ctx.arcTo(x, y, x + w, y, clampedR);
    ctx.closePath();
  }

  // Displacement map, gradient-difference method with LRU cache & smart
  // downscaling for large cards (bilinear GPU upscale via feImage keeps the
  // blurred gradient identical while cutting CPU encode & GPU VRAM by 4x).
  const mapCache = new Map();

  function makeMap(w, h, radius, border, mapBlur, interiorAlpha) {
    const rRound = Math.round(radius * 2) / 2;
    const bRound = Math.round(mapBlur * 2) / 2;
    const aRound = Math.round((interiorAlpha == null ? 0.93 : interiorAlpha) * 100) / 100;
    const cacheKey = w + "x" + h + "|" + rRound + "|" + border + "|" + bRound + "|" + aRound;
    const cached = mapCache.get(cacheKey);
    if (cached) return cached;

    const dScale = w * h > 45000 ? 0.5 : 1;
    const mw = Math.max(16, Math.round(w * dScale));
    const mh = Math.max(16, Math.round(h * dScale));
    const mRadius = rRound * dScale;
    const mBlur = Math.max(1.5, bRound * dScale);

    const { canvas, ctx } = getScratchCanvas(mw, mh);
    ctx.globalCompositeOperation = "source-over";
    ctx.filter = "none";

    const gx = ctx.createLinearGradient(0, 0, mw, 0);
    gx.addColorStop(0, "rgb(0,0,0)");
    gx.addColorStop(1, "rgb(255,0,0)");
    ctx.fillStyle = gx;
    ctx.fillRect(0, 0, mw, mh);

    const gy = ctx.createLinearGradient(0, 0, 0, mh);
    gy.addColorStop(0, "rgb(0,0,0)");
    gy.addColorStop(1, "rgb(0,0,255)");
    ctx.globalCompositeOperation = "difference";
    ctx.fillStyle = gy;
    ctx.fillRect(0, 0, mw, mh);

    ctx.globalCompositeOperation = "source-over";
    const inset = border * Math.min(mw, mh);
    const innerW = Math.max(2, mw - inset * 2);
    const innerH = Math.max(2, mh - inset * 2);
    const innerR = Math.max(mRadius - inset, 2);

    if (supportsCanvasFilter) {
      ctx.filter = "blur(" + mBlur + "px)";
      ctx.fillStyle = "rgba(128,128,128," + aRound + ")";
      traceRoundRect(ctx, inset, inset, innerW, innerH, innerR);
      ctx.fill();
      ctx.filter = "none";
    } else {
      const steps = 10;
      const spread = Math.max(2, mBlur * 1.35);
      for (let s = 0; s < steps; s++) {
        const frac = s / (steps - 1);
        const pad = inset - spread * 0.5 + spread * frac;
        const sw = Math.max(2, mw - pad * 2);
        const sh = Math.max(2, mh - pad * 2);
        const sr = Math.max(mRadius - pad, 2);
        ctx.fillStyle =
          "rgba(128,128,128," + (0.24 * aRound * (0.65 + 0.35 * frac)).toFixed(3) + ")";
        traceRoundRect(ctx, pad, pad, sw, sh, sr);
        ctx.fill();
      }
    }

    const dataUrl = canvas.toDataURL();
    if (mapCache.size >= 64) {
      mapCache.delete(mapCache.keys().next().value);
    }
    mapCache.set(cacheKey, dataUrl);
    return dataUrl;
  }

  // Reference-counted SVG <filter> registry so identical cards/pills share ONE
  // compiled GPU filter & decoded displacement texture.
  const filterPool = new Map();

  function buildFilter(id, scales, w, h, dataUrl) {
    const filter = document.createElementNS(SVG_NS, "filter");
    filter.setAttribute("id", id);
    filter.setAttribute("x", "0");
    filter.setAttribute("y", "0");
    filter.setAttribute("width", "100%");
    filter.setAttribute("height", "100%");
    filter.setAttribute("color-interpolation-filters", "sRGB");

    const feImage = document.createElementNS(SVG_NS, "feImage");
    feImage.setAttribute("x", "0");
    feImage.setAttribute("y", "0");
    feImage.setAttribute("width", w);
    feImage.setAttribute("height", h);
    feImage.setAttribute("href", dataUrl);
    feImage.setAttributeNS(XLINK_NS, "xlink:href", dataUrl);
    feImage.setAttribute("result", "map");
    feImage.setAttribute("preserveAspectRatio", "none");
    filter.appendChild(feImage);

    const keep = [
      "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0",
      "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0",
      "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0",
    ];
    const channels = [];
    for (let i = 0; i < 3; i++) {
      const disp = document.createElementNS(SVG_NS, "feDisplacementMap");
      disp.setAttribute("in", "SourceGraphic");
      disp.setAttribute("in2", "map");
      disp.setAttribute("scale", scales[i]);
      disp.setAttribute("xChannelSelector", "R");
      disp.setAttribute("yChannelSelector", "B");
      disp.setAttribute("result", "d" + i);
      filter.appendChild(disp);

      const cm = document.createElementNS(SVG_NS, "feColorMatrix");
      cm.setAttribute("in", "d" + i);
      cm.setAttribute("type", "matrix");
      cm.setAttribute("values", keep[i]);
      cm.setAttribute("result", "c" + i);
      filter.appendChild(cm);
      channels.push("c" + i);
    }

    const blend1 = document.createElementNS(SVG_NS, "feBlend");
    blend1.setAttribute("in", channels[0]);
    blend1.setAttribute("in2", channels[1]);
    blend1.setAttribute("mode", "screen");
    blend1.setAttribute("result", "c01");
    filter.appendChild(blend1);

    const blend2 = document.createElementNS(SVG_NS, "feBlend");
    blend2.setAttribute("in", "c01");
    blend2.setAttribute("in2", channels[2]);
    blend2.setAttribute("mode", "screen");
    filter.appendChild(blend2);

    ensureDefs().appendChild(filter);
    return filter;
  }

  function acquireFilter(w, h, radius, o, scaledMapBlur) {
    const rRound = Math.round(radius * 2) / 2;
    const bRound = Math.round(scaledMapBlur * 2) / 2;
    const aRound = Math.round((o.interiorAlpha == null ? 0.93 : o.interiorAlpha) * 100) / 100;
    const key =
      w +
      "x" +
      h +
      "|" +
      rRound +
      "|" +
      o.scale +
      "|" +
      o.chroma +
      "|" +
      o.border +
      "|" +
      bRound +
      "|" +
      aRound;

    let entry = filterPool.get(key);
    if (entry) {
      entry.refs += 1;
      return entry;
    }

    const id = "lg-filter-" + (++uid);
    const scales = [o.scale, o.scale + o.chroma, o.scale + 2 * o.chroma];
    const dataUrl = makeMap(w, h, rRound, o.border, bRound, aRound);
    const node = buildFilter(id, scales, w, h, dataUrl);
    entry = { key, id, node, refs: 1 };
    filterPool.set(key, entry);
    return entry;
  }

  function releaseFilter(entry) {
    if (!entry) return;
    entry.refs -= 1;
    if (entry.refs <= 0) {
      entry.node.remove();
      filterPool.delete(entry.key);
    }
  }

  function resolveRadiusFromStyle(cs, w, h, override) {
    if (override != null) return override;
    const raw = (cs && cs.borderTopLeftRadius) || "0px";
    const v = parseFloat(raw) || 0;
    return raw.trim().endsWith("%") ? (v / 100) * Math.min(w, h) : v;
  }

  function setBackdrop(el, val) {
    el.style.backdropFilter = val;
    el.style.webkitBackdropFilter = val;
  }

  function liquidGlass(el, opts) {
    const o = Object.assign(
      {
        scale: -112,
        chroma: 6,
        border: 0.07,
        mapBlur: 12,
        blur: 3,
        saturate: 1.5,
        radius: null,
        fallbackBlur: 18,
        fallbackSaturate: null,
        skipFallbackBackdrop: false,
        interiorAlpha: 0.93,
        useLayoutBox: false,
      },
      opts
    );

    if (!supported) {
      const fbSat =
        o.fallbackSaturate != null ? o.fallbackSaturate : Math.max(o.saturate, 1.5);
      const frosted = o.skipFallbackBackdrop
        ? ""
        : "blur(" + o.fallbackBlur + "px) saturate(" + fbSat + ")";
      let paused = false;
      if (frosted) {
        setBackdrop(el, frosted);
      }
      el.classList.add("lg-fallback");
      return {
        supported: false,
        refresh: function () {},
        pause: function () {
          if (paused) return;
          paused = true;
          if (frosted) setBackdrop(el, "none");
        },
        resume: function () {
          if (!paused) return;
          paused = false;
          if (frosted) setBackdrop(el, frosted);
        },
        destroy: function () {
          setBackdrop(el, "");
          el.classList.remove("lg-fallback");
        },
      };
    }

    const standbyFilter = "blur(" + o.blur + "px) saturate(" + o.saturate + ")";
    let filterEntry = null;
    let activeFilter = "";
    let lastW = 0;
    let lastH = 0;
    let lastR = -1;
    let paused = false;

    function measureVisualBox() {
      const offW = el.offsetWidth;
      const offH = el.offsetHeight;
      if (!offW || !offH) {
        return { w: 0, h: 0, offW: 0, offH: 0, scaleRatio: 1, cs: null };
      }
      const cs = getComputedStyle(el);
      if (o.useLayoutBox) {
        return { w: offW, h: offH, offW: offW, offH: offH, scaleRatio: 1, cs: cs };
      }
      let sx = 1;
      let sy = 1;
      const tf = cs.transform;
      if (tf && tf !== "none") {
        const m2 = tf.match(/^matrix\(([^)]+)\)$/);
        if (m2) {
          const v = m2[1].split(",").map(Number);
          sx = Math.hypot(v[0] || 1, v[1] || 0) || 1;
          sy = Math.hypot(v[2] || 0, v[3] || 1) || 1;
        }
      }
      if (Math.abs(sx - 1) < 0.03) sx = 1;
      if (Math.abs(sy - 1) < 0.03) sy = 1;
      return {
        w: Math.round(offW * sx),
        h: Math.round(offH * sy),
        offW: offW,
        offH: offH,
        scaleRatio: (sx + sy) * 0.5,
        cs: cs,
      };
    }

    function refresh() {
      const box = measureVisualBox();
      const w = box.w;
      const h = box.h;
      if (!w || !h) {
        if (!paused && !filterEntry) {
          setBackdrop(el, standbyFilter);
        }
        return;
      }
      const radius =
        resolveRadiusFromStyle(box.cs, box.offW, box.offH, o.radius) *
        box.scaleRatio;
      const scaledMapBlur = Math.max(2, o.mapBlur * box.scaleRatio);
      if (
        filterEntry &&
        w === lastW &&
        h === lastH &&
        Math.abs(radius - lastR) < 0.25
      ) {
        if (!paused) {
          setBackdrop(el, activeFilter);
        }
        return;
      }
      lastW = w;
      lastH = h;
      lastR = radius;
      const nextEntry = acquireFilter(w, h, radius, o, scaledMapBlur);
      if (filterEntry && filterEntry !== nextEntry) {
        releaseFilter(filterEntry);
      }
      filterEntry = nextEntry;
      activeFilter =
        "url(#" +
        filterEntry.id +
        ") blur(" +
        o.blur +
        "px) saturate(" +
        o.saturate +
        ")";
      if (!paused) {
        setBackdrop(el, activeFilter);
      }
    }

    refresh();

    let timer = null;
    const ro = new ResizeObserver(function () {
      if (paused) return;
      clearTimeout(timer);
      if (!filterEntry) {
        refresh();
      } else {
        timer = setTimeout(refresh, 110);
      }
    });
    ro.observe(el);

    return {
      supported: true,
      refresh: refresh,
      pause: function () {
        if (paused) return;
        paused = true;
        clearTimeout(timer);
        setBackdrop(el, "none");
      },
      resume: function () {
        if (!paused) return;
        paused = false;
        refresh();
        setBackdrop(el, filterEntry ? activeFilter : standbyFilter);
      },
      destroy: function () {
        ro.disconnect();
        clearTimeout(timer);
        releaseFilter(filterEntry);
        filterEntry = null;
        setBackdrop(el, "");
      },
    };
  }

  liquidGlass.supported = supported;
  global.liquidGlass = liquidGlass;
})(window);
