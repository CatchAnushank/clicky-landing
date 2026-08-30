/* heyclicky landing — end-to-end vanilla port of the site runtime.
   Everything the React/Next bundle did on the client is reproduced here:
   menubar (clock, battery, now-playing, mobile control-center), hero windows
   (hover grow, players, zoom modal, drag, easter-egg songs), feature rows
   (voice bars, chat bubbles, auto-playing demos), feedback marquee spring,
   pricing (WebGL sky, liquid-glass filters, billing toggle, price digit
   pop, parallax), FAQ accordion, footer (Rive wordmark, easter eggs, modals). */
(() => {
  "use strict";

  const MAC_DOWNLOAD_URL =
    "https://github.com/farzaa/clicky-releases/releases/latest/download/HeyClicky.dmg";
  const WINDOWS_WAITLIST_URL = "https://tally.so/r/kdWMjM";
  const SVG_NS = "http://www.w3.org/2000/svg";

  const reduceMotion = () =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isMobileQuery = () => window.matchMedia("(max-width: 1023px)").matches;

  // First-party event sink (same contract as the original: POST /api/sink,
  // sendBeacon with fetch/keepalive fallback). Third-party pixels are no-ops.
  const MOBILE_QUERY = "(max-width: 1023px)";
  const isMobileDownloadFlow = () =>
    window.matchMedia(MOBILE_QUERY).matches &&
    window.matchMedia("(hover: none) and (pointer: coarse)").matches;
  function track(event, props) {
    try {
      const body = JSON.stringify({
        event,
        properties: {
          $current_url: location.href,
          $referrer: document.referrer,
          $screen_width: screen.width,
          $screen_height: screen.height,
          $viewport_width: window.innerWidth,
          $viewport_height: window.innerHeight,
          ...props,
          page: location.pathname,
        },
      });
      if (navigator.sendBeacon?.("/api/sink", new Blob([body], { type: "application/json" })))
        return;
      fetch("/api/sink", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => {});
    } catch {}
  }
  const metaTrack = () => {};
  const metaTrackCustom = () => {};
  const gtagConversion = () => {};
  const ctaPlacement = (el) => ({
    placement: el?.dataset.placement ?? "other",
    plan: el?.dataset.plan,
  });

  function initClickTracking() {
    document.addEventListener(
      "click",
      (e) => {
        const t = e.target?.closest?.("a, button, [role='button']");
        if (!(t instanceof HTMLElement)) return;
        const href = t.getAttribute("href") ?? undefined;
        const s = {
          text: (t.getAttribute("aria-label") || t.innerText || t.textContent || "")
            .trim()
            .slice(0, 80),
          href,
          classes: typeof t.className === "string" ? t.className.slice(0, 120) : undefined,
          section:
            t.closest("section, header, footer")?.className?.toString().split(" ")[0] ??
            undefined,
        };
        if (href === MAC_DOWNLOAD_URL) {
          const p = ctaPlacement(t);
          track("landing:cta_primary_click", { ...s, ...p });
          if (
            !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) &&
            !isMobileDownloadFlow()
          )
            track("landing:download", { ...s, ...p });
        } else if (href === WINDOWS_WAITLIST_URL) track("landing:cta_secondary_click", s);
        else track("landing:ui_click", s);
      },
      { capture: true },
    );
  }

  function initPageLifecycle() {
    let path = location.pathname;
    let started = Date.now();
    let maxScroll = 0,
      maxContent = 0,
      lastScroll = 0,
      lastContent = 0,
      left = false;
    const measure = () => {
      const y = Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);
      lastScroll = y;
      lastContent = y + window.innerHeight;
      if (y > maxScroll) maxScroll = y;
      if (lastContent > maxContent) maxContent = lastContent;
    };
    measure();
    addEventListener("scroll", measure, { passive: true });
    const stats = () => {
      const docH = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight, 1);
      const maxY = Math.max(docH - window.innerHeight, 0);
      const pct = (v, d) => (d > 0 ? Math.min(1, Math.max(0, v / d)) : 1);
      return {
        $prev_pageview_pathname: path,
        $prev_pageview_duration: Math.round((Date.now() - started) / 1000),
        $prev_pageview_max_scroll: maxScroll,
        $prev_pageview_max_scroll_percentage: pct(maxScroll, maxY),
        $prev_pageview_last_scroll: lastScroll,
        $prev_pageview_last_scroll_percentage: pct(lastScroll, maxY),
        $prev_pageview_max_content: maxContent,
        $prev_pageview_max_content_percentage: pct(maxContent, docH),
        $prev_pageview_last_content: lastContent,
        $prev_pageview_last_content_percentage: pct(lastContent, docH),
      };
    };
    const leave = () => {
      if (left) return;
      left = true;
      track("$pageleave", stats());
    };
    addEventListener("pagehide", leave);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") leave();
    });
    const onNav = () => {
      queueMicrotask(() => {
        if (location.pathname === path) return;
        const prev = stats();
        path = location.pathname;
        started = Date.now();
        maxScroll = maxContent = lastScroll = lastContent = 0;
        left = false;
        measure();
        track("$pageview", prev);
      });
    };
    for (const m of ["pushState", "replaceState"]) {
      const orig = history[m];
      history[m] = function (...args) {
        const r = orig.apply(this, args);
        onNav();
        return r;
      };
    }
    addEventListener("popstate", onNav);
  }

  function prefersLightMedia() {
    if (typeof navigator === "undefined") return false;
    const c = navigator.connection;
    if (
      c?.saveData ||
      (typeof matchMedia === "function" &&
        matchMedia("(prefers-reduced-data: reduce)").matches) ||
      c?.effectiveType === "slow-2g" ||
      c?.effectiveType === "2g"
    )
      return true;
    const m = navigator.deviceMemory;
    return typeof m === "number" && m > 0 && m <= 2;
  }
  function hasWebGL() {
    try {
      return !!document.createElement("canvas").getContext("webgl");
    } catch {
      return false;
    }
  }
  function hasWebGL2() {
    try {
      return !!document.createElement("canvas").getContext("webgl2");
    } catch {
      return false;
    }
  }
  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ------------------------------------------------------------------ */
  /* Spring value (framer-motion style damped oscillator)                */
  /* ------------------------------------------------------------------ */
  class SpringValue {
    constructor(v, opts = {}, onUpdate) {
      this.v = v;
      this.vel = 0;
      this.target = v;
      this.k = opts.stiffness ?? 100;
      this.c = opts.damping ?? 10;
      this.m = opts.mass ?? 1;
      this.restDelta = opts.restDelta ?? 0.005;
      this.restSpeed = opts.restSpeed ?? 0.01;
      this.onUpdate = onUpdate;
      this.onComplete = null;
      this.raf = 0;
      this.last = 0;
      this.step = this.step.bind(this);
    }
    set(target, onComplete) {
      this.target = target;
      this.onComplete = onComplete || null;
      if (!this.raf) {
        this.last = performance.now();
        this.raf = requestAnimationFrame(this.step);
      }
    }
    jump(v) {
      this.v = v;
      this.vel = 0;
      this.target = v;
      this.onUpdate(v);
    }
    stop() {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    step(t) {
      let dt = (t - this.last) / 1000;
      this.last = t;
      if (!(dt > 0)) dt = 1 / 60;
      if (dt > 0.064) dt = 0.064;
      const n = Math.max(1, Math.ceil(dt / (1 / 240)));
      const h = dt / n;
      for (let i = 0; i < n; i++) {
        const a = (-this.k * (this.v - this.target) - this.c * this.vel) / this.m;
        this.vel += a * h;
        this.v += this.vel * h;
      }
      if (
        Math.abs(this.v - this.target) < this.restDelta &&
        Math.abs(this.vel) < this.restSpeed
      ) {
        this.v = this.target;
        this.vel = 0;
        this.raf = 0;
        this.onUpdate(this.v);
        const done = this.onComplete;
        this.onComplete = null;
        done?.();
        return;
      }
      this.onUpdate(this.v);
      this.raf = requestAnimationFrame(this.step);
    }
  }
  const easeOut = (t) => 1 - Math.pow(1 - t, 2);

  /* ------------------------------------------------------------------ */
  /* Liquid glass SVG filter (refraction map)                            */
  /* ------------------------------------------------------------------ */
  const GLASS_DEFAULTS = {
    refraction: 80,
    depth: 20,
    dispersion: 50,
    frost: 2,
    splay: 0,
    lightAngle: -45,
    lightIntensity: 0.8,
    radius: 100,
  };
  const DEFAULT_GLASS_ID = "liquid-glass-filter";

  function buildGlassMap(w, h, o, dpr) {
    const W = Math.max(1, Math.round(w * dpr));
    const H = Math.max(1, Math.round(h * dpr));
    const cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext("2d");
    if (!ctx) return "";
    const img = ctx.createImageData(W, H);
    const d = img.data;
    const rad = Math.min(o.radius, w / 2, h / 2) * dpr;
    const depth = Math.max(1, o.depth * dpr);
    const ang = (o.lightAngle * Math.PI) / 180;
    const lx = Math.cos(ang);
    const ly = Math.sin(ang);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let dist;
        const l = x,
          r = W - 1 - x,
          t = y,
          b = H - 1 - y;
        const dx = Math.min(l, r),
          dy = Math.min(t, b);
        let nx = l < r ? 1 : -1,
          ny = t < b ? 1 : -1;
        const inX = dx < rad,
          inY = dy < rad;
        if (inX && inY) {
          const cx = x - (l < r ? rad : W - 1 - rad);
          const cy = y - (t < b ? rad : H - 1 - rad);
          const dd = Math.hypot(cx, cy) || 1e-4;
          dist = rad - dd;
          nx = -cx / dd;
          ny = -cy / dd;
        } else if (dx <= dy) {
          dist = dx;
          nx = l < r ? 1 : -1;
          ny = 0;
        } else {
          dist = dy;
          nx = 0;
          ny = t < b ? 1 : -1;
        }
        const edge = 1 - Math.min(1, Math.max(0, dist / depth));
        let j = 0;
        if (edge > 0) {
          const e1 = 1 - edge;
          const tt = Math.pow(1 - Math.pow(1 - e1, 4), 0.75) || 1e-4;
          const a1 = Math.atan(Math.pow(1 - e1, 3) / tt);
          const s1 = Math.asin(Math.min(1, Math.sin(a1) / 1.5));
          j = Math.min(1, Math.sin(a1 - s1) / 0.745);
        }
        if (o.splay > 0) {
          const ox = nx;
          nx += -ny * o.splay * edge;
          ny += ox * o.splay * edge;
          const len = Math.hypot(nx, ny) || 1e-4;
          nx /= len;
          ny /= len;
        }
        const L = 127 * j;
        const R = 128 + nx * L;
        const G = 128 + ny * L;
        const B =
          128 + 127 * (Math.max(0, nx * lx + ny * ly) * edge * o.lightIntensity);
        const k = (y * W + x) * 4;
        d[k] = clamp(R, 0, 255);
        d[k + 1] = clamp(G, 0, 255);
        d[k + 2] = clamp(B, 0, 255);
        d[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv.toDataURL();
  }

  function injectGlassFilter(opts = {}, id = DEFAULT_GLASS_ID) {
    const o = { ...GLASS_DEFAULTS, ...opts };
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const defsId = id === DEFAULT_GLASS_ID ? "liquid-glass-defs" : `${id}-defs`;
    let svg = document.getElementById(defsId);
    if (!svg) {
      svg = document.createElementNS(SVG_NS, "svg");
      svg.setAttribute("id", defsId);
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute(
        "style",
        "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;",
      );
      const scale = 0.26 * o.refraction;
      svg.innerHTML = `
      <defs>
        <filter id="${id}" x="-35%" y="-35%" width="170%" height="170%"
                color-interpolation-filters="sRGB">
          <feImage href="" x="0" y="0" width="100%" height="100%"
                   preserveAspectRatio="none" result="MAP"/>
          <feGaussianBlur in="SourceGraphic" stdDeviation="${o.frost}" result="FROST"/>
          <feDisplacementMap in="FROST" in2="MAP" scale="${scale}"
              xChannelSelector="R" yChannelSelector="G" result="REFRACTED"/>
          <feComponentTransfer in="REFRACTED" result="LIT">
            <feFuncR type="linear" slope="1" intercept="0"/>
            <feFuncG type="linear" slope="1" intercept="0"/>
            <feFuncB type="linear" slope="1" intercept="0"/>
          </feComponentTransfer>
          <feColorMatrix in="MAP" type="matrix" result="SPECA"
              values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 ${(1.1 * o.lightIntensity).toFixed(2)} 0 -${(0.75 * o.lightIntensity).toFixed(2)}"/>
          <feFlood flood-color="#ffffff" result="WHITE"/>
          <feComposite in="WHITE" in2="SPECA" operator="in" result="SPEC"/>
          <feBlend in="LIT" in2="SPEC" mode="screen"/>
        </filter>
      </defs>`;
      document.body.appendChild(svg);
    }
    const feImage = svg.querySelector("feImage");
    return (w, h) => {
      const url = buildGlassMap(w, h, o, dpr);
      if (url) feImage.setAttribute("href", url);
    };
  }

  /* ------------------------------------------------------------------ */
  /* Typewriter + chat bubble shapes                                     */
  /* ------------------------------------------------------------------ */
  function typeText(node, text, onStep, opts = {}) {
    const schedule = opts.schedule ?? ((fn, ms) => setTimeout(fn, ms));
    const stepMs = opts.stepMs ?? (() => 23 + 20 * Math.random());
    node.textContent = "";
    onStep();
    let i = 0;
    const tick = () => {
      node.textContent = text.slice(0, ++i);
      onStep();
      if (i < text.length) schedule(tick, stepMs());
      else opts.onDone?.();
    };
    if (opts.startDelay) schedule(tick, opts.startDelay);
    else tick();
  }

  function bubblePath(w, h, r, isReply) {
    if (isReply) {
      const s = Math.max(1, Math.min(r, h / 2, w / 2));
      return `M${s},0H${w - s}A${s},${s} 0 0 1 ${w},${s}V${h - s}A${s},${s} 0 0 1 ${w - s},${h}H32.2036C26.6983,${h} 21.4446,${h + 1.902} 16.6221,${h + 4.5576}C12.535,${h + 6.8096} 9.0318,${h + 8.3531} 8.1553,${h + 8.416}C5.5276,${h + 8.6246} 5.1931,${h + 6.1424} 6.2148,${h + 4.8076}C7.2367,${h + 3.473} 8.4053,${h + 1.7423} 8.8643,${h + 0.8037}C9.7607,${h - 1.0826} 8.7312,${h - 3.1095} 7.1185,${h - 4.4364}C2.7721,${h - 8.0125} 0,${h - 13.4321} 0,${s}A${s},${s} 0 0 1 ${s},0 Z`;
    }
    const a = Math.max(2, Math.min(r, (h - 2) / 2, (w - 2) / 2));
    const rr = Math.max(a, Math.min(24, h - 8));
    return `M${a},0H${w - a}A${a},${a} 0 0 1 ${w},${a}V${h - rr}C${w},${h - 13} ${w - 3.6},${h - 8.5} ${w - 8.423},${h - 6.288}C${w - 10.529},${h - 4.423} ${w - 12.072},${h - 1.738} ${w - 10.864},${h + 0.803}C${w - 10.405},${h + 1.741} ${w - 9.237},${h + 3.473} ${w - 8.215},${h + 4.808}C${w - 7.193},${h + 6.142} ${w - 7.527},${h + 8.623} ${w - 10.154},${h + 8.415}C${w - 11.03},${h + 8.352} ${w - 14.534},${h + 6.809} ${w - 18.622},${h + 4.557}C${w - 23.596},${h + 1.818} ${w - 29.072},${h - 0.024} ${w - 34.75},${h - 0.005}H${a}A${a},${a} 0 0 1 0,${h - a}V${a}A${a},${a} 0 0 1 ${a},0 Z`;
  }

  function bubbleShape(node, isReply, idPrefix, fillStops, strokeStops, radius) {
    node.querySelectorAll(".bub-shape").forEach((s) => s.remove());
    const fillId = `${idPrefix}Fill`;
    const strokeId = `${idPrefix}Stroke`;
    const shadowId = `${idPrefix}Shadow`;
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "bub-shape");
    svg.setAttribute("preserveAspectRatio", "none");
    svg.innerHTML = `<defs><linearGradient id="${fillId}" x1="0" y1="0" x2="0" y2="1">${fillStops}</linearGradient><linearGradient id="${strokeId}" x1="0" y1="0" x2="0" y2="1">${strokeStops}</linearGradient><filter id="${shadowId}" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="8" stdDeviation="5" flood-color="#000" flood-opacity="0.11"/></filter></defs><path filter="url(#${shadowId})" fill="url(#${fillId})" stroke="url(#${strokeId})" stroke-width="1" stroke-linejoin="round"/>`;
    node.insertBefore(svg, node.firstChild);
    const path = svg.querySelector("path");
    const update = () => {
      const w = node.offsetWidth;
      const h = node.offsetHeight;
      if (w && h) {
        svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
        path.setAttribute("d", bubblePath(w, h, radius, isReply));
      }
    };
    update();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(() => update());
      ro.observe(node);
      node._ro = ro;
    }
    return update;
  }

  /* ------------------------------------------------------------------ */
  /* Global sound state shared by every inline video                     */
  /* ------------------------------------------------------------------ */
  let globalMuted = null;
  const muteListeners = new Set();
  const soundVideos = new Set();
  const getGlobalMuted = () => globalMuted;
  function setGlobalMuted(v, except) {
    globalMuted = v;
    soundVideos.forEach((vid) => {
      if (v || vid !== except) vid.muted = true;
    });
    muteListeners.forEach((fn) => fn(v));
  }
  function playWithGlobalSound(video) {
    const m = globalMuted ?? false;
    video.muted = m;
    video.volume = 1;
    video.play().catch(() => {
      video.muted = true;
      video.play().catch(() => {});
    });
    if (!m) setGlobalMuted(false, video);
  }
  function addVolButton(container, video, opts) {
    const {
      signal,
      volOn,
      volOff,
      defaultMuted = true,
      extraClass = "",
      clickToMute = false,
    } = opts;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "vidvol no-drag" + (extraClass ? " " + extraClass : "");
    btn.innerHTML = `<img src="${volOff}" alt="">`;
    btn.setAttribute("aria-label", "unmute video");
    const img = btn.querySelector("img");
    let wantSound = globalMuted ?? defaultMuted;
    if (globalMuted === true) video.muted = true;
    soundVideos.add(video);
    signal.addEventListener("abort", () => soundVideos.delete(video));
    const sync = () => {
      const m = video.muted;
      img.src = m ? volOff : volOn;
      btn.setAttribute("aria-label", m ? "unmute video" : "mute video");
      btn.setAttribute("aria-pressed", String(m));
    };
    sync();
    const toggle = () => {
      const m = video.muted;
      wantSound = !m;
      video.muted = !m;
      video.volume = 1;
      sync();
      setGlobalMuted(wantSound, video);
    };
    const onGlobal = (v) => {
      wantSound = v;
      sync();
    };
    muteListeners.add(onGlobal);
    signal.addEventListener("abort", () => muteListeners.delete(onGlobal));
    video.addEventListener("volumechange", sync, { signal });
    btn.addEventListener("pointerdown", (e) => e.stopPropagation(), { signal });
    btn.addEventListener(
      "click",
      (e) => {
        e.stopPropagation();
        e.preventDefault();
        toggle();
      },
      { signal },
    );
    if (clickToMute)
      container.addEventListener(
        "click",
        (e) => {
          if (!e.target.closest("button, a, .pbar, .pplay, .vidvol")) toggle();
        },
        { signal },
      );
    container.appendChild(btn);
    return { isMuted: () => wantSound };
  }

  function smoothScrollTo(target) {
    const behavior = reduceMotion() ? "auto" : "smooth";
    if (target === "top") window.scrollTo({ top: 0, behavior });
    else
      document
        .querySelector(target)
        ?.scrollIntoView({ behavior, block: "start" });
  }

  /* ------------------------------------------------------------------ */
  /* Window modal (team photo / trailer / hero zoom / footer eggs)       */
  /* ------------------------------------------------------------------ */
  const MODAL_MEDIA = {
    team: {
      title: "the-ogs.png",
      label: "The heyclicky team",
      kind: "photo",
      src: "/assets/hero-modal-team.avif",
      alt: "The heyclicky team gathered around a Studio Display",
      ratio: "1000 / 1333",
    },
    video: {
      title: "heyclicky-trailer.mov",
      label: "heyclicky video",
      kind: "video",
      mp4: "/assets/hero-modal-trailer.mp4",
      ratio: "1280 / 720",
    },
    footervideo: {
      title: "yc-demoday.mov",
      label: "heyclicky demo video",
      kind: "video",
      mp4: "/assets/footer-modal.mp4",
      ratio: "1280 / 720",
    },
    heal: {
      title: "clicky-heals.mov",
      label: "heyclicky heals",
      kind: "video",
      mp4: "/assets/footer-heal.mp4",
      ratio: "1280 / 720",
    },
  };

  let activeModal = null;

  function openWindowModal(cfg) {
    if (activeModal) activeModal.destroy();
    const {
      media = null,
      origin,
      trigger,
      shrink = false,
      onClose,
      prepareClose,
      body: customBody = null,
      dialogClass = "",
      title,
      label,
      focusEl = null,
    } = cfg;
    const reduce = reduceMotion();

    const backdrop = el("div", `hero-modal-backdrop${shrink ? " shrink" : ""}`);
    const dialog = el("div", `hero-modal${dialogClass ? " " + dialogClass : ""}`);
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-label", label || media?.label || media?.title || "");
    dialog.tabIndex = -1;
    const win = el("div", "win");
    const bar = el(
      "div",
      "bar",
      `<div class="dots"><button type="button" class="hero-modal-dot" aria-label="Close"><img class="no-drag" src="/assets/win-close.png" alt=""></button><img src="/assets/win-min.png" alt=""><img src="/assets/win-zoom.png" alt=""></div><span class="hero-modal-title"></span>`,
    );
    bar.querySelector(".hero-modal-title").textContent = title || media?.title || "";
    const screen = el(
      "div",
      `hero-modal-screen ${media?.kind === "photo" ? "is-photo" : "is-video"}`,
    );
    if (media) screen.style.setProperty("--mar", media.ratio);

    let video = null;
    let volBtn = null;
    if (customBody) {
      // caller-provided body (e.g. the mobile "send it to me" form)
    } else if (media.kind === "photo") {
      const img = el("img", "no-drag");
      img.src = media.src;
      img.alt = media.alt || "";
      img.draggable = false;
      const ready = () => img.classList.add("ready");
      img.addEventListener("load", ready, { once: true });
      screen.appendChild(img);
      if (img.complete && img.naturalWidth) ready();
    } else {
      video = el("video", "no-drag");
      video.loop = true;
      video.playsInline = true;
      video.setAttribute("playsinline", "");
      video.preload = "metadata";
      video.muted = false;
      if (reduce) video.controls = true;
      else video.autoplay = true;
      if (media.poster) video.poster = media.poster;
      if (media.src) video.src = media.src;
      else {
        if (media.webm) {
          const s = document.createElement("source");
          s.src = media.webm;
          s.type = "video/webm";
          video.appendChild(s);
        }
        const s = document.createElement("source");
        s.src = media.mp4;
        s.type = "video/mp4";
        video.appendChild(s);
      }
      video.addEventListener(
        "loadeddata",
        () => video.classList.add("ready"),
        { once: true },
      );
      if (cfg.initialTime)
        video.addEventListener(
          "loadedmetadata",
          () => {
            video.currentTime = cfg.initialTime;
          },
          { once: true },
        );
      screen.appendChild(video);
      if (!reduce) {
        volBtn = el("button", "hero-modal-vol");
        volBtn.type = "button";
        const vimg = el("img", "no-drag");
        vimg.alt = "";
        volBtn.appendChild(vimg);
        const syncVol = () => {
          const m = video.muted;
          vimg.src = `/assets/${m ? "vid-vol-off.svg" : "vid-vol-on.svg"}`;
          volBtn.setAttribute("aria-label", m ? "Unmute video" : "Mute video");
          volBtn.setAttribute("aria-pressed", String(!m));
        };
        syncVol();
        volBtn.addEventListener("click", () => {
          video.muted = !video.muted;
          syncVol();
        });
        screen.appendChild(volBtn);
        video.addEventListener("volumechange", syncVol);
      }
    }

    win.append(bar, customBody || screen);
    dialog.appendChild(win);
    backdrop.appendChild(dialog);

    let closing = false;
    let destroyed = false;
    let lastInput = "pointer";
    const prevFocus = trigger ?? document.activeElement;
    const onKeyGlobal = () => (lastInput = "key");
    const onPointerGlobal = () => (lastInput = "pointer");

    const destroy = () => {
      if (destroyed) return;
      destroyed = true;
      if (activeModal && activeModal.destroy === destroy) activeModal = null;
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("wheel", onScrollBlock);
      document.removeEventListener("touchmove", onScrollBlock);
      window.removeEventListener("keydown", onKeyGlobal, true);
      window.removeEventListener("pointerdown", onPointerGlobal, true);
      clearTimeout(closeFallback);
      try {
        video?.pause();
      } catch {}
      backdrop.remove();
      if (
        prevFocus &&
        document.contains(prevFocus) &&
        lastInput === "key" &&
        typeof prevFocus.focus === "function"
      )
        prevFocus.focus({ preventScroll: true });
      onClose?.();
    };
    let closeFallback = 0;
    const requestClose = () => {
      if (closing || destroyed) return;
      if (reduce) {
        destroy();
        return;
      }
      prepareClose?.(win, { video, screen });
      closing = true;
      backdrop.classList.add("closing");
      closeFallback = setTimeout(destroy, 900);
    };
    win.addEventListener("transitionend", (e) => {
      if (
        closing &&
        e.target === win &&
        e.propertyName === (prepareClose ? "transform" : "opacity")
      )
        destroy();
    });

    backdrop.addEventListener("click", (e) => {
      if (e.target === e.currentTarget) requestClose();
    });
    bar.querySelector(".hero-modal-dot").addEventListener("click", requestClose);

    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        requestClose();
        return;
      }
      if (
        ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(
          e.key,
        ) &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault();
        return;
      }
      if (e.key !== "Tab") return;
      const focusables = Array.from(
        dialog.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((n) => !n.hasAttribute("disabled"));
      if (!focusables.length) {
        e.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const act = document.activeElement;
      if (e.shiftKey && (act === first || act === dialog)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && act === last) {
        e.preventDefault();
        first.focus();
      }
    };
    const onScrollBlock = (e) => {
      const t = e.target;
      if (t && dialog.contains(t)) {
        const dy = e instanceof WheelEvent ? e.deltaY : 0;
        let n = t instanceof Element ? t : t.parentElement;
        while (n && n !== dialog.parentElement) {
          const ov = getComputedStyle(n).overflowY;
          if ((ov === "auto" || ov === "scroll") && n.scrollHeight > n.clientHeight) {
            const atTop = n.scrollTop <= 0;
            const atBottom = n.scrollTop + n.clientHeight >= n.scrollHeight - 1;
            if (!((dy < 0 && atTop) || (dy > 0 && atBottom))) return;
          }
          n = n.parentElement;
        }
      }
      e.preventDefault();
    };

    document.body.appendChild(backdrop);
    activeModal = { destroy, requestClose };

    // Open animation: grow out of the origin rect into the final layout spot.
    if (!reduce && origin) {
      const r = win.getBoundingClientRect();
      const s = origin.width / r.width;
      const dx = origin.left + origin.width / 2 - (r.left + r.width / 2);
      const dy = origin.top + origin.height / 2 - (r.top + r.height / 2);
      win.style.transition = "none";
      win.style.transformOrigin = "center center";
      win.style.transform = `translate(${dx}px, ${dy}px) scale(${s})`;
      win.style.opacity = "0";
      // Commit the start state with a forced layout, then release it so the
      // CSS transition on .win carries it into place (FLIP; no rAF needed).
      void win.offsetWidth;
      win.style.transition = "";
      win.style.transform = "";
      win.style.opacity = "";
    }

    if (video && !reduce) {
      video.play().catch(() => {
        video.muted = true;
        video.play().catch(() => {});
      });
    }

    document.addEventListener("keydown", onKey);
    document.addEventListener("wheel", onScrollBlock, { passive: false });
    document.addEventListener("touchmove", onScrollBlock, { passive: false });
    window.addEventListener("keydown", onKeyGlobal, true);
    window.addEventListener("pointerdown", onPointerGlobal, true);
    requestAnimationFrame(() => (focusEl || dialog).focus());

    return activeModal;
  }

  /* ------------------------------------------------------------------ */
  /* Mobile "send it to me" download flow (phones can't install a .dmg)  */
  /* ------------------------------------------------------------------ */
  function initMobileDownload() {
    let state = "idle";
    let open = null;
    const openFrom = (trigger) => {
      state = "idle";
      let delivered = false;
      let email = "";
      const body = el("div", "dl-modal-body");
      const render = () => {
        if (state === "sent") {
          body.innerHTML = `<div class="dl-modal-head" role="status">${
            delivered
              ? "<p>check your inbox.</p><p>we just sent you the link.</p>"
              : "<p>you’re on the list.</p><p>the link is on its way.</p>"
          }</div>`;
          return;
        }
        body.innerHTML = `<form class="dl-modal-form" novalidate>
  <div class="dl-modal-head"><p>heyclicky is a macos app.</p><p>we’ll send it to you.</p></div>
  <input class="dl-modal-input" type="email" name="email" placeholder="your email" aria-label="Your email address" autocomplete="email" autocapitalize="off" autocorrect="off" spellcheck="false" required>
  <button type="submit" class="btn dl-modal-send"${state === "sending" ? " disabled" : ""}><span class="gloss no-drag"></span>${state === "sending" ? "sending…" : "send me"}</button>
  ${state === "error" ? '<p class="dl-modal-error" role="alert">that didn’t work — try again?</p>' : ""}
</form>`;
        const input = body.querySelector("input");
        input.value = email;
        input.addEventListener("input", () => {
          email = input.value;
          if (state === "error") {
            state = "idle";
            render();
            body.querySelector("input")?.focus();
          }
        });
        body.querySelector("form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const v = email.trim();
          if (!v || state === "sending") return;
          state = "sending";
          render();
          try {
            const r = await fetch("/api/subscribe", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ email: v }),
            });
            if (!r.ok) throw Error(String(r.status));
            const j = await r.json().catch(() => null);
            delivered = j?.delivered === true;
            state = "sent";
            render();
            const p = ctaPlacement(trigger);
            track("landing:mobile_download_email_submit", { delivered, ...p });
            metaTrack("Lead", { content_name: "mobile_email", content_category: "email_capture", ...p });
            gtagConversion("signup", { content_name: "mobile_email", ...p });
          } catch (err) {
            state = "error";
            render();
            body.querySelector("input")?.focus();
            track("landing:mobile_download_email_error", {
              reason: err instanceof Error ? err.message.slice(0, 80) : "unknown",
            });
          }
        });
      };
      render();
      const mq = window.matchMedia(MOBILE_QUERY);
      const onMq = () => {
        if (!mq.matches) open?.requestClose();
      };
      mq.addEventListener("change", onMq);
      open = openWindowModal({
        body,
        dialogClass: "dl-modal",
        title: "get heyclicky",
        label: "Get heyclicky for macOS",
        origin: trigger.getBoundingClientRect(),
        trigger,
        focusEl: body.querySelector("input"),
        onClose: () => {
          mq.removeEventListener("change", onMq);
          track("landing:mobile_download_modal_close", { submitted: state === "sent" });
          open = null;
        },
      });
    };
    document.addEventListener(
      "click",
      (e) => {
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
          return;
        const a = e.target?.closest?.("a");
        if (
          !(a instanceof HTMLAnchorElement) ||
          a.getAttribute("href") !== MAC_DOWNLOAD_URL ||
          !isMobileDownloadFlow()
        )
          return;
        e.preventDefault();
        openFrom(a);
        const p = ctaPlacement(a);
        track("landing:mobile_download_modal_open", p);
        metaTrackCustom("DownloadIntent", { content_name: "mobile_email", ...p });
      },
      { capture: true },
    );
  }

  function openEgg(key, trigger) {
    track("landing:easteregg_open", { egg: key });
    openWindowModal({
      media: MODAL_MEDIA[key],
      origin: trigger.getBoundingClientRect(),
      trigger,
    });
  }

  /* ------------------------------------------------------------------ */
  /* Hero video zoom (green traffic light) modal                         */
  /* ------------------------------------------------------------------ */
  const HERO_ZOOM = {
    "heyclicky-draw.mov": {
      src: "/assets/heyclicky-draw.mp4",
      poster: "/assets/hero-heyclicky-draw-poster.webp",
      ratio: "172 / 97",
    },
    "usecase.mov": {
      src: "/assets/usecase.mp4",
      poster: "/assets/hero-usecase-poster.webp",
      ratio: "240 / 114.4",
    },
    "it-draws-too-omg.mov": {
      src: "/assets/it-draws-too-omg.mp4",
      poster: "/assets/hero-it-draws-too-omg-poster.webp",
      ratio: "113 / 201",
    },
    "daddyshome.mov": {
      src: "/assets/daddyshome.mp4",
      poster: "/assets/hero-daddyshome-poster.webp",
      ratio: "137 / 244",
    },
    "nohandstricklol.mov": {
      src: "/assets/nohandstricklol.mp4",
      poster: "/assets/hero-nohandstricklol-poster.webp",
      ratio: "212 / 119",
    },
  };

  function initHeroZoom() {
    const clearHidden = () =>
      document
        .querySelectorAll(".zoom-source-hidden")
        .forEach((n) => n.classList.remove("zoom-source-hidden"));
    document.querySelectorAll(".hero .win-zoom-btn").forEach((btn) => {
      btn.addEventListener("pointerdown", (e) => e.stopPropagation());
      btn.addEventListener("click", (e) => {
        const win = btn.closest(".win") ?? btn;
        const wrap = btn.closest(".win-wrap") ?? win;
        const title = wrap.querySelector(".win-caption")?.textContent.trim();
        const def = HERO_ZOOM[title];
        if (!def) return;
        track("landing:hero_video_zoom", { video: title });
        clearHidden();
        wrap.classList.add("zoom-source-hidden");
        const srcVideo = win.querySelector("video");
        const startAt = srcVideo?.currentTime ?? 0;
        srcVideo?.pause();
        openWindowModal({
          media: { ...def, title, label: title, kind: "video" },
          origin: win.getBoundingClientRect(),
          trigger: btn,
          shrink: true,
          initialTime: startAt,
          prepareClose: (modalWin, { video, screen }) => {
            const a = win.getBoundingClientRect();
            const b = modalWin.getBoundingClientRect();
            const dx = a.left + a.width / 2 - (b.left + b.width / 2);
            const dy = a.top + a.height / 2 - (b.top + b.height / 2);
            modalWin.style.transformOrigin = "center center";
            modalWin.style.transform = `translate(${dx}px, ${dy}px)`;
            const srcScreen = win.querySelector(".screen");
            if (srcScreen) {
              screen.style.transition = "none";
              screen.style.width = screen.getBoundingClientRect().width + "px";
              void screen.offsetWidth;
              screen.style.transition = "width 0.36s cubic-bezier(0.2, 0.7, 0.25, 1)";
              screen.style.width = srcScreen.getBoundingClientRect().width + "px";
            }
            if (srcVideo && video) srcVideo.currentTime = video.currentTime;
          },
          onClose: clearHidden,
        });
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Menubar: nav scroll, now-playing (YouTube), mobile control center   */
  /* ------------------------------------------------------------------ */
  // Which page are we on? (mirrors the original's siteNav(page))
  function currentPage() {
    const stage = document.querySelector(".stage");
    const c = stage ? stage.className : "";
    if (c.includes("trust-stage")) return "trust";
    if (c.includes("changelog-stage")) return "changelog";
    if (c.includes("careers-stage")) return "careers";
    if (c.includes("privacy-stage")) return "privacy";
    if (c.includes("about-stage")) return "about";
    return "home";
  }
  function siteNav(page) {
    const home = page === "home";
    return [
      { label: "heyclicky", active: home, ...(home ? { target: "top" } : { href: "/" }) },
      { label: "features", ...(home ? { target: ".feat" } : { href: "/#feat" }) },
      { label: "pricing", ...(home ? { target: ".pr" } : { href: "/#pr" }) },
      { label: "trust", active: page === "trust", ...(page === "trust" ? { target: "top" } : { href: "/trust" }) },
      { label: "changelog", active: page === "changelog", ...(page === "changelog" ? { target: "top" } : { href: "/changelog" }) },
      { label: "careers", active: page === "careers", ...(page === "careers" ? { target: "top" } : { href: "/careers" }) },
    ];
  }
  const NAV = siteNav(currentPage());

  function initMenubar() {
    const header = document.querySelector(".menubar");
    if (!header) return;

    // Desktop nav spans scroll; anchors navigate.
    header.querySelectorAll(".menu-items > span").forEach((span) => {
      const item = NAV.find((n) => n.label === span.textContent.trim());
      span.addEventListener("click", () => smoothScrollTo(item?.target ?? "top"));
    });

    /* ---- now playing (YouTube iframe player) ---- */
    const npItem = header.querySelector(".np-btn")?.closest(".status-item");
    const npBtn = header.querySelector(".np-btn");
    const npPlayer = header.querySelector(".np-player");
    const npPlayImg = header.querySelector(".np-play");
    let ytLoading = null;
    let player = null;
    let pendingPlay = false;
    let playing = false;
    let mobileNp = null;

    const setPlaying = (d) => {
      playing = d;
      npItem?.classList.toggle("playing", d);
      if (npBtn) {
        npBtn.setAttribute("aria-pressed", String(d));
        npBtn.setAttribute("aria-label", d ? "Pause now playing" : "Play now playing");
      }
      if (npPlayImg) npPlayImg.src = `/assets/${d ? "nav-pause.svg" : "nav-play.svg"}`;
      if (mobileNp) {
        mobileNp.classList.toggle("playing", d);
        mobileNp.setAttribute("aria-pressed", String(d));
        mobileNp.setAttribute("aria-label", d ? "Pause now playing" : "Play now playing");
      }
    };
    const loadYT = () => {
      if (window.YT?.Player) return Promise.resolve(window.YT);
      return (
        ytLoading ||
        (ytLoading = new Promise((resolve) => {
          const prev = window.onYouTubeIframeAPIReady;
          window.onYouTubeIframeAPIReady = () => {
            prev?.();
            resolve(window.YT);
          };
          const s = document.createElement("script");
          s.src = "https://www.youtube.com/iframe_api";
          document.head.appendChild(s);
        }))
      );
    };
    const createPlayer = async (autoplay) => {
      const YT = await loadYT();
      if (player) return;
      const host = document.createElement("div");
      npPlayer?.appendChild(host);
      if (autoplay) setPlaying(true);
      player = new YT.Player(host, {
        videoId: "MxekyGtqcNE",
        playerVars: { autoplay: +!!autoplay, playsinline: 1, controls: 0, disablekb: 1 },
        events: {
          onReady: (e) => {
            if (autoplay || pendingPlay) e.target.playVideo();
            pendingPlay = false;
          },
          onStateChange: (e) => {
            if (e.data === YT.PlayerState.PLAYING) setPlaying(true);
            else if (
              e.data === YT.PlayerState.PAUSED ||
              e.data === YT.PlayerState.ENDED
            )
              setPlaying(false);
          },
        },
      });
    };
    const toggleNP = async () => {
      if (!player) {
        await createPlayer(true);
        return;
      }
      const YT = window.YT;
      if (!YT || typeof player.getPlayerState !== "function") {
        pendingPlay = true;
        setPlaying(true);
        return;
      }
      if (player.getPlayerState() === YT.PlayerState.PLAYING) player.pauseVideo();
      else player.playVideo();
    };
    npBtn?.addEventListener("click", toggleNP);
    npBtn?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        toggleNP();
      }
    });
    npPlayImg?.addEventListener("click", toggleNP);

    // Duck the song while any other media plays with sound.
    {
      let raf = 0;
      let vol = 100;
      const duck = () => {
        if (!player?.setVolume) return;
        const target = Array.from(document.querySelectorAll("video, audio")).some(
          (m) => !m.muted && !m.paused && m.volume > 0,
        )
          ? 15
          : 100;
        cancelAnimationFrame(raf);
        const from = vol;
        if (from === target) return;
        const t0 = performance.now();
        const step = (t) => {
          const p = clamp((t - t0) / 400, 0, 1);
          vol = Math.round(from + p * (2 - p) * (target - from));
          player.setVolume(vol);
          if (p < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      };
      document.addEventListener("volumechange", duck, true);
      document.addEventListener("play", duck, true);
      document.addEventListener("pause", duck, true);
    }

    /* ---- mobile control center ---- */
    const toggleBtn = header.querySelector(".menu-toggle");
    const timeStr = () =>
      new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", hour12: true });
    const navCards = NAV.map((n) => {
      const lbl = n.label === "heyclicky" ? "home" : n.label;
      return n.href
        ? `<a class="mcc-glass mcc-card" href="${n.href}"><span class="gl"></span><span class="mcc-card-lbl">${lbl}</span></a>`
        : `<span class="mcc-glass mcc-card" data-target="${n.target}"><span class="gl"></span><span class="mcc-card-lbl">${lbl}</span></span>`;
    }).join("");
    const mobileNav = el(
      "div",
      "mobile-nav",
      `<div id="mobile-menu" class="mcc" aria-label="Site">
  <div class="mcc-status" aria-hidden="true"><span class="mcc-time">${timeStr()}</span><img class="mcc-bat no-drag" src="/assets/mcc-battery.png" alt=""></div>
  <div class="mcc-grid">
    <div class="mcc-row1">
      <div class="mcc-utils">
        <div class="mcc-glass mcc-pill"><span class="gl"></span><span class="mcc-pill-in dim"><span class="ic dark"><img class="no-drag" src="/assets/nav-wifi.svg" alt=""></span><span class="lbl">buildspace</span></span></div>
        <div class="mcc-glass mcc-pill"><span class="gl"></span><span class="mcc-pill-in dim"><span class="ic"><img class="no-drag" src="/assets/status-headphones.svg" alt=""></span><span class="lbl">farza’s airpods</span></span></div>
        <a class="mcc-glass mcc-pill mcc-cta" href="${MAC_DOWNLOAD_URL}" download data-placement="mobile_nav"><span class="gl"></span><span class="mcc-pill-in"><span class="ic"><img class="no-drag" src="/assets/nav-apple.svg" alt=""></span><span class="lbl">get heyclicky</span></span></a>
      </div>
      <button type="button" class="mcc-glass mcc-np" aria-pressed="false" aria-label="Play now playing"><span class="gl"></span><span class="mcc-np-in"><span class="mcc-np-top"><img class="mcc-np-art no-drag" src="/assets/status-nowplaying.avif" alt=""><img class="mcc-np-vol no-drag" src="/assets/status-vol.svg" alt=""></span><span class="mcc-np-bot"><span class="mcc-np-meta"><span class="mcc-np-title">iPod Touch</span><span class="mcc-np-sub">Ninajirachi</span></span><span class="mcc-np-bars"><i style="height:8.4px"></i><i style="height:14px"></i><i style="height:10.27px"></i><i style="height:14px"></i><i style="height:4.67px"></i></span></span></span></button>
    </div>
    <nav class="mcc-nav" aria-label="Site">${navCards}</nav>
  </div>
</div>`,
    );
    document.body.appendChild(mobileNav);
    mobileNp = mobileNav.querySelector(".mcc-np");
    mobileNp.addEventListener("click", toggleNP);
    const mccTime = mobileNav.querySelector(".mcc-time");
    setInterval(() => (mccTime.textContent = timeStr()), 30000);

    let menuOpen = false;
    const setMenu = (open) => {
      menuOpen = open;
      mobileNav.classList.toggle("open", open);
      toggleBtn?.setAttribute("aria-expanded", String(open));
      document.documentElement.classList.toggle("nav-menu-open", open);
      if (open && !player) createPlayer(false);
    };
    toggleBtn?.addEventListener("click", () => setMenu(!menuOpen));
    document.addEventListener("keydown", (e) => {
      if (menuOpen && e.key === "Escape") setMenu(false);
    });
    window
      .matchMedia("(min-width: 1024px)")
      .addEventListener("change", (e) => e.matches && setMenu(false));
    mobileNav.querySelectorAll(".mcc-card[data-target]").forEach((c) =>
      c.addEventListener("click", () => {
        smoothScrollTo(c.dataset.target);
        setMenu(false);
      }),
    );
    mobileNav.querySelectorAll("a.mcc-card, a.mcc-cta").forEach((a) =>
      a.addEventListener("click", () => setMenu(false)),
    );
    header.querySelector(".logo-link")?.addEventListener("click", () => setMenu(false));
  }

  /* ------------------------------------------------------------------ */
  /* Hero + features: the original `initClickyLanding`                   */
  /* ------------------------------------------------------------------ */
  function initClickyLanding() {
    let bigResumeTimer;
    const ac = new AbortController();
    const signal = ac.signal;
    let dead = false;
    const rafIds = new Set();
    const observers = [];
    const resizeObservers = [];
    const intervals = [];
    const raf = (fn) => {
      const id = requestAnimationFrame((t) => {
        rafIds.delete(id);
        fn(t);
      });
      rafIds.add(id);
      return id;
    };
    const stageScale = () => {
      const s = document.querySelector(".stage");
      return s && s.offsetWidth ? s.getBoundingClientRect().width / s.offsetWidth : 1;
    };
    const rotateTarget = document.getElementById("rotate-target");
    const rotateWords = [
      "does it",
      "writes it",
      "actions it",
      "draws a",
      "designs that",
      "builds it",
    ];
    const reduce = reduceMotion();

    if (prefersLightMedia())
      document
        .querySelectorAll(".hero video.abs, video.faq-gif, .fb-banner-thumb video")
        .forEach((v) => {
          try {
            v.autoplay = false;
            v.pause();
          } catch {}
        });

    /* ---- menubar clock + battery ---- */
    {
      const timeEl = document.querySelector(".menubar .time");
      const fill = document.querySelector(".menubar .bat-fill");
      const bolt = document.querySelector(".menubar .bat-bolt");
      let realBattery = false;
      const setBattery = (pct, charging) => {
        if (fill) {
          fill.setAttribute("width", Math.max(1.5, (pct / 100) * 15.5).toFixed(2));
          fill.setAttribute("fill", pct <= 20 && !charging ? "#FF3B30" : "#B5B5B4");
        }
        if (bolt) bolt.style.display = charging ? "" : "none";
      };
      const tick = () => {
        if (dead) return;
        const now = new Date();
        if (timeEl) {
          let h = now.getHours();
          const ap = h >= 12 ? "PM" : "AM";
          h = h % 12 || 12;
          timeEl.textContent = `${h}:${String(now.getMinutes()).padStart(2, "0")} ${ap}`;
        }
        if (realBattery) return;
        const t = now.getHours() + now.getMinutes() / 60;
        const day = t >= 7 && t < 19;
        setBattery(
          Math.max(
            15,
            Math.min(
              100,
              Math.round(
                day ? 100 - ((t - 7) / 12) * 85 : 15 + ((t >= 19 ? t - 19 : t + 5) / 12) * 85,
              ),
            ),
          ),
          !day,
        );
      };
      tick();
      intervals.push(setInterval(tick, 15000));
      const getBattery = navigator.getBattery;
      if (typeof getBattery === "function")
        getBattery
          .call(navigator)
          .then((b) => {
            if (dead) return;
            realBattery = true;
            const upd = () => {
              if (!dead) setBattery(Math.round(100 * b.level), b.charging);
            };
            upd();
            b.addEventListener("chargingchange", upd);
            b.addEventListener("levelchange", upd);
          })
          .catch(() => {});
    }

    /* ---- section dimming ---- */
    if (!reduce && typeof IntersectionObserver !== "undefined") {
      const secs = Array.from(
        document.querySelectorAll(".man-section, .fb, .pr, .faq, .footer, [data-reveal-group]"),
      );
      if (secs.length) {
        const io = new IntersectionObserver(
          (entries) =>
            entries.forEach((en) => {
              if (en.isIntersecting) {
                en.target.classList.remove("sec-dim");
                io.unobserve(en.target);
              }
            }),
          { rootMargin: "-40% 0px -40% 0px" },
        );
        secs.forEach((s) => {
          s.classList.add("sec-dim");
          io.observe(s);
        });
        observers.push(io);
      }
    }

    /* ---- rotating word (used on other pages) ---- */
    if (rotateTarget && !reduce) {
      let wi = 0,
        ci = 0,
        phase = "typing";
      rotateTarget.textContent = "";
      const step = () => {
        const w = rotateWords[wi];
        if (phase === "typing") {
          ci++;
          rotateTarget.textContent = w.slice(0, ci);
          if (ci >= w.length) {
            phase = "holding";
            setTimeout(step, 1500);
          } else setTimeout(step, 60 + 55 * Math.random());
        } else if (phase === "holding") {
          phase = "deleting";
          setTimeout(step, 0);
        } else {
          ci--;
          rotateTarget.textContent = w.slice(0, Math.max(0, ci));
          if (ci <= 0) {
            phase = "typing";
            wi = (wi + 1) % rotateWords.length;
            setTimeout(step, 240);
          } else setTimeout(step, 32 + 26 * Math.random());
        }
      };
      setTimeout(step, 650);
    } else if (rotateTarget) rotateTarget.textContent = rotateWords[0];

    /* ---- players ---- */
    const body = document.body;
    const GROW_DIR = {
      "it-draws-too-omg": "top-left",
      "heyclicky-draw": "top-center",
      usecase: "top-right",
      nohandstricklol: "bottom-left",
      daddyshome: "bottom-right",
    };
    const PLAY_ICON = "/assets/player-play.svg";
    const makePlayer = () => {
      const p = el(
        "div",
        "player",
        `<img class="pplay no-drag" src="${PLAY_ICON}" alt="" aria-hidden="true"><div class="pbar"><div class="pfill"></div></div>`,
      );
      return p;
    };
    const vol = (container, video, defaultMuted = true, extraClass = "", clickToMute = false) =>
      addVolButton(container, video, {
        signal,
        volOn: "/assets/vid-vol-on.svg",
        volOff: "/assets/vid-vol-off.svg",
        defaultMuted,
        extraClass,
        clickToMute,
      });

    function wirePlayer(video, player) {
      const pplay = player.querySelector(".pplay");
      const pbar = player.querySelector(".pbar");
      const pfill = player.querySelector(".pfill");
      const setFill = (p) => {
        pfill.style.width = 100 * p + "%";
      };
      const nudge = () => {
        try {
          if (video.paused && !video.currentTime) video.currentTime = 0.05;
        } catch {}
      };
      if (video.readyState >= 1) nudge();
      else video.addEventListener("loadedmetadata", nudge, { once: true, signal });
      video.addEventListener(
        "timeupdate",
        () => {
          if (video.duration) setFill(video.currentTime / video.duration);
        },
        { signal },
      );
      if (pplay) {
        const syncIcon = () => {
          pplay.src = video.paused ? PLAY_ICON : "/assets/player-pause.svg";
        };
        syncIcon();
        pplay.addEventListener(
          "click",
          (e) => {
            e.stopPropagation();
            video.paused ? playWithGlobalSound(video) : video.pause();
          },
          { signal },
        );
        video.addEventListener("play", syncIcon, { signal });
        video.addEventListener("pause", syncIcon, { signal });
      }
      const seekTo = (clientX) => {
        const r = pbar.getBoundingClientRect();
        const p = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
        if (video.duration) video.currentTime = p * video.duration;
        setFill(p);
      };
      let scrubbing = false;
      pbar.addEventListener(
        "pointerdown",
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          scrubbing = true;
          try {
            pbar.setPointerCapture(e.pointerId);
          } catch {}
          seekTo(e.clientX);
        },
        { signal },
      );
      pbar.addEventListener(
        "pointermove",
        (e) => {
          if (scrubbing) seekTo(e.clientX);
        },
        { signal },
      );
      const end = () => {
        scrubbing = false;
      };
      pbar.addEventListener("pointerup", end, { signal });
      pbar.addEventListener("pointercancel", end, { signal });
    }

    function idleControls(root, video, surface = root) {
      let timer;
      const hide = () => {
        if (!video.paused) root.classList.add("ctrl-idle");
      };
      const wake = () => {
        root.classList.remove("ctrl-idle");
        clearTimeout(timer);
        if (!video.paused) timer = setTimeout(hide, 3000);
      };
      surface.addEventListener("pointermove", wake, { signal });
      surface.addEventListener("pointerdown", wake, { signal });
      video.addEventListener("play", wake, { signal });
      video.addEventListener(
        "pause",
        () => {
          clearTimeout(timer);
          root.classList.remove("ctrl-idle");
        },
        { signal },
      );
    }

    let bigWasPlaying = false;
    document.querySelectorAll(".vidwin").forEach((wrap) => {
      const screen = wrap.querySelector(".screen");
      if (!screen) return;
      const video = screen.querySelector("video");
      screen.querySelector(".player")?.remove();
      const player = makePlayer();
      screen.appendChild(player);
      let volCtl = null;
      if (video) {
        wirePlayer(video, player);
        volCtl = vol(screen, video);
        idleControls(wrap, video, screen);
      }
      const baseW = parseFloat(screen.style.width) || screen.getBoundingClientRect().width;
      const baseH = parseFloat(screen.style.height) || screen.getBoundingClientRect().height;
      const growW = 0.5 * baseW;
      const growH = 0.5 * baseH;
      const dir = (() => {
        const cap = wrap.querySelector(".win-caption")?.textContent || "";
        for (const k in GROW_DIR) if (cap.includes(k)) return GROW_DIR[k];
        return "top-left";
      })();
      let shiftX = 0,
        shiftY = 0;
      if (dir === "top-center") shiftX = -growW / 2;
      else if (dir === "top-right") shiftX = -growW;
      else if (dir === "bottom-left") shiftY = -growH;
      else if (dir === "bottom-right") {
        shiftX = -growW;
        shiftY = -growH;
      }
      const win = wrap.querySelector(".win") || wrap;
      let hovered = false;
      let t = 0;
      let animId = 0;
      function animate() {
        if (dead) return;
        const target = +!!hovered;
        t += (target - t) * 0.22;
        if (Math.abs(target - t) < 0.0015) t = target;
        screen.style.width = baseW + growW * t + "px";
        screen.style.height = baseH + growH * t + "px";
        wrap.style.transform = t ? `translate(${shiftX * t}px, ${shiftY * t}px)` : "";
        animId = t !== target ? raf(animate) : 0;
      }
      function setHover(on) {
        if (on === hovered) return;
        hovered = on;
        body.classList.toggle("video-focus", on);
        wrap.classList.toggle("video-active", on);
        if (on) {
          clearTimeout(bigResumeTimer);
          const big = document.querySelector("#big-video video");
          if (big && !big.paused) {
            big.pause();
            bigWasPlaying = true;
          }
        } else {
          clearTimeout(bigResumeTimer);
          bigResumeTimer = setTimeout(() => {
            if (dead || !bigWasPlaying || document.querySelector(".vidwin.video-active")) return;
            bigWasPlaying = false;
            document.querySelector("#big-video video")?.play().catch(() => {});
          }, 80);
        }
        if (video) {
          if (on) {
            const wantSound = !volCtl || !volCtl.isMuted();
            const ua = navigator.userActivation;
            video.muted = !(wantSound && ua?.hasBeenActive);
            video.volume = 1;
            video.play().catch(() => {
              video.muted = true;
              video.play().catch(() => {});
            });
          } else video.pause();
        }
        if (!animId) animId = raf(animate);
      }
      win.addEventListener("mouseenter", () => setHover(true), { signal });
      win.addEventListener("mouseleave", () => setHover(false), { signal });
      if (video) {
        screen.addEventListener(
          "click",
          (e) => {
            const t = e.target;
            if (t.closest(".pbar") || t.closest(".vidvol") || t.closest(".pplay")) return;
            e.stopPropagation();
            video.paused ? playWithGlobalSound(video) : video.pause();
          },
          { signal },
        );
        const press = (on) => win.classList.toggle("pressing", on);
        win.addEventListener(
          "pointerdown",
          (e) => {
            const t = e.target;
            if (!t.closest(".pbar") && !t.closest(".vidvol")) press(true);
          },
          { signal },
        );
        for (const ev of ["pointerup", "pointerleave", "pointercancel"])
          win.addEventListener(ev, () => press(false), { signal });
      }
    });

    /* ---- hello.mov big video ---- */
    (function initBigVideo() {
      const wrap = document.getElementById("big-video");
      const box = wrap && wrap.querySelector(".hellomov");
      const video = box && box.querySelector("video");
      if (!wrap || !box || !video) return;
      box.querySelectorAll(".hello-poster, .play-cta, .player").forEach((n) => n.remove());
      const posterSrc = video.getAttribute("poster");
      if (posterSrc) {
        const poster = el("img", "hello-poster no-drag");
        poster.src = posterSrc;
        poster.alt = "";
        poster.setAttribute("aria-hidden", "true");
        box.appendChild(poster);
        video.addEventListener("playing", () => poster.classList.add("gone"), {
          once: true,
          signal,
        });
      }
      const tri = '<img class="tri no-drag" src="/assets/play-tri.svg" alt="" aria-hidden="true">';
      box.insertAdjacentHTML(
        "beforeend",
        `<button class="play-cta liquid-glass no-drag" aria-label="play video"><i class="gloss no-drag"></i>${tri}<span>play video</span></button><button class="play-cta play-round liquid-glass no-drag" aria-label="play"><i class="gloss no-drag"></i>${tri}</button>`,
      );
      const player = makePlayer();
      player.querySelector(".pvol")?.remove();
      box.appendChild(player);
      wirePlayer(video, player);
      vol(box, video, false);
      idleControls(box, video);
      const toggle = () => {
        video.paused ? playWithGlobalSound(video) : video.pause();
      };
      box.querySelectorAll(".play-cta").forEach((b) =>
        b.addEventListener(
          "click",
          (e) => {
            e.stopPropagation();
            toggle();
          },
          { signal },
        ),
      );
      box.addEventListener(
        "click",
        (e) => {
          const t = e.target;
          if (!t.closest(".pbar") && !t.closest(".play-cta")) toggle();
        },
        { signal },
      );
      const press = (on) => box.classList.toggle("pressing", on);
      box.addEventListener(
        "pointerdown",
        (e) => {
          const t = e.target;
          if (!t.closest(".pbar") && !t.closest(".vidvol")) press(true);
        },
        { signal },
      );
      for (const ev of ["pointerup", "pointerleave", "pointercancel"])
        box.addEventListener(ev, () => press(false), { signal });
      let played = false;
      const syncState = () => {
        if (!video.paused && !played)
          metaTrack("ViewContent", { content_name: "hello_video", content_type: "video" });
        if (!video.paused) played = true;
        wrap.classList.toggle("playing", !video.paused);
        wrap.classList.toggle("paused", video.paused);
        wrap.classList.toggle("played", played);
      };
      video.addEventListener("play", syncState, { signal });
      video.addEventListener("pause", syncState, { signal });
      syncState();

      // liquid glass CTA
      const mainCta = box.querySelector(".play-cta:not(.play-round)");
      const setGlass = injectGlassFilter();
      const visibleCta = () => {
        for (const c of box.querySelectorAll(".play-cta"))
          if (c.getBoundingClientRect().width) return c;
        return null;
      };
      const sizeGlass = () => {
        const r = (visibleCta() ?? mainCta).getBoundingClientRect();
        if (r.width && r.height) setGlass(r.width, r.height);
      };
      sizeGlass();
      if (typeof ResizeObserver !== "undefined") {
        const ro = new ResizeObserver(() => sizeGlass());
        ro.observe(mainCta);
        box.querySelectorAll(".play-cta").forEach((c) => ro.observe(c));
        resizeObservers.push(ro);
      }

      // cursor-following glass button while paused
      (function cursorGlass() {
        let tx = 0,
          ty = 0,
          x = 0,
          y = 0,
          vx = 0,
          vy = 0,
          following = false,
          id = 0;
        function step() {
          if (dead) {
            id = 0;
            return;
          }
          const cta = visibleCta();
          if (!cta) {
            id = 0;
            return;
          }
          vx = (vx + (tx - x) * 0.12) * 0.62;
          vy = (vy + (ty - y) * 0.12) * 0.62;
          x += vx;
          y += vy;
          cta.style.setProperty("--gx", x + "px");
          cta.style.setProperty("--gy", y + "px");
          const settled =
            Math.abs(tx - x) < 0.1 &&
            Math.abs(ty - y) < 0.1 &&
            Math.abs(vx) < 0.05 &&
            Math.abs(vy) < 0.05;
          if (following || !settled) id = raf(step);
          else {
            id = 0;
            x = tx;
            y = ty;
            cta.style.setProperty("--gx", x + "px");
            cta.style.setProperty("--gy", y + "px");
            if (!following) cta.classList.remove("follow");
          }
        }
        if (reduce) return;
        box.addEventListener(
          "pointerenter",
          () => {
            if (!wrap.classList.contains("paused")) return;
            const cta = visibleCta();
            if (!cta) return;
            following = true;
            box.classList.add("cursor-glass");
            tx = x = box.offsetWidth / 2;
            ty = y = box.offsetHeight / 2;
            vx = vy = 0;
            cta.style.setProperty("--gx", x + "px");
            cta.style.setProperty("--gy", y + "px");
            cta.classList.add("follow");
            if (!id) id = raf(step);
          },
          { signal },
        );
        box.addEventListener(
          "pointermove",
          (e) => {
            if (!following) return;
            const r = box.getBoundingClientRect();
            const s = stageScale();
            tx = (e.clientX - r.left) / s;
            ty = (e.clientY - r.top) / s;
            if (!id) id = raf(step);
          },
          { signal },
        );
        box.addEventListener(
          "pointerleave",
          () => {
            following = false;
            box.classList.remove("cursor-glass");
            tx = box.offsetWidth / 2;
            ty = box.offsetHeight / 2;
            if (!id) id = raf(step);
          },
          { signal },
        );
      })();
    })();

    /* ---- draggable hero clutter ---- */
    const hero = document.querySelector(".hero");
    let zTop = 10;
    function makeDraggable(target, handle) {
      handle.style.touchAction = "none";
      handle.style.pointerEvents = "auto";
      handle.addEventListener(
        "pointerdown",
        (e) => {
          if (e.button !== undefined && e.button !== 0) return;
          e.preventDefault();
          const s = stageScale();
          const cs = getComputedStyle(target);
          let left = parseFloat(cs.left);
          let top = parseFloat(cs.top);
          if (!isFinite(left) || !isFinite(top)) {
            const hr = hero.getBoundingClientRect();
            const tr = target.getBoundingClientRect();
            left = (tr.left - hr.left) / s;
            top = (tr.top - hr.top) / s;
          }
          const sx = e.clientX,
            sy = e.clientY;
          target.style.left = left + "px";
          target.style.top = top + "px";
          target.style.right = "auto";
          target.style.bottom = "auto";
          target.style.zIndex = String(++zTop);
          handle.classList.add("dragging");
          let moved = false;
          const onMove = (ev) => {
            const dx = (ev.clientX - sx) / s;
            const dy = (ev.clientY - sy) / s;
            if (!moved && Math.abs(dx) + Math.abs(dy) > 3) moved = true;
            target.style.left = left + dx + "px";
            target.style.top = top + dy + "px";
          };
          window.addEventListener("pointermove", onMove, { signal });
          window.addEventListener(
            "pointerup",
            function onUp() {
              window.removeEventListener("pointermove", onMove);
              window.removeEventListener("pointerup", onUp);
              handle.classList.remove("dragging");
              if (moved)
                window.addEventListener(
                  "click",
                  (ce) => {
                    ce.stopPropagation();
                    ce.preventDefault();
                  },
                  { capture: true, once: true, signal },
                );
            },
            { signal },
          );
        },
        { signal },
      );
      handle.addEventListener("dragstart", (e) => e.preventDefault(), { signal });
    }
    if (hero) {
      hero.querySelectorAll(".vidwin").forEach((w) => {
        const bar = w.querySelector(".bar");
        if (bar) makeDraggable(w, bar);
      });
      const skip = new Set([
        document.getElementById("hero-center"),
        document.getElementById("big-video"),
      ]);
      hero.querySelectorAll(":scope > .abs").forEach((n) => {
        if (
          skip.has(n) ||
          n.classList.contains("vidwin") ||
          n.classList.contains("folder-btn") ||
          (isMobileQuery() && (n.classList.contains("m-phone") || n.classList.contains("m-pika")))
        )
          return;
        n.classList.add("draggable");
        makeDraggable(n, n);
      });
    }

    /* ---- easter-egg songs while dragging the phone / pikachu ---- */
    function dragSong(selector, song, startAt) {
      const node = hero && hero.querySelector(selector);
      if (!node || isMobileQuery()) return;
      let audio = null;
      let fadeId = 0;
      const fadeTo = (target) => {
        if (!audio) return;
        cancelAnimationFrame(fadeId);
        const dur = target === 0 ? 600 : 1500;
        const from = audio.volume;
        const t0 = performance.now();
        const step = (t) => {
          if (!audio) return;
          const p = clamp((t - t0) / dur, 0, 1);
          audio.volume = clamp(from + p * (2 - p) * (target - from), 0, 1);
          if (p < 1) fadeId = requestAnimationFrame(step);
          else if (target === 0) audio.pause();
        };
        fadeId = requestAnimationFrame(step);
      };
      node.addEventListener(
        "pointerdown",
        (e) => {
          if (e.button !== undefined && e.button !== 0) return;
          if (!audio) {
            track("landing:easteregg_drag_song", { sticker: selector.replace(/^\./, ""), song });
            audio = new Audio(`/assets/${song}`);
            audio.loop = true;
            audio.volume = 0;
            const seek = () => {
              try {
                audio.currentTime = startAt;
              } catch {}
            };
            if (audio.readyState >= 1) seek();
            else audio.addEventListener("loadedmetadata", seek, { once: true });
            document.body.appendChild(audio);
          }
          audio.play().catch(() => {});
          fadeTo(0.5);
        },
        { signal },
      );
      for (const ev of ["pointerup", "pointercancel"])
        window.addEventListener(ev, () => audio && !audio.paused && fadeTo(0), { signal });
    }
    dragSong(".m-phone", "phone-song.m4a", 24);
    dragSong(".m-pika", "pika-song.m4a", 6);

    /* ---- feature rows ---- */
    (function initFeatures() {
      const root = document.getElementById("feat-rows");
      if (!root) return;
      root.replaceChildren();
      const waveHTML = () => {
        let s = "";
        for (let i = 0; i < 12; i++) s += `<i style="--bx:${1 - 18 * i}px"></i>`;
        return `<div class="feat-wave"><div class="wbars">${s}</div></div>`;
      };
      const transHTML = (color, h, d) =>
        `<div class="feat-trans reveal rv-late">${waveHTML()}<div class="feat-mid"><div class="feat-pill ${color}"><span>heyclicky</span><div class="gl no-drag"></div></div></div><div class="feat-copy"><p class="feat-h">${h}</p><p class="feat-d">${d}</p></div></div>`;
      const winHTML = (inner, title = "Figma") => `<div class="feat-win reveal">
        <div class="feat-desktop"><img class="bg no-drag" loading="lazy" decoding="async" src="/assets/f-window.avif" alt="">
          <div class="feat-fig">
            <div class="bar"><div class="dots"><img class="no-drag" src="/assets/win-close.png" alt=""><img class="no-drag" src="/assets/win-min.png" alt=""><img class="no-drag" src="/assets/win-zoom.png" alt=""></div><div class="t">${title}</div></div>
            <div class="canvas">${inner || ""}</div>
          </div>
        </div></div>`;
      const vidHTML = (name) =>
        `<video class="no-drag" src="/assets/${name}.mp4" poster="/assets/${name}-poster.webp" muted loop playsinline preload="none"></video>`;
      const row = (html) => {
        const r = el("div", "feat-row");
        r.innerHTML = html;
        return r;
      };
      const r1 = row(
        transHTML(
          "blue",
          "finally do the thing",
          "from fl studio to claude code, jump into any tool, ask questions and heyclicky draws on your screen and teaches you.",
        ) + winHTML(vidHTML("clicky-fl"), "FL Studio"),
      );
      const r2 = row(
        winHTML(vidHTML("clicky-spatial"), "Preview") +
          transHTML(
            "orange",
            "use your screen as context",
            "if you hit a wall, you can show heyclicky and it'll walk you through the next step.",
          ),
      );
      const r3 = row(
        transHTML(
          "teal",
          "spawn agents with your voice",
          "we let you spawn ai agents with just your voice no terminal needed. connect your gmail or notion and start doing stuff.",
        ) + winHTML(vidHTML("clicky-agent"), "Google Sheets"),
      );
      r1.dataset.req = "heyclicky, help me make music on FLStudio";
      r2.dataset.req = "heyclicky, what's this muscle called?";
      r3.dataset.req = "heyclicky, find 10 tiktok creators perfect for my business";
      r2.classList.add("align-right");
      const divider = () => {
        const d = el("div", "feat-divider");
        d.setAttribute("aria-hidden", "true");
        return d;
      };
      root.append(r1, divider(), r2, divider(), r3);
      const rows = [r1, r2, r3];

      /* voice bars */
      (function waves() {
        const minH = 8 / 28;
        const states = rows.map((r, i) => {
          const seed = 2.1 * i;
          return {
            row: r,
            seed,
            amp: 1,
            stale: 0,
            idleH: Array.from({ length: 12 }, (_, k) =>
              Math.max(
                minH,
                Math.min(
                  1,
                  minH +
                    0.92 *
                      Math.pow(
                        Math.abs(
                          0.46 * Math.sin(8.5 + 1.1 * k) +
                            0.33 * Math.sin(1.7 * 8.3 + 1.9 * k + seed) +
                            0.25 * Math.sin(20.57 - 0.7 * k),
                        ),
                        0.78,
                      ),
                ),
              ),
            ),
            bars: [...r.querySelectorAll(".feat-wave .wbars i")],
          };
        });
        if (reduceMotion()) {
          states.forEach((s) =>
            s.bars.forEach((b) => {
              b.style.height = "100%";
            }),
          );
          return;
        }
        const t0 = performance.now();
        let visible = false;
        let running = false;
        const frame = (now) => {
          if (dead || !visible) {
            running = false;
            return;
          }
          const t = (now - t0) / 1000;
          const env = 0.5 + 0.5 * Math.abs(0.7 * Math.sin(1.9 * t) + 0.3 * Math.sin(0.8 * t + 1.3));
          for (const s of states) {
            const quiet = s.row.classList.contains("silent") || s.row.classList.contains("muted");
            s.amp += (!quiet - s.amp) * 0.16;
            s.stale += (!!quiet - s.stale) * 0.08;
            const gain = 0.13 + 0.72 * s.amp;
            s.bars.forEach((b, k) => {
              const v =
                (minH +
                  gain *
                    env *
                    Math.abs(
                      0.46 * Math.sin(5 * t + 1.1 * k) +
                        0.33 * Math.sin(8.3 * t + 1.9 * k + s.seed) +
                        0.25 * Math.sin(12.1 * t - 0.7 * k),
                    )) *
                  (1 - s.stale) +
                s.idleH[k] * s.stale;
              b.style.height = (100 * Math.max(minH, Math.min(1, v))).toFixed(1) + "%";
            });
          }
          raf(frame);
        };
        const start = () => {
          if (!running && !dead) {
            running = true;
            raf(frame);
          }
        };
        if (typeof IntersectionObserver !== "undefined") {
          const seen = new Map();
          const io = new IntersectionObserver(
            (entries) => {
              entries.forEach((en) => seen.set(en.target, en.isIntersecting));
              visible = [...seen.values()].some(Boolean);
              if (visible) start();
            },
            { rootMargin: "200px 0px" },
          );
          rows.forEach((r) => io.observe(r));
          observers.push(io);
        } else {
          visible = true;
          start();
        }
      })();

      /* demo video controls */
      root.querySelectorAll(".feat-fig video").forEach((v) => {
        v.addEventListener(
          "loadeddata",
          () => {
            try {
              if (v.paused) v.currentTime = 0.05;
            } catch {}
          },
          { once: true, signal },
        );
        const canvas = v.closest(".canvas");
        if (canvas) {
          const p = makePlayer();
          p.querySelector(".pplay")?.remove();
          p.classList.add("player--flat");
          canvas.appendChild(p);
          wirePlayer(v, p);
          vol(canvas, v, true, "vidvol--feat", true);
          idleControls(canvas, v);
        }
      });
      if (typeof IntersectionObserver !== "undefined") {
        const io = new IntersectionObserver(
          (entries) => {
            entries.forEach((en) => {
              if (!en.isIntersecting) return;
              const v = en.target.querySelector(".feat-fig video");
              if (v && v.preload !== "auto") {
                v.preload = "auto";
                try {
                  v.load();
                } catch {}
              }
              io.unobserve(en.target);
            });
          },
          { rootMargin: "600px 0px" },
        );
        rows.forEach((r) => io.observe(r));
        observers.push(io);
      }

      /* chat convo + auto play */
      const reduceNow = reduceMotion();
      let activeRow = null;
      let fallbackTimer = null;
      const convo = new Map();
      const onEnded = () => {};
      const stopRow = (r) => {
        if (fallbackTimer) clearTimeout(fallbackTimer);
        const v = r.querySelector("video");
        if (v) {
          v.onended = null;
          try {
            v.pause();
            v.currentTime = 0;
          } catch {}
        }
        const c = convo.get(r);
        if (c) c.reset();
        else r.classList.remove("answering");
      };
      rows.forEach((r) => {
        const pill = r.querySelector(".feat-pill");
        const pillText = pill && pill.querySelector("span");
        const canvas = r.querySelector(".canvas");
        const video = r.querySelector("video");
        const request = r.dataset.req || "heyclicky, help me learn figma draw";
        if (!(pill && pillText && canvas && video) || reduceMotion()) return;
        const box = el("div", "feat-convo");
        pill.replaceWith(box);
        pill.classList.add("feat-bubble", "req");
        box.appendChild(pill);
        box.insertAdjacentHTML(
          "beforeend",
          '<div class="feat-reply"><div class="feat-pill orange feat-bubble rep"><span></span><div class="gl no-drag"></div></div></div>',
        );
        const reply = box.querySelector(".feat-reply");
        const replyText = reply.querySelector(".rep span");
        const updReq = bubbleShape(
          pill,
          false,
          "bgReq",
          '<stop offset="0" stop-color="#d6e6ff"/><stop offset=".42" stop-color="#9ec5ff"/><stop offset="1" stop-color="#d2f1f7"/>',
          '<stop offset="0" stop-color="#221898"/><stop offset="1" stop-color="#626262"/>',
          26,
        );
        const rep = reply.querySelector(".rep");
        const updRep = rep
          ? bubbleShape(
              rep,
              true,
              "bgRep",
              '<stop offset="0" stop-color="#ffe9d6"/><stop offset=".42" stop-color="#ffc999"/><stop offset="1" stop-color="#ffe9d6"/>',
              '<stop offset="0" stop-color="#9a5518"/><stop offset="1" stop-color="#626262"/>',
              19,
            )
          : () => {};
        const timers = new Set();
        const schedule = (fn, ms) => {
          const id = setTimeout(() => {
            timers.delete(id);
            fn();
          }, ms);
          timers.add(id);
          return id;
        };
        const reset = () => {
          timers.forEach((id) => clearTimeout(id));
          timers.clear();
          r.classList.remove("asking", "answering", "silent", "muted");
          reply.classList.remove("show", "logo");
          replyText.textContent = "";
          canvas.classList.remove("playing");
          pill.classList.remove("typing");
          pillText.textContent = "heyclicky";
          video.onended = null;
          try {
            video.pause();
            video.currentTime = 0.05;
          } catch {}
        };
        convo.set(r, {
          play: () => {
            reset();
            r.classList.add("asking");
            schedule(() => {
              r.classList.remove("asking");
              r.classList.add("answering");
              canvas.classList.add("playing");
              try {
                video.currentTime = 0;
              } catch {}
              video.onended = () => {
                if (activeRow === r) onEnded(r);
              };
              video.muted = getGlobalMuted() !== false;
              const p = video.play();
              if (p && p.catch)
                p.catch(() => {
                  video.muted = true;
                  video.play().catch(() => {
                    fallbackTimer = setTimeout(() => {
                      if (activeRow === r) onEnded(r);
                    }, 9000);
                  });
                });
              const afterTyped = () => {
                r.classList.add("silent");
                schedule(() => {
                  reply.classList.add("show");
                  r.classList.add("muted");
                  typeText(replyText, "on it!", updRep, {
                    schedule,
                    stepMs: () => 40 + 30 * Math.random(),
                    startDelay: 200,
                  });
                }, 500);
              };
              pill.classList.add("typing");
              r.classList.remove("silent", "muted");
              typeText(pillText, request, updReq, {
                schedule,
                onDone: () => {
                  pill.classList.remove("typing");
                  schedule(afterTyped, 300);
                },
              });
            }, 500);
          },
          reset,
        });
      });

      const ratios = new Map();
      let sticky = null;
      const rectOf = (r) => (r.querySelector("video") || r).getBoundingClientRect();
      const centered = (r) => {
        const b = rectOf(r);
        const c = b.top + b.height / 2;
        return c >= 0 && c <= window.innerHeight;
      };
      const distToCenter = (r) => {
        const b = rectOf(r);
        return Math.abs(b.top + b.height / 2 - window.innerHeight / 2);
      };
      const playRow = (r) => {
        if (fallbackTimer) clearTimeout(fallbackTimer);
        rows.forEach((o) => {
          if (o !== r) {
            const v = o.querySelector("video");
            if (v) {
              v.onended = null;
              try {
                v.pause();
              } catch {}
            }
          }
        });
        const c = convo.get(r);
        if (c) return c.play();
        const v = r.querySelector("video");
        if (!v) return;
        r.classList.remove("answering");
        void r.offsetWidth;
        r.classList.add("answering");
        try {
          v.currentTime = 0;
        } catch {}
        v.onended = () => {
          if (activeRow === r) onEnded(r);
        };
        v.muted = getGlobalMuted() !== false;
        const p = v.play();
        if (p && p.catch)
          p.catch(() => {
            v.muted = true;
            v.play().catch(() => {
              fallbackTimer = setTimeout(() => {
                if (activeRow === r) onEnded(r);
              }, 9000);
            });
          });
      };
      const pick = () => {
        let best = null;
        let bestD = Infinity;
        for (const r of rows) {
          if ((ratios.get(r) || 0) <= 0 || !centered(r)) continue;
          const d = distToCenter(r);
          if (d < bestD) {
            bestD = d;
            best = r;
          }
        }
        if (
          best &&
          sticky &&
          best !== sticky &&
          (ratios.get(sticky) || 0) > 0 &&
          centered(sticky) &&
          distToCenter(sticky) - bestD < 0.12 * window.innerHeight
        )
          best = sticky;
        sticky = best;
        rows.forEach((r) => r.classList.toggle("dimmed", !!best && r !== best));
        if (reduceNow) return;
        if (best && best !== activeRow) {
          const prev = activeRow;
          activeRow = best;
          if (prev) stopRow(prev);
          playRow(best);
        } else if (!best && activeRow) {
          stopRow(activeRow);
          activeRow = null;
        }
      };
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((en) => ratios.set(en.target, en.intersectionRatio));
          pick();
        },
        { threshold: [0, 0.2, 0.4, 0.6, 0.8, 1] },
      );
      rows.forEach((r) => io.observe(r));
      observers.push(io);
      let scrollRaf = 0;
      window.addEventListener(
        "scroll",
        () => {
          if (!scrollRaf)
            scrollRaf = requestAnimationFrame(() => {
              scrollRaf = 0;
              pick();
            });
        },
        { passive: true, signal },
      );
      const resume = () => {
        const r = activeRow;
        if (!r || !r.classList.contains("answering")) return;
        const v = r.querySelector("video");
        if (v && v.paused) {
          v.muted = getGlobalMuted() !== false;
          v.play().catch(() => {
            v.muted = true;
            v.play().catch(() => {});
          });
        }
      };
      window.addEventListener("touchend", resume, { passive: true, signal });
      window.addEventListener("pointerup", resume, { passive: true, signal });
      let unlocked = false;
      window.addEventListener(
        "touchend",
        () => {
          if (unlocked) return;
          unlocked = true;
          rows.forEach((r) => {
            const v = r.querySelector("video");
            if (!v || (r === activeRow && r.classList.contains("answering"))) return;
            v.muted = true;
            const p = v.play();
            if (p && p.then)
              p.then(() => {
                if (r !== activeRow) {
                  v.pause();
                  try {
                    v.currentTime = 0.05;
                  } catch {}
                }
              }).catch(() => {
                unlocked = false;
              });
          });
        },
        { passive: true, signal },
      );
    })();

    /* ---- scroll reveal groups ---- */
    if (!reduce && typeof IntersectionObserver !== "undefined") {
      const groups = document.querySelectorAll(
        ".feat-row, .man-section, .fb, .pr, .faq, [data-reveal-group]",
      );
      if (groups.length) {
        // `js-reveal` on <html> is owned by the inline <body> script (same as
        // the original): added at parse time, dropped after 4s if nothing has
        // been revealed yet. Here we only toggle the `rvg-in` markers.
        const io = new IntersectionObserver(
          (entries) => {
            entries.forEach((en) => {
              if (en.isIntersecting) en.target.classList.add("rvg-in");
              else if (en.intersectionRatio === 0) en.target.classList.remove("rvg-in");
            });
          },
          { rootMargin: "0px 0px -2% 0px" },
        );
        groups.forEach((g) => io.observe(g));
        observers.push(io);
      }
    }

    /* ---- arches video ---- */
    const arches = document.querySelector(".man-arches-vid");
    if (arches && !reduce && typeof IntersectionObserver !== "undefined") {
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((en) => {
            en.isIntersecting ? arches.play().catch(() => {}) : arches.pause();
          });
        },
        { rootMargin: "200px 0px" },
      );
      io.observe(arches);
      observers.push(io);
    }

    return () => {
      dead = true;
      ac.abort();
      rafIds.forEach((id) => cancelAnimationFrame(id));
      observers.forEach((o) => o.disconnect());
      resizeObservers.forEach((o) => o.disconnect());
      intervals.forEach((i) => clearInterval(i));
    };
  }

  /* ------------------------------------------------------------------ */
  /* Hero folders                                                        */
  /* ------------------------------------------------------------------ */
  function initHeroFolders() {
    const bind = (node, key) => {
      if (!node) return;
      node.addEventListener("click", () => openEgg(key, node));
      node.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openEgg(key, node);
        }
      });
    };
    bind(document.querySelector(".hero .m-folder"), "team");
    bind(document.querySelector(".hero .m-folder3"), "video");
  }

  /* ------------------------------------------------------------------ */
  /* Feedback: marquee spring + join link                                */
  /* ------------------------------------------------------------------ */
  function initFeedback() {
    const section = document.querySelector(".fb");
    const trackEl = section?.querySelector(".fb-marquee-track");
    if (!section || !trackEl) return;
    section.querySelector(".fb-banner-link")?.addEventListener("click", (e) => {
      e.preventDefault();
      smoothScrollTo("top");
    });
    if (reduceMotion()) return;
    let x = 0,
      v = 0,
      target = 0,
      last = performance.now(),
      id = 0,
      running = false;
    const measure = () => {
      const r = section.getBoundingClientRect();
      const vh = window.innerHeight;
      const total = r.height + vh;
      target = (0.5 - Math.min(1, Math.max(0, (vh - r.top) / total))) * 260;
    };
    const step = (t) => {
      let dt = (t - last) / 1000;
      last = t;
      if (dt > 0.05) dt = 0.05;
      else if (dt < 0) dt = 0;
      const a = 90 * (target - x) - 12 * v;
      v += a * dt;
      x += v * dt;
      trackEl.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
      if (Math.abs(target - x) < 0.1 && Math.abs(v) < 0.1) {
        x = target;
        trackEl.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
        running = false;
        return;
      }
      id = requestAnimationFrame(step);
    };
    const kick = () => {
      if (!running) {
        running = true;
        last = performance.now();
        id = requestAnimationFrame(step);
      }
    };
    measure();
    x = target;
    trackEl.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
    window.addEventListener(
      "scroll",
      () => {
        measure();
        kick();
      },
      { passive: true },
    );
    window.addEventListener("resize", () => {
      measure();
      kick();
    });
    kick();
  }

  /* ------------------------------------------------------------------ */
  /* Pricing                                                             */
  /* ------------------------------------------------------------------ */
  const SKY_VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main(){ v_uv = a_pos * 0.5 + 0.5; gl_Position = vec4(a_pos, 0.0, 1.0); }
