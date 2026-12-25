import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/**
 * 4 種溫潤木質調盒身配色
 */
export const WOOD_PALETTES = [
  { name: '淺橡木原色', body: '#d4a373', grain: '#b07d4f', divider: '#e9c46a', foilBg: '#fef3c7', foilAccent: '#d97706' },
  { name: '焦糖檜木色', body: '#bc6c25', grain: '#8c4a12', divider: '#dda15e', foilBg: '#ffedd5', foilAccent: '#ea580c' },
  { name: '深胡桃木色', body: '#6f4e37', grain: '#4a3222', divider: '#c99e67', foilBg: '#f5ebe0', foilAccent: '#92400e' },
  { name: '橄欖松木色', body: '#606c38', grain: '#3f4a22', divider: '#a3b18a', foilBg: '#ecfccb', foilAccent: '#4d7c0f' }
];

const THEME_CONFIGS = {
  retro: {
    bgs: ['#fef3c7', '#fde68a', '#fed7aa', '#ffedd5'],
    accents: ['#e76f51', '#2a9d8f', '#d97706', '#b56576']
  },
  xmas: {
    bgs: ['#fee2e2', '#dcfce7', '#fef3c7'],
    accents: ['#dc2626', '#16a34a', '#ca8a04']
  },
  kraft: {
    bgs: ['#e6ccb2', '#ddb892', '#ede0d4'],
    accents: ['#7f5539', '#9c6644', '#b08968']
  },
  animal: {
    bgs: ['#fef9c3', '#e0f2fe', '#fce7f3', '#dcfce7'],
    accents: ['#f59e0b', '#0284c7', '#ec4899', '#22c55e']
  }
};

/**
 * 程序化產生高畫質木紋材質貼圖與對應凹凸貼圖 (512x512)
 */
export function createWoodMaterialMaps(baseHex, grainHex) {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#c8c8c8';
  bctx.fillRect(0, 0, size, size);

  // 主要曲線木紋與凹凸溝槽
  for (let i = 0; i < 68; i++) {
    const y = (i / 68) * size;
    const lw = 1.2 + (i % 4) * 0.9;
    const amp1 = Math.sin(i * 0.7) * 9;
    const amp2 = Math.cos(i * 0.5) * 9;

    ctx.beginPath();
    ctx.strokeStyle = grainHex;
    ctx.globalAlpha = 0.14 + (i % 3) * 0.06;
    ctx.lineWidth = lw;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(size * 0.33, y + amp1, size * 0.66, y - amp2, size, y);
    ctx.stroke();

    bctx.beginPath();
    bctx.strokeStyle = i % 2 === 0 ? '#7a7a7a' : '#969696';
    bctx.globalAlpha = 0.45;
    bctx.lineWidth = lw;
    bctx.moveTo(0, y);
    bctx.bezierCurveTo(size * 0.33, y + amp1, size * 0.66, y - amp2, size, y);
    bctx.stroke();
  }

  // 細微木質導管短紋
  ctx.globalAlpha = 0.12;
  bctx.globalAlpha = 0.25;
  for (let j = 0; j < 260; j++) {
    const x = (Math.sin(j * 12.9898) * 0.5 + 0.5) * size;
    const y = (Math.cos(j * 78.233) * 0.5 + 0.5) * size;
    const len = 10 + (j % 24);
    ctx.fillStyle = grainHex;
    ctx.fillRect(x, y, len, 1.2);
    bctx.fillStyle = '#5c5c5c';
    bctx.fillRect(x, y, len, 1.2);
  }
  ctx.globalAlpha = 1;
  bctx.globalAlpha = 1;

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 8;

  return { map, bumpMap };
}

export function createWoodTexture(baseHex, grainHex) {
  return createWoodMaterialMaps(baseHex, grainHex).map;
}

let sharedPaperBumpTex = null;
function getSharedPaperBumpTexture() {
  if (sharedPaperBumpTex) return sharedPaperBumpTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#b4b4b4';
  ctx.fillRect(0, 0, 256, 256);

  // 手作和紙微纖維紋理
  for (let i = 0; i < 480; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const len = 4 + Math.random() * 14;
    const angle = Math.random() * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(90,90,90,0.2)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }

  sharedPaperBumpTex = new THREE.CanvasTexture(canvas);
  sharedPaperBumpTex.wrapS = THREE.RepeatWrapping;
  sharedPaperBumpTex.wrapT = THREE.RepeatWrapping;
  sharedPaperBumpTex.userData = { shared: true };
  return sharedPaperBumpTex;
}

let sharedContactShadowTex = null;
function getSharedContactShadowTexture() {
  if (sharedContactShadowTex) return sharedContactShadowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 30, 128, 128, 126);
  grad.addColorStop(0, 'rgba(32, 18, 8, 0.42)');
  grad.addColorStop(0.65, 'rgba(32, 18, 8, 0.16)');
  grad.addColorStop(1, 'rgba(32, 18, 8, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  sharedContactShadowTex = new THREE.CanvasTexture(canvas);
  sharedContactShadowTex.userData = { shared: true };
  return sharedContactShadowTex;
}

/**
 * 產生單格封面封膜貼圖（支援 4 種主題 + 自訂上傳封面圖片自動切格 + 撕裂破洞）
 */
