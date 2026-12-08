/**
 * @fileoverview Zero-asset procedural Web Audio API sound effects & dark ambient synthesizer.
 * Gracefully degrades to a no-op in headless/Node environments.
 */

const AUDIO_PREF_KEY = 'veilbreakers.audio.enabled.v1';

export class AudioEngine {
  /**
   * @param {import('../events/EventBus.js').EventBus|null} [eventBus]
   */
  constructor(eventBus = null) {
    /** @type {AudioContext|null} */
    this.ctx = null;
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(AUDIO_PREF_KEY) : null;
    /** @type {boolean} */
    this.enabled = saved !== 'false';
    /** @type {OscillatorNode|null} */
    this.droneOsc = null;
    /** @type {GainNode|null} */
    this.droneGain = null;

    if (eventBus) {
      this.bindEvents(eventBus);
    }
  }

  /**
   * Lazily initializes Web AudioContext after user gesture.
   * @returns {AudioContext|null}
   */
  ensureContext() {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /**
   * Toggles audio output on or off.
   * @returns {boolean} New enabled state.
   */
  toggle() {
    this.enabled = !this.enabled;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AUDIO_PREF_KEY, String(this.enabled));
    }
    if (!this.enabled) {
      this.stopDrone();
    } else {
      this.playTone(440, 0.08, 'triangle', 0.05);
    }
    return this.enabled;
  }

  /**
   * Plays a short synthesized envelope tone.
   * @param {number} freq
   * @param {number} durationSec
   * @param {'sine'|'triangle'|'sawtooth'|'square'} [type='triangle']
   * @param {number} [volume=0.08]
   * @returns {void}
   */
  playTone(freq, durationSec, type = 'triangle', volume = 0.08) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.01);
  }

  /**
   * Starts subtle low-frequency dark ambient drone if enabled.
   * @returns {void}
   */
  startDrone() {
    const ctx = this.ensureContext();
    if (!ctx || this.droneOsc) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 55;
    gain.gain.value = 0.018;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    this.droneOsc = osc;
    this.droneGain = gain;
  }

  /** @returns {void} */
  stopDrone() {
    if (this.droneOsc) {
      try { this.droneOsc.stop(); } catch { /* ignore */ }
      this.droneOsc.disconnect();
      this.droneOsc = null;
    }
    if (this.droneGain) {
      this.droneGain.disconnect();
      this.droneGain = null;
    }
  }

  /**
   * Subscribes to EventBus gameplay triggers for automatic SFX feedback.
   * @param {import('../events/EventBus.js').EventBus} eventBus
   * @returns {void}
   */
  bindEvents(eventBus) {
    eventBus.on('combat:card', ({ isWeakness }) => {
      if (isWeakness) {
        this.playTone(620, 0.14, 'sawtooth', 0.07);
        setTimeout(() => this.playTone(880, 0.16, 'triangle', 0.06), 60);
      } else {
        this.playTone(310, 0.09, 'triangle', 0.05);
      }
    });
    eventBus.on('combat:monsterHit', () => this.playTone(115, 0.12, 'sawtooth', 0.07));
    eventBus.on('investigation:clue', () => this.playTone(520, 0.14, 'sine', 0.06));
    eventBus.on('combat:victory', () => {
      this.playTone(392, 0.12, 'triangle', 0.07);
      setTimeout(() => this.playTone(587, 0.22, 'triangle', 0.07), 90);
    });
    eventBus.on('roster:death', () => this.playTone(82, 0.35, 'sawtooth', 0.09));
    eventBus.on('roster:desertion', () => this.playTone(145, 0.28, 'square', 0.05));
    eventBus.on('org:upgraded', () => this.playTone(660, 0.25, 'sine', 0.08));
  }
}
