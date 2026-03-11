/* ============================================================
   VINYL 3D — Apple-Style Scroll Canvas Animation
   192 frames, pinned canvas, scroll-driven playback
   ============================================================ */

(function () {
  'use strict';

  const FRAME_COUNT  = 192;
  const FRAME_PATH   = (n) => `images/frames/frame_${String(n).padStart(4, '0')}.png`;
  const CANVAS_RATIO = 16 / 9; // 1920 × 1080

  /* ── DOM refs ──────────────────────────────────────────────── */
  const section  = document.querySelector('.hero-scroll-section');
  const canvas   = document.querySelector('#vinyl-canvas');
  const loadBar  = document.querySelector('.hero-load-bar');
  const loadWrap = document.querySelector('.hero-loader');

  if (!section || !canvas) return;

  const ctx = canvas.getContext('2d');
  const images = new Array(FRAME_COUNT);
  let loadedCount = 0;
  let currentFrame = 0;
  let raf = null;

  /* ── Resize canvas to fill viewport (maintain aspect) ──────── */
  function resizeCanvas() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Fill viewport width; height from aspect ratio — but clamp to viewport height
    let w = vw;
    let h = vw / CANVAS_RATIO;

    if (h > vh) {
      h = vh;
      w = vh * CANVAS_RATIO;
    }

    canvas.width  = Math.round(w);
    canvas.height = Math.round(h);

    drawFrame(currentFrame);
  }

  /* ── Draw a specific frame ──────────────────────────────────── */
  function drawFrame(index) {
    const img = images[index];
    if (!img || !img.complete) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Center-crop to fill canvas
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

      const rect = section.getBoundingClientRect();
      const sectionH = section.offsetHeight;
      const viewH = window.innerHeight;

      // Scroll progress: 0 (section enters top) → 1 (section leaves bottom)
      const scrolled = -rect.top;
      const scrollable = sectionH - viewH;

      const progress = Math.max(0, Math.min(1, scrolled / scrollable));
      const frameIndex = Math.min(
        FRAME_COUNT - 1,
        Math.round(progress * (FRAME_COUNT - 1))
      );

      if (frameIndex !== currentFrame) {
        currentFrame = frameIndex;
        drawFrame(currentFrame);
      }

      // Drive text parallax inside the section
      updateTextParallax(progress);
    });
  }

  /* ── Text Parallax layers ───────────────────────────────────── */
  function updateTextParallax(p) {
    // Intro text: visible 0–0.2, fades out 0.2–0.35
    const intro = document.querySelector('.hero-text-intro');
    if (intro) {
      const alpha = p < 0.2 ? 1 : Math.max(0, 1 - (p - 0.2) / 0.15);
      const y = p * -80;
      intro.style.opacity = alpha;
      intro.style.transform = `translateY(${y}px)`;
    }

    // Middle text: fades in 0.3–0.5, out 0.6–0.75
    const mid = document.querySelector('.hero-text-mid');
    if (mid) {
      const fadeIn  = Math.max(0, Math.min(1, (p - 0.3) / 0.2));
      const fadeOut = Math.max(0, 1 - Math.max(0, (p - 0.6) / 0.15));
      const alpha   = fadeIn * fadeOut;
      mid.style.opacity = alpha;
      mid.style.transform = `translateY(${(1 - fadeIn) * 40}px)`;
    }

    // Final text: fades in at 0.75+
    const end = document.querySelector('.hero-text-end');
    if (end) {
      const alpha = Math.max(0, Math.min(1, (p - 0.75) / 0.2));
      end.style.opacity = alpha;
      end.style.transform = `translateY(${(1 - alpha) * 30}px)`;
    }

    // Scroll hint: fade out early
    const hint = document.querySelector('.hero-scroll-hint');
    if (hint) {
      hint.style.opacity = Math.max(0, 1 - p * 10);
    }
  }

  /* ── Preload all frames ─────────────────────────────────────── */
  function preload() {
    for (let i = 0; i < FRAME_COUNT; i++) {
      const img = new Image();
      img.src = FRAME_PATH(i + 1);

      img.onload = () => {
        images[i] = img;
        loadedCount++;

        // Update load bar
        const pct = loadedCount / FRAME_COUNT;
        if (loadBar) loadBar.style.width = (pct * 100) + '%';

        // Draw first frame immediately
        if (i === 0) {
          resizeCanvas();
          drawFrame(0);
        }

        // All loaded
        if (loadedCount === FRAME_COUNT) {
          onAllLoaded();
        }
      };

      img.onerror = () => {
        loadedCount++;
        images[i] = null;
        if (loadedCount === FRAME_COUNT) onAllLoaded();
      };
    }
  }

  /* ── After all frames loaded ────────────────────────────────── */
  function onAllLoaded() {
    if (loadWrap) {
      loadWrap.style.opacity = '0';
      setTimeout(() => {
        loadWrap.style.display = 'none';
      }, 500);
    }

    // Trigger initial scroll position
    onScroll();
  }

  /* ── Init ───────────────────────────────────────────────────── */
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });

  // Kick off progressive load — high priority first frame, rest in order
  preload();

})();