function createFoilCellTexture({ cellNumber, col, row, cols, rows, theme, customImage, cellCustomImage, mascotImage, poked }) {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const cfg = THEME_CONFIGS[theme] || THEME_CONFIGS.retro;
  const bgHex = cfg.bgs[(cellNumber - 1) % cfg.bgs.length];
  const accentHex = cfg.accents[(cellNumber - 1) % cfg.accents.length];

  if (cellCustomImage) {
    // 單格專屬上傳封面圖片（優先於整面主題）
    ctx.drawImage(cellCustomImage, 0, 0, 160, 160);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 154, 154);

    if (!poked) {
      ctx.fillStyle = 'rgba(44, 29, 19, 0.72)';
      ctx.beginPath();
      ctx.arc(28, 28, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fffbeb';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(cellNumber).padStart(2, '0'), 28, 28);
    }
  } else if (theme === 'custom' && customImage) {
    // 將整張封面圖片依格子位置切割繪製
    const sw = customImage.width / cols;
    const sh = customImage.height / rows;
    ctx.drawImage(customImage, col * sw, row * sh, sw, sh, 0, 0, 160, 160);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 156, 156);

    if (!poked) {
      ctx.fillStyle = 'rgba(44, 29, 19, 0.65)';
      ctx.beginPath();
      ctx.arc(32, 32, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fffbeb';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(cellNumber).padStart(2, '0'), 32, 32);
    }
  } else {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 160, 160);

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 144, 144);

    if (!poked) {
      ctx.fillStyle = accentHex;
      ctx.globalAlpha = 0.16;
      ctx.beginPath();
      ctx.arc(80, 84, 50, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      const mw = mascotImage ? (mascotImage.naturalWidth || mascotImage.width || 0) : 0;
      const mh = mascotImage ? (mascotImage.naturalHeight || mascotImage.height || 0) : 0;
      const hasMascot = Boolean(mascotImage && mw > 0 && mh > 0);
      if (hasMascot) {
        const maxSide = 46;
        const ratio = mw / mh;
        const dw = ratio >= 1 ? maxSide : maxSide * ratio;
        const dh = ratio >= 1 ? maxSide / ratio : maxSide;
        ctx.drawImage(mascotImage, 80 - dw / 2, 46 - dh / 2, dw, dh);
      }

      ctx.fillStyle = '#3f2a1d';
      ctx.font = 'bold 42px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(cellNumber).padStart(2, '0'), 80, hasMascot ? 103 : 80);
    }
  }

  if (poked) {
    // 挖空中央不規則鋸齒破洞
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    const cx = 80, cy = 80;
    const spikes = 14;
    for (let i = 0; i <= spikes; i++) {
      const angle = (i / spikes) * Math.PI * 2;
      const r = i % 2 === 0 ? 56 : 38;
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { tex, flapColor: bgHex };
}

/**
 * 3D 手指真實戳破動畫控制器
 * 模擬手指從上方快速下壓戳穿紙膜，並帶出回彈手感
 */
export class PokeFingerEffect {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;

    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xf6c7a8,
      roughness: 0.52,
      metalness: 0.04
    });

    // 手指本體（微傾角度，指尖朝下）
    const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.58, 8, 14), skinMat);
    finger.position.y = 0.36;
    finger.castShadow = true;
    this.group.add(finger);

    // 指甲細節
    const nail = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.12, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xfde8dc, roughness: 0.3 })
    );
    nail.position.set(0, 0.1, 0.095);
    this.group.add(nail);

    this.group.rotation.x = 0.22;
    scene.add(this.group);

    this.active = false;
    this.elapsed = 0;
    this.targetPos = new THREE.Vector3();
    this.impactFired = false;
    this.onImpact = null;
  }

  trigger(worldPos, onImpact) {
    this.targetPos.copy(worldPos);
    this.group.position.set(worldPos.x, worldPos.y + 1.35, worldPos.z + 0.12);
    this.group.visible = true;
    this.active = true;
    this.elapsed = 0;
    this.impactFired = false;
    this.onImpact = onImpact;
  }

  update(dt) {
    if (!this.active) return;
    this.elapsed += dt;

    const strikeDur = 0.09; // 90ms 快速戳下
    const holdDur = 0.16;
    const retractDur = 0.18;

    if (this.elapsed < strikeDur) {
      const t = this.elapsed / strikeDur;
      const ease = t * t; // 加速下戳
      this.group.position.y = THREE.MathUtils.lerp(
        this.targetPos.y + 1.35,
        this.targetPos.y - 0.16,
        ease
      );
    } else if (this.elapsed < strikeDur + holdDur) {
      if (!this.impactFired) {
        this.impactFired = true;
        if (this.onImpact) this.onImpact();
      }
      this.group.position.y = this.targetPos.y - 0.16;
    } else if (this.elapsed < strikeDur + holdDur + retractDur) {
      const t = (this.elapsed - strikeDur - holdDur) / retractDur;
      this.group.position.y = THREE.MathUtils.lerp(
        this.targetPos.y - 0.16,
        this.targetPos.y + 1.45,
        t
      );
    } else {
      this.active = false;
      this.group.visible = false;
    }
  }
}

/**
 * 療癒木質交換禮物盲盒 3D 建構器
 */
export class PokeBoxBuilder {
  constructor(scene) {
    this.scene = scene;
    this.rootGroup = new THREE.Group();
    this.rootGroup.position.y = 0.034;
    this.scene.add(this.rootGroup);

    this.cellMeshes = [];
    this.interactiveTargets = [];
    this.customCoverImage = null;
    this.cellImageMap = new Map(); // cellIndex -> HTMLImageElement
    this.hoveredCellIndex = -1;
    this.boxHeight = 0.86;
    this.lastBoxData = null;

    this.mascotImage = null;
    this.loadCleanMascotSvg();
  }

