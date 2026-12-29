import { CONFIG } from './config.js';

export class WorldManager {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.enemies = new Array();
    this.obstacles = new Array();
    this.rings = new Array();
    this.bossShots = new Array();
    this.explosions = new Array();
    this.enemyT = 0; this.obsT = 0; this.ringT = 2.0;
    this.shake = 0; this.hitStop = 0;

    this.floor = this.buildFloor();
    this.scene.add(this.floor);
    this.boss = this.buildBoss();
    this.scene.add(this.boss.mesh);
    this.lines = this.buildSpeedLines();
    this.scene.add(this.lines);
  }

  buildFloor() {
    const g = new THREE.Group();
    const p = new THREE.Mesh(new THREE.PlaneGeometry(500, 600), new THREE.MeshBasicMaterial({ color: 0xf7faff }));
    p.rotation.x = -Math.PI / 2; p.position.y = -0.1;
    g.add(p);
    g.add(new THREE.GridHelper(450, 45, 0x99b8db, 0xd4e2f2));
    g.position.set(0, -18, -160);
    return g;
  }

  buildBoss() {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(
      new THREE.OctahedronGeometry(78, 1),
      new THREE.MeshStandardMaterial({ color: 0x2b3348, emissive: 0x441122, roughness: 0.35, metalness: 0.6 })
    ));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(115, 6, 8, 32), new THREE.MeshBasicMaterial({ color: 0xe62e5c }));
    g.add(ring);
    g.position.set(0, 10, CONFIG.BOSS_Z);
    return { mesh: g, ring, hp: CONFIG.BOSS_HP, maxHp: CONFIG.BOSS_HP, timer: 2.0, pat: 0 };
  }

  buildSpeedLines() {
    const count = 80, pos = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 90, y = (Math.random() - 0.5) * 60, z = -Math.random() * 320;
      pos[i * 6] = x; pos[i * 6 + 1] = y; pos[i * 6 + 2] = z;
      pos[i * 6 + 3] = x; pos[i * 6 + 4] = y; pos[i * 6 + 5] = z - 16;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x5599dd, transparent: true, opacity: 0.3 }));
  }

  reset() {
    this.enemies.forEach(e => this.scene.remove(e.mesh));
    this.obstacles.forEach(o => this.scene.remove(o.mesh));
    this.rings.forEach(r => this.scene.remove(r.mesh));
    this.bossShots.forEach(p => this.scene.remove(p.mesh));
    this.enemies = new Array(); this.obstacles = new Array(); this.rings = new Array(); this.bossShots = new Array();
    this.boss.hp = CONFIG.BOSS_HP; this.boss.timer = 2.0;
  }

  boom(pos, color, big) {
    const n = big ? 16 : 7, s = big ? 45 : 24;
    const geo = new THREE.BoxGeometry(big ? 0.9 : 0.5, big ? 0.9 : 0.5, big ? 0.9 : 0.5);
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(pos);
      this.scene.add(m);
      this.explosions.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s), life: big ? 0.5 : 0.3 });
    }
    if (big) { this.shake = Math.max(this.shake, 0.85); this.hitStop = 0.032; }
  }

  update(dt, spd, pPos) {
    this.floor.position.z += spd * dt;
    if (this.floor.position.z > -150) this.floor.position.z -= 10;

    if ((this.enemyT -= dt) <= 0) { this.enemyT = CONFIG.SPAWN_ENEMY; this.spawnWave(); }
    if ((this.obsT -= dt) <= 0) { this.obsT = CONFIG.SPAWN_OBS; this.spawnObs(); }
    if ((this.ringT -= dt) <= 0) { this.ringT = CONFIG.SPAWN_RING; this.spawnRing(); }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.mesh.position.z += spd * 0.82 * dt;
      e.mesh.rotation.x += 2.5 * dt; e.mesh.rotation.y += 3.0 * dt;
      if (e.evade) { e.phase += 3.5 * dt; e.mesh.position.x += Math.cos(e.phase) * 14 * dt; }
      if (!e.alive || e.mesh.position.z > 20) { this.scene.remove(e.mesh); this.enemies.splice(i, 1); }
    }

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      o.mesh.position.z += spd * dt;
      if (o.mesh.position.z > 20) { this.scene.remove(o.mesh); this.obstacles.splice(i, 1); }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.mesh.position.z += spd * dt; r.mesh.rotation.z += 2 * dt;
      if (r.mesh.position.z > 20) { this.scene.remove(r.mesh); this.rings.splice(i, 1); }
    }

    this.boss.mesh.rotation.y += 0.15 * dt;
    this.boss.ring.rotation.z -= 0.4 * dt;
    if ((this.boss.timer -= dt) <= 0) { this.boss.timer = 2.1; this.bossAttack(pPos); }
    for (let i = this.bossShots.length - 1; i >= 0; i--) {
      const p = this.bossShots[i];
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.position.z += spd * 0.45 * dt;
      p.mesh.rotation.z += 4 * dt;
      if (p.mesh.position.z > 20) { this.scene.remove(p.mesh); this.bossShots.splice(i, 1); }
    }

    const arr = this.lines.geometry.attributes.position.array;
    for (let i = 0; i < arr.length; i += 6) {
      arr[i + 2] += spd * 1.9 * dt; arr[i + 5] += spd * 1.9 * dt;
      if (arr[i + 2] > 15) { arr[i + 2] = -330; arr[i + 5] = -346; }
    }
    this.lines.geometry.attributes.position.needsUpdate = true;

    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const ex = this.explosions[i];
      ex.m.position.addScaledVector(ex.v, dt);
      ex.m.scale.setScalar(Math.max(0.01, (ex.life -= dt) * 2));
      if (ex.life <= 0) { this.scene.remove(ex.m); this.explosions.splice(i, 1); }
    }

    if (this.shake > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake;
      this.shake = Math.max(0, this.shake - 3.5 * dt);
    }
  }

  spawnWave() {
    const cnt = 4 + Math.floor(Math.random() * 3), bx = (Math.random() - 0.5) * 30, by = (Math.random() - 0.5) * 15, pat = Math.floor(Math.random() * 3);
    for (let i = 0; i < cnt; i++) {
      const m = new THREE.Mesh(new THREE.TetrahedronGeometry(1.8), new THREE.MeshStandardMaterial({ color: 0xe6194b, emissive: 0x660018 }));
      let ox = 0, oy = 0, oz = -i * 6;
      if (pat === 0) { ox = (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * 4.2; oy = Math.ceil(i / 2) * 1.6; }
      else if (pat === 1) { ox = (i - cnt / 2) * 4.5; oz = 0; }
      else { ox = (Math.random() - 0.5) * 10; oy = (Math.random() - 0.5) * 8; }
      m.position.set(THREE.MathUtils.clamp(bx + ox, -CONFIG.BOUNDS_X, CONFIG.BOUNDS_X), THREE.MathUtils.clamp(by + oy, -CONFIG.BOUNDS_Y, CONFIG.BOUNDS_Y), -310 + oz);
      this.scene.add(m);
      this.enemies.push({ mesh: m, hp: 3, alive: true, evade: Math.random() < 0.35, phase: Math.random() * 6.28 });
    }
  }

  spawnObs() {
    const indest = Math.random() < 0.75, pillar = Math.random() < 0.45;
    const geo = pillar ? new THREE.BoxGeometry(3.4, 24, 3.4) : new THREE.BoxGeometry(5.5, 5.5, 5.5);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: indest ? 0x2b3a55 : 0xf39c12, roughness: 0.4, metalness: 0.3 }));
    m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: indest ? 0x0f172a : 0xb35900 })));
    m.position.set((Math.random() - 0.5) * CONFIG.BOUNDS_X * 2.1, pillar ? 0 : (Math.random() - 0.5) * CONFIG.BOUNDS_Y * 2.0, -320);
    this.scene.add(m);
    this.obstacles.push({ mesh: m, indest, hp: indest ? Infinity : 4, r: pillar ? 2.6 : 3.6 });
  }

  spawnRing() {
    const m = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.45, 8, 24), new THREE.MeshBasicMaterial({ color: 0x00b87a }));
    m.position.set((Math.random() - 0.5) * CONFIG.BOUNDS_X * 1.4, (Math.random() - 0.5) * CONFIG.BOUNDS_Y * 1.4, -300);
    this.scene.add(m);
    this.rings.push({ mesh: m, passed: false });
  }

  spawnBossOrb(sx, sy, tx, ty, spd = 145) {
    const grp = new THREE.Group();
    grp.add(new THREE.Mesh(new THREE.SphereGeometry(2.3, 10, 10), new THREE.MeshBasicMaterial({ color: 0xd9005b })));
    grp.add(new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.35, 6, 18), new THREE.MeshBasicMaterial({ color: 0x1a0011 })));
    grp.position.set(sx, sy, CONFIG.BOSS_Z + 45);
    this.scene.add(grp);
    this.bossShots.push({ mesh: grp, vel: new THREE.Vector3(tx, ty, 0).sub(grp.position).normalize().multiplyScalar(spd), r: 2.6 });
  }

  bossAttack(pPos) {
    const pat = this.boss.pat++ % 6;
    if (pat === 0) {
      for (let i = -1; i <= 1; i++) this.spawnBossOrb(i * 10, 10, pPos.x + i * 7, pPos.y, 150);
    } else if (pat === 1) {
      for (let i = -3; i <= 3; i++) this.spawnBossOrb(i * 12, 12, i * 7.2, Math.sin(i) * 7, 138);
    } else if (pat === 2) {
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; this.spawnBossOrb(Math.cos(a) * 24, 10 + Math.sin(a) * 16, Math.cos(a) * 14, Math.sin(a) * 9, 140); }
    } else if (pat === 3) {
      for (let i = -2; i <= 2; i++) if (i !== 0) { this.spawnBossOrb(i * 12, i * 8 + 10, i * 8, i * 5, 145); this.spawnBossOrb(i * 12, -i * 8 + 10, i * 8, -i * 5, 145); }
    } else if (pat === 4) {
      const safeX = (Math.random() < 0.5 ? -1 : 1) * 14;
      for (let x = -20; x <= 20; x += 8) if (Math.abs(x - safeX) >= 7) for (let y = -10; y <= 10; y += 10) this.spawnBossOrb(x, y + 10, x, y, 135);
    } else {
      for (let i = 0; i < 4; i++) { const s = (i + 1) * 4.5; this.spawnBossOrb(-28, 15, pPos.x - s, pPos.y + (i - 2) * 3, 148); this.spawnBossOrb(28, 15, pPos.x + s, pPos.y + (i - 2) * 3, 148); }
    }
  }
}