`;
  const SKY_FRAG = `
precision highp float;
varying vec2 v_uv;
uniform vec2  u_res;
uniform float u_time;
uniform float u_scroll;

float hash(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++){ v += a * noise(p); p = m * p * 2.0 + 8.0; a *= 0.5; }
  return v;
}
void main(){
  float g = v_uv.y;
  float aspect = u_res.x / max(u_res.y, 1.0);
  float t = u_time * 0.0406;

  vec2 p = vec2(v_uv.x * aspect, v_uv.y);

  vec2 flow = vec2(t * 1.0, 0.0) + 0.12 * vec2(fbm(p * 0.5 + t * 0.25), fbm(p * 0.5 + 3.1 - t * 0.2));

  float region = fbm(p * 1.0 + vec2(11.3, 4.7) + flow * 0.3);

  float baseFreq = mix(8.5, 5.5, region);
  float base = fbm(p * baseFreq + flow);
  float detail = fbm(p * (baseFreq * 2.0) + flow * 1.3);
  float fine = fbm(p * (baseFreq * 4.0) + flow * 1.6);
  float field = base * 0.60 + detail * 0.30 + fine * 0.20;

  vec3 skyTop = vec3(0.11, 0.39, 0.71);
  vec3 skyBot = vec3(0.40, 0.65, 0.87);
  vec3 sky = mix(skyBot, skyTop, pow(g, 0.95));

  float bank = smoothstep(1.0, 0.0, g);
  float cover = mix(0.56, 0.54, bank) + (0.5 - region) * 0.18;
  float density = smoothstep(cover, cover + 0.13, field);

  float above = fbm(p * baseFreq + flow + vec2(0.0, 0.03));
  float lit = clamp((base - above) * 8.0, 0.0, 1.0);
  vec3 cloudTop = vec3(1.0);
  vec3 cloudShadow = vec3(0.66, 0.79, 0.92);
  vec3 puff = mix(cloudShadow, cloudTop, lit);

  vec3 col = mix(sky, puff, density);
  gl_FragColor = vec4(col, 1.0);
}
`;

  function startSky(canvas, frozen) {
    const gl = canvas.getContext("webgl", {
      antialias: false,
      alpha: true,
      powerPreference: "low-power",
    });
    if (!gl) return () => {};
    const reduce = reduceMotion();
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, SKY_VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, SKY_FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    const uRes = gl.getUniformLocation(prog, "u_res");
    const uTime = gl.getUniformLocation(prog, "u_time");
    const uScroll = gl.getUniformLocation(prog, "u_scroll");
    let W = 0,
      H = 0;
    let lastDrawn = 0;
    const draw = (t) => {
      lastDrawn = t;
      gl.uniform2f(uRes, W, H);
      gl.uniform1f(uTime, reduce ? 0 : t / 1000);
      gl.uniform1f(uScroll, scroll);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const resize = () => {
      const r = canvas.getBoundingClientRect();
      const scale = Math.min(0.5, 1000 / Math.max(1, r.width));
      const w = Math.max(1, Math.round(r.width * scale));
      const h = Math.max(1, Math.round(r.height * scale));
      if (w !== W || h !== H) {
        W = w;
        H = h;
        canvas.width = W;
        canvas.height = H;
        gl.viewport(0, 0, W, H);
        if (reduce || document.hidden) draw(lastDrawn);
      }
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    let scroll = 0;
    const onScroll = () => {
      const r = canvas.getBoundingClientRect();
      scroll = Math.max(
        0,
        Math.min(1, 1 - (r.top + 0.5 * r.height) / (window.innerHeight + r.height)),
      );
      if (reduce || document.hidden) draw(lastDrawn);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    let visible = true;
    let rafId = 0;
    let prev = 0;
    let clock = 0;
    let lastFrame = -1e9;
    const frameMs = 1000 / 30;
    const loop = (t) => {
      if (!prev) prev = t;
      const dt = t - prev;
      prev = t;
      if (!frozen.current && (clock += dt) - lastFrame >= frameMs) {
        lastFrame = clock;
        draw(clock);
      }
      rafId = visible && !reduce ? requestAnimationFrame(loop) : 0;
    };
    const io = new IntersectionObserver(
      ([en]) => {
        visible = en.isIntersecting;
        if (visible && !reduce && !rafId) rafId = requestAnimationFrame(loop);
      },
      { threshold: 0 },
    );
    io.observe(canvas);
    resize();
    onScroll();
    draw(0);
    if (!reduce) rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }

  function initPricing() {
    const section = document.querySelector(".pr");
    if (!section) return;
    const reduce = reduceMotion();
    const frozen = { current: false };

    /* sky */
    const canvas = section.querySelector("canvas.pricing-sky");
    if (canvas) {
      if (prefersLightMedia() || !hasWebGL()) {
        const img = el("img", "pricing-sky");
        img.src = "/assets/pr-sky.webp";
        img.alt = "";
        img.setAttribute("aria-hidden", "true");
        img.decoding = "async";
        canvas.replaceWith(img);
      } else if (typeof IntersectionObserver === "undefined") {
        startSky(canvas, frozen);
      } else {
        let started = false;
        const io = new IntersectionObserver(
          ([en]) => {
            if (en.isIntersecting && !started) {
              started = true;
              startSky(canvas, frozen);
            }
          },
          { rootMargin: "300px 0px" },
        );
        io.observe(canvas);
      }
    }

    /* glass filters */
    {
      const card = section.querySelector(".pr-card");
      if (card) {
        const setCard = injectGlassFilter({ radius: 8 }, "liquid-glass-card");
        injectGlassFilter({ radius: 24 }, "liquid-glass-toggle")(243, 48);
        const size = () => {
          const r = card.getBoundingClientRect();
          if (r.width && r.height) setCard(r.width, r.height);
        };
        size();
        if (typeof ResizeObserver !== "undefined") new ResizeObserver(size).observe(card);
      }
    }

    /* cheap glass while scrolling */
    {
      let timer;
      window.addEventListener(
        "scroll",
        () => {
          frozen.current = true;
          section.classList.add("glass-cheap");
          clearTimeout(timer);
          timer = setTimeout(() => {
            frozen.current = false;
            section.classList.remove("glass-cheap");
          }, 150);
        },
        { passive: true },
      );
    }

    /* parallax (scroll progress → spring) */
    const parallax = section.querySelector(".pr-parallax");
    if (parallax) {
      if (reduce) parallax.style.transform = "";
      else {
        const progress = () => {
          const r = section.getBoundingClientRect();
          const vh = window.innerHeight;
          return clamp((vh - r.top) / (vh + r.height), 0, 1);
        };
        const spring = new SpringValue(24 - 48 * progress(), { stiffness: 90, damping: 16 }, (y) => {
          parallax.style.transform = `translateY(${y.toFixed(3)}px)`;
        });
        spring.jump(24 - 48 * progress());
        const onScroll = () => spring.set(24 - 48 * progress());
        window.addEventListener("scroll", onScroll, { passive: true });
        window.addEventListener("resize", onScroll);
      }
    }

    /* whileTap scale on toggle buttons */
    const tapScale = (node, to) => {
      if (reduce) return;
      let s = node._tapSpring;
      if (!s)
        s = node._tapSpring = new SpringValue(1, { stiffness: 550, damping: 30 }, (v) => {
          node.style.transform = v === 1 ? "" : `scale(${v.toFixed(4)})`;
        });
      s.set(to);
    };
    const wireTap = (node, amount) => {
      node.addEventListener("pointerdown", () => tapScale(node, amount));
      const up = () => tapScale(node, 1);
      node.addEventListener("pointerup", up);
      node.addEventListener("pointercancel", up);
      node.addEventListener("pointerleave", up);
      window.addEventListener("pointerup", up);
    };

    /* billing toggle */
    const monthBtn = section.querySelector(".pr-seg-month");
    const yearBtn = section.querySelector(".pr-seg-year");
    let pill = section.querySelector(".pr-seg-pill");
    let yearly = false;
    let interacted = false;
    const proPrice = section.querySelector(".pr-card-pro .pr-price-slot");
    const maxPrice = section.querySelector(".pr-card-max .pr-price-slot");
    const proNote = section.querySelector(".pr-card-pro .pr-price-note");
    const maxNote = section.querySelector(".pr-card-max .pr-price-note");
    const proRow = section.querySelector(".pr-card-pro .pr-price-row");
    const maxRow = section.querySelector(".pr-card-max .pr-price-row");

    const movePill = (toBtn, skew) => {
      if (!pill || pill.parentElement === toBtn) return;
      const from = pill.getBoundingClientRect();
      toBtn.insertBefore(pill, toBtn.firstChild);
      const to = pill.getBoundingClientRect();
      const inner = pill.querySelector(".pr-seg-pill-inner");
      if (reduce) return;
      // Layout animation: animate left/width in px instead of stretching.
      const dx = from.left - to.left;
      const dw = from.width - to.width;
      pill.style.right = "auto";
      pill.style.width = to.width + dw + "px";
      pill.style.transform = `translateX(${dx}px)`;
      const sx = new SpringValue(dx, { stiffness: 500, damping: 38 }, (v) => {
        pill.style.transform = `translateX(${v.toFixed(2)}px)`;
      });
      const sw = new SpringValue(dw, { stiffness: 500, damping: 38 }, (v) => {
        pill.style.width = to.width + v + "px";
      });
      sx.set(0, () => {
        pill.style.transform = "";
      });
      sw.set(0, () => {
        pill.style.width = "";
        pill.style.right = "";
      });
      if (skew && inner)
        inner.animate(
          [{ transform: `skewX(${skew}deg)` }, { transform: "skewX(0deg)" }],
          { duration: 400, easing: "cubic-bezier(0.33, 1, 0.68, 1)", fill: "both" },
        );
    };

    const setBilling = (y) => {
      interacted = true;
      if (y === yearly) return;
      yearly = y;
      const skew = reduce || !interacted ? 0 : y ? 6 : -6;
      monthBtn.classList.toggle("on", !y);
      yearBtn.classList.toggle("on", y);
      monthBtn.setAttribute("aria-selected", String(!y));
      yearBtn.setAttribute("aria-selected", String(y));
      movePill(y ? yearBtn : monthBtn, skew);
      setPrice(proPrice, y ? "$16" : "$20");
      setPrice(maxPrice, y ? "$80" : "$100");
      const note = y ? "per month, billed yearly" : "per month, billed monthly";
      if (proNote) proNote.textContent = note;
      if (maxNote) maxNote.textContent = note;
      setSaveBadge(proRow, y ? "$4" : null);
      setSaveBadge(maxRow, y ? "$20" : null);
    };
    monthBtn?.addEventListener("click", () => setBilling(false));
    yearBtn?.addEventListener("click", () => setBilling(true));
    if (monthBtn) wireTap(monthBtn, 0.94);
    if (yearBtn) wireTap(yearBtn, 0.94);

    /* price digits: per-character pop (enter from below, exit upward) */
    function animateChar(node, dir, delay, onDone) {
      // dir: +1 enter, -1 exit
      const fromY = dir > 0 ? 48 : 0;
      const toY = dir > 0 ? 0 : -48;
      const fromO = dir > 0 ? 0 : 1;
      const toO = dir > 0 ? 1 : 0;
      const fromB = dir > 0 ? 7 : 0;
      const toB = dir > 0 ? 0 : 7;
      let y = fromY,
        o = fromO,
        b = fromB;
      const paint = () => {
        node.style.transform = `translateY(${y.toFixed(2)}px)`;
        node.style.opacity = o.toFixed(3);
        node.style.filter = `blur(${b.toFixed(2)}px)`;
      };
      paint();
      const run = () => {
        const t0 = performance.now();
        let done = 0;
        const finish = () => {
          if (++done === 2) {
            if (dir > 0) {
              node.style.transform = "";
              node.style.opacity = "";
              node.style.filter = "";
            }
            onDone?.();
          }
        };
        const spring = new SpringValue(fromY, { stiffness: 480, damping: 24 }, (v) => {
          y = v;
          paint();
        });
        spring.set(toY, finish);
        const tw = (t) => {
          const po = clamp((t - t0) / 260, 0, 1);
          const pb = clamp((t - t0) / 300, 0, 1);
          o = fromO + (toO - fromO) * easeOut(po);
          b = fromB + (toB - fromB) * easeOut(pb);
          paint();
          if (po < 1 || pb < 1) requestAnimationFrame(tw);
          else finish();
        };
        requestAnimationFrame(tw);
      };
      if (delay) setTimeout(run, delay);
      else run();
    }
    function setPrice(slot, value) {
      if (!slot) return;
      slot.setAttribute("aria-label", value);
      const cols = [...slot.querySelectorAll(".pr-price-col")];
      const chars = value.split("");
      while (cols.length > chars.length) cols.pop().remove();
      chars.forEach((ch, i) => {
        let col = cols[i];
        if (!col) {
          col = el("span", "pr-price-col");
          col.setAttribute("aria-hidden", "true");
          slot.appendChild(col);
        }
        const cur = col.querySelector(".pr-price-char:not(.exiting)");
        if (cur && cur.textContent === ch) return;
        const delay = reduce ? 0 : 40 * i;
        if (cur) {
          if (reduce) cur.remove();
          else {
            cur.classList.add("exiting");
            const w = cur.offsetWidth;
            const h = cur.offsetHeight;
            cur.style.position = "absolute";
            cur.style.top = "0";
            cur.style.left = "0";
            cur.style.width = w + "px";
            cur.style.height = h + "px";
            animateChar(cur, -1, delay, () => cur.remove());
          }
        }
        const next = el("span", "pr-price-char");
        next.textContent = ch;
        col.appendChild(next);
        if (!reduce) animateChar(next, 1, delay);
      });
    }
    function setSaveBadge(row, amount) {
      if (!row) return;
      const cur = row.querySelector(".pr-save-badge");
      if (!amount) {
        if (!cur) return;
        if (reduce) {
          cur.remove();
          return;
        }
        const s = new SpringValue(1, { stiffness: 520, damping: 24 }, (v) => {
          cur.style.opacity = clamp(v, 0, 1).toFixed(3);
          const sc = 0.6 + 0.4 * v;
          cur.style.transform = `scale(${sc.toFixed(4)})`;
        });
        s.set(0, () => cur.remove());
        return;
      }
      if (cur) {
        cur.firstChild.textContent = `save ${amount}`;
        return;
      }
      const badge = el("span", "pr-save-badge");
      badge.append(`save ${amount}`);
      const mo = el("span", "pr-save-mo");
      mo.textContent = "/mo";
      badge.appendChild(mo);
      row.appendChild(badge);
      if (reduce) return;
      badge.style.opacity = "0";
      badge.style.transform = "scale(0.6) translateY(4px)";
      const s = new SpringValue(0, { stiffness: 520, damping: 24 }, (v) => {
        badge.style.opacity = clamp(v, 0, 1).toFixed(3);
        const sc = 0.6 + 0.4 * v;
        const y = 4 * (1 - v);
        badge.style.transform = `scale(${sc.toFixed(4)}) translateY(${y.toFixed(2)}px)`;
      });
      s.set(1, () => {
        badge.style.opacity = "";
        badge.style.transform = "";
      });
    }

    /* pricing view tracking (stub) */
    if (typeof IntersectionObserver !== "undefined") {
      const io = new IntersectionObserver(
        ([en]) => {
          if (en.isIntersecting) {
            metaTrack("ViewContent", { content_name: "pricing", content_category: "pricing" });
            io.disconnect();
          }
        },
        { threshold: 0.4 },
      );
      io.observe(section);
    }
  }

  /* ------------------------------------------------------------------ */
  /* FAQ                                                                 */
  /* ------------------------------------------------------------------ */
  function initFaq() {
    const items = [...document.querySelectorAll(".faq .faq-item")];
    if (!items.length) return;
    const reduce = reduceMotion();
    let openIndex = items.findIndex((i) => i.classList.contains("open"));
    const states = items.map((item, i) => {
      const wrap = item.querySelector(".faq-a-wrap");
      const icon = item.querySelector(".faq-icon");
      const open = i === openIndex;
      const rows = new SpringValue(open ? 1 : 0, { stiffness: 320, damping: 34 }, (v) => {
        wrap.style.gridTemplateRows = `${Math.max(0, v).toFixed(4)}fr`;
        wrap.style.opacity = clamp(v, 0, 1).toFixed(3);
      });
      const rot = new SpringValue(open ? 45 : 0, { stiffness: 500, damping: 30 }, (v) => {
        icon.style.transform = `rotate(${v.toFixed(3)}deg)`;
      });
      wrap.style.gridTemplateRows = open ? "1fr" : "0fr";
      wrap.style.opacity = open ? "1" : "0";
      icon.style.transform = open ? "rotate(45deg)" : "rotate(0deg)";
      return { item, rows, rot };
    });
    const apply = () => {
      states.forEach((s, i) => {
        const open = i === openIndex;
        s.item.classList.toggle("open", open);
        s.item.setAttribute("aria-expanded", String(open));
        if (reduce) {
          s.rows.jump(open ? 1 : 0);
          s.rot.jump(open ? 45 : 0);
        } else {
          s.rows.set(open ? 1 : 0);
          s.rot.set(open ? 45 : 0);
        }
      });
    };
    states.forEach((s, i) => {
      s.item.addEventListener("click", () => {
        openIndex = openIndex === i ? null : i;
        apply();
      });
      s.item.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          s.item.click();
        }
      });
      if (!reduce) {
        const tap = new SpringValue(1, { stiffness: 550, damping: 30 }, (v) => {
          s.item.style.transform = v === 1 ? "" : `scale(${v.toFixed(4)})`;
        });
        s.item.addEventListener("pointerdown", () => tap.set(0.97));
        const up = () => tap.set(1);
        s.item.addEventListener("pointerup", up);
        s.item.addEventListener("pointercancel", up);
        s.item.addEventListener("pointerleave", up);
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Footer                                                              */
  /* ------------------------------------------------------------------ */
  function initFooter() {
    const footer = document.querySelector(".footer");
    if (!footer) return;
    const mark = footer.querySelector(".footer-mark");
    const staticImg = footer.querySelector(".footer-mark-static");
    const egg = footer.querySelector(".footer-mark-egg");

    const reveal = () => footer.classList.add("revealed");
    const revealInstant = () => {
      footer.classList.add("reveal-instant");
      requestAnimationFrame(() =>
        requestAnimationFrame(() => footer.classList.remove("reveal-instant")),
      );
    };
    if (typeof IntersectionObserver === "undefined") requestAnimationFrame(reveal);
    else {
      const io = new IntersectionObserver(
        ([en]) => {
          if (en.isIntersecting) {
            reveal();
            io.disconnect();
          }
        },
        { rootMargin: "0px 0px -10% 0px" },
      );
      io.observe(footer);
    }

    /* Rive wordmark */
    const mountRive = () => {
      if (!mark || !window.rive || mark.querySelector(".footer-mark-rive")) return;
      const rive = window.rive;
      const host = el("div", "footer-mark-rive");
      const inner = el("div");
      inner.style.cssText = "width:100%;height:100%";
      const canvas = document.createElement("canvas");
      canvas.style.cssText = "width:100%;height:100%";
      inner.appendChild(canvas);
      host.appendChild(inner);
      mark.insertBefore(host, egg);
      try {
        rive.RuntimeLoader.setWasmUrl("/assets/rive.wasm");
        rive.RuntimeLoader.setWasmFallbackUrl("/assets/rive_fallback.wasm");
      } catch {}
      let instance = null;
      let inView = true;
      const fit = () => {
        const dpr = window.devicePixelRatio || 1;
        const r = inner.getBoundingClientRect();
        canvas.width = Math.max(1, Math.round(r.width * dpr));
        canvas.height = Math.max(1, Math.round(r.height * dpr));
        try {
          instance?.resizeDrawingSurfaceToCanvas();
        } catch {}
      };
      fit();
      try {
        instance = new rive.Rive({
          src: "/assets/footer.riv",
          canvas,
          artboard: "footer",
          stateMachines: "State Machine 1",
          autoplay: true,
          layout: new rive.Layout({ fit: rive.Fit.Contain, alignment: rive.Alignment.Center }),
          onLoad: () => {
            fit();
            requestAnimationFrame(() =>
              requestAnimationFrame(() => staticImg?.classList.add("gone")),
            );
            if (!inView) instance.pause();
          },
          onLoadError: () => host.remove(),
        });
      } catch {
        host.remove();
        return;
      }
      if (typeof ResizeObserver !== "undefined") new ResizeObserver(fit).observe(inner);
      if (typeof IntersectionObserver !== "undefined") {
        const io = new IntersectionObserver(
          ([en]) => {
            inView = en.isIntersecting;
            try {
              inView ? instance?.play() : instance?.pause();
            } catch {}
          },
          { threshold: 0 },
        );
        io.observe(host);
      }
    };
    if (!(prefersLightMedia() || !hasWebGL2())) {
      if (typeof IntersectionObserver === "undefined") setTimeout(mountRive, 1500);
      else {
        const io = new IntersectionObserver(
          ([en]) => {
            if (en.isIntersecting) {
              mountRive();
              io.disconnect();
            }
          },
          { rootMargin: "1400px 0px" },
        );
        io.observe(footer);
      }
    }

    /* folder → demo video, wordmark egg → heal video */
    const openFrom = (key) => (node) => {
      reveal();
      revealInstant();
      openEgg(key, node);
    };
    const folder = footer.querySelector(".footer-folder-btn");
    if (folder) {
      folder.addEventListener("click", () => openFrom("footervideo")(folder));
      folder.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openFrom("footervideo")(folder);
        }
      });
    }
    if (mark && egg) {
      const overEgg = (e) => {
        const r = egg.getBoundingClientRect();
        return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      };
      mark.addEventListener("click", (e) => {
        if (overEgg(e)) openFrom("heal")(egg);
      });
      mark.addEventListener("mousemove", (e) => {
        mark.style.cursor = overEgg(e) ? "pointer" : "";
      });
      mark.addEventListener("mouseleave", () => {
        mark.style.cursor = "";
      });
      egg.addEventListener("click", (e) => {
        e.stopPropagation();
        openFrom("heal")(egg);
      });
    }

    /* links */
    const scrollTargets = { features: ".feat", pricing: ".pr", "try it": "top" };
    footer.querySelectorAll(".footer-link").forEach((a) => {
      const label = a.textContent.trim();
      if (a.getAttribute("href") === "/" && scrollTargets[label]) {
        a.addEventListener("click", (e) => {
          if (document.querySelector(".feat")) {
            e.preventDefault();
            smoothScrollTo(scrollTargets[label]);
          }
        });
      } else if (a.getAttribute("href")?.startsWith("mailto:")) {
        const email = a.getAttribute("href").slice(7);
        let timer;
        a.addEventListener("click", (e) => {
          e.preventDefault();
          navigator.clipboard?.writeText(email).catch(() => {});
          a.textContent = "copied email to clipboard";
          clearTimeout(timer);
          timer = setTimeout(() => (a.textContent = label), 4000);
        });
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Boot                                                                */
  /* ------------------------------------------------------------------ */
  /* ------------------------------------------------------------------ */
  /* Sub-pages: careers (roles modal + glass CTA), changelog (lazy video) */
  /* ------------------------------------------------------------------ */
  const ROLES = [
    {
      title: "product engineer",
      equity: "0.25%-2.5% equity",
      blurb: "build whatever the product needs next, front to back.",
      desc: "someone who can build anything. the mac app, the backend, the weird stuff in between. you'll ship features every week and have a real say in what heyclicky becomes.",
      bullets: [
        "have shipped real things people use",
        "are comfortable anywhere in the stack, mac app to backend",
        "notice when something is 1px off",
      ],
    },
    {
      title: "mobile engineer",
      equity: "0.25%-2.5% equity",
      blurb: "bring heyclicky to the phone in your pocket.",
      desc: "we don't have a mobile app yet. you'll build the first version and own it from there. what heyclicky should even be on a phone is an open question, and you'll help answer it.",
      bullets: [
        "have shipped ios or android apps you're proud of",
        "want to own the whole app, first screen to app store",
        "have opinions about scroll physics",
      ],
    },
    {
      title: "designer",
      equity: "0.25%-2.5% equity",
      blurb: "make it feel like the computer we fell in love with.",
      desc: "make heyclicky feel like the computer we fell in love with. you'll design the product, the site, and everything people see, and you'll work right next to the people building it.",
      bullets: [
        "can show us work you're proud of",
        "have designed things that shipped",
        "have worked next to engineers, not just handed off files",
      ],
    },
    {
      title: "ads",
      equity: "0.25%-2.5% equity",
      blurb: "get heyclicky in front of the right people, profitably.",
      desc: "someone really good at ads. you'll own paid across every channel, find what actually works, and turn it into repeatable growth. you'll sit close to the product and move fast.",
      bullets: [
        "have run paid campaigns with real budgets and real results",
        "have found a channel that worked and scaled it",
        "ship fast and keep improving",
      ],
    },
    {
      title: "ig + tiktok creator",
      type: "part-time",
      blurb: "make videos about heyclicky that people actually watch.",
      desc: "you make short-form videos and you're good at it. you'll make content about heyclicky for instagram and tiktok, in your own voice, on your own schedule. we'll give you the product, the story, and the freedom.",
      bullets: [
        "already post short-form video and know what lands",
        "have made videos that got real views",
        "want to grow with a product people love",
      ],
    },
    {
      title: "intern",
      blurb: "ship real stuff with us for a few months.",
      type: "internship",
      where: "sf / remote",
      desc: "for someone who just wants to build stuff. you'll work on real features that ship to real people, with the whole team around you. no fetching coffee.",
      bullets: [
        "have built things on your own, for fun or otherwise",
        "learn fast and aren't afraid to ask",
        "want to ship real things",
      ],
    },
    {
      title: "invent a role",
      type: "you tell us",
      where: "",
      blurb: "don't see your thing? pitch it.",
      desc: "we're always happy to meet talented builders. if you think you'd make heyclicky better and none of the above fits, tell us what you'd do here and why. the best roles we've hired for didn't exist until someone described them.",
      bullets: [
        "know exactly what you'd build or fix first",
        "can show us something you've made",
        "are happy to just email us",
      ],
    },
  ];
  const roleWhere = (r) => r.where ?? (r.type ? "remote" : "sf / remote");
  const escapeHtml = (s) =>
    String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  function initCareers() {
    const stage = document.querySelector(".careers-stage");
    if (!stage) return;

    /* roles modal */
    let openModal = null;
    const closeModal = () => {
      if (!openModal) return;
      openModal.backdrop.remove();
      document.body.style.overflow = openModal.prevOverflow;
      document.removeEventListener("keydown", openModal.onKey);
      openModal = null;
    };
    const showRole = (role) => {
      closeModal();
      const meta = [];
      const where = roleWhere(role);
      if (where) meta.push(`<span>${escapeHtml(where)}</span><i class="job-dot"></i>`);
      meta.push(`<span>${escapeHtml(role.type ?? "full-time")}</span>`);
      if (role.comp) meta.push(`<i class="job-dot"></i><span>${escapeHtml(role.comp)}</span>`);
      if (role.equity) meta.push(`<i class="job-dot"></i><span>${escapeHtml(role.equity)}</span>`);
      const backdrop = el("div", "job-modal-backdrop");
      backdrop.setAttribute("role", "presentation");
      backdrop.innerHTML = `<div class="job-modal" role="dialog" aria-modal="true" aria-label="${escapeHtml(role.title)} — role details">
  <div class="job-modal-bar"><div class="dots"><button class="job-modal-close no-drag" type="button" aria-label="Close"><img src="/assets/win-close.png" alt=""></button><img class="no-drag" src="/assets/win-min.png" alt=""><img class="no-drag" src="/assets/win-zoom.png" alt=""></div></div>
  <div class="job-modal-body">
    <div class="jm-content">
      <div class="jm-head"><p class="jm-title">${escapeHtml(role.title)}</p><div class="job-meta">${meta.join("")}</div></div>
      <p class="jm-desc">${escapeHtml(role.desc)}</p>
      <div class="jm-enjoy"><p>you'll enjoy this if you:</p><ul>${role.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul></div>
    </div>
    <a class="btn mac grey-edge" href="mailto:hi@heyclicky.com"><div class="gloss no-drag"></div><span>reach out</span></a>
  </div>