  /**
   * 預載 LiyuChillGuy.svg 並清除 Adobe Illustrator 的 foreignObject，
   * 預先繪製為 128x128 離屏畫布，避免污染 Canvas 導致 WebGL 拒絕上傳貼圖
   */
  async loadCleanMascotSvg() {
    try {
      const res = await fetch('image/LiyuChillGuy.svg');
      if (!res.ok) return;
      let svgText = await res.text();
      svgText = svgText
        .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
        .replace(/<i:pgf[\s\S]*?<\/i:pgf>/gi, '');

      const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        try {
          const raster = document.createElement('canvas');
          raster.width = 256;
          raster.height = 256;
          const rctx = raster.getContext('2d');
          rctx.imageSmoothingEnabled = true;
          rctx.imageSmoothingQuality = 'high';
          const ratio = (img.naturalWidth || 256) / (img.naturalHeight || 256);
          const dw = ratio >= 1 ? 240 : 240 * ratio;
          const dh = ratio >= 1 ? 240 / ratio : 240;
          rctx.drawImage(img, (256 - dw) / 2, (256 - dh) / 2, dw, dh);
          // 測試是否為乾淨無污染的畫布
          raster.toDataURL('image/png');
          this.mascotImage = raster;
          if (this.lastBoxData && this.cellMeshes.length > 0) {
            this.cellMeshes.forEach((_, idx) => this.updateCell(idx, this.lastBoxData));
          }
        } catch {
          // 若仍受瀏覽器安全限制則維持無圖示，確保封膜正常顯示
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      img.onerror = () => URL.revokeObjectURL(url);
      img.src = url;
    } catch {
      // 忽略載入失敗
    }
  }

  setHoveredCell(cellIdx) {
    this.hoveredCellIndex = cellIdx;
  }

  setCustomCoverImage(img) {
    this.customCoverImage = img;
  }

  setCellCustomImage(cellIdx, img) {
    if (img) this.cellImageMap.set(cellIdx, img);
    else this.cellImageMap.delete(cellIdx);
  }

  /**
   * 遞迴釋放 Three.js Group / Mesh 的幾何、材質與貼圖資源
   */
  disposeObjectResources(obj) {
    if (!obj) return;
    obj.traverse((child) => {
      if (child.geometry) {
        child.geometry.dispose();
      }
      if (child.material) {
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.forEach((mat) => {
          if (mat.map && !mat.map.userData?.shared) mat.map.dispose();
          if (mat.bumpMap && !mat.bumpMap.userData?.shared) mat.bumpMap.dispose();
          mat.dispose();
        });
      }
    });
  }

  rebuild(boxData) {
    this.lastBoxData = boxData;
    while (this.rootGroup.children.length > 0) {
      const child = this.rootGroup.children[0];
      this.rootGroup.remove(child);
      this.disposeObjectResources(child);
    }
    this.cellMeshes = [];
    this.interactiveTargets = [];

    const palette = WOOD_PALETTES[(boxData.woodTone ?? 0) % WOOD_PALETTES.length];
    const theme = boxData.coverTheme || 'retro';
    const cols = Math.max(1, Math.min(8, boxData.cols || 3));
    const rows = Math.max(1, Math.min(8, boxData.rows || 4));
    const maxDim = Math.max(cols, rows);
    const cellUnit = maxDim <= 4 ? 0.76 : Math.max(0.42, 3.1 / maxDim);
    const prizeScale = cellUnit / 0.76;
    const wallThick = 0.14;
    const boxHeight = 0.86;

    const innerW = cols * cellUnit;
    const innerD = rows * cellUnit;
    const boxW = innerW + wallThick * 2;
    const boxD = innerD + wallThick * 2;

    // 底部柔和接觸陰影（Contact Shadow）
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(boxW * 1.18, boxD * 1.18),
      new THREE.MeshBasicMaterial({
        map: getSharedContactShadowTexture(),
        transparent: true,
        depthWrite: false,
        opacity: 0.75
      })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.004;
    this.rootGroup.add(contactShadow);

    const woodMaps = createWoodMaterialMaps(palette.body, palette.grain);
    const bodyMat = new THREE.MeshStandardMaterial({
      map: woodMaps.map,
      bumpMap: woodMaps.bumpMap,
      bumpScale: 0.014,
      roughness: 0.56,
      metalness: 0.04,
      envMapIntensity: 0.75
    });
    const dividerMat = new THREE.MeshStandardMaterial({
      color: palette.divider,
      bumpMap: woodMaps.bumpMap,
      bumpScale: 0.007,
      roughness: 0.66,
      metalness: 0.03,
      envMapIntensity: 0.6
    });

    const baseMesh = new THREE.Mesh(new RoundedBoxGeometry(boxW, 0.12, boxD, 3, 0.016), bodyMat);
    baseMesh.position.y = 0.06;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    this.rootGroup.add(baseMesh);

    const wallSpecs = [
      [0, boxHeight / 2, boxD / 2 - wallThick / 2, boxW, boxHeight, wallThick],
      [0, boxHeight / 2, -boxD / 2 + wallThick / 2, boxW, boxHeight, wallThick],
      [-boxW / 2 + wallThick / 2, boxHeight / 2, 0, wallThick, boxHeight, innerD],
      [boxW / 2 - wallThick / 2, boxHeight / 2, 0, wallThick, boxHeight, innerD]
    ];
    wallSpecs.forEach(([x, y, z, w, h, d]) => {
      const wall = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, 0.018), bodyMat);
      wall.position.set(x, y, z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.rootGroup.add(wall);
    });

    // 手工木盒上緣倒角壓條與正面黃銅銘牌裝飾
    const trimMat = new THREE.MeshStandardMaterial({
      color: palette.divider,
      roughness: 0.42,
      metalness: 0.12,
      envMapIntensity: 0.85
    });
    const frontTrim = new THREE.Mesh(new RoundedBoxGeometry(boxW + 0.04, 0.05, 0.05, 2, 0.01), trimMat);
    frontTrim.position.set(0, boxHeight - 0.02, boxD / 2);
    frontTrim.castShadow = true;
    const backTrim = frontTrim.clone();
    backTrim.position.z = -boxD / 2;
    this.rootGroup.add(frontTrim, backTrim);

    const brassPlate = new THREE.Mesh(
      new RoundedBoxGeometry(0.68, 0.18, 0.026, 2, 0.005),
      new THREE.MeshStandardMaterial({
        color: 0xd9b343,
        roughness: 0.22,
        metalness: 0.88,
        envMapIntensity: 1.35
      })
    );
    brassPlate.position.set(0, boxHeight * 0.48, boxD / 2 + 0.012);
    brassPlate.castShadow = true;
    this.rootGroup.add(brassPlate);

    const divH = boxHeight - 0.18;
    const divThick = 0.032;
    for (let c = 1; c < cols; c++) {
      const x = -innerW / 2 + c * cellUnit;
      const div = new THREE.Mesh(new THREE.BoxGeometry(divThick, divH, innerD), dividerMat);
      div.position.set(x, 0.12 + divH / 2, 0);
      div.receiveShadow = true;
      this.rootGroup.add(div);
    }
    for (let r = 1; r < rows; r++) {
      const z = -innerD / 2 + r * cellUnit;
      const div = new THREE.Mesh(new THREE.BoxGeometry(innerW, divH, divThick), dividerMat);
      div.position.set(0, 0.12 + divH / 2, z);
      div.receiveShadow = true;
      this.rootGroup.add(div);
    }

    const paperBump = getSharedPaperBumpTexture();

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cellIdx = r * cols + c;
        const cellState = boxData.cells[cellIdx] || {
          poked: false,
          prizeType: cellIdx % 6,
          prizeName: `交換禮物 #${cellIdx + 1}`
        };
        const cx = -innerW / 2 + cellUnit * (c + 0.5);
        const cz = -innerD / 2 + cellUnit * (r + 0.5);

        const prizeMesh = this.createPrizeMesh(cellState.prizeType);
        prizeMesh.scale.setScalar(prizeScale);
        prizeMesh.position.set(cx, cellState.poked ? boxHeight + 0.36 : 0.35, cz);
        prizeMesh.visible = cellState.poked;
        this.rootGroup.add(prizeMesh);

        const { tex: foilTex, flapColor } = createFoilCellTexture({
          cellNumber: cellIdx + 1,
          col: c,
          row: r,
          cols,
          rows,
          theme,
          customImage: this.customCoverImage,
          cellCustomImage: this.cellImageMap.get(cellIdx) || null,
          mascotImage: this.mascotImage,
          poked: cellState.poked
        });

        const foilMat = new THREE.MeshStandardMaterial({
          map: foilTex,
          bumpMap: paperBump,
          bumpScale: 0.004,
          transparent: true,
          roughness: 0.84,
          metalness: 0.01,
          emissive: new THREE.Color(0xf59e0b),
          emissiveIntensity: 0,
          side: THREE.DoubleSide
        });

        const foilMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(cellUnit * 0.94, cellUnit * 0.94),
          foilMat
        );
        foilMesh.rotation.x = -Math.PI / 2;
        foilMesh.position.set(cx, boxHeight - 0.03, cz);
        foilMesh.receiveShadow = true;
        foilMesh.userData = { cellIndex: cellIdx, isFoilCell: true, poked: cellState.poked };
        this.rootGroup.add(foilMesh);
        this.interactiveTargets.push(foilMesh);

