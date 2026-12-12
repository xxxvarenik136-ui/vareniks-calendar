/**
 * Snowflakes — снежинки под курсором при клике.
 *
 * Спрайт-лист: effects/fx_snowflakes_1.png (effect v2)
 * 192×192, 9×6 кадров, 54 кадра, 60 fps, 0.9 c.
 * Рисуется уменьшенным (scale), чтобы эффект был аккуратным.
 *
 * Рисуем на одном полноэкранном canvas (pointer-events: none),
 * поэтому эффект не мешает кликам и может играть в любом месте UI.
 */
CalendarPlugins.register({
  id: 'snowflakes',
  name: 'Снежинки',

  EFFECT: {
    sheet: 'effects/fx_snowflakes_1.png',
    frameWidth: 192,
    frameHeight: 192,
    cols: 9,
    rows: 6,
    frames: 54,
    fps: 60,
    duration: 900, // мс
    scale: 0.4,    // маленький эффект: ~77×77 вместо 192×192
  },
  MAX_EFFECTS: 12,

  init() {
    this.effects = [];
    this.raf = null;
    this.cleanupTimer = null;
    this.ready = false;

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'snowflakes-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(this.canvas);
    this.ctx2d = this.canvas.getContext('2d');

    this.sheet = new Image();
    this.sheet.addEventListener('load', () => { this.ready = true; });
    this.sheet.addEventListener('error', () => {
      console.error('[plugin:snowflakes] не удалось загрузить', this.EFFECT.sheet);
    });
    this.sheet.src = this.EFFECT.sheet;

    this._onPointerDown = (e) => {
      if (!this.isActive() || !this.ready) return;
      this.burst(e.clientX, e.clientY);
    };
    this._onResize = () => this.resize();
    this._loop = (now) => this.frame(now);

    // capture — эффект играет даже там, где обработчики останавливают всплытие
    document.addEventListener('pointerdown', this._onPointerDown, true);
    window.addEventListener('resize', this._onResize);
    this.resize();
  },

  isActive() { return this.enabled !== false; },

  onEnabledChange(enabled) {
    if (enabled) return;
    this.effects = [];
    clearTimeout(this.cleanupTimer);
    this.cleanupTimer = null;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
    if (this.canvas) this.canvas.classList.remove('is-on');
    if (this.ctx2d) this.ctx2d.clearRect(0, 0, this.w || 0, this.h || 0);
  },

  resize() {
    if (!this.canvas) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = window.devicePixelRatio || 1;

    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  },

  burst(x, y) {
    if (this.effects.length >= this.MAX_EFFECTS) this.effects.shift();
    this.effects.push({ x, y, start: performance.now() });
    this.canvas.classList.add('is-on');
    if (!this.raf) this.raf = requestAnimationFrame(this._loop);
    this.scheduleCleanup();
  },

  /** Страховка: убирает эффект, даже если requestAnimationFrame приостановлен */
  scheduleCleanup() {
    clearTimeout(this.cleanupTimer);
    this.cleanupTimer = setTimeout(() => {
      const now = performance.now();
      this.effects = this.effects.filter((fx) => now - fx.start < this.EFFECT.duration);
      if (this.effects.length) {
        this.scheduleCleanup();
        return;
      }
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = null;
      this.cleanupTimer = null;
      this.ctx2d.clearRect(0, 0, this.w, this.h);
      this.canvas.classList.remove('is-on');
    }, this.EFFECT.duration + 150);
  },

  frame(now) {
    const e = this.EFFECT;
    const frameMs = 1000 / e.fps;
    const cols = e.cols;
    const drawW = e.frameWidth * e.scale;
    const drawH = e.frameHeight * e.scale;

    this.ctx2d.clearRect(0, 0, this.w, this.h);

    for (const fx of this.effects) {
      const elapsed = now - fx.start;
      const index = Math.min(e.frames - 1, Math.floor(elapsed / frameMs));
      const sx = (index % cols) * e.frameWidth;
      const sy = Math.floor(index / cols) * e.frameHeight;

      this.ctx2d.drawImage(
        this.sheet,
        sx, sy, e.frameWidth, e.frameHeight,
        Math.round(fx.x - drawW / 2),
        Math.round(fx.y - drawH / 2),
        drawW, drawH
      );
    }

    this.effects = this.effects.filter((fx) => now - fx.start < e.duration);

    if (this.effects.length) {
      this.raf = requestAnimationFrame(this._loop);
    } else {
      this.raf = null;
      clearTimeout(this.cleanupTimer);
      this.cleanupTimer = null;
      this.ctx2d.clearRect(0, 0, this.w, this.h);
      this.canvas.classList.remove('is-on');
    }
  },
});
