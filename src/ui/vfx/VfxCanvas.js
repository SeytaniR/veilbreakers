/**
 * @fileoverview Fixed-pool 60+ FPS Canvas 2D VFX renderer for combat cards and impacts.
 * Uses pre-allocated particle and floating-text pools to avoid GC stutters on mobile.
 */

const PARTICLE_POOL_SIZE = 180;
const TEXT_POOL_SIZE = 24;

const VFX_COLORS = {
  salt_blast: '#ece6d8',
  silver_slash: '#b8c4d4',
  iron_ward: '#8e9aaf',
  veil_spark: '#3ec2b2',
  arcane_sigil: '#e29b38',
  holy_flare: '#f5d27a',
  heal_pulse: '#5cd68d',
  blood_claw: '#c83746',
  monster_hit: '#c83746'
};

export class VfxCanvas {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {import('../../core/events/EventBus.js').EventBus} eventBus
   */
  constructor(canvas, eventBus) {
    /** @type {HTMLCanvasElement} */
    this.canvas = canvas;
    /** @type {CanvasRenderingContext2D|null} */
    this.ctx = canvas.getContext('2d');
    /** @type {import('../../core/events/EventBus.js').EventBus} */
    this.eventBus = eventBus;
    /** @type {number} */
    this.width = 300;
    /** @type {number} */
    this.height = 200;
    /** @type {boolean} */
    this.running = false;
    /** @type {number} */
    this.rafId = 0;
    /** @type {number} */
    this.lastTs = 0;

    this.particles = Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
      active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#e29b38'
    }));
    this.texts = Array.from({ length: TEXT_POOL_SIZE }, () => ({
      active: false, x: 0, y: 0, vy: -30, life: 0, maxLife: 0.8, text: '', color: '#ece6d8', scale: 1
    }));

    this.unsubs = [
      this.eventBus.on('combat:card', ({ amount, isWeakness, vfxType }) => {
        const color = VFX_COLORS[vfxType] || '#e29b38';
        this.spawnBurst(this.width * 0.5, this.height * 0.28, color, isWeakness ? 22 : 12);
        const label = isWeakness ? `-${amount}!` : `${amount}`;
        this.spawnText(this.width * (0.44 + Math.random() * 0.14), this.height * 0.25, label, isWeakness ? '#e29b38' : color, isWeakness ? 1.25 : 1);
      }),
      this.eventBus.on('combat:monsterHit', ({ amount }) => {
        this.spawnBurst(this.width * 0.5, this.height * 0.72, '#c83746', 14);
        this.spawnText(this.width * (0.35 + Math.random() * 0.3), this.height * 0.68, `-${amount}`, '#c83746', 1.05);
      })
    ];

    this.onResize = () => this.resize();
    this.onVisibility = () => {
      if (document.hidden) this.pause();
      else this.start();
    };
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.resize();
  }

  /**
   * Resizes backing store capped at DPR <= 2 for crisp mobile 60 FPS performance.
   * @returns {void}
   */
  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = rect.width;
    this.height = rect.height;
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    if (this.ctx) {
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  /**
   * Spawns particles from pre-allocated pool.
   * @param {number} x
   * @param {number} y
   * @param {string} color
   * @param {number} count
   * @returns {void}
   */
  spawnBurst(x, y, color, count) {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      const angle = Math.random() * Math.PI * 2;
      const speed = 35 + Math.random() * 110;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.maxLife = 0.35 + Math.random() * 0.35;
      p.life = p.maxLife;
      p.size = 2 + Math.random() * 3;
      p.color = color;
      spawned++;
    }
  }

  /**
   * Spawns a floating combat number from pre-allocated pool.
   * @param {number} x
   * @param {number} y
   * @param {string} text
   * @param {string} color
   * @param {number} scale
   * @returns {void}
   */
  spawnText(x, y, text, color, scale = 1) {
    for (let i = 0; i < this.texts.length; i++) {
      const t = this.texts[i];
      if (t.active) continue;
      t.active = true;
      t.x = x;
      t.y = y;
      t.vy = -38;
      t.maxLife = 0.75;
      t.life = 0.75;
      t.text = text;
      t.color = color;
      t.scale = scale;
      return;
    }
  }

  /** @returns {void} */
  start() {
    if (this.running) return;
    this.running = true;
    this.lastTs = performance.now();
    const frame = (ts) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
      this.lastTs = ts;
      this.stepAndRender(dt);
      this.rafId = requestAnimationFrame(frame);
    };
    this.rafId = requestAnimationFrame(frame);
  }

  /** @returns {void} */
  pause() {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }

  /**
   * Updates pooled VFX and draws active entries.
   * @param {number} dt
   * @returns {void}
   */
  stepAndRender(dt) {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.clearRect(0, 0, this.width, this.height);

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 90 * dt;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }

    ctx.textAlign = 'center';
    for (let i = 0; i < this.texts.length; i++) {
      const t = this.texts[i];
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        continue;
      }
      t.y += t.vy * dt;
      ctx.globalAlpha = Math.max(0, t.life / t.maxLife);
      ctx.font = `bold ${Math.round(16 * t.scale)}px Georgia, serif`;
      ctx.fillStyle = '#050407';
      ctx.fillText(t.text, t.x + 1.5, t.y + 1.5);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  /** @returns {void} */
  destroy() {
    this.pause();
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    for (const unsub of this.unsubs) unsub();
  }
}