        // 若已戳破，在洞口四周建立 5 片向內凹折的立體撕裂紙瓣
        let flapsGroup = null;
        if (cellState.poked) {
          flapsGroup = this.createTornFlaps(cellUnit * 0.24, flapColor);
          flapsGroup.position.set(cx, boxHeight - 0.04, cz);
          this.rootGroup.add(flapsGroup);
        }

        this.cellMeshes.push({
          foilMesh,
          prizeMesh,
          flapsGroup,
          col: c,
          row: r,
          cx,
          cz,
          cellUnit,
          boxHeight,
          prizeScale,
          poked: cellState.poked,
          prizeType: cellState.prizeType,
          popTime: cellState.poked ? 0 : -1
        });
      }
    }
  }

  /**
   * 局部更新單一格子的封膜貼圖、撕裂紙瓣與 3D 禮物公仔，不重建整座木盒
   */
  updateCell(cellIdx, boxData) {
    const cm = this.cellMeshes[cellIdx];
    const cellState = boxData.cells[cellIdx];
    if (!cm || !cellState) return;

    const cols = Math.max(1, Math.min(8, boxData.cols || 3));
    const rows = Math.max(1, Math.min(8, boxData.rows || 4));
    const theme = boxData.coverTheme || 'retro';

    const { tex: newFoilTex, flapColor } = createFoilCellTexture({
      cellNumber: cellIdx + 1,
      col: cm.col,
      row: cm.row,
      cols,
      rows,
      theme,
      customImage: this.customCoverImage,
      cellCustomImage: this.cellImageMap.get(cellIdx) || null,
      mascotImage: this.mascotImage,
      poked: cellState.poked
    });

    if (cm.foilMesh.material.map) {
      cm.foilMesh.material.map.dispose();
    }
    cm.foilMesh.material.map = newFoilTex;
    cm.foilMesh.material.needsUpdate = true;
    cm.foilMesh.rotation.set(-Math.PI / 2, 0, 0);
    cm.foilMesh.userData.poked = cellState.poked;

    if (cm.prizeType !== cellState.prizeType) {
      this.rootGroup.remove(cm.prizeMesh);
      this.disposeObjectResources(cm.prizeMesh);
      const nextPrizeMesh = this.createPrizeMesh(cellState.prizeType);
      nextPrizeMesh.scale.setScalar(cm.prizeScale);
      nextPrizeMesh.position.set(cm.cx, cellState.poked ? cm.boxHeight + 0.36 : 0.35, cm.cz);
      this.rootGroup.add(nextPrizeMesh);
      cm.prizeMesh = nextPrizeMesh;
      cm.prizeType = cellState.prizeType;
    }

    cm.prizeMesh.visible = cellState.poked;
    if (cellState.poked && !cm.poked) {
      cm.popTime = 0;
      cm.prizeMesh.rotation.set(0, 0, 0);
    } else if (!cellState.poked) {
      cm.popTime = -1;
      cm.prizeMesh.position.y = 0.35;
      cm.prizeMesh.rotation.set(0, 0, 0);
    }

    if (cellState.poked && !cm.flapsGroup) {
      cm.flapsGroup = this.createTornFlaps(cm.cellUnit * 0.24, flapColor);
      cm.flapsGroup.position.set(cm.cx, cm.boxHeight - 0.04, cm.cz);
      this.rootGroup.add(cm.flapsGroup);
    } else if (!cellState.poked && cm.flapsGroup) {
      this.rootGroup.remove(cm.flapsGroup);
      this.disposeObjectResources(cm.flapsGroup);
      cm.flapsGroup = null;
    }

    cm.poked = cellState.poked;
  }

  /**
   * 建立 5 片向內下方翻折的 3D 撕裂紙瓣，強化手指戳破洞口的立體感
   */
  createTornFlaps(radius, colorHex) {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.9,
      side: THREE.DoubleSide
    });
    const shape = new THREE.Shape();
    shape.moveTo(-0.09, 0);
    shape.lineTo(0.09, 0);
    shape.lineTo(0, -0.18);
    shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);

    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2 + 0.3;
      const flap = new THREE.Mesh(geo, mat);
      flap.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      flap.rotation.y = -angle + Math.PI / 2;
      flap.rotation.x = 0.65; // 向內下方折入洞口
      group.add(flap);
    }
    return group;
  }

  /**
   * 6 種療癒系 3D 小禮物：
   * 0: 木質小陀螺 | 1: 可愛熊寶寶 | 2: 木雕小鴨 | 3: 膠囊扭蛋球 | 4: 緞帶小禮盒 | 5: 黃金幸運星
   */
  createPrizeMesh(prizeType) {
    const group = new THREE.Group();

    if (prizeType === 0) {
      // 木質小陀螺
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 0.22, 18),
        new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45 })
      );
      cone.rotation.x = Math.PI;
      cone.position.y = -0.02;
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(0.19, 0.19, 0.04, 18),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.35 })
      );
      ring.position.y = 0.08;
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.032, 0.16, 12),
        new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.5 })
      );
      stem.position.y = 0.16;
      group.add(cone, ring, stem);
    } else if (prizeType === 1) {
      // 可愛熊寶寶
      const furMat = new THREE.MeshStandardMaterial({ color: 0xb47b48, roughness: 0.75 });
      const bellyMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.7 });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.3 });

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), furMat);
      body.position.y = -0.04;
      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), bellyMat);
      belly.position.set(0, -0.04, 0.07);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 12), furMat);
      head.position.y = 0.14;
      const earL = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), furMat);
      earL.position.set(-0.09, 0.24, 0);
      const earR = earL.clone();
      earR.position.x = 0.09;
      const snout = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), bellyMat);
      snout.position.set(0, 0.12, 0.1);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), darkMat);
      nose.position.set(0, 0.135, 0.145);
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 10), darkMat);
      eyeL.position.set(-0.046, 0.168, 0.108);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.046;

      group.add(body, belly, head, earL, earR, snout, nose, eyeL, eyeR);
    } else if (prizeType === 2) {
      // 可愛木雕小鴨
      const body = new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 14, 12),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 })
      );
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 14, 12),
        new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.45 })
      );
      head.position.set(0, 0.18, 0.04);
      const beak = new THREE.Mesh(
        new THREE.ConeGeometry(0.045, 0.09, 8),
        new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 })
      );
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.17, 0.16);
      const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.18 });
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 10), eyeMat);
      eyeL.position.set(-0.048, 0.21, 0.128);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.048;
      group.add(body, head, beak, eyeL, eyeR);
    } else if (prizeType === 3) {
      // 祈福木質達摩（梨形輪廓 + 貼合平順臉龐 + 手工漆器清漆質感）
      const redMat = new THREE.MeshPhysicalMaterial({
        color: 0xb93829,
        roughness: 0.28,
        clearcoat: 0.85,
        clearcoatRoughness: 0.14,
        envMapIntensity: 1.15
      });
      const faceMat = new THREE.MeshPhysicalMaterial({
        color: 0xfaf2e1,
        roughness: 0.42,
        clearcoat: 0.45,
        clearcoatRoughness: 0.2
      });
      const goldMat = new THREE.MeshStandardMaterial({
        color: 0xd9b343,
        roughness: 0.22,
        metalness: 0.85,
        envMapIntensity: 1.35
      });
      const inkMat = new THREE.MeshStandardMaterial({ color: 0x241c16, roughness: 0.25 });
      const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });

      const pearPoints = [
        new THREE.Vector2(0.0, -0.16),
        new THREE.Vector2(0.115, -0.155),
        new THREE.Vector2(0.162, -0.10),
        new THREE.Vector2(0.168, -0.04),
        new THREE.Vector2(0.154, 0.03),
        new THREE.Vector2(0.136, 0.09),
        new THREE.Vector2(0.105, 0.145),
        new THREE.Vector2(0.055, 0.174),
        new THREE.Vector2(0.0, 0.18)
      ];
      const body = new THREE.Mesh(new THREE.LatheGeometry(pearPoints, 24), redMat);

      // 白色臉龐內嵌貼合梨形正面，避免凸出
      const face = new THREE.Mesh(new THREE.SphereGeometry(0.138, 20, 16), faceMat);
      face.scale.set(0.86, 0.72, 0.92);
      face.position.set(0, 0.048, 0.025);

      const bellyBand = new THREE.Mesh(new THREE.CylinderGeometry(0.164, 0.169, 0.024, 24), goldMat);
      bellyBand.position.set(0, -0.072, 0);

      const eyeScleraL = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 12), eyeWhiteMat);
      eyeScleraL.scale.set(1, 1, 0.35);
      eyeScleraL.position.set(-0.04, 0.048, 0.145);
      const eyeScleraR = eyeScleraL.clone();
      eyeScleraR.position.x = 0.04;

      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.021, 12, 12), inkMat);
      eyeL.scale.set(1, 1, 0.42);
      eyeL.position.set(-0.04, 0.048, 0.148);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.04;

      const browL = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.013, 0.008), inkMat);
      browL.position.set(-0.04, 0.088, 0.14);
      browL.rotation.z = 0.22;
      const browR = browL.clone();
      browR.position.x = 0.04;
      browR.rotation.z = -0.22;

      group.add(body, face, bellyBand, eyeScleraL, eyeScleraR, eyeL, eyeR, browL, browR);
    } else if (prizeType === 4) {
      // 緞帶小禮盒
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.22, 0.24),
        new THREE.MeshPhysicalMaterial({ color: 0xec4899, roughness: 0.36, clearcoat: 0.35, envMapIntensity: 1.0 })
      );
      const ribMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.24, metalness: 0.45, envMapIntensity: 1.25 });
      const rib1 = new THREE.Mesh(new THREE.BoxGeometry(0.255, 0.23, 0.05), ribMat);
      const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.23, 0.255), ribMat);
      group.add(box, rib1, rib2);
    } else if (prizeType === 5) {
      // 黃金幸運星
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.19, 0),
        new THREE.MeshPhysicalMaterial({
          color: 0xfacc15,
          emissive: 0xca8a04,
          emissiveIntensity: 0.18,
          roughness: 0.16,
          metalness: 0.88,
          clearcoat: 0.65,
          envMapIntensity: 1.45
        })
      );
      group.add(star);
    } else if (prizeType === 6) {
      // 招財虎爺公仔（溫潤手工塗裝質感）
      const tigerMat = new THREE.MeshPhysicalMaterial({ color: 0xf59e0b, roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.22, envMapIntensity: 1.0 });
      const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.55 });
      const stripeMat = new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.4 });
      const noseMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.35 });
      const blushMat = new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.55 });
      const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.12 });

      // 圓滾坐姿身體 + 奶白肚肚
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 14), tigerMat);
      body.scale.set(1.0, 0.92, 0.95);
      body.position.y = -0.07;
      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.078, 14, 12), whiteMat);
      belly.position.set(0, -0.075, 0.055);

      const pawL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), tigerMat);
      pawL.position.set(-0.095, -0.04, 0.06);
      const pawR = pawL.clone();
      pawR.position.x = 0.095;

      const footL = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), whiteMat);
      footL.scale.set(0.9, 0.75, 1.25);
      footL.position.set(-0.068, -0.145, 0.075);
      const footR = footL.clone();
      footR.position.x = 0.068;

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 18, 16), tigerMat);
      head.scale.set(1.08, 0.95, 1.0);
      head.position.y = 0.11;

      const earL = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 12), tigerMat);
      earL.position.set(-0.1, 0.215, 0.0);
      const earInnerL = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), whiteMat);
      earInnerL.position.set(-0.1, 0.215, 0.025);
      const earR = earL.clone();
      earR.position.x = 0.1;
      const earInnerR = earInnerL.clone();
      earInnerR.position.x = 0.1;

      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 10), eyeMat);
      eyeL.position.set(-0.052, 0.125, 0.12);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.052;

      const blushL = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), blushMat);
      blushL.scale.set(1.2, 0.7, 0.4);
      blushL.position.set(-0.085, 0.095, 0.108);
      const blushR = blushL.clone();
      blushR.position.x = 0.085;

      const muzzleL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), whiteMat);
      muzzleL.position.set(-0.022, 0.085, 0.122);
      const muzzleR = muzzleL.clone();
      muzzleR.position.x = 0.022;
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 10), noseMat);
      nose.scale.set(1.2, 0.85, 0.8);
      nose.position.set(0, 0.102, 0.145);

      const browTop = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.045, 4, 8), stripeMat);
      browTop.rotation.z = Math.PI / 2;
      browTop.position.set(0, 0.195, 0.102);
      const browMid = new THREE.Mesh(new THREE.CapsuleGeometry(0.007, 0.032, 4, 8), stripeMat);
      browMid.rotation.z = Math.PI / 2;
      browMid.position.set(0, 0.175, 0.114);
      const browVert = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.038, 4, 8), stripeMat);
      browVert.position.set(0, 0.18, 0.11);

      const cheekStripeL = new THREE.Mesh(new THREE.CapsuleGeometry(0.007, 0.03, 4, 8), stripeMat);
      cheekStripeL.rotation.z = 1.25;
      cheekStripeL.position.set(-0.122, 0.11, 0.065);
      const cheekStripeR = cheekStripeL.clone();
      cheekStripeR.rotation.z = -1.25;
      cheekStripeR.position.x = 0.122;

      const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.11, 6, 10), tigerMat);
      tail.position.set(0, -0.04, -0.125);
      tail.rotation.x = -0.85;

      group.add(
        body, belly, pawL, pawR, footL, footR,
        head, earL, earInnerL, earR, earInnerR,
        eyeL, eyeR, blushL, blushR, muzzleL, muzzleR, nose,
        browTop, browMid, browVert, cheekStripeL, cheekStripeR, tail
      );
    } else if (prizeType === 7) {
      // 快樂鯉魚公仔（陶瓷釉面光澤錦鯉）
      const orangeMat = new THREE.MeshPhysicalMaterial({ color: 0xea580c, roughness: 0.25, clearcoat: 0.85, clearcoatRoughness: 0.14, envMapIntensity: 1.2 });
      const whiteMat = new THREE.MeshPhysicalMaterial({ color: 0xfefce8, roughness: 0.25, clearcoat: 0.85, clearcoatRoughness: 0.14, envMapIntensity: 1.15 });
      const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.15 });

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 12), orangeMat);
      body.scale.set(0.85, 0.95, 1.75);
      const patch = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), whiteMat);
      patch.scale.set(0.88, 0.98, 0.8);
      patch.position.set(0, 0.01, -0.03);

      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.16, 4), orangeMat);
      tail.rotation.x = -Math.PI / 2;
      tail.scale.set(0.35, 1, 1);
      tail.position.set(0, 0, -0.24);

      const finL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.08), whiteMat);
      finL.position.set(-0.11, -0.02, 0.04);
      finL.rotation.z = 0.4;
      const finR = finL.clone();
      finR.position.x = 0.11;
      finR.rotation.z = -0.4;

      const dorsal = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.09, 0.14), orangeMat);
      dorsal.position.set(0, 0.11, -0.02);

      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeMat);
      eyeL.position.set(-0.065, 0.04, 0.14);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.065;

      group.add(body, patch, tail, finL, finR, dorsal, eyeL, eyeR);
    } else if (prizeType === 8) {
      // 暖心香氛蠟燭（陶瓷霧面釉杯）
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.11, 0.18, 18),
        new THREE.MeshPhysicalMaterial({ color: 0xe6d5c3, roughness: 0.38, clearcoat: 0.55, clearcoatRoughness: 0.22, envMapIntensity: 1.0 })
      );
      cup.position.y = -0.03;
      const wax = new THREE.Mesh(
        new THREE.CylinderGeometry(0.115, 0.115, 0.03, 16),
        new THREE.MeshStandardMaterial({ color: 0xfff8eb, roughness: 0.45 })
      );
      wax.position.y = 0.055;
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.032, 0.085, 10),
        new THREE.MeshStandardMaterial({
          color: 0xfbbf24,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.85,
          roughness: 0.2
        })
      );
      flame.position.y = 0.125;
      group.add(cup, wax, flame);
    } else if (prizeType === 9) {
      // 迷你盆栽小樹
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.115, 0.08, 0.12, 14),
        new THREE.MeshStandardMaterial({ color: 0xb86246, roughness: 0.68, envMapIntensity: 0.7 })
      );
      pot.position.y = -0.1;
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.035, 0.14, 10),
        new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.82 })
      );
      trunk.position.y = 0.01;
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x4d7c4f, roughness: 0.62, envMapIntensity: 0.75 });
      const crown1 = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 12), leafMat);
      crown1.position.set(0, 0.11, 0);
      const crown2 = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), leafMat);
      crown2.position.set(0.06, 0.15, 0.03);
      group.add(pot, trunk, crown1, crown2);
    } else if (prizeType === 10) {
      // 復古木紋相機（胡桃木機身 + 髮絲紋金屬 + 藍膜玻璃鏡片）
      const camBody = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.18, 0.11),
        new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.52, envMapIntensity: 0.85 })
      );
      const topPlate = new THREE.Mesh(
        new THREE.BoxGeometry(0.285, 0.055, 0.115),
        new THREE.MeshStandardMaterial({ color: 0xd6cfc7, roughness: 0.24, metalness: 0.82, envMapIntensity: 1.35 })
      );
      topPlate.position.y = 0.085;
      const lensRing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.068, 0.068, 0.07, 16),
        new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.28, metalness: 0.7, envMapIntensity: 1.25 })
      );
      lensRing.rotation.x = Math.PI / 2;
      lensRing.position.set(0, -0.005, 0.075);
      const glass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.045, 0.075, 14),
        new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.06, metalness: 0.25, clearcoat: 1.0, envMapIntensity: 1.5 })
      );
      glass.rotation.x = Math.PI / 2;
      glass.position.set(0, -0.005, 0.078);
      const shutter = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 0.03, 10),
        new THREE.MeshStandardMaterial({ color: 0xd9b343, roughness: 0.22, metalness: 0.85, envMapIntensity: 1.3 })
      );
      shutter.position.set(0.09, 0.12, 0);
      group.add(camBody, topPlate, lensRing, glass, shutter);
    } else {
      // 日系抹茶茶碗（手作窯變釉陶碗）
      const bowl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.095, 0.14, 18),
        new THREE.MeshPhysicalMaterial({ color: 0x44403c, roughness: 0.45, clearcoat: 0.55, clearcoatRoughness: 0.25, envMapIntensity: 1.0 })
      );
      bowl.position.y = -0.02;
      const tea = new THREE.Mesh(
        new THREE.CylinderGeometry(0.132, 0.132, 0.02, 18),
        new THREE.MeshPhysicalMaterial({ color: 0x65a30d, roughness: 0.22, clearcoat: 0.7, envMapIntensity: 1.0 })
      );
      tea.position.y = 0.045;
      const foam = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xecfccb, roughness: 0.65 })
      );
      foam.scale.set(1.2, 0.3, 1.2);
      foam.position.set(0.02, 0.056, 0.02);
      group.add(bowl, tea, foam);
    }

    group.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    return group;
  }

  update(dt) {
    const time = performance.now() * 0.001;
    const baseFoilY = this.boxHeight - 0.03;

    this.cellMeshes.forEach((cm, idx) => {
      // Hover 封膜微浮與暖金微光回饋
      const isHovered = !cm.poked && idx === this.hoveredCellIndex;
      const targetY = isHovered ? baseFoilY + 0.045 : baseFoilY;
      cm.foilMesh.position.y = THREE.MathUtils.lerp(cm.foilMesh.position.y, targetY, 0.22);
      cm.foilMesh.material.emissiveIntensity = THREE.MathUtils.lerp(
        cm.foilMesh.material.emissiveIntensity,
        isHovered ? 0.22 : 0,
        0.2
      );

      if (cm.poked && cm.prizeMesh) {
        const speed = cm.prizeType === 0 ? 7.5 : 1.8;
        cm.prizeMesh.rotation.y += dt * speed;
        cm.prizeMesh.position.y = 1.24 + Math.sin(time * 2.8 + idx) * 0.06;
      }
    });
  }
}

