/**
 * Web Audio API 演算法音樂與物理音效合成器（零外部音檔依賴）
 * 於使用者首次互動時自動喚醒 AudioContext，支援 BGM 與 SFX 獨立開關
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.bgmEnabled = true;
    this.sfxEnabled = true;
    this.bgmTimer = null;
    this.stepIndex = 0;
    this.unlocked = false;

    // 輕快柔和的循環旋律（C 大調五聲音階 + 和弦進行）
    this.melodyNotes = [
      523.25, 659.25, 783.99, 659.25,
      587.33, 698.46, 880.00, 783.99,
      523.25, 659.25, 1046.50, 783.99,
      659.25, 587.33, 523.25, 0
    ];
  }

  /**
   * 首次互動時喚醒 AudioContext
   */
  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.unlocked) {
      this.unlocked = true;
      if (this.bgmEnabled) {
        this.startBgm();
      }
    }
  }

  setBgmEnabled(enabled) {
    this.bgmEnabled = enabled;
    if (enabled) {
      this.unlock();
      this.startBgm();
    } else {
      this.stopBgm();
    }
  }

  setSfxEnabled(enabled) {
    this.sfxEnabled = enabled;
  }

  startBgm() {
    if (this.bgmTimer || !this.ctx || !this.bgmEnabled) return;
    this.bgmTimer = setInterval(() => {
      if (!this.bgmEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const freq = this.melodyNotes[this.stepIndex % this.melodyNotes.length];
      this.stepIndex += 1;
      if (freq > 0) {
        this.playTone(freq, 0.24, 'triangle', 0.035);
      }
    }, 340);
  }

  stopBgm() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  playTone(freq, duration, type = 'sine', volume = 0.08, slideTo = null) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playClick() {
    if (!this.sfxEnabled) return;
    this.unlock();
    this.playTone(680, 0.06, 'sine', 0.06, 420);
  }

  /**
   * 戳破紙膜與中獎和弦音效
   */
  playPoke(isPrize = true) {
    if (!this.sfxEnabled) return;
    this.unlock();
    // 紙張破裂短促白噪音
    if (this.ctx && this.ctx.state === 'running') {
      const now = this.ctx.currentTime;
      const bufferSize = Math.floor(this.ctx.sampleRate * 0.09);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1400;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      noise.start(now);
    }

    if (isPrize) {
      setTimeout(() => this.playTone(523.25, 0.14, 'triangle', 0.08), 55);
      setTimeout(() => this.playTone(659.25, 0.14, 'triangle', 0.08), 115);
      setTimeout(() => this.playTone(783.99, 0.22, 'triangle', 0.09), 175);
    }
  }

  /**
   * 拍照快門聲
   */
  playShutter() {
    if (!this.sfxEnabled) return;
    this.unlock();
    this.playTone(1200, 0.05, 'square', 0.05, 300);
    setTimeout(() => this.playTone(900, 0.04, 'triangle', 0.05, 500), 45);
  }

  /**
   * 高壓臨界爆裂衝擊聲
   */
  playBurst() {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // 低頻衝擊波
    this.playTone(160, 0.45, 'sawtooth', 0.18, 32);

    // 爆破雜訊
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.4);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.38);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
  }

  /**
   * 全部盲盒抽完時的溫暖慶祝琶音和弦
   */
  playFanfare() {
    if (!this.sfxEnabled) return;
    this.unlock();
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((freq, idx) => {
      setTimeout(() => {
        this.playTone(freq, 0.34, 'triangle', 0.085);
      }, idx * 85);
    });
  }
}
