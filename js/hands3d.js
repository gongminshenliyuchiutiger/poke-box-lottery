import * as THREE from 'three';

/**
 * 3D 擬真雙手教學示範系統
 * 包含手掌、大拇指、四指抓握姿勢、旋轉箭頭環與脈衝光圈
 */
export class Hands3DGuide {
  constructor(scene) {
    this.group = new THREE.Group();
    this.visible = true;
    this.step = 1;
    this.time = 0;

    this.skinMat = new THREE.MeshStandardMaterial({
      color: 0xf6c7a8,
      roughness: 0.55,
      metalness: 0.05,
      transparent: true,
      opacity: 0.92
    });

    this.jointMat = new THREE.MeshStandardMaterial({
      color: 0xe8ad89,
      roughness: 0.6
    });

    // 建立左右手
    this.leftHand = this.createHand(-1);
    this.rightHand = this.createHand(1);
    this.group.add(this.leftHand.root);
    this.group.add(this.rightHand.root);

    // 旋轉箭頭環（提示旋轉/掀蓋方向）
    this.arrowRing = this.createArrowRing();
    this.group.add(this.arrowRing);

    // 鎖結脈衝光圈（提示瞄準戳破位置）
    this.pulseRing = this.createPulseRing();
    this.group.add(this.pulseRing);

    scene.add(this.group);
  }