function createFluffyClothMaps() {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d');

  // 溫暖燕麥羊羔絨底色
  ctx.fillStyle = '#eadbc8';
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, size, size);

  // 編織格紋底襯
  ctx.strokeStyle = 'rgba(186, 152, 118, 0.16)';
  ctx.lineWidth = 3;
  for (let p = 0; p <= size; p += 32) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // 數千條細碎毛絨纖維交織出蓬鬆溫暖質感
  const palettes = ['#f7f0e6', '#e3cfb8', '#d4b898', '#fffaf2'];
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 3 + Math.random() * 8;
    const angle = Math.random() * Math.PI * 2;
    const cx = x + Math.cos(angle) * len;
    const cy = y + Math.sin(angle) * len;

    ctx.strokeStyle = palettes[i % palettes.length];
    ctx.globalAlpha = 0.45 + Math.random() * 0.4;
    ctx.lineWidth = 1.1 + Math.random() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(cx, cy);
    ctx.stroke();

    const bVal = Math.floor(110 + Math.random() * 135);
    bctx.strokeStyle = `rgb(${bVal},${bVal},${bVal})`;
    bctx.globalAlpha = 0.7;
    bctx.lineWidth = 1.3 + Math.random() * 1.4;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.lineTo(cx, cy);
    bctx.stroke();
  }
  ctx.globalAlpha = 1;
  bctx.globalAlpha = 1;

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 2.2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 2.2);
  bumpMap.anisotropy = 8;

  return { map, bumpMap };
}

