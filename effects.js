import * as THREE from 'https://unpkg.com';

export class EffectsManager {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.explosions = [];
    this.shakeIntensity = 0;
    this.hitStopTimer = 0;

    this.speedLines = this.createSpeedLines();
    this.scene.add(this.speedLines);
  }

  createSpeedLines() {
    const count = 140;
    const positions = new Float32Array(count * 6);

    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 90;
      const y = (Math.random() - 0.5) * 60;
      const z = -Math.random() * 320;
      const len = 10 + Math.random() * 14;

      positions[i * 6] = x;
      positions[i * 6 + 1] = y;
      positions[i * 6 + 2] = z;
      positions[i * 6 + 3] = x;
      positions[i * 6 + 4] = y;
      positions[i * 6 + 5] = z - len;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0x66ddff,
      transparent: true,
      opacity: 0.45
    });
    return new THREE.LineSegments(geo, mat);
  }

  spawnExplosion(position, color = 0xff8800, isLarge = false) {
    const count = isLarge ? 18 : 8;
    const geo = new THREE.BoxGeometry(isLarge ? 0.9 : 0.5, isLarge ? 0.9 : 0.5, isLarge ? 0.9 : 0.5);
    const mat = new THREE.MeshBasicMaterial({ color });

    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(position);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * (isLarge ? 45 : 25),
        (Math.random() - 0.5) * (isLarge ? 45 : 25),
        (Math.random() - 0.5) * (isLarge ? 45 : 25)
      );
      this.scene.add(mesh);
      this.explosions.push({ mesh, vel, life: isLarge ? 0.55 : 0.35 });
    }

    if (isLarge) {
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.85);
      this.hitStopTimer = 0.035; // 気持ちいい一瞬のヒットストップ
    }
  }

  triggerShake(amount) {
    this.shakeIntensity = Math.max(this.shakeIntensity, amount);
  }

  update(dt, forwardSpeed) {
    // スピードライン高速スクロール
    const posAttr = this.speedLines.geometry.attributes.position;
    const arr = posAttr.array;
    for (let i = 0; i < arr.length; i += 6) {
      arr[i + 2] += forwardSpeed * 1.9 * dt;
      arr[i + 5] += forwardSpeed * 1.9 * dt;
      if (arr[i + 2] > 15) {
        const resetZ = -320 - Math.random() * 40;
        const len = 12 + Math.random() * 14;
        arr[i + 2] = resetZ;
        arr[i + 5] = resetZ - len;
      }
    }
    posAttr.needsUpdate = true;

    // 爆発パーティクル更新
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const ex = this.explosions[i];
      ex.mesh.position.addScaledVector(ex.vel, dt);
      ex.life -= dt;
      ex.mesh.scale.setScalar(Math.max(0.01, ex.life * 2));
      if (ex.life <= 0) {
        this.scene.remove(ex.mesh);
        this.explosions.splice(i, 1);
      }
    }

    // カメラシェイク減衰
    if (this.shakeIntensity > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - 3.5 * dt);
    }
  }
}
