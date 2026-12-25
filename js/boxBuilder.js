import * as THREE from 'three';

/**
 * 多盒組件配色表：當存在第 2 盒以上時，以不同顏色清楚區分
 */
export const BOX_PALETTES = [
  { name: '經典紅金盒', body: 0xdc2626, accent: 0xfacc15, foil: 0xfef08a },
  { name: '星空藍銀盒', body: 0x0284c7, accent: 0xe2e8f0, foil: 0xbae6fd },
  { name: '翠綠翡翠盒', body: 0x059669, accent: 0xfde047, foil: 0xa7f3d0 },
  { name: '紫晶幻彩盒', body: 0x7c3aed, accent: 0xf472b6, foil: 0xe9d5ff }
];

const PRIZE_COLORS = [0xfacc15, 0x38bdf8, 0xf472b6, 0x4ade80, 0xfb923c];

/**
 * 3D 戳戳樂盲盒建構器
 * 採用前向運動學巢狀群組：底座 -> 扭轉關節 -> 盒體 -> 盒蓋樞紐 -> 附屬扣環
 */
export class PokeBoxBuilder {
  constructor(scene) {
    this.scene = scene;
    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    this.boxMeshes = [];       // 每個盒組的結構參考
    this.interactiveTargets = []; // 供 Raycaster 點擊的封膜與盒體目標
    this.wireframe = false;
    this.isBurst = false;
    this.burstTime = 0;

    // 3D 黃色拖曳手把球（附著於當前選中的盒組）
    this.dragHandle = this.createDragHandle();
    this.scene.add(this.dragHandle);
  }

