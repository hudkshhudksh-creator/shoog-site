(function () {
  const canvas = document.getElementById("heroFlag");
  if (!canvas) return;

  const RED = "#E71D2D";
  const BLUE = "#0076CD";
  const GOLD = "#F7E401";

  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;
  const src = document.createElement("canvas");
  const sctx = src.getContext("2d");

  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const pause = document.getElementById("flag-motion");
  let raf = 0;
  let onScreen = true;
  let paused = false;
  let previous = 0;
  let pageVisible = true;
  let width = 0;
  let height = 0;

  const soy = new Image();
  soy.src = "soyombo.png";
  soy.onload = function () {
    if (width && height) paintSource(width, height);
  };

  function paintSource(w, h) {
    const padY = Math.ceil(h * 0.08);
    const padX = Math.ceil(w * 0.02);
    src.width = w + padX * 2;
    src.height = h + padY * 2;
    sctx.fillStyle = RED;
    sctx.fillRect(0, 0, src.width, src.height);
    const stripe = w / 3;
    sctx.fillStyle = BLUE;
    sctx.fillRect(padX + stripe, 0, stripe, src.height);
    if (!soy.complete || !soy.naturalWidth) return;
    const ratio = soy.naturalWidth / soy.naturalHeight;
    const soyH = Math.min(h * 0.64, stripe * 0.65 / ratio);
    const soyW = soyH * (soy.naturalWidth / soy.naturalHeight);
    const cx = padX + stripe / 2;
    const cy = src.height / 2 - h * (7 / 365);
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = "high";
    sctx.drawImage(soy, cx - soyW / 2, cy - soyH / 2, soyW, soyH);
  }

  function layout() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5, 1600 / Math.max(1, rect.width), 1250 / Math.max(1, rect.height));
    width = Math.max(1, Math.round(rect.width * dpr));
    height = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      paintSource(width, height);
    }
  }

  function shadeColumn(x, step, amount) {
    if (amount < 0) {
      ctx.fillStyle = "rgba(18, 0, 6, " + (-amount * 0.36).toFixed(3) + ")";
    } else {
      ctx.fillStyle = "rgba(255, 246, 224, " + (amount * 0.15).toFixed(3) + ")";
    }
    ctx.fillRect(x, 0, step + 1, height);
  }

  function drawFlat() {
    const padY = (src.height - height) / 2;
    const padX = (src.width - width) / 2;
    ctx.drawImage(src, padX, padY, width, height, 0, 0, width, height);
  }

  function drawWave(time) {
    const phase = time * 0.0022;
    const gust = 0.84 + 0.16 * Math.sin(time * 0.00033);
    const amp = height * 0.034 * gust;
    const step = Math.max(2, Math.round(width / 135));
    const maxPull = width * 0.014;

    for (let x = 0; x < width; x += step) {
      const nx = x / width;
      const env = 0.34 + 0.66 * Math.pow(nx, 0.8);
      const p1 = nx * 7.6 - phase;
      const p2 = nx * 16.2 - phase * 1.85;
      const wave = Math.sin(p1) * 0.74 + Math.sin(p2) * 0.26;
      const fold = Math.cos(p1) * 0.74 + Math.cos(p2) * 0.26;
      const dy = wave * env * amp;
      const pull = Math.sin(p1 + 0.4) * env * maxPull;

      const sw = step + 2;
      let sx = x + (src.width - width) / 2 - pull;
      if (sx < 0) sx = 0;
      if (sx + sw > src.width) sx = src.width - sw;

      let sy = (src.height - height) / 2 - dy;
      if (sy < 0) sy = 0;
      if (sy + height > src.height) sy = src.height - height;

      ctx.drawImage(src, sx, sy, sw, height, x, 0, step + 1, height);
      shadeColumn(x, step, fold * env);
    }
  }

  function frame(time) {
    if (paused || !onScreen || !pageVisible) {
      raf = 0;
      return;
    }
    if (time - previous >= 30) { drawWave(time); previous = time; }
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (raf || paused || motion.matches) return;
    raf = requestAnimationFrame(frame);
  }

  function refresh() {
    layout();
    if (paused || motion.matches) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      drawFlat();
    } else { drawWave(performance.now()); start(); }
    if (pause) {
      pause.hidden = motion.matches;
      pause.setAttribute("aria-pressed", String(paused));
      pause.textContent = paused ? "Хөдөлгөөн асаах" : "Хөдөлгөөн зогсоох";
    }
  }
  pause?.addEventListener("click", () => { paused = !paused; refresh(); });
  motion.addEventListener("change", refresh);
  const redraw = () => { if (paused || motion.matches) drawFlat(); else drawWave(performance.now()); };
  soy.addEventListener("load", () => { paintSource(width, height); redraw(); });
  refresh();

  const hero = canvas.parentElement;
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(function (entries) {
      onScreen = entries[0].isIntersecting;
      if (onScreen && pageVisible) start();
    }, { threshold: 0.01 });
    observer.observe(hero);
  }

  document.addEventListener("visibilitychange", function () {
    pageVisible = document.visibilityState !== "hidden";
    if (pageVisible && onScreen) start();
  });

  window.addEventListener("resize", () => { layout(); redraw(); });
  if (window.ResizeObserver) new ResizeObserver(() => { layout(); redraw(); }).observe(hero);
})();
