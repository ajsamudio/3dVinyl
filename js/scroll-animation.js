/* ============================================================
   VINYL 3D — Apple-Style Scroll Canvas Animation
   192 frames, pinned canvas, scroll-driven playback

   Optimisations over v1:
   ① WebP frames (~94 % smaller than PNG: 472 MB → 28 MB)
   ② Priority batch loading — first 10 frames load instantly
      so the loader disappears fast; remaining frames trickle
      in behind the scenes while the user can already interact.
   ③ img.decode() pipeline — decoded off-main-thread before
      being placed into the images[] array, preventing jank.
   ④ Parallel fetch batches (BATCH_SIZE concurrent requests)
      to saturate the browser's connection pool without flooding.
   ⑤ Nearest-loaded fallback — if the user scrolls to a frame
      not yet decoded, we draw the closest available one.
   ============================================================ */

(function () {
  'use strict';

  const FRAME_COUNT  = 192;
  const FRAME_PATH   = (n) => `images/frames-webp/frame_${String(n).padStart(4, '0')}.webp`;
  const CANVAS_RATIO = 16 / 9; // 1920 × 1080

  // How many images to fetch in parallel after the priority batch
  const BATCH_SIZE   = 8;
  // Frames to load first — gives near-instant loader dismissal
  const PRIORITY_FRAMES = 12;

  /* ── DOM refs ──────────────────────────────────────────────── */
  const section  = document.querySelector('.hero-scroll-section');
  const canvas   = document.querySelector('#vinyl-canvas');
  const loadBar  = document.querySelector('.hero-load-bar');
  const loadWrap = document.querySelector('.hero-loader');

  if (!section || !canvas) return;

  const ctx    = canvas.getContext('2d', { alpha: false });
  const images = new Array(FRAME_COUNT).fill(null);
  let loadedCount  = 0;
  let currentFrame = 0;
  let raf          = null;
  let allLoaded    = false;

  /* ── Resize canvas to fill viewport (maintain aspect) ──────── */
  function resizeCanvas() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // On mobile portrait, fill the full viewport — drawFrame will center-crop
    if (vw < 768 && vh > vw) {
      canvas.width  = vw;
      canvas.height = vh;
    } else {
      let w = vw;
      let h = vw / CANVAS_RATIO;

      if (h > vh) {
        h = vh;
        w = vh * CANVAS_RATIO;
      }

      canvas.width  = Math.round(w);
      canvas.height = Math.round(h);
    }

    drawFrame(currentFrame);
  }

  /* ── Find closest loaded frame to index ────────────────────── */
  function nearestLoaded(index) {
    if (images[index]) return index;
    for (let d = 1; d < FRAME_COUNT; d++) {
      if (index - d >= 0 && images[index - d]) return index - d;
      if (index + d < FRAME_COUNT && images[index + d]) return index + d;
    }
    return -1;
  }

  /* ── Draw a specific frame ──────────────────────────────────── */
  function drawFrame(index) {
    const safeIndex = images[index] ? index : nearestLoaded(index);
    if (safeIndex < 0) return;

    const img = images[safeIndex];

    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const cr = canvas.width / canvas.height;
    const ir = iw / ih;

    let sx = 0, sy = 0, sw = iw, sh = ih;

    if (cr > ir) {
      sh = iw / cr;
      sy = (ih - sh) / 2;
    } else {
      sw = ih * cr;
      sx = (iw - sw) / 2;
    }

    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  }

  /* ── Scroll handler ─────────────────────────────────────────── */
  function onScroll() {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = null;

      const rect      = section.getBoundingClientRect();
      const sectionH  = section.offsetHeight;
      const viewH     = window.innerHeight;

      const scrolled   = -rect.top;
      const scrollable = sectionH - viewH;

      const progress   = Math.max(0, Math.min(1, scrolled / scrollable));
      const frameIndex = Math.min(
        FRAME_COUNT - 1,
        Math.round(progress * (FRAME_COUNT - 1))
      );

      if (frameIndex !== currentFrame) {
        currentFrame = frameIndex;
        drawFrame(currentFrame);
      }

      updateTextParallax(progress);
    });
  }

  /* ── Text Parallax layers ───────────────────────────────────── */
  function updateTextParallax(p) {
    const intro = document.querySelector('.hero-text-intro');
    if (intro) {
      const alpha = p < 0.2 ? 1 : Math.max(0, 1 - (p - 0.2) / 0.15);
      const y     = p * -80;
      intro.style.opacity   = alpha;
      // Preserve both X centering and the CSS vertical -50% offset
      intro.style.transform = `translateX(-50%) translateY(calc(-50% + ${y}px))`;
    }

    const mid = document.querySelector('.hero-text-mid');
    if (mid) {
      const fadeIn  = Math.max(0, Math.min(1, (p - 0.3) / 0.2));
      const fadeOut = Math.max(0, 1 - Math.max(0, (p - 0.6) / 0.15));
      const alpha   = fadeIn * fadeOut;
      mid.style.opacity   = alpha;
      // Preserve X centering alongside the Y parallax
      mid.style.transform = `translateX(-50%) translateY(${(1 - fadeIn) * 40}px)`;
    }

    const end = document.querySelector('.hero-text-end');
    if (end) {
      const alpha = Math.max(0, Math.min(1, (p - 0.75) / 0.2));
      end.style.opacity   = alpha;
      // Preserve X centering alongside the Y parallax
      end.style.transform = `translateX(-50%) translateY(${(1 - alpha) * 30}px)`;
    }

    const hint = document.querySelector('.hero-scroll-hint');
    if (hint) {
      hint.style.opacity = Math.max(0, 1 - p * 10);
    }
  }

  /* ── Load a single frame, returns a Promise ─────────────────── */
  function loadFrame(i) {
    return new Promise((resolve) => {
      const img = new Image();
      img.src = FRAME_PATH(i + 1);

      img.decode()
        .then(() => {
          images[i] = img;
          loadedCount++;

          const pct = loadedCount / FRAME_COUNT;
          if (loadBar) loadBar.style.width = (pct * 100) + '%';

          // Redraw if this is the current (or nearest) target frame
          if (i === currentFrame || nearestLoaded(currentFrame) === i) {
            drawFrame(currentFrame);
          }

          resolve();
        })
        .catch(() => {
          // Count failures so we still reach 100 %
          loadedCount++;
          if (loadBar) loadBar.style.width = (loadedCount / FRAME_COUNT * 100) + '%';
          resolve();
        });
    });
  }

  /* ── Load frames in parallel batches ───────────────────────── */
  async function loadBatch(indices) {
    for (let i = 0; i < indices.length; i += BATCH_SIZE) {
      const chunk = indices.slice(i, i + BATCH_SIZE);
      await Promise.all(chunk.map(loadFrame));
    }
  }

  /* ── Main preload orchestration ─────────────────────────────── */
  async function preload() {
    // Phase 1: load first N frames synchronously — dismisses loader fast
    const priorityIndices = Array.from({ length: PRIORITY_FRAMES }, (_, i) => i);
    await loadBatch(priorityIndices);

    // First frames ready — show canvas, hide loader
    resizeCanvas();
    drawFrame(0);
    onAllLoaded();

    // Phase 2: load the rest in batches without blocking interaction
    const restIndices = Array.from(
      { length: FRAME_COUNT - PRIORITY_FRAMES },
      (_, i) => i + PRIORITY_FRAMES
    );
    await loadBatch(restIndices);

    allLoaded = true;
  }

  /* ── After priority frames loaded ───────────────────────────── */
  function onAllLoaded() {
    if (loadWrap) {
      loadWrap.style.opacity = '0';
      setTimeout(() => { loadWrap.style.display = 'none'; }, 500);
    }
    onScroll();
  }

  /* ── Init ───────────────────────────────────────────────────── */
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas, { passive: true });
  window.addEventListener('scroll', onScroll,     { passive: true });

  preload();

})();
