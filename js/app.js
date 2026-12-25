import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio.js';
import { ParticleSystem } from './particles.js';
import { PokeBoxBuilder, PokeFingerEffect, createWoodMaterialMaps, createHealingDeskProps } from './boxBuilder.js';
import { CaptureStudio } from './studio.js';

const DEFAULT_EXCHANGE_GIFTS = [
  { name: '原木小陀螺', type: 0 },
  { name: '絨毛熊寶寶', type: 1 },
  { name: '招財虎爺公仔', type: 6 },
  { name: '快樂鯉魚公仔', type: 7 },
  { name: '可愛木雕小鴨', type: 2 },
  { name: '祈福木質達摩', type: 3 },
  { name: '手工餅乾禮盒', type: 4 },
  { name: '黃金幸運星吊飾', type: 5 },
  { name: '暖心香氛蠟燭', type: 8 },
  { name: '迷你盆栽小樹', type: 9 },
  { name: '復古木紋相機', type: 10 },
  { name: '日系抹茶茶碗', type: 11 }
];

const STORAGE_KEY = 'poke_box_lottery_state_v1';

class PokeBoxApp {
  constructor() {
    this.container = document.getElementById('canvas-container');
    this.sound = new SoundEngine();

    this.mode = 'play'; // 'play' | 'setup'
    this.boxData = this.createBoxData(3, 4, 0, 'retro');
    this.editingCellIndex = 0;
    this.autoRotate = false;
    this.cameraShake = 0;
    this.isImmersive = false;
    this.isSetupLocked = false;
    this.revealLogs = []; // 歷程記錄
    this.pokingCells = new Set(); // 防止動畫期間重複點擊同一格
    this.sequenceTimers = [];
    this.confirmCallback = null;

    this.history = [];
    this.historyIndex = -1;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.pointerDownPos = { x: 0, y: 0 };
    this.spin360BaseAngle = null;

    this.loadState();
    this.initThree();
    this.initModules();
    this.initUI();
    this.initCropper();
    this.initMascotDrag();
    this.initResizeObserver();

    this.syncHistoryDrawer();
    this.syncSetupLockUI();
    this.rebuildAndSync(true, false);

    window.addEventListener('beforeunload', (e) => {
      const pokedCount = this.boxData.cells.filter((c) => c.poked).length;
      if (pokedCount > 0 && pokedCount < this.boxData.cells.length) {
        e.preventDefault();
        e.returnValue = '';
      }
    });

    this.clock = new THREE.Clock();
    this.animate();
  }

  initThree() {
    this.scene = new THREE.Scene();
    // 午後陽光暖色景深霧氣，讓桌面邊緣自然融入背景
    this.scene.fog = new THREE.FogExp2(0xe9d8c0, 0.03);

    const width = window.innerWidth;
    const height = window.innerHeight;

    const isMobile = width < 900;
    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    if (isMobile) {
      this.camera.position.set(0, 6.2, 7.2);
    } else {
      this.camera.position.set(0, 4.8, 5.6);
    }

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2)
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.82;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    // 攝影棚級環境反射貼圖（適度強度保留立體明暗對比）
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    pmremGenerator.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    this.scene.environment = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    this.scene.environmentIntensity = 0.36;
    roomEnv.dispose();
    pmremGenerator.dispose();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.05;
    this.controls.minDistance = 2.8;
    this.controls.maxDistance = 14;
    this.controls.target.set(0, isMobile ? 0.1 : 0.45, isMobile ? 0.45 : 0);
    this.controls.update();

    const hemi = new THREE.HemisphereLight(0xfffbeb, 0x6b3a14, 0.42);
    this.scene.add(hemi);

    // 主光（午後斜射暖陽）
    const dirLight = new THREE.DirectionalLight(0xfff6ea, 1.05);
    dirLight.position.set(4.5, 9.2, 5.2);
    dirLight.castShadow = true;
    const shadowRes = isMobile ? 1024 : 2048;
    dirLight.shadow.mapSize.set(shadowRes, shadowRes);
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 25;
    dirLight.shadow.bias = -0.00035;
    dirLight.shadow.normalBias = 0.02;
    const d = 5.5;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    this.scene.add(dirLight);

    // 側逆輪廓光（勾勒木盒圓角倒角與 3D 公仔邊緣）
    const rimLight = new THREE.DirectionalLight(0xffe4c4, 0.4);
    rimLight.position.set(-5.5, 4.5, -5.0);
    this.scene.add(rimLight);

    // 柔光補光（適度提亮正面暗部）
    const fillLight = new THREE.DirectionalLight(0xfef3c7, 0.2);
    fillLight.position.set(-4, 3, 6);
    this.scene.add(fillLight);