  /**
   * 建立單隻 3D 擬真手（手掌 + 大拇指 + 四指雙關節）
   * @param {number} side -1 為左手，1 為右手
   */
  createHand(side) {
    const root = new THREE.Group();

    // 手腕與手掌
    const palmGeo = new THREE.BoxGeometry(0.52, 0.16, 0.58);
    const palm = new THREE.Mesh(palmGeo, this.skinMat);
    palm.castShadow = true;
    root.add(palm);

    const wrist = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.2, 0.35, 12),
      this.jointMat
    );
    wrist.rotation.x = Math.PI / 2;
    wrist.position.set(0, 0, 0.42);
    root.add(wrist);

    // 四根手指（食指、中指、無名指、小指）
    const fingers = [];
    const fingerSpecs = [
      { x: -0.18 * side, len1: 0.26, len2: 0.2, r: 0.048 }, // 食指
      { x: -0.06 * side, len1: 0.29, len2: 0.22, r: 0.05 }, // 中指
      { x: 0.06 * side, len1: 0.27, len2: 0.2, r: 0.048 },  // 無名指
      { x: 0.18 * side, len1: 0.21, len2: 0.16, r: 0.042 }  // 小指
    ];

    fingerSpecs.forEach((spec) => {
      const knuckle = new THREE.Group();
      knuckle.position.set(spec.x, 0.01, -0.28);

      const seg1 = new THREE.Mesh(
        new THREE.CapsuleGeometry(spec.r, spec.len1, 6, 10),
        this.skinMat
      );
      seg1.rotation.x = Math.PI / 2;
      seg1.position.z = -spec.len1 * 0.5;
      knuckle.add(seg1);

      const midJoint = new THREE.Group();
      midJoint.position.set(0, 0, -spec.len1);
      const seg2 = new THREE.Mesh(
        new THREE.CapsuleGeometry(spec.r * 0.88, spec.len2, 6, 10),
        this.skinMat
      );
      seg2.rotation.x = Math.PI / 2;
      seg2.position.z = -spec.len2 * 0.5;
      midJoint.add(seg2);

      knuckle.add(midJoint);
      palm.add(knuckle);
      fingers.push({ knuckle, midJoint });
    });

    // 大拇指
    const thumbKnuckle = new THREE.Group();
    thumbKnuckle.position.set(-0.27 * side, -0.02, -0.05);
    thumbKnuckle.rotation.y = 0.55 * side;
    const thumbSeg = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.055, 0.28, 6, 10),
      this.skinMat
    );
    thumbSeg.rotation.x = Math.PI / 2;
    thumbSeg.position.z = -0.14;
    thumbKnuckle.add(thumbSeg);
    palm.add(thumbKnuckle);

    return { root, palm, fingers, thumbKnuckle };
  }

  createArrowRing() {
    const ringGroup = new THREE.Group();
    const arcGeo = new THREE.TorusGeometry(0.65, 0.032, 10, 32, Math.PI * 1.35);
    const arcMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65
    });
    const arc = new THREE.Mesh(arcGeo, arcMat);
    ringGroup.add(arc);

    const coneGeo = new THREE.ConeGeometry(0.09, 0.22, 12);
    const cone = new THREE.Mesh(coneGeo, arcMat);
    cone.position.set(Math.cos(Math.PI * 1.35) * 0.65, Math.sin(Math.PI * 1.35) * 0.65, 0);
    cone.rotation.z = Math.PI * 1.35 + Math.PI;
    ringGroup.add(cone);

    return ringGroup;
  }

  createPulseRing() {
    const geo = new THREE.RingGeometry(0.32, 0.42, 32);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
  }

  setVisible(val) {
    this.visible = val;
    this.group.visible = val;
  }

  setStep(step) {
    this.step = step;
  }

  /**
   * 設定抓握或指戳姿勢
   */
  applyPose(hand, curlIndex, curlOthers, spread = 0) {
    hand.fingers.forEach((f, idx) => {
      const curl = idx === 0 ? curlIndex : curlOthers;
      f.knuckle.rotation.x = THREE.MathUtils.lerp(f.knuckle.rotation.x, curl, 0.14);
      f.midJoint.rotation.x = THREE.MathUtils.lerp(f.midJoint.rotation.x, curl * 0.9, 0.14);
    });
    hand.thumbKnuckle.rotation.x = THREE.MathUtils.lerp(
      hand.thumbKnuckle.rotation.x,
      curlOthers * 0.6 + spread,
      0.14
    );
  }

  update(dt) {
    if (!this.visible) return;
    this.time += dt;
    const wave = Math.sin(this.time * 3.0);

    // 預設隱藏輔助環，依步驟開啟
    this.arrowRing.visible = false;
    this.pulseRing.visible = false;

    if (this.step === 1) {
      // 步驟 1：雙手扶住盒身兩側固定
      this.leftHand.root.position.lerp(new THREE.Vector3(-2.05, 0.8 + wave * 0.05, 0.2), 0.1);
      this.leftHand.root.rotation.set(0.2, -Math.PI / 2, 0.35);
      this.rightHand.root.position.lerp(new THREE.Vector3(2.05, 0.8 + wave * 0.05, 0.2), 0.1);
      this.rightHand.root.rotation.set(0.2, Math.PI / 2, -0.35);
      this.applyPose(this.leftHand, 0.55, 0.55);
      this.applyPose(this.rightHand, 0.55, 0.55);

      this.pulseRing.visible = true;
      this.pulseRing.position.set(0, 0.06, 0);
      const s = 2.6 + wave * 0.15;
      this.pulseRing.scale.set(s, s, 1);
    } else if (this.step === 2) {
      // 步驟 2：左手穩固底座，右手抓握盒蓋邊緣並旋轉掀開
      this.leftHand.root.position.lerp(new THREE.Vector3(-1.95, 0.65, 0.3), 0.1);
      this.leftHand.root.rotation.set(0.15, -Math.PI / 2, 0.25);
      this.rightHand.root.position.lerp(new THREE.Vector3(0.4, 1.55 + Math.abs(wave) * 0.35, 1.15), 0.1);
      this.rightHand.root.rotation.set(-0.4 + wave * 0.2, 0, 0);
      this.applyPose(this.leftHand, 0.65, 0.65);
      this.applyPose(this.rightHand, 0.85, 0.85);

      this.arrowRing.visible = true;
      this.arrowRing.position.set(0, 1.45, -1.2);
      this.arrowRing.rotation.set(0, Math.PI / 2, this.time * 2.2);
    } else if (this.step === 3) {
      // 步驟 3：瞄準封膜中心，食指伸出指戳準備
      this.leftHand.root.position.lerp(new THREE.Vector3(-1.95, 0.7, 0.2), 0.1);
      this.leftHand.root.rotation.set(0.1, -Math.PI / 2, 0.2);
      this.rightHand.root.position.lerp(new THREE.Vector3(0.2, 1.85 + wave * 0.12, 0.55), 0.1);
      this.rightHand.root.rotation.set(-0.95, 0.15, 0);
      this.applyPose(this.leftHand, 0.6, 0.6);
      this.applyPose(this.rightHand, 0.08, 1.15);

      this.pulseRing.visible = true;
      this.pulseRing.position.set(0, 1.06, 0);
      const s = 0.85 + wave * 0.2;
      this.pulseRing.scale.set(s, s, 1);
    } else if (this.step === 4) {
      // 步驟 4：垂直下壓戳破封膜（帶入動態下戳）
      const pokeY = 1.48 - Math.max(0, wave) * 0.42;
      this.leftHand.root.position.lerp(new THREE.Vector3(-1.95, 0.68, 0.2), 0.1);
      this.leftHand.root.rotation.set(0.1, -Math.PI / 2, 0.2);
      this.rightHand.root.position.lerp(new THREE.Vector3(0.05, pokeY, 0.45), 0.18);
      this.rightHand.root.rotation.set(-1.18, 0.1, 0);
      this.applyPose(this.leftHand, 0.65, 0.65);
      this.applyPose(this.rightHand, 0.05, 1.2);

      this.pulseRing.visible = true;
      this.pulseRing.position.set(0, 1.06, 0);
      const s = 1.05 + Math.abs(wave) * 0.35;
      this.pulseRing.scale.set(s, s, 1);
    } else {
      // 步驟 5：取出驚喜獎品與展示
      this.leftHand.root.position.lerp(new THREE.Vector3(-1.6, 1.45 + wave * 0.1, 0.7), 0.1);
      this.leftHand.root.rotation.set(-0.3, -0.4, 0.2);
      this.rightHand.root.position.lerp(new THREE.Vector3(1.6, 1.45 - wave * 0.1, 0.7), 0.1);
      this.rightHand.root.rotation.set(-0.3, 0.4, -0.2);
      this.applyPose(this.leftHand, 0.25, 0.25);
      this.applyPose(this.rightHand, 0.25, 0.25);

      this.arrowRing.visible = true;
      this.arrowRing.position.set(0, 1.8, 0);
      this.arrowRing.rotation.set(Math.PI / 2, 0, this.time * 1.8);
    }
  }
}