  createDragHandle() {
    const group = new THREE.Group();
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 24, 24),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xca8a04,
        emissiveIntensity: 0.55,
        roughness: 0.2,
        metalness: 0.3
      })
    );
    sphere.userData = { isDragHandle: true };
    group.add(sphere);

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.35, 32),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.8
      })
    );
    halo.rotation.x = -Math.PI / 2;
    group.add(halo);

    group.visible = false;
    return group;
  }

  /**
   * 根據狀態陣列重建所有 3D 盒組
   * @param {Array} boxesData - [{ id, gridSize, lidAngle, twistAngle, cells: [{ poked, prizeType }] }]
   * @param {number} selectedBoxIndex
   */
  rebuild(boxesData, selectedBoxIndex = 0) {
    // 清理舊網格
    while (this.rootGroup.children.length > 0) {
      this.rootGroup.remove(this.rootGroup.children[0]);
    }
    this.boxMeshes = [];
    this.interactiveTargets = [];

    const boxCount = boxesData.length;
    const spacing = 3.55;
    const startX = -((boxCount - 1) * spacing) / 2;

    boxesData.forEach((boxData, boxIdx) => {
      const palette = BOX_PALETTES[boxIdx % BOX_PALETTES.length];
      const boxWidth = 2.8;
      const boxHeight = 0.95;

      // 外層定位與前向運動學扭轉群組
      const boxGroup = new THREE.Group();
      boxGroup.position.set(startX + boxIdx * spacing, 0, 0);
      boxGroup.rotation.y = THREE.MathUtils.degToRad(boxData.twistAngle || 0);
      boxGroup.userData = { boxIndex: boxIdx };

      // 盒身材質
      const bodyMat = new THREE.MeshStandardMaterial({
        color: palette.body,
        roughness: 0.42,
        metalness: 0.15,
        wireframe: this.wireframe
      });
      const accentMat = new THREE.MeshStandardMaterial({
        color: palette.accent,
        roughness: 0.3,
        metalness: 0.45,
        wireframe: this.wireframe
      });

      // 盒底板
      const baseMesh = new THREE.Mesh(
        new THREE.BoxGeometry(boxWidth, 0.16, boxWidth),
        bodyMat
      );
      baseMesh.position.y = 0.08;
      baseMesh.castShadow = true;
      baseMesh.receiveShadow = true;
      baseMesh.userData = { boxIndex: boxIdx, isBoxBody: true };
      boxGroup.add(baseMesh);
      this.interactiveTargets.push(baseMesh);

      // 四面盒壁
      const wallThick = 0.12;
      const wallPositions = [
        [0, boxHeight / 2, boxWidth / 2 - wallThick / 2, boxWidth, boxHeight, wallThick],
        [0, boxHeight / 2, -boxWidth / 2 + wallThick / 2, boxWidth, boxHeight, wallThick],
        [-boxWidth / 2 + wallThick / 2, boxHeight / 2, 0, wallThick, boxHeight, boxWidth - wallThick * 2],
        [boxWidth / 2 - wallThick / 2, boxHeight / 2, 0, wallThick, boxHeight, boxWidth - wallThick * 2]
      ];
      wallPositions.forEach(([x, y, z, w, h, d]) => {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
        wall.position.set(x, y, z);
        wall.castShadow = true;
        wall.receiveShadow = true;
        wall.userData = { boxIndex: boxIdx, isBoxBody: true };
        boxGroup.add(wall);
        this.interactiveTargets.push(wall);
      });

      // 選中高亮底框
      if (boxIdx === selectedBoxIndex) {
        const highlight = new THREE.Mesh(
          new THREE.RingGeometry(1.75, 1.9, 4),
          new THREE.MeshBasicMaterial({
            color: 0xfacc15,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.65
          })
        );
        highlight.rotation.x = -Math.PI / 2;
        highlight.rotation.z = Math.PI / 4;
        highlight.position.y = 0.02;
        boxGroup.add(highlight);
      }

      // 格柵與各格封膜 + 3D 獎品
      const n = boxData.gridSize;
      const innerSize = boxWidth - wallThick * 2;
      const cellSize = innerSize / n;
      const cellMeshes = [];

      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const cellIdx = r * n + c;
          const cellState = boxData.cells[cellIdx] || { poked: false, prizeType: cellIdx % 4 };
          const cx = -innerSize / 2 + cellSize * (c + 0.5);
          const cz = -innerSize / 2 + cellSize * (r + 0.5);

          // 封膜（未戳破時為完整紙膜，戳破後為凹陷破裂邊緣）
          const foilMat = new THREE.MeshStandardMaterial({
            color: cellState.poked ? 0x334155 : palette.foil,
            roughness: 0.6,
            metalness: 0.1,
            transparent: cellState.poked,
            opacity: cellState.poked ? 0.25 : 0.96,
            wireframe: this.wireframe
          });

          const foilMesh = new THREE.Mesh(
            new THREE.BoxGeometry(cellSize * 0.88, 0.05, cellSize * 0.88),
            foilMat
          );
          foilMesh.position.set(cx, cellState.poked ? 0.22 : boxHeight - 0.04, cz);
          foilMesh.receiveShadow = true;
          foilMesh.userData = {
            boxIndex: boxIdx,
            cellIndex: cellIdx,
            isFoilCell: true
          };
          boxGroup.add(foilMesh);
          this.interactiveTargets.push(foilMesh);

          // 獎品 3D 模型（戳破後彈出浮起）
          const prizeMesh = this.createPrizeMesh(cellState.prizeType, cellIdx);
          prizeMesh.position.set(cx, cellState.poked ? boxHeight + 0.35 : 0.42, cz);
          prizeMesh.visible = cellState.poked;
          boxGroup.add(prizeMesh);

          cellMeshes.push({ foilMesh, prizeMesh, poked: cellState.poked });
        }
      }

      // 前向運動學盒蓋樞紐（位於盒後緣，帶動盒蓋框與金色扣環連動）
      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, boxHeight + 0.03, -boxWidth / 2);
      lidPivot.rotation.x = -THREE.MathUtils.degToRad(boxData.lidAngle || 0);

      const lidFrameMat = accentMat;
      const frameThick = 0.12;
      const frameParts = [
        [0, 0.04, frameThick / 2, boxWidth, 0.08, frameThick],
        [0, 0.04, boxWidth - frameThick / 2, boxWidth, 0.08, frameThick],
        [-boxWidth / 2 + frameThick / 2, 0.04, boxWidth / 2, frameThick, 0.08, boxWidth],
        [boxWidth / 2 - frameThick / 2, 0.04, boxWidth / 2, frameThick, 0.08, boxWidth]
      ];
      frameParts.forEach(([x, y, z, w, h, d]) => {
        const part = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lidFrameMat);
        part.position.set(x, y, z);
        part.castShadow = true;
        part.userData = { boxIndex: boxIdx, isLid: true };
        lidPivot.add(part);
      });

      // 盒蓋前緣扣環
      const clasp = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, 0.12, 0.14),
        accentMat
      );
      clasp.position.set(0, 0.04, boxWidth + 0.05);
      lidPivot.add(clasp);

      boxGroup.add(lidPivot);
      this.rootGroup.add(boxGroup);
      this.boxMeshes.push({
        boxGroup,
        lidPivot,
        cellMeshes,
        basePos: boxGroup.position.clone()
      });
    });

    this.updateDragHandlePosition(selectedBoxIndex);
  }

  /**
   * 建立多樣化的 3D 盲盒獎品幾何模型（寶貝球造型、星星、鑽石、獎盃）
   */
  createPrizeMesh(prizeType, seed) {
    const group = new THREE.Group();
    const color = PRIZE_COLORS[seed % PRIZE_COLORS.length];

    if (prizeType === 0) {
      // 雙色膠囊球造型（Poke Box 特色）
      const top = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.25, metalness: 0.2 })
      );
      const bottom = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 16, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.2 })
      );
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.225, 0.225, 0.05, 16),
        new THREE.MeshStandardMaterial({ color: 0x1e293b })
      );
      group.add(top, bottom, band);
    } else if (prizeType === 1) {
      // 黃金八面鑽石
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.35, roughness: 0.15, metalness: 0.6 })
      );
      group.add(gem);
    } else if (prizeType === 2) {
      // 幸運環面獎章
      const torus = new THREE.Mesh(
        new THREE.TorusKnotGeometry(0.15, 0.05, 48, 8),
        new THREE.MeshStandardMaterial({ color, roughness: 0.25, metalness: 0.55 })
      );
      group.add(torus);
    } else {
      // 迷你獎盃錐體
      const cup = new THREE.Mesh(
        new THREE.ConeGeometry(0.2, 0.38, 6),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.2, metalness: 0.7 })
      );
      cup.rotation.x = Math.PI;
      group.add(cup);
    }

    return group;
  }

  updateDragHandlePosition(selectedBoxIndex) {
    const target = this.boxMeshes[selectedBoxIndex];
    if (!target || this.isBurst) {
      this.dragHandle.visible = false;
      return;
    }
    this.dragHandle.visible = true;
    // 取得盒蓋前緣扣環的世界座標作為黃色拖曳手把球位置
    const worldPos = new THREE.Vector3(0, 0.22, 2.85);
    target.lidPivot.localToWorld(worldPos);
    this.dragHandle.position.copy(worldPos);
  }

  setWireframe(enabled) {
    this.wireframe = enabled;
    this.rootGroup.traverse((obj) => {
      if (obj.isMesh && obj.material && !Array.isArray(obj.material)) {
        obj.material.wireframe = enabled;
      }
    });
  }

  setBurstState(burst) {
    this.isBurst = burst;
    this.burstTime = 0;
    if (burst) {
      this.dragHandle.visible = false;
    }
  }

  /**
   * 動畫更新：獎品自轉、高壓 (>=70%) 微幅震顫預警、爆裂散開
   */
  update(dt, stressPercent, selectedBoxIndex) {
    const time = performance.now() * 0.001;

    this.boxMeshes.forEach((bm) => {
      // 彈出的獎品漂浮自轉
      bm.cellMeshes.forEach((cm, idx) => {
        if (cm.poked && cm.prizeMesh) {
          cm.prizeMesh.rotation.y += dt * 1.8;
          cm.prizeMesh.position.y = 1.3 + Math.sin(time * 3 + idx) * 0.08;
        }
      });

      if (this.isBurst) {
        this.burstTime += dt;
        bm.boxGroup.position.y = THREE.MathUtils.lerp(bm.boxGroup.position.y, 0.25, 0.1);
        bm.boxGroup.rotation.z = THREE.MathUtils.lerp(bm.boxGroup.rotation.z, 0.28, 0.12);
        bm.lidPivot.rotation.x = THREE.MathUtils.lerp(bm.lidPivot.rotation.x, -2.1, 0.12);
      } else if (stressPercent >= 70) {
        // 高壓緊繃微幅震顫預警
        const intensity = ((stressPercent - 70) / 30) * 0.045 + 0.015;
        bm.boxGroup.position.x = bm.basePos.x + (Math.random() - 0.5) * intensity;
        bm.boxGroup.position.z = bm.basePos.z + (Math.random() - 0.5) * intensity;
      } else {
        bm.boxGroup.position.x = bm.basePos.x;
        bm.boxGroup.position.z = bm.basePos.z;
      }
    });

    if (!this.isBurst) {
      this.updateDragHandlePosition(selectedBoxIndex);
    }
  }
}
