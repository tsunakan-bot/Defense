import * as THREE from 'https://unpkg.com';
import { CONFIG } from './config.js';
import { sound } from './audio.js';

export class PlayerSystem {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;

    this.hp = CONFIG.MAX_HP;
    this.invincibleTimer = 0;
    this.boostTimer = 0;
    this.bulletTimer = 0;
    this.missileCooldown = 0;

    this.aimNDC = new THREE.Vector2(0, 0);
    this.lockedTargets = [];
    this.bullets = [];
    this.missiles = [];

    this.mesh = this.createShipMesh();
    this.scene.add(this.mesh);
  }

  createShipMesh() {
    const group = new THREE.Group();

    const bodyGeo = new THREE.ConeGeometry(0.9, 3.6, 6);
    bodyGeo.rotateX(-Math.PI / 2);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xddeeff,
      metalness: 0.7,
      roughness: 0.25
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    group.add(body);

    const wingGeo = new THREE.BoxGeometry(4.4, 0.12, 1.3);
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0x00aaff,
      emissive: 0x003366
    });
    const wings = new THREE.Mesh(wingGeo, wingMat);
    wings.position.z = 0.4;
    group.add(wings);

    // アフターバーナー光
    const thrusterGeo = new THREE.SphereGeometry(0.42, 8, 8);
    const thrusterMat = new THREE.MeshBasicMaterial({ color: 0x00ffff });
    this.thruster = new THREE.Mesh(thrusterGeo, thrusterMat);
    this.thruster.position.z = 1.9;
    group.add(this.thruster);

    return group;
  }

  reset() {
    this.hp = CONFIG.MAX_HP;
    this.invincibleTimer = 0;
    this.boostTimer = 0;
    this.mesh.position.set(0, 0, 0);
    this.lockedTargets = [];
    this.clearProjectiles();
  }

  clearProjectiles() {
    this.bullets.forEach(b => this.scene.remove(b.mesh));
    this.missiles.forEach(m => {
      this.scene.remove(m.mesh);
      this.scene.remove(m.trailLine);
    });
    this.bullets = [];
    this.missiles = [];
  }

  triggerBoost() {
    this.boostTimer = CONFIG.BOOST_DURATION;
    sound.playBoost();
  }

  takeDamage(amount) {
    if (this.invincibleTimer > 0) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.invincibleTimer = CONFIG.INVINCIBLE_TIME;
    sound.playDamage();
    return true;
  }

  getCurrentSpeed() {
    return CONFIG.FORWARD_BASE_SPEED + (this.boostTimer > 0 ? CONFIG.BOOST_SPEED_BONUS : 0);
  }

  update(dt, input, enemies) {
    if (this.invincibleTimer > 0) this.invincibleTimer -= dt;
    if (this.boostTimer > 0) this.boostTimer -= dt;
    if (this.missileCooldown > 0) this.missileCooldown -= dt;

    // 微量のHP自然回復
    if (this.hp > 0 && this.hp < CONFIG.MAX_HP) {
      this.hp = Math.min(CONFIG.MAX_HP, this.hp + CONFIG.HP_REGEN_PER_SEC * dt);
    }

    // 自機移動（WASD / 矢印キー + マウス追従）
    const moveX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const moveY = (input.up ? 1 : 0) - (input.down ? 1 : 0);

    this.mesh.position.x += moveX * CONFIG.PLAYER_SPEED_XY * dt;
    this.mesh.position.y += moveY * CONFIG.PLAYER_SPEED_XY * dt;

    this.mesh.position.x = THREE.MathUtils.clamp(this.mesh.position.x, -CONFIG.BOUNDS_X, CONFIG.BOUNDS_X);
    this.mesh.position.y = THREE.MathUtils.clamp(this.mesh.position.y, -CONFIG.BOUNDS_Y, CONFIG.BOUNDS_Y);

    // 機体ロール＆ピッチ演出
    const targetRoll = -moveX * 0.55;
    const targetPitch = moveY * 0.3;
    this.mesh.rotation.z = THREE.MathUtils.lerp(this.mesh.rotation.z, targetRoll, 10 * dt);
    this.mesh.rotation.x = THREE.MathUtils.lerp(this.mesh.rotation.x, targetPitch, 10 * dt);

    // 無敵中の点滅
    this.mesh.visible = this.invincibleTimer <= 0 || Math.floor(this.invincibleTimer * 20) % 2 === 0;
    this.thruster.scale.setScalar(this.boostTimer > 0 ? 1.8 : 1.0 + Math.random() * 0.3);

    // 三人称カメラ追従 & FOVスピード演出
    const camTargetX = this.mesh.position.x * 0.72;
    const camTargetY = this.mesh.position.y * 0.72 + 2.8;
    this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, camTargetX, 8 * dt);
    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, camTargetY, 8 * dt);
    this.camera.position.z = 13;
    this.camera.lookAt(this.mesh.position.x * 0.85, this.mesh.position.y * 0.85, -45);

    const targetFov = this.boostTimer > 0 ? 84 : 70;
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 6 * dt);
    this.camera.updateProjectionMatrix();

    // 常時自動連射（中心付近の狭いオートエイム）
    this.bulletTimer -= dt;
    if (this.bulletTimer <= 0) {
      this.bulletTimer = CONFIG.BULLET_INTERVAL;
      this.fireBullet(enemies);
    }

    // 遠距離マルチロックオン（最大6体）＆3体以上でミサイル一斉発射
    this.updateLockOn(enemies);
    if (this.lockedTargets.length >= CONFIG.MISSILE_MIN_LOCKS && this.missileCooldown <= 0) {
      this.fireMissiles();
    }

    this.updateBullets(dt);
    this.updateMissiles(dt);
  }

  fireBullet(enemies) {
    // 画面中心に極めて近い近距離の敵のみオートエイム補正
    let bestTarget = null;
    let bestScore = Infinity;
    const forward = new THREE.Vector3(0, 0, -1);

    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      const toEnemy = enemy.mesh.position.clone().sub(this.mesh.position);
      const dist = toEnemy.length();
      if (dist > CONFIG.BULLET_AUTO_AIM_RANGE || toEnemy.z > -4) continue;

      const angle = forward.angleTo(toEnemy.normalize());
      if (angle < CONFIG.BULLET_AUTO_AIM_ANGLE && angle < bestScore) {
        bestScore = angle;
        bestTarget = enemy;
      }
    }

    const dir = bestTarget
      ? bestTarget.mesh.position.clone().sub(this.mesh.position).normalize()
      : new THREE.Vector3(0, 0, -1);

    const geo = new THREE.BoxGeometry(0.22, 0.22, 2.4);
    const mat = new THREE.MeshBasicMaterial({ color: 0x00ffff });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(this.mesh.position).add(new THREE.Vector3(0, 0, -2));
    mesh.lookAt(mesh.position.clone().add(dir));
    this.scene.add(mesh);

    this.bullets.push({ mesh, dir, life: 1.2 });
  }

  updateLockOn(enemies) {
    // 既存ロックの有効性チェック
    this.lockedTargets = this.lockedTargets.filter(
      e => e.alive && e.mesh.position.z < -8 && e.mesh.position.z > -CONFIG.MISSILE_LOCK_RANGE
    );

    if (this.lockedTargets.length >= CONFIG.MISSILE_MAX_LOCKS) return;

    const forward = new THREE.Vector3(0, 0, -1);
    for (const enemy of enemies) {
      if (!enemy.alive || this.lockedTargets.includes(enemy)) continue;
      const toEnemy = enemy.mesh.position.clone().sub(this.mesh.position);
      const dist = toEnemy.length();
      if (dist > CONFIG.MISSILE_LOCK_RANGE || toEnemy.z > -10) continue;

      const angle = forward.angleTo(toEnemy.normalize());
      if (angle < CONFIG.MISSILE_LOCK_ANGLE) {
        this.lockedTargets.push(enemy);
        const isFull = this.lockedTargets.length === CONFIG.MISSILE_MAX_LOCKS;
        sound.playLock(this.lockedTargets.length, isFull);
        if (isFull) break;
      }
    }
  }

  fireMissiles() {
    const targets = [...this.lockedTargets];
    this.lockedTargets = [];
    this.missileCooldown = CONFIG.MISSILE_COOLDOWN;
    sound.playMissileLaunch();

    targets.forEach((target, idx) => {
      // 左右外側から大きく弧を描くための初速ベクトル
      const side = idx % 2 === 0 ? 1 : -1;
      const spreadAngle = (0.6 + (idx % 3) * 0.25) * side;
      const arcOutward = new THREE.Vector3(
        Math.sin(spreadAngle) * 1.4,
        0.35 + (idx % 2) * 0.35,
        -0.5
      ).normalize();

      const geo = new THREE.ConeGeometry(0.32, 1.8, 5);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffaa00 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(this.mesh.position).add(new THREE.Vector3(side * 1.8, 0, -1));
      this.scene.add(mesh);

      // 軌跡ライン
      const trailPoints = [mesh.position.clone(), mesh.position.clone()];
      const trailGeo = new THREE.BufferGeometry().setFromPoints(trailPoints);
      const trailMat = new THREE.LineBasicMaterial({ color: 0xff6600 });
      const trailLine = new THREE.Line(trailGeo, trailMat);
      this.scene.add(trailLine);

      this.missiles.push({
        mesh,
        trailLine,
        trailPoints,
        target,
        vel: arcOutward.multiplyScalar(CONFIG.MISSILE_SPEED),
        age: 0,
        life: 3.0
      });
    });
  }

  updateBullets(dt) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.mesh.position.addScaledVector(b.dir, CONFIG.BULLET_SPEED * dt);
      b.life -= dt;
      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        this.bullets.splice(i, 1);
      }
    }
  }

  updateMissiles(dt) {
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.age += dt;
      m.life -= dt;

      if (m.target && m.target.alive) {
        const desiredDir = m.target.mesh.position.clone().sub(m.mesh.position).normalize();
        // 序盤は外側に膨らみ、徐々に強力な誘導でホーミング
        const turnRate = Math.min(14, 3.0 + m.age * 16);
        const currentDir = m.vel.clone().normalize();
        currentDir.lerp(desiredDir, Math.min(1, turnRate * dt)).normalize();
        m.vel.copy(currentDir).multiplyScalar(CONFIG.MISSILE_SPEED);
      }

      m.mesh.position.addScaledVector(m.vel, dt);
      m.mesh.lookAt(m.mesh.position.clone().add(m.vel));

      // 軌跡更新
      m.trailPoints.push(m.mesh.position.clone());
      if (m.trailPoints.length > 14) m.trailPoints.shift();
      m.trailLine.geometry.setFromPoints(m.trailPoints);

      if (m.life <= 0) {
        this.scene.remove(m.mesh);
        this.scene.remove(m.trailLine);
        this.missiles.splice(i, 1);
      }
    }
  }
}
