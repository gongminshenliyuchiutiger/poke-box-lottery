/**
 * 拍照與錄影工作室模組
 * 支援指定尺寸（1:1, 9:16, 16:9 或自訂 px）、構圖預覽框、PNG 拍照、手動 WebM 錄影與一鍵 360° 旋轉短片
 */
export class CaptureStudio {
  constructor({ renderer, sound, onStatusChange, on360Progress }) {
    this.renderer = renderer;
    this.sound = sound;
    this.onStatusChange = onStatusChange;
    this.on360Progress = on360Progress;

    this.targetWidth = 1080;
    this.targetHeight = 1080;
    this.isRecording = false;
    this.is360Recording = false;
    this.mediaRecorder = null;
    this.recordedChunks = [];
    this.rafId = null;

    this.offscreenCanvas = document.createElement('canvas');
    this.offscreenCtx = this.offscreenCanvas.getContext('2d');

    this.overlayEl = document.getElementById('composition-overlay');
    this.frameEl = document.getElementById('composition-frame');
    this.labelEl = document.getElementById('composition-label');
  }

  setDimensions(w, h) {
    this.targetWidth = Math.max(320, Math.min(3840, Number(w) || 1080));
    this.targetHeight = Math.max(320, Math.min(3840, Number(h) || 1080));
    this.updatePreviewFrame();
  }

  setPreviewVisible(visible) {
    if (visible) {
      this.overlayEl.classList.remove('hidden');
      this.updatePreviewFrame();
    } else {
      this.overlayEl.classList.add('hidden');
    }
  }

  updatePreviewFrame() {
    if (this.overlayEl.classList.contains('hidden')) return;
    const maxW = window.innerWidth * 0.78;
    const maxH = window.innerHeight * 0.72;
    const ratio = this.targetWidth / this.targetHeight;

    let displayW = maxW;
    let displayH = displayW / ratio;
    if (displayH > maxH) {
      displayH = maxH;
      displayW = displayH * ratio;
    }

    this.frameEl.style.width = `${Math.round(displayW)}px`;
    this.frameEl.style.height = `${Math.round(displayH)}px`;
    this.labelEl.textContent = `${this.targetWidth} × ${this.targetHeight} px`;
  }

  /**
   * 將主 WebGL 畫布依目標比例置中裁切繪製至離屏 Canvas
   */
  drawToOffscreen() {
    const src = this.renderer.domElement;
    this.offscreenCanvas.width = this.targetWidth;
    this.offscreenCanvas.height = this.targetHeight;

    const srcRatio = src.width / src.height;
    const dstRatio = this.targetWidth / this.targetHeight;

    let sx = 0, sy = 0, sWidth = src.width, sHeight = src.height;
    if (srcRatio > dstRatio) {
      sWidth = src.height * dstRatio;
      sx = (src.width - sWidth) / 2;
    } else {
      sHeight = src.width / dstRatio;
      sy = (src.height - sHeight) / 2;
    }

    this.offscreenCtx.clearRect(0, 0, this.targetWidth, this.targetHeight);
    this.offscreenCtx.drawImage(
      src,
      sx, sy, sWidth, sHeight,
      0, 0, this.targetWidth, this.targetHeight
    );
  }

  takePhoto() {
    this.drawToOffscreen();
    this.sound.playShutter();
    const url = this.offscreenCanvas.toDataURL('image/png');
    this.downloadFile(url, `poke-box-photo-${Date.now()}.png`);
    this.onStatusChange(`已成功拍攝 ${this.targetWidth}×${this.targetHeight} PNG 照片。`);
  }

  startRecorder(filenamePrefix) {
    this.drawToOffscreen();
    const stream = this.offscreenCanvas.captureStream(30);
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';

    this.recordedChunks = [];
    this.mediaRecorder = new MediaRecorder(stream, { mimeType });

    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        this.recordedChunks.push(e.data);
      }
    };

    this.mediaRecorder.onstop = () => {
      const blob = new Blob(this.recordedChunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      this.downloadFile(url, `${filenamePrefix}-${Date.now()}.webm`);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      this.onStatusChange('影片錄製完成並已自動下載！');
    };

    this.mediaRecorder.start(100);
    this.isRecording = true;

    const pump = () => {
      if (!this.isRecording) return;
      this.drawToOffscreen();
      this.rafId = requestAnimationFrame(pump);
    };
    pump();
  }

  stopRecorder() {
    if (!this.isRecording) return;
    this.isRecording = false;
    this.is360Recording = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }
  }

  toggleManualRecord() {
    if (this.isRecording) {
      this.stopRecorder();
      return false;
    }
    this.startRecorder('poke-box-video');
    this.onStatusChange('正在錄製 WebM 影片中... 可隨時點擊停止。');
    return true;
  }

  /**
   * 一鍵錄製 360° 旋轉展示短片（約 4 秒環繞一圈）
   */
  record360() {
    if (this.isRecording) return;
    this.is360Recording = true;
    this.startRecorder('poke-box-360');
    this.onStatusChange('正在錄製 360° 環繞展示短片...');

    const duration = 4000;
    const startTime = performance.now();
    const tick360 = (now) => {
      if (!this.is360Recording) return;
      const progress = Math.min(1, (now - startTime) / duration);
      this.on360Progress(progress);
      if (progress < 1) {
        requestAnimationFrame(tick360);
      } else {
        this.stopRecorder();
        this.on360Progress(null);
      }
    };
    requestAnimationFrame(tick360);
  }

  downloadFile(url, filename) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
}
