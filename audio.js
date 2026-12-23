// Procedural horological sound engine (Web Audio API, zero external assets)
(function (global) {
  class HorologyAudio {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.lastTickAt = 0;
      this.lastClickAt = 0;
      this.lastStepAt = 0;
      this.humOsc = null;
      this.humGain = null;
      this.unlocked = false;
    }

    unlock() {
      if (this.unlocked) {
        if (this.ctx && this.ctx.state === "suspended") {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
        this.unlocked = true;

        // Subtle glass resonance drone scaled by stress-line intensity
        this.humOsc = this.ctx.createOscillator();
        this.humOsc.type = "sine";
        this.humOsc.frequency.value = 293.66; // D4 warm glass harmonic
        this.humGain = this.ctx.createGain();
        this.humGain.gain.value = 0;
        const humFilter = this.ctx.createBiquadFilter();
        humFilter.type = "lowpass";
        humFilter.frequency.value = 620;

        this.humOsc.connect(humFilter);
        humFilter.connect(this.humGain);
        this.humGain.connect(this.ctx.destination);
        this.humOsc.start();
      } catch {
        this.ctx = null;
      }
    }

    setEnabled(val) {
      this.enabled = !!val;
      if (!this.enabled && this.humGain && this.ctx) {
        this.humGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      }
    }

    // Soft pocketwatch escapement tick-tock
    playWatchTick(isTock = false) {
      if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      if (now - this.lastTickAt < 0.16) return;
      this.lastTickAt = now;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(isTock ? 1480 : 1760, now);
      osc.frequency.exponentialRampToValueAtTime(isTock ? 420 : 520, now + 0.022);

      gain.gain.setValueAtTime(0.018, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.032);
    }

    // Brass detent click when rotating a filter bezel
    playFilterClick(pitchShift = 1) {
      if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      if (now - this.lastClickAt < 0.045) return;
      this.lastClickAt = now;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(920 * pitchShift, now);
      osc.frequency.exponentialRampToValueAtTime(340 * pitchShift, now + 0.03);

      gain.gain.setValueAtTime(0.042, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.036);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.04);
    }

    // Tiny clockwork footstep for the mechanical explorer
    playExplorerStep() {
      if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      if (now - this.lastStepAt < 0.14) return;
      this.lastStepAt = now;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(620 + Math.random() * 140, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.018);

      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 1100;
      filter.Q.value = 3;

      gain.gain.setValueAtTime(0.022, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.028);
    }

    // Resonant optical ping for Pulse Scan
    playScanPing(signal) {
      if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      const base = 360 + signal * 320;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 1.48, now + 0.22);

      gain.gain.setValueAtTime(0.075, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
    }

    // Continuous subtle crystalline hum scaled by stress-line visibility
    updateResonance(signal) {
      if (!this.humGain || !this.humOsc || !this.ctx) return;
      const now = this.ctx.currentTime;
      if (!this.enabled || this.ctx.state !== "running" || signal < 0.25) {
        this.humGain.gain.setTargetAtTime(0, now, 0.12);
        return;
      }
      const norm = (signal - 0.25) / 0.75;
      this.humGain.gain.setTargetAtTime(norm * norm * 0.038, now, 0.08);
      this.humOsc.frequency.setTargetAtTime(293.66 + norm * 146.83, now, 0.1);
    }

    // Celebratory watchmaker chime chord when Phase I or II completes
    playPhaseComplete() {
      if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const t = now + idx * 0.095;
        const osc = this.ctx.createOscillator();
        const over = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);
        over.type = "triangle";
        over.frequency.setValueAtTime(freq * 2, t);

        const overGain = this.ctx.createGain();
        overGain.gain.value = 0.18;

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.095, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);

        osc.connect(gain);
        over.connect(overGain);
        overGain.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        over.start(t);
        osc.stop(t + 1.2);
        over.stop(t + 1.2);
      });
    }

    // Crisp brass detent chime when a polariscope node aligns
    playNodeLock(isSecond = false) {
      if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      const root = isSecond ? 659.25 : 523.25;
      [root, root * 1.5].forEach((freq, idx) => {
        const t = now + idx * 0.065;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.08, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.6);
      });
    }

    // Harmonic surge when both nodes align, energizing the bridge & unlocking the exit iris
    playBridgeActivate() {
      if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      const chord = [392.0, 493.88, 587.33, 783.99, 987.77];
      chord.forEach((freq, idx) => {
        const t = now + idx * 0.055;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = idx % 2 === 0 ? "triangle" : "sine";
        osc.frequency.setValueAtTime(freq * 0.96, t);
        osc.frequency.exponentialRampToValueAtTime(freq, t + 0.14);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.065, t + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.05);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 1.1);
      });
    }
  }

  global.HorologyAudio = HorologyAudio;
})(window);
