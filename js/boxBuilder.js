import * as THREE from 'three';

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
    accents: ['#e76f51', '#2a9d8f', '#d97706', '#b56576'],
    label: 'GIFT'
  },
  xmas: {
    bgs: ['#fee2e2', '#dcfce7', '#fef3c7'],
    accents: ['#dc2626', '#16a34a', '#ca8a04'],
    label: 'XMAS'
  },
  kraft: {
    bgs: ['#e6ccb2', '#ddb892', '#ede0d4'],
    accents: ['#7f5539', '#9c6644', '#b08968'],
    label: 'NO.'
  },
  animal: {
    bgs: ['#fef9c3', '#e0f2fe', '#fce7f3', '#dcfce7'],
    accents: ['#f59e0b', '#0284c7', '#ec4899', '#22c55e'],
    label: 'LUCKY'
  }
};

/**
 * 程序化產生木紋材質貼圖
 */
export function createWoodTexture(baseHex, grainHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = grainHex;
  ctx.globalAlpha = 0.28;
  for (let i = 0; i < 42; i++) {
    ctx.beginPath();
    const y = (i / 42) * 256;
    ctx.lineWidth = 1 + (i % 3);
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + Math.sin(i) * 6, 170, y - Math.cos(i) * 6, 256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 產生單格封面封膜貼圖（支援 4 種主題 + 自訂上傳封面圖片自動切格 + 撕裂破洞）
 */
function createFoilCellTexture({ cellNumber, col, row, cols, rows, theme, customImage, cellCustomImage, poked }) {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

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
      ctx.globalAlpha = 0.2;
      ctx.beginPath();
      ctx.arc(80, 80, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.fillStyle = '#3f2a1d';
      ctx.font = 'bold 46px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(cellNumber).padStart(2, '0'), 80, 76);

      ctx.font = 'bold 15px sans-serif';
      ctx.fillStyle = accentHex;
      ctx.fillText(cfg.label, 80, 122);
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
    this.scene.add(this.rootGroup);

    this.cellMeshes = [];
    this.interactiveTargets = [];
    this.customCoverImage = null;
    this.cellImageMap = new Map(); // cellIndex -> HTMLImageElement
    this.hoveredCellIndex = -1;
    this.boxHeight = 0.86;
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
          if (mat.map) mat.map.dispose();
          mat.dispose();
        });
      }
    });
  }

  rebuild(boxData) {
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

    const woodTex = createWoodTexture(palette.body, palette.grain);
    const bodyMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.65,
      metalness: 0.04
    });
    const dividerMat = new THREE.MeshStandardMaterial({
      color: palette.divider,
      roughness: 0.75,
      metalness: 0.02
    });

    const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(boxW, 0.12, boxD), bodyMat);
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
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
      wall.position.set(x, y, z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.rootGroup.add(wall);
    });

    // 手工木盒上緣倒角壓條與正面黃銅銘牌裝飾
    const trimMat = new THREE.MeshStandardMaterial({
      color: palette.divider,
      roughness: 0.5,
      metalness: 0.1
    });
    const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(boxW + 0.04, 0.05, 0.05), trimMat);
    frontTrim.position.set(0, boxHeight - 0.02, boxD / 2);
    const backTrim = frontTrim.clone();
    backTrim.position.z = -boxD / 2;
    this.rootGroup.add(frontTrim, backTrim);

    const brassPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.18, 0.025),
      new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.25, metalness: 0.8 })
    );
    brassPlate.position.set(0, boxHeight * 0.48, boxD / 2 + 0.01);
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
          poked: cellState.poked
        });

        const foilMat = new THREE.MeshStandardMaterial({
          map: foilTex,
          transparent: true,
          roughness: 0.82,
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
      poked: cellState.poked
    });

    if (cm.foilMesh.material.map) {
      cm.foilMesh.material.map.dispose();
    }
    cm.foilMesh.material.map = newFoilTex;
    cm.foilMesh.material.needsUpdate = true;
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
    } else if (!cellState.poked) {
      cm.popTime = -1;
      cm.prizeMesh.position.y = 0.35;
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

      group.add(body, belly, head, earL, earR, snout, nose);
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
      group.add(body, head, beak);
    } else if (prizeType === 3) {
      // 膠囊扭蛋球
      const top = new THREE.Mesh(
        new THREE.SphereGeometry(0.17, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.25 })
      );
      const bottom = new THREE.Mesh(
        new THREE.SphereGeometry(0.17, 16, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xfefce8, roughness: 0.25 })
      );
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.175, 0.175, 0.04, 16),
        new THREE.MeshStandardMaterial({ color: 0x292524 })
      );
      group.add(top, bottom, band);
    } else if (prizeType === 4) {
      // 緞帶小禮盒
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.22, 0.24),
        new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.4 })
      );
      const rib1 = new THREE.Mesh(
        new THREE.BoxGeometry(0.255, 0.23, 0.05),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.3 })
      );
      const rib2 = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.23, 0.255),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.3 })
      );
      group.add(box, rib1, rib2);
    } else if (prizeType === 5) {
      // 黃金幸運星
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.19, 0),
        new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xca8a04,
          emissiveIntensity: 0.25,
          roughness: 0.2,
          metalness: 0.65
        })
      );
      group.add(star);
    } else if (prizeType === 6) {
      // Q 版二頭身可愛小老虎
      const tigerMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.58 });
      const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.62 });
      const stripeMat = new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.45 });
      const noseMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.4 });
      const blushMat = new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.6 });
      const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.15 });

      // 圓滾坐姿身體 + 奶白肚肚
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 14), tigerMat);
      body.scale.set(1.0, 0.92, 0.95);
      body.position.y = -0.07;
      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.078, 14, 12), whiteMat);
      belly.position.set(0, -0.075, 0.055);

      // 可愛小手與坐姿小腳
      const pawL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), tigerMat);
      pawL.position.set(-0.095, -0.04, 0.06);
      const pawR = pawL.clone();
      pawR.position.x = 0.095;

      const footL = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), whiteMat);
      footL.scale.set(0.9, 0.75, 1.25);
      footL.position.set(-0.068, -0.145, 0.075);
      const footR = footL.clone();
      footR.position.x = 0.068;

      // Q 版大圓頭
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 18, 16), tigerMat);
      head.scale.set(1.08, 0.95, 1.0);
      head.position.y = 0.11;

      // 雙耳 + 奶白內耳
      const earL = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 12), tigerMat);
      earL.position.set(-0.1, 0.215, 0.0);
      const earInnerL = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), whiteMat);
      earInnerL.position.set(-0.1, 0.215, 0.025);
      const earR = earL.clone();
      earR.position.x = 0.1;
      const earInnerR = earInnerL.clone();
      earInnerR.position.x = 0.1;

      // 亮晶晶大眼 + 粉紅腮紅
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 10), eyeMat);
      eyeL.position.set(-0.052, 0.125, 0.12);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.052;

      const blushL = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), blushMat);
      blushL.scale.set(1.2, 0.7, 0.4);
      blushL.position.set(-0.085, 0.095, 0.108);
      const blushR = blushL.clone();
      blushR.position.x = 0.085;

      // 貓科雙圓嘴吻 + 粉紅小鼻
      const muzzleL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), whiteMat);
      muzzleL.position.set(-0.022, 0.085, 0.122);
      const muzzleR = muzzleL.clone();
      muzzleR.position.x = 0.022;
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 10), noseMat);
      nose.scale.set(1.2, 0.85, 0.8);
      nose.position.set(0, 0.102, 0.145);

      // 貼合頭型的圓弧「王」字額紋與臉頰虎紋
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

      // 翹起的小尾巴
      const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.11, 6, 10), tigerMat);
      tail.position.set(0, -0.04, -0.125);
      tail.rotation.x = -0.85;

      group.add(
        body, belly, pawL, pawR, footL, footR,
        head, earL, earInnerL, earR, earInnerR,
        eyeL, eyeR, blushL, blushR, muzzleL, muzzleR, nose,
        browTop, browMid, browVert, cheekStripeL, cheekStripeR, tail
      );
    } else {
      // 幸運小鯉魚（橘白雙色錦鯉）
      const orangeMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.35 });
      const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfefce8, roughness: 0.35 });
      const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.2 });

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
    }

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
