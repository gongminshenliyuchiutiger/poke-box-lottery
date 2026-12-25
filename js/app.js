import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SoundEngine } from './audio.js';
import { ParticleSystem } from './particles.js';
import { PokeBoxBuilder, PokeFingerEffect, createWoodTexture } from './boxBuilder.js';
import { CaptureStudio } from './studio.js';

const DEFAULT_EXCHANGE_GIFTS = [
  { name: '原木小陀螺', type: 0 },
  { name: '絨毛熊寶寶', type: 1 },
  { name: '招財小老虎公仔', type: 6 },
  { name: '好運小鯉魚公仔', type: 7 },
  { name: '可愛木雕小鴨', type: 2 },
  { name: '神秘膠囊扭蛋', type: 3 },
  { name: '手工餅乾禮盒', type: 4 },
  { name: '黃金幸運星吊飾', type: 5 },
  { name: '秋老虎暖心抱枕', type: 6 },
  { name: '錦鯉祝福吊飾', type: 7 },
  { name: '療癒香氛蠟燭', type: 4 },
  { name: '星巴克隨行禮物卡', type: 5 }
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

    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    this.camera.position.set(0, 4.8, 5.6);

    const isMobile = width < 900;
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2)
    );
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.05;
    this.controls.minDistance = 2.8;
    this.controls.maxDistance = 14;
    this.controls.target.set(0, 0.45, 0);

    const hemi = new THREE.HemisphereLight(0xfffbeb, 0x78350f, 1.1);
    this.scene.add(hemi);

    const dirLight = new THREE.DirectionalLight(0xfff7ed, 1.3);
    dirLight.position.set(4, 9, 5);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 25;
    const d = 6;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    this.scene.add(dirLight);

    const tableTex = createWoodTexture('#cfa980', '#a67b51');
    tableTex.repeat.set(4, 4);
    const tableMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 36),
      new THREE.MeshStandardMaterial({
        map: tableTex,
        roughness: 0.78,
        metalness: 0.02
      })
    );
    tableMesh.rotation.x = -Math.PI / 2;
    tableMesh.receiveShadow = true;
    this.scene.add(tableMesh);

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
          this.boxBuilder.setCustomCoverImage(img);
          this.boxData.coverTheme = 'custom';
          this.rebuildAndSync(true);
          this.showToast('已套用自訂封面圖片並自動切割到每個格子！');
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    });

    document.getElementById('btn-random-poke').addEventListener('click', () => {
      this.pokeRandomCell();
    });

    document.getElementById('btn-shuffle-prizes').addEventListener('click', () => {
      this.shufflePrizes();
      this.showToast('已將所有格子裡的交換禮物重新洗牌！');
    });

    document.getElementById('btn-refill-all').addEventListener('click', () => {
      const hasPoked = this.boxData.cells.some((c) => c.poked);
      const doRefill = () => {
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
        cell.prizeType = idx % 8;
        cell.poked = false;
      });
      this.shufflePrizes(false);
      this.hideRevealCard();
      this.rebuildAndSync(true);
      this.showToast(`已將 ${lines.length} 項交換禮物隨機分配到 ${this.boxData.cells.length} 個盲盒中！`);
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
          this.boxBuilder.setCellCustomImage(targetIdx, img);
          this.updateCellAndSync(targetIdx, false);
          this.showToast(`已為第 ${String(targetIdx + 1).padStart(2, '0')} 格換上專屬封面圖！`);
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
      const fallback = DEFAULT_EXCHANGE_GIFTS[this.editingCellIndex % DEFAULT_EXCHANGE_GIFTS.length];
      const prizeName = document.getElementById('input-cell-prize-name').value.trim() || fallback.name;

      cell.prizeType = prizeType;
      cell.prizeName = prizeName;
      this.updateCellAndSync(this.editingCellIndex, true);
      this.showToast(`第 ${String(this.editingCellIndex + 1).padStart(2, '0')} 格已設為「${prizeName}」`);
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
      this.camera.position.set(0, 4.8, 5.6);
      this.controls.target.set(0, 0.45, 0);
      this.controls.update();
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
          this.camera.position.set(0, 4.8, 5.6);
          this.controls.target.set(0, 0.45, 0);
          this.controls.update();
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
    const ro = new ResizeObserver(() => {
      if (window.innerWidth >= 900) {
        const rect = topBar.getBoundingClientRect();
        panel.style.top = `${Math.round(rect.bottom + 12)}px`;
      }
      this.studio.updatePreviewFrame();
    });
    ro.observe(topBar);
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
      this.showRevealCard(cellIdx + 1, cell.prizeName);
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

  syncHistoryDrawer() {
    const listEl = document.getElementById('history-list');
    if (this.revealLogs.length === 0) {
      listEl.innerHTML = '<p class="empty-history">尚未抽出任何盲盒，點擊木盒上的編號格開始吧！</p>';
      return;
    }
    listEl.innerHTML = '';
    this.revealLogs.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'history-item';
      row.innerHTML = `<span class="num-pill">第 ${String(item.cellNum).padStart(2, '0')} 格</span><span class="gift-txt"></span>`;
      row.querySelector('.gift-txt').textContent = item.prizeName;
      listEl.appendChild(row);
    });
  }

  showRevealCard(cellNum, prizeName) {
    const card = document.getElementById('reveal-card');
    document.getElementById('reveal-cell-tag').textContent =
      `第 ${String(cellNum).padStart(2, '0')} 格交換禮物揭曉`;
    document.getElementById('reveal-prize-name').textContent = prizeName;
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

    if (this.ambientDust) {
      this.ambientDust.rotation.y += dt * 0.035;
    }

    // 手指戳破瞬間的鏡頭微震回饋
    if (this.cameraShake > 0.002) {
      this.camera.position.x += (Math.random() - 0.5) * this.cameraShake;
      this.camera.position.y += (Math.random() - 0.5) * this.cameraShake;
      this.cameraShake *= 0.82;
    }

    this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new PokeBoxApp();
});
