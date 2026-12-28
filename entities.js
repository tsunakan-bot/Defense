import * as THREE from 'https://unpkg.com';
import { CONFIG } from './config.js';

export class EntityManager {
  constructor(scene) {
    this.scene = scene;
    this.enemies = [];
    this.obstacles = [];
    this.rings = [];
    this.bossProjectiles = [];

    this.enemyTimer = 0;
    this.obstacleTimer = 0;
    this.ringTimer = 2.0;

    this.boss = this.createColossusBoss();
    this.scene.add(this.boss.mesh);
  }

  createColossusBoss() {
    const group = new THREE.Group();

    // 背景のようにそびえ立つ超巨大コア構造物
    const coreGeo = new THREE.OctahedronGeometry(78, 1);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x2a1025,
      emissive: 0x440018,
      roughness: 0.4,
      metalness: 0.8,
      wireframe: false
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    group.add(coreMesh);

    const ringGeo = new THREE.TorusGeometry(115, 6, 8, 32);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xff2255 });
    const outerRing = new THREE.Mesh(ringGeo, ringMat);
    group.add(outerRing);

    group.position.set(0, 10, CONFIG.BOSS_Z);

    return {
      mesh: group,
      outerRing,
      hp: CONFIG.BOSS_MAX_HP,
      maxHp: CONFIG.BOSS_MAX_HP,
      attackTimer: 2.2,
      patternIndex: 0
    };
  }

  reset() {
    this.enemies.forEach(e => this.scene.remove(e.mesh));
    this.obstacles.forEach(o => this.scene.remove(o.mesh));
    this.rings.forEach(r => this.scene.remove(r.mesh));
    this.bossProjectiles.forEach(p => this.scene.remove(p.mesh));

    this.enemies = [];
    this.obstacles = [];
    this.rings = [];
    this.bossProjectiles = [];

    this.boss.hp = CONFIG.BOSS_MAX_HP;
    this.boss.attackTimer = 2.0;
  }

  update(dt, forwardSpeed, playerPos) {
    // 敵の編隊スポーン（高密度・多パターン）
    this.enemyTimer -= dt;
    if (this.enemyTimer <= 0) {
      this.enemyTimer = CONFIG.ENEMY_SPAWN_INTERVAL;
      this.spawnEnemyWave();
    }

    // 障害物スポーン（破壊不能の割合多め）
    this.obstacleTimer -= dt;
    if (this.obstacleTimer <= 0) {
      this.obstacleTimer = CONFIG.OBSTACLE_SPAWN_INTERVAL;
      this.spawnObstacle();
    }

    // 加速リングスポーン
    this.ringTimer -= dt;
    if (this.ringTimer <= 0) {
      this.ringTimer = CONFIG.RING_SPAWN_INTERVAL;
      this.spawnRing();
    }

    this.updateEnemies(dt, forwardSpeed);
    this.updateObstacles(dt, forwardSpeed);
    this.updateRings(dt, forwardSpeed);
    this.updateBoss(dt, forwardSpeed, playerPos);
  }

  spawnEnemyWave() {
    const patterns = ['v_formation', 'line', 'cluster', 'evasive'];
    const pattern = patterns[Math.floor(Math.random() * patterns.length)];
    const count = 4 + Math.floor(Math.random() * 3); // 4〜6体の塊でミサイルロック対象に最適
    const baseX = (Math.random() - 0.5) * 32;
    const baseY = (Math.random() - 0.5) * 16;

    for (let i = 0; i < count; i++) {
      const geo = new THREE.TetrahedronGeometry(1.65);
      const mat = new THREE.MeshStandardMaterial({
        color: 0xff4466,
        emissive: 0x550011
      });
      const mesh = new THREE.Mesh(geo, mat);

      let offsetX = 0;
      let offsetY = 0;
      let offsetZ = -i * 6;

      if (pattern === 'v_formation') {
        const side = i % 2 === 0 ? 1 : -1;
        const step = Math.ceil(i / 2);
        offsetX = side * step * 4.2;
        offsetY = step * 1.8;
      } else if (pattern === 'line') {
        offsetX = (i - count / 2) * 4.5;
        offsetZ = 0;
      } else if (pattern === 'cluster') {
        offsetX = (Math.random() - 0.5) * 10;
        offsetY = (Math.random() - 0.5) * 8;
      }

      mesh.position.set(
        THREE.MathUtils.clamp(baseX + offsetX, -CONFIG.BOUNDS_X, CONFIG.BOUNDS_X),
        THREE.MathUtils.clamp(baseY + offsetY, -CONFIG.BOUNDS_Y, CONFIG.BOUNDS_Y),
        -310 + offsetZ
      );
      this.scene.add(mesh);

      this.enemies.push({
        mesh,
        hp: 3, // 通常弾3発、ミサイル1発で撃破
        alive: true,
        evasive: pattern === 'evasive' || Math.random() < 0.35,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  spawnObstacle() {
    // 75%が破壊不能の硬質ブロック、25%が破壊可能ブロック
    const indestructible = Math.random() < 0.75;
    const isPillar = Math.random() < 0.45;

    const geo = isPillar
      ? new THREE.BoxGeometry(3.4, 24, 3.4)
      : new THREE.BoxGeometry(5.5, 5.5, 5.5);

    const mat = new THREE.MeshStandardMaterial({
      color: indestructible ? 0x3b4861 : 0xd97724,
      emissive: indestructible ? 0x0a1020 : 0x331500,
      roughness: 0.6,
      metalness: indestructible ? 0.8 : 0.2
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(
      (Math.random() - 0.5) * CONFIG.BOUNDS_X * 2.1,
      isPillar ? 0 : (Math.random() - 0.5) * CONFIG.BOUNDS_Y * 2.0,
      -320
    );
    this.scene.add(mesh);

    this.obstacles.push({
      mesh,
      indestructible,
      hp: indestructible ? Infinity : 4,
      radius: isPillar ? 2.6 : 3.6
    });
  }

  spawnRing() {
    const geo = new THREE.TorusGeometry(4.2, 0.35, 8, 24);
    const mat = new THREE.MeshBasicMaterial({ color: 0x00ffaa });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(
      (Math.random() - 0.5) * (CONFIG.BOUNDS_X * 1.4),
      (Math.random() - 0.5) * (CONFIG.BOUNDS_Y * 1.4),
      -300
    );
    this.scene.add(mesh);
    this.rings.push({ mesh, passed: false });
  }

  updateEnemies(dt, forwardSpeed) {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.mesh.position.z += (forwardSpeed * 0.82) * dt;
      e.mesh.rotation.x += 2.5 * dt;
      e.mesh.rotation.y += 3.0 * dt;

      if (e.evasive) {
        e.phase += dt * 3.5;
        e.mesh.position.x += Math.cos(e.phase) * 14 * dt;
      }

      if (!e.alive || e.mesh.position.z > 20) {
        this.scene.remove(e.mesh);
        this.enemies.splice(i, 1);
      }
    }
  }

  updateObstacles(dt, forwardSpeed) {
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      o.mesh.position.z += forwardSpeed * dt;
      if (o.mesh.position.z > 20) {
        this.scene.remove(o.mesh);
        this.obstacles.splice(i, 1);
      }
    }
  }

  updateRings(dt, forwardSpeed) {
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.mesh.position.z += forwardSpeed * dt;
      r.mesh.rotation.z += 2.0 * dt;
      if (r.mesh.position.z > 20) {
        this.scene.remove(r.mesh);
        this.rings.splice(i, 1);
      }
    }
  }

  updateBoss(dt, forwardSpeed, playerPos) {
    // 最背面でゆっくり回転・浮遊
    this.boss.mesh.rotation.y += 0.15 * dt;
    this.boss.outerRing.rotation.z -= 0.4 * dt;

    this.boss.attackTimer -= dt;
    if (this.boss.attackTimer <= 0) {
      this.boss.attackTimer = 2.6;
      this.triggerBossAttack(playerPos);
    }

    for (let i = this.bossProjectiles.length - 1; i >= 0; i--) {
      const p = this.bossProjectiles[i];
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.position.z += forwardSpeed * 0.45 * dt;
      p.mesh.rotation.x += 3 * dt;
      p.mesh.rotation.y += 3 * dt;

      if (p.mesh.position.z > 20) {
        this.scene.remove(p.mesh);
        this.bossProjectiles.splice(i, 1);
      }
    }
  }

  triggerBossAttack(playerPos) {
    const pattern = this.boss.patternIndex % 3;
    this.boss.patternIndex++;

    if (pattern === 0) {
      // パターン1：自機狙いの巨大デブリ障害物射出
      for (let i = -1; i <= 1; i++) {
        this.spawnBossDebris(
          new THREE.Vector3(playerPos.x + i * 8, playerPos.y, 0),
          145
        );
      }
    } else if (pattern === 1) {
      // パターン2：横一列の波状エネルギー弾幕
      for (let i = -3; i <= 3; i++) {
        this.spawnBossDebris(
          new THREE.Vector3(i * 7.5, Math.sin(i) * 6, 0),
          130
        );
      }
    } else {
      // パターン3：リング状の広範囲弾幕
      const count = 8;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        this.spawnBossDebris(
          new THREE.Vector3(Math.cos(angle) * 14, Math.sin(angle) * 9, 0),
          135
        );
      }
    }
  }

  spawnBossDebris(targetPos, speed) {
    const geo = new THREE.DodecahedronGeometry(2.6);
    const mat = new THREE.MeshBasicMaterial({ color: 0xff2266, wireframe: true });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((Math.random() - 0.5) * 40, 10 + (Math.random() - 0.5) * 20, CONFIG.BOSS_Z + 40);
    this.scene.add(mesh);

    const vel = targetPos.clone().sub(mesh.position).normalize().multiplyScalar(speed);
    this.bossProjectiles.push({ mesh, vel, radius: 2.5 });
  }
}
