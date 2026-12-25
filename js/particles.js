import * as THREE from 'three';

/**
 * 高效能物理粒子系統：單一 THREE.InstancedMesh（僅佔 1 次 Draw Call）
 * 模擬重力、空氣阻力與地板彈跳（y = 0）
 */
export class ParticleSystem {
  constructor(scene, maxCount = 320) {
    this.maxCount = maxCount;
    this.particles = [];

    const geometry = new THREE.BoxGeometry(0.11, 0.03, 0.11);
    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.45,
      metalness: 0.15
    });

    this.mesh = new THREE.InstancedMesh(geometry, material, maxCount);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;

    this.dummy = new THREE.Object3D();
    this.color = new THREE.Color();

    // 初始化所有實例為隱藏（縮放為 0）
    for (let i = 0; i < maxCount; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        scale: 1
      });
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, this.color.setHex(0xffffff));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;

    scene.add(this.mesh);
  }

  /**
   * 在指定世界座標發射紙屑或爆裂碎片
   */
  emit(origin, count = 28, options = {}) {
    const {
      speed = 4.5,
      spread = 1.0,
      colors = [0xf59e0b, 0xef4444, 0x38bdf8, 0x22c55e, 0xfacc15, 0xf472b6],
      scale = 1.0,
      life = 2.4
    } = options;

    let spawned = 0;
    for (let i = 0; i < this.maxCount && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.pos.copy(origin);
        p.pos.x += (Math.random() - 0.5) * 0.25 * spread;
        p.pos.y += (Math.random() - 0.2) * 0.2;
        p.pos.z += (Math.random() - 0.5) * 0.25 * spread;

        const theta = Math.random() * Math.PI * 2;
        const rSpeed = (0.35 + Math.random() * 0.65) * speed * spread;
        p.vel.set(
          Math.cos(theta) * rSpeed,
          (0.6 + Math.random() * 0.9) * speed,
          Math.sin(theta) * rSpeed
        );
        p.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        p.rotVel.set(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        );
        p.life = 0;
        p.maxLife = life * (0.75 + Math.random() * 0.5);
        p.scale = scale * (0.7 + Math.random() * 0.7);

        const hex = colors[Math.floor(Math.random() * colors.length)];
        this.mesh.setColorAt(i, this.color.setHex(hex));
        spawned++;
      }
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt) {
    const gravity = -12.5;
    const airDrag = 0.985;
    const floorY = 0.04;
    let dirty = false;

    for (let i = 0; i < this.maxCount; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;

      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      // 重力與空氣阻力
      p.vel.y += gravity * dt;
      p.vel.multiplyScalar(airDrag);
      p.pos.addScaledVector(p.vel, dt);

      // 地板彈跳
      if (p.pos.y < floorY) {
        p.pos.y = floorY;
        p.vel.y = Math.abs(p.vel.y) * 0.42;
        p.vel.x *= 0.78;
        p.vel.z *= 0.78;
      }

      p.rot.x += p.rotVel.x * dt;
      p.rot.y += p.rotVel.y * dt;
      p.rot.z += p.rotVel.z * dt;

      const fade = 1 - Math.pow(p.life / p.maxLife, 2);
      const s = p.scale * fade;

      this.dummy.position.copy(p.pos);
      this.dummy.rotation.copy(p.rot);
      this.dummy.scale.set(s, s, s);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }

    if (dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