</div>`;
      backdrop.addEventListener("click", closeModal);
      backdrop.querySelector(".job-modal").addEventListener("click", (e) => e.stopPropagation());
      backdrop.querySelector(".job-modal-close").addEventListener("click", closeModal);
      const onKey = (e) => {
        if (e.key === "Escape") closeModal();
      };
      document.addEventListener("keydown", onKey);
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      stage.appendChild(backdrop);
      openModal = { backdrop, onKey, prevOverflow };
    };
    stage.querySelectorAll(".job-row").forEach((row, i) => {
      const btn = row.querySelector(".job-apply");
      const title = row.querySelector(".job-title")?.textContent.trim();
      const role = ROLES.find((r) => r.title === title) || ROLES[i];
      if (btn && role) btn.addEventListener("click", () => showRole(role));
    });

    /* hero CTA: liquid glass + cursor follow (hover devices only) */
    const vid = stage.querySelector(".careers-hero-vid");
    const cta = stage.querySelector(".careers-cta");
    stage.querySelector(".careers-cta-hit")?.addEventListener("click", (e) => {
      e.preventDefault();
      smoothScrollTo("#open-roles");
    });
    if (cta) {
      const setGlass = injectGlassFilter();
      const size = () => {
        const r = cta.getBoundingClientRect();
        if (r.width && r.height) setGlass(r.width, r.height);
      };
      size();
      if (typeof ResizeObserver !== "undefined") new ResizeObserver(size).observe(cta);
    }
    const canHover = window.matchMedia("(hover: hover)").matches;
    if (vid && cta && !reduceMotion() && canHover) {
      const reset = () => {
        cta.classList.remove("follow");
        cta.style.removeProperty("--gx");
        cta.style.removeProperty("--gy");
      };
      reset();
      let tx = 0, ty = 0, x = 0, y = 0, vx = 0, vy = 0, following = false, id = 0;
      const center = () => ({ x: vid.offsetWidth / 2, y: vid.offsetHeight / 2 });
      const paint = () => {
        cta.style.setProperty("--gx", x + "px");
        cta.style.setProperty("--gy", y + "px");
      };
      const step = () => {
        vx = (vx + (tx - x) * 0.12) * 0.62;
        vy = (vy + (ty - y) * 0.12) * 0.62;
        x += vx;
        y += vy;
        paint();
        const settled =
          Math.abs(tx - x) < 0.1 && Math.abs(ty - y) < 0.1 && Math.abs(vx) < 0.05 && Math.abs(vy) < 0.05;
        if (following || !settled) id = requestAnimationFrame(step);
        else {
          id = 0;
          x = tx;
          y = ty;
          paint();
          cta.classList.remove("follow");
        }
      };
      vid.addEventListener("pointerenter", () => {
        following = true;
        vid.classList.add("cursor-glass");
        const c = center();
        tx = x = c.x;
        ty = y = c.y;
        vx = vy = 0;
        paint();
        cta.classList.add("follow");
        if (!id) id = requestAnimationFrame(step);
      });
      vid.addEventListener("pointermove", (e) => {
        if (!following) return;
        const r = vid.getBoundingClientRect();
        tx = e.clientX - r.left;
        ty = e.clientY - r.top;
        if (!id) id = requestAnimationFrame(step);
      });
      vid.addEventListener("pointerleave", () => {
        following = false;
        vid.classList.remove("cursor-glass");
        const c = center();
        tx = c.x;
        ty = c.y;
        if (!id) id = requestAnimationFrame(step);
      });
    }
  }

  function initChangelog() {
    const stage = document.querySelector(".changelog-stage");
    if (!stage) return;
    stage.querySelectorAll(".cl-media video[data-video]").forEach((v) => {
      const src = v.dataset.video;
      if (!src || typeof IntersectionObserver === "undefined") return;
      const io = new IntersectionObserver(
        ([en]) => {
          if (en.isIntersecting) {
            if (!v.src) v.src = src;
            v.play().catch(() => {});
          } else if (v.src) v.pause();
        },
        { rootMargin: "100% 0px" },
      );
      io.observe(v);
    });
  }

  function initAbout() {
    const stage = document.querySelector(".about-stage");
    if (!stage) return;
    const ac = new AbortController();
    const { signal } = ac;
    const medias = Array.from(stage.querySelectorAll(".about-tl-media"));
    if (typeof IntersectionObserver !== "undefined") {
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((en) => {
            const v = en.target.querySelector("video");
            if (!v) return;
            if (en.isIntersecting) {
              if (v.preload !== "auto") {
                v.preload = "auto";
                try {
                  v.load();
                } catch {}
              }
              v.muted = true;
              v.play().catch(() => {});
            } else v.pause();
          });
        },
        { rootMargin: "200px 0px", threshold: 0.2 },
      );
      medias.forEach((m) => io.observe(m));
    }
    medias.forEach((m) => {
      const v = m.querySelector("video");
      const scr = m.querySelector(".about-screen");
      if (v && scr)
        addVolButton(scr, v, {
          signal,
          volOn: "/assets/vid-vol-on.svg",
          volOff: "/assets/vid-vol-off.svg",
          clickToMute: true,
        });
    });
    const tl = stage.querySelector(".about-tl");
    const trackEl = tl?.querySelector(".about-tl-bulb-track") ?? null;
    if (tl && trackEl) {
      const offsetIn = (node) => {
        let y = 0;
        let n = node;
        while (n && n !== tl) {
          y += n.offsetTop;
          n = n.offsetParent;
        }
        return y;
      };
      const layout = () => {
        const lefts = tl.querySelectorAll(".about-tl-left");
        if (lefts.length < 2) return;
        const first = offsetIn(lefts[0]);
        const last = offsetIn(lefts[lefts.length - 1]);
        trackEl.style.top = `${first + 3}px`;
        trackEl.style.bottom = "auto";
        trackEl.style.height = `${last - first + 12}px`;
        const top = tl.getBoundingClientRect().top + window.scrollY;
        tl.style.setProperty("--tl-stick", `${top + first + 3}px`);
      };
      layout();
      if ("fonts" in document) document.fonts.ready.then(() => layout());
      if (typeof ResizeObserver !== "undefined") new ResizeObserver(layout).observe(tl);
    }
  }

  function boot() {
    initClickTracking();
    initPageLifecycle();
    initMenubar();
    initMobileDownload();
    initHeroZoom();
    initHeroFolders();
    initClickyLanding();
    initFeedback();
    initPricing();
    initFaq();
    initFooter();
    initCareers();
    initChangelog();
    initAbout();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