    const tableMaps = createWoodMaterialMaps('#b88c62', '#8c613b');
    tableMaps.map.repeat.set(5, 5);
    tableMaps.bumpMap.repeat.set(5, 5);
    const tableMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 36),
      new THREE.MeshStandardMaterial({
        map: tableMaps.map,
        bumpMap: tableMaps.bumpMap,
        bumpScale: 0.015,
        roughness: 0.78,
        metalness: 0.02
      })
    );
    tableMesh.rotation.x = -Math.PI / 2;
    tableMesh.receiveShadow = true;
    this.scene.add(tableMesh);

    // 午後療癒紓壓桌面裝飾
    this.deskProps = createHealingDeskProps(this.scene);

    // 緩緩飄浮的午後陽光金色微塵光點
    this.initAmbientDust();

    window.addEventListener('resize', () => this.onWindowResize());
  }

  initAmbientDust() {
    const count = 60;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 9;
      positions[i * 3 + 1] = 0.4 + Math.random() * 4.2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 9;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xfffbeb,
      size: 0.055,
      transparent: true,
      opacity: 0.55
    });
    this.ambientDust = new THREE.Points(geo, mat);
    this.scene.add(this.ambientDust);
  }

  initModules() {
    this.particles = new ParticleSystem(this.scene, 260);
    this.boxBuilder = new PokeBoxBuilder(this.scene);
    this.pokeFinger = new PokeFingerEffect(this.scene);

    this.studio = new CaptureStudio({
      renderer: this.renderer,
      scene: this.scene,
      camera: this.camera,
      sound: this.sound,
      onStatusChange: (msg) => {
        document.getElementById('studio-status').innerHTML =
          `<i class="fa-solid fa-circle-check"></i> ${msg}`;
      },
      on360Progress: (progress) => {
        if (progress === null) {
          this.spin360BaseAngle = null;
          return;
        }
        if (this.spin360BaseAngle === null) {
          const dx = this.camera.position.x - this.controls.target.x;
          const dz = this.camera.position.z - this.controls.target.z;
          this.spin360BaseAngle = {
            radius: Math.hypot(dx, dz),
            startAngle: Math.atan2(dz, dx),
            y: this.camera.position.y
          };
        }
        const angle = this.spin360BaseAngle.startAngle + progress * Math.PI * 2;
        this.camera.position.x =
          this.controls.target.x + Math.cos(angle) * this.spin360BaseAngle.radius;
        this.camera.position.z =
          this.controls.target.z + Math.sin(angle) * this.spin360BaseAngle.radius;
        this.camera.position.y = this.spin360BaseAngle.y;
        this.controls.update();
      }
    });
  }

  initUI() {
    window.addEventListener('pointerdown', () => this.sound.unlock(), { once: true });

    const panel = document.getElementById('control-panel');
    if (window.innerWidth < 900) {
      panel.classList.add('collapsed');
    }
    document.getElementById('mobile-sheet-handle').addEventListener('click', () => {
      panel.classList.toggle('collapsed');
      this.sound.playClick();
    });

    document.getElementById('tab-play').addEventListener('click', () => this.setMode('play'));
    document.getElementById('tab-setup').addEventListener('click', () => this.setMode('setup'));

    document.getElementById('select-grid-size').addEventListener('change', (e) => {
      const val = e.target.value;
      const customRow = document.getElementById('custom-grid-row');
      if (val === 'custom') {
        customRow.classList.remove('hidden');
        document.getElementById('input-custom-cols').value = String(this.boxData.cols);
        document.getElementById('input-custom-rows').value = String(this.boxData.rows);
        return;
      }
      customRow.classList.add('hidden');
      const [cols, rows] = val.split('x').map(Number);
      this.applyGridSize(cols, rows);
    });

    document.getElementById('btn-apply-custom-grid').addEventListener('click', () => {
      const cols = Math.max(1, Math.min(8, Number(document.getElementById('input-custom-cols').value) || 3));
      const rows = Math.max(1, Math.min(8, Number(document.getElementById('input-custom-rows').value) || 4));
      document.getElementById('input-custom-cols').value = String(cols);
      document.getElementById('input-custom-rows').value = String(rows);
      this.applyGridSize(cols, rows);
      this.showToast(`已套用自訂 ${cols} × ${rows}（共 ${cols * rows} 格）盲盒！`);
    });

    document.getElementById('select-wood-tone').addEventListener('change', (e) => {
      this.boxData.woodTone = Number(e.target.value);
      this.rebuildAndSync(true);
    });

    // 封面主題選擇與自訂圖片上傳
    document.getElementById('select-cover-theme').addEventListener('change', (e) => {
      const theme = e.target.value;
      this.boxData.coverTheme = theme;
      document.getElementById('custom-cover-upload-row').classList.toggle('hidden', theme !== 'custom');
      this.rebuildAndSync(true);
    });

    document.getElementById('btn-upload-cover').addEventListener('click', () => {
      document.getElementById('cover-image-input').click();
    });

    document.getElementById('cover-image-input').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          this.openCropModal(img, 'box', -1);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    });

    document.getElementById('btn-random-poke').addEventListener('click', () => {
      this.pokeRandomCell();
    });

    document.getElementById('btn-poke-all').addEventListener('click', () => {
      this.pokeAllCells();
    });

    document.getElementById('btn-poke-sequence').addEventListener('click', () => {
      this.pokeAllSequentially();
    });

    document.getElementById('btn-shuffle-prizes').addEventListener('click', () => {
      this.shufflePrizes();
      this.showToast('已將所有格子裡的交換禮物重新洗牌！');
    });

    document.getElementById('btn-refill-all').addEventListener('click', () => {
      const hasPoked = this.boxData.cells.some((c) => c.poked);
      const doRefill = () => {
        this.clearSequenceTimers();
        this.boxData.cells.forEach((c) => { c.poked = false; });
        this.hideRevealCard();
        this.rebuildAndSync(true);
        this.showToast('封膜已全部重貼！可以開始新一輪抽獎。');
      };
      if (!hasPoked) {
        doRefill();
        return;
      }
      this.showConfirm(
        '全部重貼封膜？',
        '這將會把所有已戳破的格子復原為全新封膜，準備好進行下一輪抽獎嗎？',
        doRefill
      );
    });

    // 批次填入禮物清單
    document.getElementById('btn-apply-batch').addEventListener('click', () => {
      const raw = document.getElementById('textarea-batch-prizes').value;
      const lines = raw.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      if (lines.length === 0) {
        this.showToast('請先輸入至少一個交換禮物名稱！');
        return;
      }
      this.boxData.cells.forEach((cell, idx) => {
        cell.prizeName = lines[idx % lines.length];
        cell.prizeType = idx % 12;
        cell.poked = false;
      });
      this.shufflePrizes(false);
      this.hideRevealCard();
      this.rebuildAndSync(true);
      this.showToast(`已將 ${lines.length} 項交換禮物隨機分配到 ${this.boxData.cells.length} 個盲盒中！`);
    });

    // 批次多選上傳禮物圖片（開獎顯示）與批次封面圖片
    const fitBatchImage = (file) => new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const size = 320;
          const c = document.createElement('canvas');
          c.width = size;
          c.height = size;
          const ctx = c.getContext('2d');
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          const iw = img.naturalWidth || img.width || 1;
          const ih = img.naturalHeight || img.height || 1;
          const scale = Math.max(size / iw, size / ih);
          const dw = iw * scale;
          const dh = ih * scale;
          ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
          resolve({ dataUrl: c.toDataURL('image/jpeg', 0.88), canvas: c });
        };
        img.onerror = () => resolve(null);
        img.src = reader.result;
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });

    document.getElementById('btn-batch-prize-imgs').addEventListener('click', () => {
      document.getElementById('batch-prize-imgs-input').click();
    });

    document.getElementById('batch-prize-imgs-input').addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (files.length === 0) return;

      const results = (await Promise.all(files.map(fitBatchImage))).filter(Boolean);
      if (results.length === 0) return;

      const total = this.boxData.cells.length;
      const count = Math.min(total, results.length);
      for (let i = 0; i < count; i++) {
        const cell = this.boxData.cells[i];
        cell.prizeImage = results[i].dataUrl;
        if (DEFAULT_EXCHANGE_GIFTS.some((g) => g.name === cell.prizeName)) {
          cell.prizeName = '';
        }
      }
      this.syncPanelUI();
      this.saveState();
      this.showToast(`已批次設定前 ${count} 格的開獎禮物圖片！`);
    });

    document.getElementById('btn-batch-cover-imgs').addEventListener('click', () => {
      document.getElementById('batch-cover-imgs-input').click();
    });

    document.getElementById('batch-cover-imgs-input').addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (files.length === 0) return;

      const results = (await Promise.all(files.map(fitBatchImage))).filter(Boolean);
      if (results.length === 0) return;

      const total = this.boxData.cells.length;
      const count = Math.min(total, results.length);
      for (let i = 0; i < count; i++) {
        const img = new Image();
        img.src = results[i].canvas.toDataURL('image/png');
        await new Promise((r) => { img.onload = r; img.onerror = r; });
        this.boxBuilder.setCellCustomImage(i, img);
        this.boxBuilder.updateCell(i, this.boxData);
      }
      this.syncPanelUI();
      this.showToast(`已批次換上前 ${count} 格的封膜封面圖片！`);
    });

    // 單格禮物圖片上傳與清除（開獎揭曉顯示）
    document.getElementById('btn-upload-cell-prize-img').addEventListener('click', () => {
      document.getElementById('cell-prize-img-input').click();
    });

    document.getElementById('cell-prize-img-input').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const targetIdx = this.editingCellIndex;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          this.openCropModal(img, 'prize', targetIdx);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    });

    document.getElementById('btn-clear-cell-prize-img').addEventListener('click', () => {
      const cell = this.boxData.cells[this.editingCellIndex];
      if (!cell) return;
      cell.prizeImage = null;
      this.saveState();
      this.showToast(`已清除第 ${String(this.editingCellIndex + 1).padStart(2, '0')} 格的禮物圖片。`);
    });

    // 單格專屬封面圖片上傳與清除
    document.getElementById('btn-upload-cell-cover').addEventListener('click', () => {
      document.getElementById('cell-cover-input').click();
    });

    document.getElementById('cell-cover-input').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const targetIdx = this.editingCellIndex;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          this.openCropModal(img, 'cell', targetIdx);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    });

    document.getElementById('btn-clear-cell-cover').addEventListener('click', () => {
      this.boxBuilder.setCellCustomImage(this.editingCellIndex, null);
      this.updateCellAndSync(this.editingCellIndex, false);
      this.showToast(`已清除第 ${String(this.editingCellIndex + 1).padStart(2, '0')} 格的專屬封面圖。`);
    });

    document.getElementById('btn-apply-cell-prize').addEventListener('click', () => {
      const cell = this.boxData.cells[this.editingCellIndex];
      if (!cell) return;
      const prizeType = Number(document.getElementById('select-cell-prize-type').value);
      const rawName = document.getElementById('input-cell-prize-name').value.trim();
      const fallback = DEFAULT_EXCHANGE_GIFTS[this.editingCellIndex % DEFAULT_EXCHANGE_GIFTS.length];
      const prizeName = rawName || (cell.prizeImage ? '' : fallback.name);

      cell.prizeType = prizeType;
      cell.prizeName = prizeName;
      this.updateCellAndSync(this.editingCellIndex, true);
      const displayLabel = prizeName || '自訂禮物圖片';
      this.showToast(`第 ${String(this.editingCellIndex + 1).padStart(2, '0')} 格已設為「${displayLabel}」`);
    });

    document.getElementById('btn-finish-setup').addEventListener('click', () => {
      this.boxData.cells.forEach((c) => { c.poked = false; });
      this.revealLogs = [];
      this.syncHistoryDrawer();
      this.hideRevealCard();
      this.isSetupLocked = true;
      this.syncSetupLockUI();
      this.setMode('play');
      this.rebuildAndSync(true);
      this.showToast('封膜已蓋好並鎖定防劇透！快請大家輪流抽禮物！');
    });

    // 長按 1.5 秒解鎖編輯（防偷看保護）
    this.initHoldToUnlock();

    // 沉浸模式切換
    const setImmersive = (val) => {
      this.isImmersive = val;
      document.getElementById('top-bar').classList.toggle('hidden', val);
      document.getElementById('control-panel').classList.toggle('hidden', val);
      document.getElementById('btn-exit-immersive').classList.toggle('hidden', !val);
      this.sound.playClick();
    };
    document.getElementById('btn-immersive').addEventListener('click', () => setImmersive(true));
    document.getElementById('btn-exit-immersive').addEventListener('click', () => setImmersive(false));

    // 歷程記錄開關
    const historyDrawer = document.getElementById('history-drawer');
    document.getElementById('btn-history-log').addEventListener('click', () => {
      historyDrawer.classList.toggle('hidden');
      this.sound.playClick();
    });
    document.getElementById('btn-close-history').addEventListener('click', () => {
      historyDrawer.classList.add('hidden');
    });

    document.getElementById('btn-close-reveal').addEventListener('click', () => {
      this.hideRevealCard();
    });

    document.getElementById('btn-undo').addEventListener('click', () => this.undo());
    document.getElementById('btn-redo').addEventListener('click', () => this.redo());

    const moreBtn = document.getElementById('btn-more-menu');
    const moreDropdown = document.getElementById('more-dropdown');
    moreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isHidden = moreDropdown.classList.toggle('hidden');
      moreBtn.setAttribute('aria-expanded', String(!isHidden));
      this.sound.playClick();
    });
    document.addEventListener('click', () => {
      moreDropdown.classList.add('hidden');
      moreBtn.setAttribute('aria-expanded', 'false');
    });
    moreDropdown.addEventListener('click', (e) => e.stopPropagation());

    document.getElementById('menu-bgm').addEventListener('click', () => {
      const next = !this.sound.bgmEnabled;
      this.sound.setBgmEnabled(next);
      this.updateBadge('status-bgm', next);
    });
    document.getElementById('menu-sfx').addEventListener('click', () => {
      const next = !this.sound.sfxEnabled;
      this.sound.setSfxEnabled(next);
      this.updateBadge('status-sfx', next);
    });
    document.getElementById('menu-autorotate').addEventListener('click', () => {
      this.autoRotate = !this.autoRotate;
      this.controls.autoRotate = this.autoRotate;
      this.updateBadge('status-autorotate', this.autoRotate);
    });
    document.getElementById('menu-reset-camera').addEventListener('click', () => {
      this.resetCameraView();
      moreDropdown.classList.add('hidden');
    });

    document.getElementById('menu-export-json').addEventListener('click', () => this.exportJSON());
    document.getElementById('menu-import-json').addEventListener('click', () => {
      document.getElementById('json-file-input').click();
    });
    document.getElementById('json-file-input').addEventListener('change', (e) => this.importJSON(e));
    document.getElementById('menu-clear-all').addEventListener('click', () => {
      moreDropdown.classList.add('hidden');
      this.showConfirm(
        '清除全部設定並重設？',
        '將還原為預設 12 格盲盒並清空目前的禮物清單與開獎紀錄（執行後仍可按 Ctrl+Z 復原）。',
        () => {
          this.boxData = this.createBoxData(3, 4, 0, 'retro');
          this.boxBuilder.setCustomCoverImage(null);
          this.boxBuilder.cellImageMap.clear();
          this.editingCellIndex = 0;
          this.revealLogs = [];
          this.syncHistoryDrawer();
          this.isSetupLocked = false;
          this.syncSetupLockUI();
          this.autoRotate = false;
          this.controls.autoRotate = false;
          this.updateBadge('status-autorotate', false);
          document.getElementById('textarea-batch-prizes').value = '';
          document.getElementById('custom-grid-row').classList.add('hidden');
          this.resetCameraView();
          this.hideRevealCard();
          this.rebuildAndSync(true);
          this.showToast('已一鍵清除全部設定並重設為初始盲盒（可按復原找回）。');
        }
      );
    });

    // 二次確認對話框按鈕事件
    document.getElementById('btn-confirm-cancel').addEventListener('click', () => this.hideConfirm());
    document.getElementById('confirm-backdrop').addEventListener('click', () => this.hideConfirm());
    document.getElementById('btn-confirm-ok').addEventListener('click', () => {
      const cb = this.confirmCallback;
      this.hideConfirm();
      if (cb) cb();
    });

    // 拍照與錄影工作室
    const studioModal = document.getElementById('studio-modal');
    document.getElementById('btn-studio').addEventListener('click', () => {
      studioModal.classList.toggle('hidden');
      this.sound.playClick();
    });
    document.getElementById('btn-close-studio').addEventListener('click', () => {
      studioModal.classList.add('hidden');
      document.getElementById('toggle-preview-frame').checked = false;
      this.studio.setPreviewVisible(false);
    });

    document.querySelectorAll('.ratio-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.ratio-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById('studio-width').value = btn.dataset.w;
        document.getElementById('studio-height').value = btn.dataset.h;
        this.studio.setDimensions(btn.dataset.w, btn.dataset.h);
      });
    });

    ['studio-width', 'studio-height'].forEach((id) => {
      document.getElementById(id).addEventListener('input', () => {
        const w = document.getElementById('studio-width').value;
        const h = document.getElementById('studio-height').value;
        this.studio.setDimensions(w, h);
      });
    });

    document.getElementById('toggle-preview-frame').addEventListener('change', (e) => {
      this.studio.setPreviewVisible(e.target.checked);
    });
    document.getElementById('toggle-wm-fb').addEventListener('change', (e) => {
      this.studio.setWatermarkOptions({ showFb: e.target.checked });
    });
    document.getElementById('toggle-wm-copyright').addEventListener('change', (e) => {
      this.studio.setWatermarkOptions({ showCopyright: e.target.checked });
    });
    document.getElementById('btn-take-photo').addEventListener('click', () => {
      this.studio.takePhoto();
    });
    document.getElementById('btn-record-manual').addEventListener('click', (e) => {
      const active = this.studio.toggleManualRecord();
      e.currentTarget.classList.toggle('recording', active);
      document.getElementById('record-manual-text').textContent =
        active ? '停止手動錄影並下載' : '開始手動錄影 (WebM)';
    });
    document.getElementById('btn-record-360').addEventListener('click', () => {
      this.studio.record360();
    });

    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) this.redo();
        else this.undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        this.redo();
        return;
      }
      if (e.key === 'Escape') {
        const cropModal = document.getElementById('crop-modal');
        if (!cropModal.classList.contains('hidden')) {
          this.closeCropModal();
          return;
        }
        const confirmModal = document.getElementById('confirm-modal');
        if (!confirmModal.classList.contains('hidden')) {
          this.hideConfirm();
          return;
        }
        if (!document.getElementById('reveal-card').classList.contains('hidden')) {
          this.hideRevealCard();
          return;
        }
        if (!document.getElementById('history-drawer').classList.contains('hidden')) {
          document.getElementById('history-drawer').classList.add('hidden');
          return;
        }
        if (!studioModal.classList.contains('hidden')) {
          studioModal.classList.add('hidden');
          document.getElementById('toggle-preview-frame').checked = false;
          this.studio.setPreviewVisible(false);
        }
        return;
      }
      if (e.code === 'Space' && this.mode === 'play') {
        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
        if (!document.getElementById('confirm-modal').classList.contains('hidden')) return;
        if (!document.getElementById('crop-modal').classList.contains('hidden')) return;
        e.preventDefault();
        this.pokeRandomCell();
      }
    });

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    });
    dom.addEventListener('pointermove', (e) => this.onCanvasPointerMove(e));
    dom.addEventListener('pointerleave', () => {
      this.boxBuilder.setHoveredCell(-1);
      dom.style.cursor = 'grab';
    });
    window.addEventListener('pointerup', (e) => this.onCanvasPointerUp(e));
  }

  initHoldToUnlock() {
    const btn = document.getElementById('btn-hold-unlock');
    const progressEl = btn.querySelector('.hold-progress');
    let timer = null;
    let startTime = 0;
    const duration = 1500;

    const resetHold = () => {
      if (timer) cancelAnimationFrame(timer);
      timer = null;
      progressEl.style.width = '0%';
    };

    const tick = (now) => {
      const pct = Math.min(100, ((now - startTime) / duration) * 100);
      progressEl.style.width = `${pct}%`;
      if (pct >= 100) {
        resetHold();
        this.isSetupLocked = false;
        this.syncSetupLockUI();
        this.sound.playClick();
        this.showToast('已解鎖藏禮清單編輯！');
      } else {
        timer = requestAnimationFrame(tick);
      }
    };

    btn.addEventListener('pointerdown', (e) => {
      btn.setPointerCapture(e.pointerId);
      startTime = performance.now();
      timer = requestAnimationFrame(tick);
    });
    btn.addEventListener('pointerup', resetHold);
    btn.addEventListener('pointercancel', resetHold);
  }

  syncSetupLockUI() {
    document.getElementById('setup-lock-overlay').classList.toggle('hidden', !this.isSetupLocked);
    document.getElementById('setup-editor-body').classList.toggle('hidden', this.isSetupLocked);
  }

  onCanvasPointerMove(e) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.boxBuilder.interactiveTargets, false);
    if (hits.length > 0 && hits[0].object.userData.isFoilCell && !hits[0].object.userData.poked) {
      this.boxBuilder.setHoveredCell(hits[0].object.userData.cellIndex);
      this.renderer.domElement.style.cursor = 'pointer';
    } else {
      this.boxBuilder.setHoveredCell(-1);
      this.renderer.domElement.style.cursor = 'grab';
    }
  }

  initMascotDrag() {
    const mascot = document.getElementById('mascot-widget');
    let dragging = false;
    let offsetX = 0;
    let offsetY = 0;

    mascot.addEventListener('pointerdown', (e) => {
      dragging = true;
      mascot.setPointerCapture(e.pointerId);
      mascot.classList.add('dragging');
      const rect = mascot.getBoundingClientRect();
      offsetX = e.clientX - rect.left;
      offsetY = e.clientY - rect.top;
    });

    mascot.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const maxX = window.innerWidth - mascot.offsetWidth - 8;
      const maxY = window.innerHeight - mascot.offsetHeight - 8;
      const nextX = Math.max(8, Math.min(maxX, e.clientX - offsetX));
      const nextY = Math.max(8, Math.min(maxY, e.clientY - offsetY));
      mascot.style.left = `${nextX}px`;
      mascot.style.top = `${nextY}px`;
      mascot.style.bottom = 'auto';
    });

    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      mascot.classList.remove('dragging');
      try { mascot.releasePointerCapture(e.pointerId); } catch {}
    };
    mascot.addEventListener('pointerup', endDrag);
    mascot.addEventListener('pointercancel', endDrag);
  }

  initResizeObserver() {
    const topBar = document.getElementById('top-bar');
    const panel = document.getElementById('control-panel');
    const syncTopBarMetrics = () => {
      const rect = topBar.getBoundingClientRect();
      document.documentElement.style.setProperty('--topbar-bottom', `${Math.round(rect.bottom)}px`);
      if (window.innerWidth >= 900) {
        panel.style.top = `${Math.round(rect.bottom + 12)}px`;
      } else {
        panel.style.top = '';
      }
      this.studio.updatePreviewFrame();
    };
    const ro = new ResizeObserver(syncTopBarMetrics);
    ro.observe(topBar);
    window.addEventListener('resize', syncTopBarMetrics);
  }

  applyGridSize(cols, rows) {
    this.boxData.cols = cols;
    this.boxData.rows = rows;
    this.boxData.cells = this.createCellsArray(cols * rows);
    this.boxBuilder.cellImageMap.clear();
    this.editingCellIndex = 0;
    this.hideRevealCard();
    this.rebuildAndSync(true);
  }

  createCellsArray(count) {
    // 隨機洗牌預設療癒禮物（含小陀螺、熊寶寶、小鴨、扭蛋等）
    const pool = [...DEFAULT_EXCHANGE_GIFTS];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return Array.from({ length: count }, (_, i) => {
      const item = pool[i % pool.length];
      return {
        poked: false,
        prizeType: item.type,
        prizeName: item.name
      };
    });
  }

  createBoxData(cols = 3, rows = 4, woodTone = 0, coverTheme = 'retro') {
    return {
      cols,
      rows,
      woodTone,
      coverTheme,
      cells: this.createCellsArray(cols * rows)
    };
  }

  setMode(nextMode) {
    this.mode = nextMode;
    this.sound.playClick();
    const tabPlay = document.getElementById('tab-play');
    const tabSetup = document.getElementById('tab-setup');
    tabPlay.classList.toggle('active', nextMode === 'play');
    tabSetup.classList.toggle('active', nextMode === 'setup');
    tabPlay.setAttribute('aria-selected', String(nextMode === 'play'));
    tabSetup.setAttribute('aria-selected', String(nextMode === 'setup'));
    document.getElementById('panel-play').classList.toggle('hidden', nextMode !== 'play');
    document.getElementById('panel-setup').classList.toggle('hidden', nextMode !== 'setup');
  }

  shufflePrizes(recordHistory = true) {
    const cells = this.boxData.cells;
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmpName = cells[i].prizeName;
      const tmpType = cells[i].prizeType;
      cells[i].prizeName = cells[j].prizeName;
      cells[i].prizeType = cells[j].prizeType;
      cells[j].prizeName = tmpName;
      cells[j].prizeType = tmpType;
    }
    this.rebuildAndSync(recordHistory);
  }

  pokeRandomCell() {
    const unpoked = this.boxData.cells
      .map((c, idx) => ({ c, idx }))
      .filter((item) => !item.c.poked && !this.pokingCells.has(item.idx));
    if (unpoked.length === 0) {
      if (this.pokingCells.size === 0) {
        this.showToast('全部盲盒都已經抽完囉！可點「全部重貼封膜」再玩一輪。');
      }
      return;
    }
    const pick = unpoked[Math.floor(Math.random() * unpoked.length)];
    this.pokeCell(pick.idx);
  }

  /**
   * 觸發真實手指戳破手感：3D 手指急速下戳 -> 接觸瞬間撕裂紙瓣 + 鏡頭微震 + 音效 + 紙屑 + 揭曉
   */
  pokeCell(cellIdx) {
    const cell = this.boxData.cells[cellIdx];
    if (!cell || cell.poked || this.pokingCells.has(cellIdx)) return;

    const cm = this.boxBuilder.cellMeshes[cellIdx];
    if (!cm) return;

    this.pokingCells.add(cellIdx);
    const worldPos = new THREE.Vector3();
    cm.foilMesh.getWorldPosition(worldPos);

    this.pokeFinger.trigger(worldPos, () => {
      this.pokingCells.delete(cellIdx);
      cell.poked = true;
      this.cameraShake = 0.085;
      this.sound.playPoke(true);
      this.particles.emit(worldPos, 32, { speed: 4.5, spread: 0.95 });
      this.revealLogs.unshift({ cellNum: cellIdx + 1, prizeName: cell.prizeName });
      this.syncHistoryDrawer();
      this.showRevealCard(cellIdx + 1, cell.prizeName, cell.prizeImage);
      this.updateCellAndSync(cellIdx, true);

      const remaining = this.boxData.cells.filter((c) => !c.poked).length;
      if (remaining === 0) {
        setTimeout(() => {
          this.sound.playFanfare();
          this.particles.emit(new THREE.Vector3(0, 1.3, 0), 85, { speed: 6.2, spread: 1.8 });
          this.showToast('本輪所有盲盒皆已抽出！感謝大家參與。');
        }, 260);
      }
    });
  }

  clearSequenceTimers() {
    this.sequenceTimers.forEach((id) => clearTimeout(id));
    this.sequenceTimers = [];
  }

  pokeAllCells() {
    this.clearSequenceTimers();
    const unpoked = this.boxData.cells
      .map((c, idx) => ({ c, idx }))
      .filter((item) => !item.c.poked);
    if (unpoked.length === 0) {
      this.showToast('全部盲盒都已經抽完囉！');
      return;
    }

    this.cameraShake = 0.11;
    this.sound.playPoke(true);
    unpoked.forEach(({ c, idx }) => {
      c.poked = true;
      this.revealLogs.unshift({ cellNum: idx + 1, prizeName: c.prizeName });
      this.boxBuilder.updateCell(idx, this.boxData);
    });
    this.particles.emit(new THREE.Vector3(0, 1.25, 0), 95, { speed: 6.4, spread: 1.9 });
    this.sound.playFanfare();
    this.syncHistoryDrawer();
    this.hideRevealCard();
    this.syncPanelUI();
    this.pushHistory();
    this.saveState();
  }

  pokeAllSequentially() {
    this.clearSequenceTimers();
    const unpoked = this.boxData.cells
      .map((c, idx) => ({ c, idx }))
      .filter((item) => !item.c.poked);
    if (unpoked.length === 0) {
      this.showToast('全部盲盒都已經抽完囉！');
      return;
    }

    this.hideRevealCard();
    const stepMs = 220;
    unpoked.forEach(({ c, idx }, order) => {
      const timerId = setTimeout(() => {
        if (c.poked) return;
        c.poked = true;
        this.cameraShake = 0.06;
        this.sound.playPoke(true);

        const cm = this.boxBuilder.cellMeshes[idx];
        if (cm) {
          const wp = new THREE.Vector3();
          cm.foilMesh.getWorldPosition(wp);
          this.particles.emit(wp, 24, { speed: 4.2, spread: 0.9 });
        }

        this.revealLogs.unshift({ cellNum: idx + 1, prizeName: c.prizeName });
        this.syncHistoryDrawer();
        this.updateCellAndSync(idx, order === unpoked.length - 1);

        if (order === unpoked.length - 1) {
          setTimeout(() => {
            this.sound.playFanfare();
            this.particles.emit(new THREE.Vector3(0, 1.3, 0), 85, { speed: 6.2, spread: 1.8 });
          }, 220);
        }
      }, order * stepMs);
      this.sequenceTimers.push(timerId);
    });
  }

  resetCameraView() {
    const isMobile = window.innerWidth < 900;
    if (isMobile) {
      this.camera.position.set(0, 6.2, 7.2);
      this.controls.target.set(0, 0.1, 0.45);
    } else {
      this.camera.position.set(0, 4.8, 5.6);
      this.controls.target.set(0, 0.45, 0);
    }
    this.controls.update();
  }

  repokeCellFromHistory(logIndex) {
    const item = this.revealLogs[logIndex];
    if (!item) return;
    const cellIdx = item.cellNum - 1;
    const cell = this.boxData.cells[cellIdx];
    this.revealLogs.splice(logIndex, 1);
    if (cell) {
      cell.poked = false;
      this.updateCellAndSync(cellIdx, true);
    } else {
      this.saveState();
    }
    this.syncHistoryDrawer();
    this.hideRevealCard();
    this.sound.playClick();
    this.showToast(`第 ${String(item.cellNum).padStart(2, '0')} 格已蓋回封膜，可重新抽獎！`);
  }

  deleteHistoryLog(logIndex) {
    const item = this.revealLogs[logIndex];
    if (!item) return;
    this.revealLogs.splice(logIndex, 1);
    this.syncHistoryDrawer();
    this.saveState();
    this.sound.playClick();
    this.showToast(`已刪除第 ${String(item.cellNum).padStart(2, '0')} 格的歷史紀錄。`);
  }

  syncHistoryDrawer() {
    const listEl = document.getElementById('history-list');
    if (this.revealLogs.length === 0) {
      listEl.innerHTML = '<p class="empty-history">尚未抽出任何盲盒，點擊木盒上的編號格開始吧！</p>';
      return;
    }
    listEl.innerHTML = '';
    this.revealLogs.forEach((item, logIdx) => {
      const row = document.createElement('div');
      row.className = 'history-item';

      const pill = document.createElement('span');
      pill.className = 'num-pill';
      pill.textContent = `第 ${String(item.cellNum).padStart(2, '0')} 格`;

      const giftTxt = document.createElement('span');
      giftTxt.className = 'gift-txt';
      giftTxt.textContent = item.prizeName || '自訂禮物圖片';

      const actions = document.createElement('div');
      actions.className = 'history-item-actions';

      const repokeBtn = document.createElement('button');
      repokeBtn.className = 'history-action-btn repoke';
      repokeBtn.title = '後悔恢復重抽（蓋回封膜）';
      repokeBtn.setAttribute('aria-label', `恢復第 ${item.cellNum} 格重抽`);
      repokeBtn.innerHTML = '<i class="fa-solid fa-rotate-left"></i>';
      repokeBtn.addEventListener('click', () => this.repokeCellFromHistory(logIdx));

      const delBtn = document.createElement('button');
      delBtn.className = 'history-action-btn delete';
      delBtn.title = '刪除此筆紀錄';
      delBtn.setAttribute('aria-label', `刪除第 ${item.cellNum} 格紀錄`);
      delBtn.innerHTML = '<i class="fa-solid fa-trash-can"></i>';
      delBtn.addEventListener('click', () => this.deleteHistoryLog(logIdx));

      actions.append(repokeBtn, delBtn);
      row.append(pill, giftTxt, actions);
      listEl.appendChild(row);
    });
  }

  showRevealCard(cellNum, prizeName, prizeImage = null) {
    const card = document.getElementById('reveal-card');
    document.getElementById('reveal-cell-tag').textContent =
      `第 ${String(cellNum).padStart(2, '0')} 格交換禮物揭曉`;
    const imgEl = document.getElementById('reveal-prize-img');
    if (prizeImage) {
      imgEl.src = prizeImage;
      imgEl.classList.remove('hidden');
    } else {
      imgEl.removeAttribute('src');
      imgEl.classList.add('hidden');
    }
    const nameEl = document.getElementById('reveal-prize-name');
    const cleanName = (prizeName || '').trim();
    if (prizeImage && !cleanName) {
      nameEl.classList.add('hidden');
    } else {
      nameEl.textContent = cleanName || '神秘交換禮物';
      nameEl.classList.remove('hidden');
    }
    card.classList.remove('hidden');
  }

  hideRevealCard() {
    document.getElementById('reveal-card').classList.add('hidden');
  }

  showConfirm(title, desc, onConfirm) {
    this.confirmCallback = onConfirm;
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-desc').textContent = desc;
    document.getElementById('confirm-modal').classList.remove('hidden');
    this.sound.playClick();
  }

  initCropper() {
    this.cropState = {
      img: null,
      target: 'box', // 'box' | 'cell'
      cellIdx: -1,
      fitMode: 'cover', // 'cover' | 'contain' | 'stretch'
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
      dragging: false,
      lastX: 0,
      lastY: 0
    };

    const modal = document.getElementById('crop-modal');
    const canvas = document.getElementById('crop-preview-canvas');
    const zoomRange = document.getElementById('crop-zoom-range');
    const zoomVal = document.getElementById('crop-zoom-val');

    const syncZoomUI = () => {
      zoomRange.value = String(this.cropState.zoom);
      zoomVal.textContent = `${this.cropState.zoom.toFixed(2)}×`;
    };

    document.getElementById('btn-crop-close').addEventListener('click', () => this.closeCropModal());
    document.getElementById('btn-crop-cancel').addEventListener('click', () => this.closeCropModal());
    document.getElementById('crop-backdrop').addEventListener('click', () => this.closeCropModal());

    document.querySelectorAll('.crop-mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.crop-mode-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.cropState.fitMode = btn.dataset.fit;
        this.cropState.offsetX = 0;
        this.cropState.offsetY = 0;
        this.renderCropPreview();
      });
    });

    zoomRange.addEventListener('input', (e) => {
      this.cropState.zoom = Number(e.target.value) || 1;
      syncZoomUI();
      this.renderCropPreview();
    });

    document.getElementById('btn-crop-reset').addEventListener('click', () => {
      this.cropState.zoom = 1;
      this.cropState.offsetX = 0;
      this.cropState.offsetY = 0;
      syncZoomUI();
      this.renderCropPreview();
    });

    canvas.addEventListener('pointerdown', (e) => {
      this.cropState.dragging = true;
      this.cropState.lastX = e.clientX;
      this.cropState.lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!this.cropState.dragging) return;
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / Math.max(1, rect.width);
      const scaleY = canvas.height / Math.max(1, rect.height);
      this.cropState.offsetX += (e.clientX - this.cropState.lastX) * scaleX;
      this.cropState.offsetY += (e.clientY - this.cropState.lastY) * scaleY;
      this.cropState.lastX = e.clientX;
      this.cropState.lastY = e.clientY;
      this.renderCropPreview();
    });

    const stopDrag = (e) => {
      if (!this.cropState.dragging) return;
      this.cropState.dragging = false;
      try { canvas.releasePointerCapture(e.pointerId); } catch {}
    };
    canvas.addEventListener('pointerup', stopDrag);
    canvas.addEventListener('pointercancel', stopDrag);

    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      this.cropState.zoom = Math.max(1, Math.min(3, +(this.cropState.zoom + delta).toFixed(2)));
      syncZoomUI();
      this.renderCropPreview();
    }, { passive: false });

    document.getElementById('btn-crop-apply').addEventListener('click', () => {
      this.applyCroppedImage();
      modal.classList.add('hidden');
    });
  }

  openCropModal(img, target, cellIdx) {
    this.cropState.img = img;
    this.cropState.target = target;
    this.cropState.cellIdx = cellIdx;
    this.cropState.fitMode = 'cover';
    this.cropState.zoom = 1;
    this.cropState.offsetX = 0;
    this.cropState.offsetY = 0;

    document.querySelectorAll('.crop-mode-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.fit === 'cover');
    });
    document.getElementById('crop-zoom-range').value = '1';
    document.getElementById('crop-zoom-val').textContent = '1.00×';
    let titleHtml = `<i class="fa-solid fa-crop-simple"></i> 調整第 ${String(cellIdx + 1).padStart(2, '0')} 格封面`;
    if (target === 'box') {
      titleHtml = '<i class="fa-solid fa-crop-simple"></i> 調整整面封面圖片';
    } else if (target === 'prize') {
      titleHtml = `<i class="fa-solid fa-gift"></i> 調整第 ${String(cellIdx + 1).padStart(2, '0')} 格禮物圖片`;
    }
    document.getElementById('crop-title').innerHTML = titleHtml;

    const canvas = document.getElementById('crop-preview-canvas');
    if (target === 'box') {
      const cols = this.boxData.cols || 3;
      const rows = this.boxData.rows || 4;
      const maxSide = 320;
      if (cols >= rows) {
        canvas.width = maxSide;
        canvas.height = Math.max(120, Math.round(maxSide * (rows / cols)));
      } else {
        canvas.height = maxSide;
        canvas.width = Math.max(120, Math.round(maxSide * (cols / rows)));
      }
    } else {
      canvas.width = 300;
      canvas.height = 300;
    }

    document.getElementById('crop-modal').classList.remove('hidden');
    this.renderCropPreview();
  }

  closeCropModal() {
    document.getElementById('crop-modal').classList.add('hidden');
    this.cropState.img = null;
  }

  renderCropToCanvas(ctx, outW, outH, previewW, previewH) {
    const { img, fitMode, zoom, offsetX, offsetY } = this.cropState;
    if (!img) return;

    ctx.fillStyle = '#faf6ef';
    ctx.fillRect(0, 0, outW, outH);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const iw = img.naturalWidth || img.width || 1;
    const ih = img.naturalHeight || img.height || 1;

    let baseW = outW;
    let baseH = outH;
    if (fitMode === 'cover') {
      const scale = Math.max(outW / iw, outH / ih);
      baseW = iw * scale;
      baseH = ih * scale;
    } else if (fitMode === 'contain') {
      const scale = Math.min(outW / iw, outH / ih);
      baseW = iw * scale;
      baseH = ih * scale;
    }

    const drawW = baseW * zoom;
    const drawH = baseH * zoom;
    const ratioX = outW / Math.max(1, previewW);
    const ratioY = outH / Math.max(1, previewH);
    const dx = (outW - drawW) / 2 + offsetX * ratioX;
    const dy = (outH - drawH) / 2 + offsetY * ratioY;

    ctx.drawImage(img, dx, dy, drawW, drawH);
  }

  renderCropPreview() {
    const canvas = document.getElementById('crop-preview-canvas');
    const ctx = canvas.getContext('2d');
    this.renderCropToCanvas(ctx, canvas.width, canvas.height, canvas.width, canvas.height);

    // 整面大圖模式時繪製切格輔助虛線
    if (this.cropState.target === 'box') {
      const cols = this.boxData.cols || 3;
      const rows = this.boxData.rows || 4;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      for (let c = 1; c < cols; c++) {
        const x = (canvas.width / cols) * c;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }
      for (let r = 1; r < rows; r++) {
        const y = (canvas.height / rows) * r;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  applyCroppedImage() {
    const previewCanvas = document.getElementById('crop-preview-canvas');
    const { target, cellIdx } = this.cropState;
    const outCanvas = document.createElement('canvas');

    if (target === 'box') {
      const cols = this.boxData.cols || 3;
      const rows = this.boxData.rows || 4;
      outCanvas.width = Math.min(1600, cols * 320);
      outCanvas.height = Math.min(1600, rows * 320);
    } else {
      outCanvas.width = 320;
      outCanvas.height = 320;
    }

    const outCtx = outCanvas.getContext('2d');
    this.renderCropToCanvas(
      outCtx,
      outCanvas.width,
      outCanvas.height,
      previewCanvas.width,
      previewCanvas.height
    );

    if (target === 'prize') {
      const dataUrl = outCanvas.toDataURL('image/jpeg', 0.88);
      const cell = this.boxData.cells[cellIdx];
      if (cell) {
        cell.prizeImage = dataUrl;
        const isBuiltinName = DEFAULT_EXCHANGE_GIFTS.some((g) => g.name === cell.prizeName);
        if (isBuiltinName) {
          cell.prizeName = '';
          if (this.editingCellIndex === cellIdx) {
            document.getElementById('input-cell-prize-name').value = '';
          }
        }
        this.saveState();
        this.showToast(`已為第 ${String(cellIdx + 1).padStart(2, '0')} 格設定開獎禮物圖片！`);
      }
      return;
    }

    const croppedImg = new Image();
    croppedImg.onload = () => {
      if (target === 'box') {
        this.boxBuilder.setCustomCoverImage(croppedImg);
        this.boxData.coverTheme = 'custom';
        this.rebuildAndSync(true);
        this.showToast('已套用自訂封面圖片並自動切割到每個格子！');
      } else {
        this.boxBuilder.setCellCustomImage(cellIdx, croppedImg);
        this.updateCellAndSync(cellIdx, false);
        this.showToast(`已為第 ${String(cellIdx + 1).padStart(2, '0')} 格換上專屬封面圖！`);
      }
    };
    croppedImg.src = outCanvas.toDataURL('image/png');
  }

  hideConfirm() {
    this.confirmCallback = null;
    document.getElementById('confirm-modal').classList.add('hidden');
  }

  saveState() {
    try {
      const payload = {
        boxData: this.boxData,
        revealLogs: this.revealLogs,
        isSetupLocked: this.isSetupLocked
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // 忽略瀏覽器無痕模式或空間限制錯誤
    }
  }

  loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed.boxData && Array.isArray(parsed.boxData.cells) && parsed.boxData.cells.length > 0) {
        this.boxData = parsed.boxData;
      }
      if (Array.isArray(parsed.revealLogs)) {
        this.revealLogs = parsed.revealLogs;
      }
      if (typeof parsed.isSetupLocked === 'boolean') {
        this.isSetupLocked = parsed.isSetupLocked;
      }
    } catch {
      // 若暫存毀損則使用預設狀態
    }
  }

  updateCellAndSync(cellIdx, recordHistory = false) {
    this.boxBuilder.updateCell(cellIdx, this.boxData);
    this.syncPanelUI();
    if (recordHistory) this.pushHistory();
    this.saveState();
  }

  rebuildAndSync(recordHistory = false, persist = true) {
    this.boxBuilder.rebuild(this.boxData);
    this.syncPanelUI();
    if (recordHistory) this.pushHistory();
    if (persist) this.saveState();
  }

  syncPanelUI() {
    const total = this.boxData.cells.length;
    const remaining = this.boxData.cells.filter((c) => !c.poked).length;
    const pct = total > 0 ? Math.round((remaining / total) * 100) : 0;
    document.getElementById('remaining-badge').textContent = `${remaining} / ${total} 格`;
    document.getElementById('remaining-bar-fill').style.width = `${pct}%`;

    const sizeKey = `${this.boxData.cols}x${this.boxData.rows}`;
    const selectSize = document.getElementById('select-grid-size');
    const hasPreset = Array.from(selectSize.options).some((opt) => opt.value === sizeKey);
    if (hasPreset) {
      selectSize.value = sizeKey;
    } else {
      selectSize.value = 'custom';
      document.getElementById('custom-grid-row').classList.remove('hidden');
      document.getElementById('input-custom-cols').value = String(this.boxData.cols);
      document.getElementById('input-custom-rows').value = String(this.boxData.rows);
    }
    document.getElementById('select-wood-tone').value = String(this.boxData.woodTone ?? 0);
    document.getElementById('select-cover-theme').value = this.boxData.coverTheme || 'retro';
    document.getElementById('custom-cover-upload-row').classList.toggle(
      'hidden',
      this.boxData.coverTheme !== 'custom'
    );

    const gridEl = document.getElementById('cell-picker-grid');
    gridEl.innerHTML = '';
    gridEl.style.gridTemplateColumns = `repeat(${this.boxData.cols}, 1fr)`;
    if (this.editingCellIndex >= total) this.editingCellIndex = 0;

    this.boxData.cells.forEach((cell, idx) => {
      const btn = document.createElement('button');
      btn.className = `cell-pick-btn ${idx === this.editingCellIndex ? 'active' : ''} ${cell.poked ? 'poked' : ''}`;
      btn.textContent = String(idx + 1).padStart(2, '0');
      btn.title = cell.prizeName;
      btn.addEventListener('click', () => {
        this.editingCellIndex = idx;
        this.syncPanelUI();
      });
      gridEl.appendChild(btn);
    });

    const editingCell = this.boxData.cells[this.editingCellIndex];
    if (editingCell) {
      document.getElementById('editing-cell-label').textContent =
        `第 ${String(this.editingCellIndex + 1).padStart(2, '0')} 格`;
      document.getElementById('select-cell-prize-type').value = String(editingCell.prizeType);
      document.getElementById('input-cell-prize-name').value = editingCell.prizeName || '';
    }
  }

  onCanvasPointerUp(e) {
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist > 6 || e.target !== this.renderer.domElement) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.boxBuilder.interactiveTargets, false);
    if (hits.length > 0 && hits[0].object.userData.isFoilCell) {
      this.pokeCell(hits[0].object.userData.cellIndex);
    }
  }

  pushHistory() {
    const snapshot = JSON.stringify(this.boxData);
    this.history = this.history.slice(0, this.historyIndex + 1);
    this.history.push(snapshot);
    if (this.history.length > 40) this.history.shift();
    this.historyIndex = this.history.length - 1;
    this.updateHistoryButtons();
  }

  undo() {
    if (this.historyIndex <= 0) return;
    this.historyIndex -= 1;
    this.boxData = JSON.parse(this.history[this.historyIndex]);
    this.rebuildAndSync(false);
    this.updateHistoryButtons();
    this.sound.playClick();
  }

  redo() {
    if (this.historyIndex >= this.history.length - 1) return;
    this.historyIndex += 1;
    this.boxData = JSON.parse(this.history[this.historyIndex]);
    this.rebuildAndSync(false);
    this.updateHistoryButtons();
    this.sound.playClick();
  }

  updateHistoryButtons() {
    document.getElementById('btn-undo').disabled = this.historyIndex <= 0;
    document.getElementById('btn-redo').disabled = this.historyIndex >= this.history.length - 1;
  }

  imageToDataUrl(img) {
    if (!img) return null;
    try {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth || img.width || 320;
      c.height = img.naturalHeight || img.height || 320;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  exportJSON() {
    const cellImages = {};
    this.boxBuilder.cellImageMap.forEach((img, idx) => {
      const dataUrl = this.imageToDataUrl(img);
      if (dataUrl) cellImages[idx] = dataUrl;
    });

    const payload = {
      project: 'poke-box-lottery',
      version: 5,
      boxData: this.boxData,
      revealLogs: this.revealLogs,
      isSetupLocked: this.isSetupLocked,
      customCoverDataUrl: this.imageToDataUrl(this.boxBuilder.customCoverImage),
      cellImages
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `poke-box-lottery-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    this.showToast('已匯出完整盲盒設定與禮物清單 JSON！');
  }

  importJSON(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!parsed.boxData || !Array.isArray(parsed.boxData.cells)) {
          throw new Error('格式無效');
        }
        this.boxData = parsed.boxData;
        this.revealLogs = Array.isArray(parsed.revealLogs) ? parsed.revealLogs : [];
        this.isSetupLocked = Boolean(parsed.isSetupLocked);
        this.editingCellIndex = 0;

        this.boxBuilder.setCustomCoverImage(null);
        this.boxBuilder.cellImageMap.clear();

        if (parsed.customCoverDataUrl) {
          const coverImg = new Image();
          coverImg.onload = () => {
            this.boxBuilder.setCustomCoverImage(coverImg);
            this.rebuildAndSync(false);
          };
          coverImg.src = parsed.customCoverDataUrl;
        }

        if (parsed.cellImages && typeof parsed.cellImages === 'object') {
          Object.entries(parsed.cellImages).forEach(([idxStr, dataUrl]) => {
            const img = new Image();
            img.onload = () => {
              this.boxBuilder.setCellCustomImage(Number(idxStr), img);
              this.rebuildAndSync(false);
            };
            img.src = dataUrl;
          });
        }

        this.syncHistoryDrawer();
        this.syncSetupLockUI();
        this.hideRevealCard();
        this.rebuildAndSync(true);
        this.showToast('成功匯入盲盒 JSON 專案與設定！');
      } catch {
        this.showToast('JSON 檔案格式錯誤，匯入失敗。');
      }
      e.target.value = '';
    };
    reader.readAsText(file);
  }

  updateBadge(id, isOn) {
    const el = document.getElementById(id);
    el.textContent = isOn ? '開啟' : '關閉';
    el.className = `badge ${isOn ? 'on' : 'off'}`;
    this.sound.playClick();
  }

  showToast(msg) {
    const toast = document.getElementById('toast-message');
    document.getElementById('toast-text').textContent = msg;
    toast.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      toast.classList.add('hidden');
    }, 3000);
  }

  onWindowResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 900 ? 1.5 : 2));
    this.studio.updatePreviewFrame();
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const dt = Math.min(0.05, this.clock.getDelta());

    this.controls.update();
    this.pokeFinger.update(dt);
    this.boxBuilder.update(dt);
    this.particles.update(dt);
    if (this.deskProps) {
      this.deskProps.update(performance.now() * 0.001);
    }

    if (this.ambientDust) {
      this.ambientDust.rotation.y += dt * 0.035;
    }

    // 手指戳破瞬間的鏡頭微震回饋（渲染後立即還原，避免干擾 OrbitControls 視角）
    let shakeX = 0;
    let shakeY = 0;
    if (this.cameraShake > 0.002) {
      shakeX = (Math.random() - 0.5) * this.cameraShake;
      shakeY = (Math.random() - 0.5) * this.cameraShake;
      this.camera.position.x += shakeX;
      this.camera.position.y += shakeY;
      this.cameraShake *= 0.82;
    }

    this.renderer.render(this.scene, this.camera);

    if (shakeX !== 0 || shakeY !== 0) {
      this.camera.position.x -= shakeX;
      this.camera.position.y -= shakeY;
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new PokeBoxApp();
});