/**
 * 建立木桌四周的午後療癒紓壓裝飾小物（毛茸茸桌巾、咖啡杯、點心盤、盆栽蠟燭、便條本與原木積木）
 */
export function createHealingDeskProps(scene) {
  const rootProps = new THREE.Group();

  // 0. 鋪在桌面中央的溫暖毛茸茸編織桌巾
  const clothW = 8.0;
  const clothD = 5.8;
  const clothThick = 0.036;
  const clothMaps = createFluffyClothMaps();
  const clothMat = new THREE.MeshPhysicalMaterial({
    map: clothMaps.map,
    bumpMap: clothMaps.bumpMap,
    bumpScale: 0.035,
    roughness: 0.96,
    metalness: 0.0,
    sheen: 0.9,
    sheenRoughness: 0.75,
    sheenColor: new THREE.Color(0xfff7e8),
    envMapIntensity: 0.3
  });
  const tableCloth = new THREE.Mesh(
    new RoundedBoxGeometry(clothW, clothThick, clothD, 4, 0.018),
    clothMat
  );
  tableCloth.position.set(0, clothThick / 2, 0);
  tableCloth.receiveShadow = true;
  tableCloth.castShadow = true;
  rootProps.add(tableCloth);

  // 桌巾左右兩側手工編織小流蘇
  const tasselMat = new THREE.MeshStandardMaterial({ color: 0xe6d4be, roughness: 0.92 });
  const tasselGeo = new THREE.CapsuleGeometry(0.022, 0.12, 4, 8);
  const tasselCount = 15;
  for (let i = 0; i < tasselCount; i++) {
    const zPos = -clothD / 2 + 0.35 + (i / (tasselCount - 1)) * (clothD - 0.7);
    const tL = new THREE.Mesh(tasselGeo, tasselMat);
    tL.rotation.z = Math.PI / 2;
    tL.position.set(-clothW / 2 - 0.07, 0.022, zPos);
    tL.castShadow = true;
    const tR = tL.clone();
    tR.position.x = clothW / 2 + 0.07;
    rootProps.add(tL, tR);
  }

  const propsGroup = new THREE.Group();
  propsGroup.position.y = clothThick;
  rootProps.add(propsGroup);

  // 1. 左後方：木質杯墊 + 陶瓷咖啡杯 + 手工點心盤
  const coffeeSet = new THREE.Group();
  coffeeSet.position.set(-3.3, 0, -2.2);

  const coaster = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.44, 0.04, 24),
    new THREE.MeshStandardMaterial({ color: 0x8b5e3c, roughness: 0.7 })
  );
  coaster.position.y = 0.02;

  const mugMat = new THREE.MeshPhysicalMaterial({
    color: 0xf7f2e7,
    roughness: 0.25,
    clearcoat: 0.8,
    clearcoatRoughness: 0.15
  });
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.48, 24), mugMat);
  mug.position.y = 0.28;

  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.035, 10, 18, Math.PI), mugMat);
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(0.27, 0.29, 0);

  const coffee = new THREE.Mesh(
    new THREE.CylinderGeometry(0.245, 0.245, 0.02, 22),
    new THREE.MeshPhysicalMaterial({ color: 0x3e2214, roughness: 0.12, clearcoat: 0.9 })
  );
  coffee.position.y = 0.48;

  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.38, 0.05, 24),
    new THREE.MeshStandardMaterial({ color: 0xc2956e, roughness: 0.6 })
  );
  plate.position.set(0.85, 0.025, 0.25);

  const cookie1 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 0.07, 16),
    new THREE.MeshStandardMaterial({ color: 0xd99b66, roughness: 0.8 })
  );
  cookie1.position.set(0.75, 0.085, 0.22);
  const cookie2 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.13, 0.07, 16),
    new THREE.MeshStandardMaterial({ color: 0x7a9e7e, roughness: 0.75 })
  );
  cookie2.position.set(0.98, 0.085, 0.32);

  coffeeSet.add(coaster, mug, handle, coffee, plate, cookie1, cookie2);
  propsGroup.add(coffeeSet);

  // 2. 右後方：森系小盆栽 + 療癒香氛蠟燭
  const plantSet = new THREE.Group();
  plantSet.position.set(3.2, 0, -2.1);

  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.23, 0.36, 20),
    new THREE.MeshStandardMaterial({ color: 0xb86246, roughness: 0.68 })
  );
  pot.position.y = 0.18;

  const soil = new THREE.Mesh(
    new THREE.CylinderGeometry(0.29, 0.29, 0.04, 18),
    new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.95 })
  );
  soil.position.y = 0.35;

  const plantCrown = new THREE.Group();
  plantCrown.position.y = 0.48;
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x4d7c4f, roughness: 0.62 });
  const leafSpecs = [
    [0, 0.12, 0, 0.24],
    [-0.18, 0.02, 0.1, 0.17],
    [0.18, 0.04, -0.08, 0.18],
    [0.05, 0.06, 0.18, 0.16],
    [-0.08, 0.08, -0.17, 0.16]
  ];
  leafSpecs.forEach(([x, y, z, r]) => {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), leafMat);
    leaf.position.set(x, y, z);
    plantCrown.add(leaf);
  });

  const candleCup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.18, 0.28, 20),
    new THREE.MeshPhysicalMaterial({ color: 0xeae0d0, roughness: 0.35, clearcoat: 0.55 })
  );
  candleCup.position.set(-0.72, 0.14, 0.35);

  const candleWax = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 0.03, 18),
    new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.45 })
  );
  candleWax.position.set(-0.72, 0.27, 0.35);

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.045, 0.13, 10),
    new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.1,
      roughness: 0.15
    })
  );
  flame.position.set(-0.72, 0.37, 0.35);

  const candleLight = new THREE.PointLight(0xffb347, 0.45, 3.2);
  candleLight.position.set(-0.72, 0.52, 0.35);

  plantSet.add(pot, soil, plantCrown, candleCup, candleWax, flame, candleLight);
  propsGroup.add(plantSet);

  // 3. 左前方：原木積木 + 黃銅幸運星
  const toySet = new THREE.Group();
  toySet.position.set(-3.3, 0, 1.85);

  const blockMat1 = new THREE.MeshStandardMaterial({ color: 0xd9a773, roughness: 0.58 });
  const blockMat2 = new THREE.MeshStandardMaterial({ color: 0xa67c52, roughness: 0.62 });
  const block1 = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.36, 0.36, 3, 0.03), blockMat1);
  block1.position.set(0, 0.18, 0);
  block1.rotation.y = 0.35;

  const block2 = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.28, 0.28, 3, 0.025), blockMat2);
  block2.position.set(0.04, 0.5, -0.02);
  block2.rotation.y = -0.25;

  const deskStar = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    new THREE.MeshPhysicalMaterial({
      color: 0xeab308,
      roughness: 0.2,
      metalness: 0.85,
      clearcoat: 0.5
    })
  );
  deskStar.position.set(0.55, 0.14, 0.28);
  deskStar.rotation.set(0.4, 0.6, 0.2);

  toySet.add(block1, block2, deskStar);
  propsGroup.add(toySet);

  // 4. 右前方：手作牛皮紙便條本 + 原木鉛筆
  const noteSet = new THREE.Group();
  noteSet.position.set(3.25, 0, 1.9);
  noteSet.rotation.y = -0.28;

  const padCover = new THREE.Mesh(
    new RoundedBoxGeometry(0.95, 0.09, 0.72, 2, 0.015),
    new THREE.MeshStandardMaterial({ color: 0xf7f1e3, roughness: 0.88 })
  );
  padCover.position.y = 0.045;

  const pencilBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.85, 8),
    new THREE.MeshStandardMaterial({ color: 0xc27d38, roughness: 0.55 })
  );
  pencilBody.rotation.z = Math.PI / 2;
  pencilBody.rotation.y = 0.22;
  pencilBody.position.set(0.05, 0.12, 0.08);

  const pencilTip = new THREE.Mesh(
    new THREE.ConeGeometry(0.032, 0.11, 8),
    new THREE.MeshStandardMaterial({ color: 0x3e2723, roughness: 0.7 })
  );
  pencilTip.rotation.z = -Math.PI / 2;
  pencilTip.rotation.y = 0.22;
  pencilTip.position.set(0.51, 0.12, -0.02);

  noteSet.add(padCover, pencilBody, pencilTip);
  propsGroup.add(noteSet);

  propsGroup.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });

  scene.add(rootProps);

  return {
    group: rootProps,
    update(time) {
      flame.scale.set(
        1 + Math.sin(time * 9.5) * 0.08,
        1 + Math.cos(time * 12.0) * 0.12,
        1 + Math.sin(time * 8.0) * 0.08
      );
      candleLight.intensity = 0.42 + Math.sin(time * 11.0) * 0.07;
      plantCrown.rotation.z = Math.sin(time * 1.4) * 0.025;
      deskStar.rotation.y += 0.004;
    }
  };
}
