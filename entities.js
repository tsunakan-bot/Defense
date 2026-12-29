import { CONFIG } from './config.js';

export class WorldManager {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.enemies = [];
    this.obstacles = [];
    this.rings = [];
    this.bossShots = [];
    this.explosions = [];
    this.enemyT = 0;
    this.obsT = 0;
    this.ringT = 2.0;
    this.shake = 0;
    this.hitStop = 0;

    this.floor = this.buildFloor();
    this.scene.add(this.floor);
    this.boss = this.buildBoss();
    this.scene.add(this.boss.mesh);
    this.lines = this.buildSpeedLines();
    this.scene.add(this.lines);
  }

  buildFloor() {
    const g = new THREE.Group();
    const p = new THREE.Mesh(
      new THREE.PlaneGeometry(500, 600),
      new THREE.MeshBasicMaterial({ color: 0xf9f5fa })
    );
    p.rotation.x = -Math.PI / 2;
    p.position.y = -0.1;
    g.add(p);
    g.add(new THREE.GridHelper(450, 45, 0xd8a8c8, 0xead8e6));
    g.position.set(0, -18, -160);
    return g;
  }

  buildBoss() {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(
      new THREE.OctahedronGeometry(65, 1),
      new THREE.MeshStandardMaterial({ color: 0x2d142c, emissive: 0x550a2e, roughness: 0.3 })
    ));
    const ring1 = new THREE.Mesh(
      new THREE.TorusGeometry(105, 4, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xe6194b })
    );
    const ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(125, 3, 6, 36),
      new THREE.MeshBasicMaterial({ color: 0xd4af37 })
    );
    g.add(ring1);
    g.add(ring2);
    g.position.set(0, 10, CONFIG.BOSS_Z);
    return { mesh: g, ring1, ring2, hp: CONFIG.BOSS_HP, maxHp: CONFIG.BOSS_HP, timer: 2.0, pat: 0 };
  }

  buildSpeedLines() {
    const count = 80;
    const pos = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 90;
      const y = (Math.random() - 0.5) * 60;
      const z = -Math.random() * 320;
      pos[i * 6] = x; pos[i * 6 + 1] = y; pos[i * 6 + 2] = z;
      pos[i * 6 + 3] = x; pos[i * 6 + 4] = y; pos[i * 6 + 5] = z - 14;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({ color: 0xe66699, transparent: true, opacity: 0.35 })
    );
  }

  reset() {
    this.enemies.forEach(e => this.scene.remove(e.mesh));
    this.obstacles.forEach(o => this.scene.remove(o.mesh));
    this.rings.forEach(r => this.scene.remove(r.mesh));
    this.bossShots.forEach(p => this.scene.remove(p.mesh));
    this.enemies = [];
    this.obstacles = [];
    this.rings = [];
    this.bossShots = [];
    this.boss.hp = CONFIG.BOSS_HP;
    this.boss.timer = 2.0;
  }

  boom(pos, color, big) {
    const n = big ? 18 : 8;
    const s = big ? 45 : 24;
    const geo = new THREE.BoxGeometry(big ? 0.9 : 0.5, big ? 0.9 : 0.5, big ? 0.9 : 0.5);
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(pos);
      this.scene.add(m);
      this.explosions.push({
        m,
        v: new THREE.Vector3((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s),
        life: big ? 0.5 : 0.3
      });
    }
    if (big) {
      this.shake = Math.max(this.shake, 0.85);
      this.hitStop = 0.032;
    }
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
      e.mesh.rotation.z += 3.0 * dt;
      if (e.evade) {
        e.phase += 3.5 * dt;
        e.mesh.position.x += Math.cos(e.phase) * 14 * dt;
      }
      if (e.alive && e.mesh.position.z > -220 && e.mesh.position.z < -45 && (e.shootT -= dt) <= 0) {
        e.shootT = 1.9 + Math.random() * 0.8;
        this.spawnEnemyShot(e.mesh.position, pPos);
      }
      if (!e.alive || e.mesh.position.z > 20) {
        this.scene.remove(e.mesh);
        this.enemies.splice(i, 1);
      }
    }

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      o.mesh.position.z += spd * dt;
      if (o.mesh.position.z > 20) { this.scene.remove(o.mesh); this.obstacles.splice(i, 1); }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.mesh.position.z += spd * dt;
      r.mesh.rotation.z += 2 * dt;
      if (r.mesh.position.z > 20) { this.scene.remove(r.mesh); this.rings.splice(i, 1); }
    }

    this.boss.ring1.rotation.z += 0.5 * dt;
    this.boss.ring2.rotation.z -= 0.35 * dt;
    if ((this.boss.timer -= dt) <= 0) { this.boss.timer = 2.0; this.bossAttack(pPos); }
    for (let i = this.bossShots.length - 1; i >= 0; i--) {
      const p = this.bossShots[i];
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.position.z += spd * (p.fromEnemy ? 0.25 : 0.45) * dt;
      if (p.mesh.position.z > 20) { this.scene.remove(p.mesh); this.bossShots.splice(i, 1); }
    }

    const arr = this.lines.geometry.attributes.position.array;
    for (let i = 0; i < arr.length; i += 6) {
      arr[i + 2] += spd * 1.9 * dt;
      arr[i + 5] += spd * 1.9 * dt;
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
    const cnt = 4 + Math.floor(Math.random() * 3);
    const bx = (Math.random() - 0.5) * 30;
    const by = (Math.random() - 0.5) * 15;
    const pat = Math.floor(Math.random() * 3);
    for (let i = 0; i < cnt; i++) {
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.7, 0),
        new THREE.MeshStandardMaterial({ color: 0x3366ff, emissive: 0x112266 })
      );
      let ox = 0, oy = 0, oz = -i * 6;
      if (pat === 0) { ox = (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * 4.2; oy = Math.ceil(i / 2) * 1.6; }
      else if (pat === 1) { ox = (i - cnt / 2) * 4.5; oz = 0; }
      else { ox = (Math.random() - 0.5) * 10; oy = (Math.random() - 0.5) * 8; }
      m.position.set(
        THREE.MathUtils.clamp(bx + ox, -CONFIG.BOUNDS_X, CONFIG.BOUNDS_X),
        THREE.MathUtils.clamp(by + oy, -CONFIG.BOUNDS_Y, CONFIG.BOUNDS_Y),
        -310 + oz
      );
      this.scene.add(m);
      this.enemies.push({
        mesh: m, hp: 3, alive: true,
        evade: Math.random() < 0.35, phase: Math.random() * 6.28,
        shootT: 0.7 + Math.random() * 1.1
      });
    }
  }

  spawnEnemyShot(origin, pPos) {
    const grp = new THREE.Group();
    grp.add(new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 8), new THREE.MeshBasicMaterial({ color: 0x0088ff })));
    grp.add(new THREE.Mesh(new THREE.SphereGeometry(1.45, 8, 8), new THREE.MeshBasicMaterial({ color: 0x0a1428, wireframe: true })));
    grp.position.copy(origin);
    this.scene.add(grp);
    const vel = new THREE.Vector3(pPos.x, pPos.y, 0).sub(origin).normalize().multiplyScalar(95);
    this.bossShots.push({ mesh: grp, vel, r: 1.2, fromEnemy: true, dmg: 16 });
  }

  spawnObs() {
    const indest = Math.random() < 0.75;
    const pillar = Math.random() < 0.45;
    const geo = pillar ? new THREE.BoxGeometry(3.4, 24, 3.4) : new THREE.BoxGeometry(5.5, 5.5, 5.5);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: indest ? 0x2b2238 : 0xd9385a, roughness: 0.4 }));
    m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: indest ? 0xd4af37 : 0xffccdd })));
    m.position.set((Math.random() - 0.5) * CONFIG.BOUNDS_X * 2.1, pillar ? 0 : (Math.random() - 0.5) * CONFIG.BOUNDS_Y * 2.0, -320);
    this.scene.add(m);
    this.obstacles.push({ mesh: m, indest, hp: indest ? Infinity : 4, r: pillar ? 2.6 : 3.6 });
  }

  spawnRing() {
    const m = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.4, 6, 6), new THREE.MeshBasicMaterial({ color: 0xd4af37 }));
    m.position.set((Math.random() - 0.5) * CONFIG.BOUNDS_X * 1.4, (Math.random() - 0.5) * CONFIG.BOUNDS_Y * 1.4, -300);
    this.scene.add(m);
    this.rings.push({ mesh: m, passed: false });
  }

  spawnDanmaku(sx, sy, tx, ty, col = 0xff1a53, spd = 145) {
    const grp = new THREE.Group();
    grp.add(new THREE.Mesh(new THREE.SphereGeometry(2.0, 10, 10), new THREE.MeshBasicMaterial({ color: col })));
    grp.add(new THREE.Mesh(new THREE.SphereGeometry(2.6, 10, 10), new THREE.MeshBasicMaterial({ color: 0x1a0814, wireframe: true })));
    grp.position.set(sx, sy, CONFIG.BOSS_Z + 45);
    this.scene.add(grp);
    const vel = new THREE.Vector3(tx, ty, 0).sub(grp.position).normalize().multiplyScalar(spd);
    this.bossShots.push({ mesh: grp, vel, r: 2.1, fromEnemy: false, dmg: CONFIG.DMG_BOSS });
  }

  bossAttack(pPos) {
    const pat = this.boss.pat++ % 6;
    if (pat === 0) {
      for (let i = -1; i <= 1; i++) this.spawnDanmaku(i * 10, 10, pPos.x + i * 7, pPos.y, 0xff1a53, 150);
    } else if (pat === 1) {
      for (let i = -3; i <= 3; i++) this.spawnDanmaku(i * 12, 12, i * 7.2, Math.sin(i) * 7, 0x2266ff, 138);
    } else if (pat === 2) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        this.spawnDanmaku(Math.cos(a) * 24, 10 + Math.sin(a) * 16, Math.cos(a) * 14, Math.sin(a) * 9, 0x9922ff, 140);
      }
    } else if (pat === 3) {
      for (let i = -2; i <= 2; i++) {
        if (i === 0) continue;
        this.spawnDanmaku(i * 12, i * 8 + 10, i * 8, i * 5, 0x00aa66, 145);
        this.spawnDanmaku(i * 12, -i * 8 + 10, i * 8, -i * 5, 0x00aa66, 145);
      }
    } else if (pat === 4) {
      const safeX = (Math.random() < 0.5 ? -1 : 1) * 14;
      for (let x = -20; x <= 20; x += 8) {
        if (Math.abs(x - safeX) < 7) continue;
        for (let y = -10; y <= 10; y += 10) this.spawnDanmaku(x, y + 10, x, y, 0xff8800, 135);
      }
    } else {
      for (let i = 0; i < 4; i++) {
        const s = (i + 1) * 4.5;
        this.spawnDanmaku(-28, 15, pPos.x - s, pPos.y + (i - 2) * 3, 0xe6194b, 148);
        this.spawnDanmaku(28, 15, pPos.x + s, pPos.y + (i - 2) * 3, 0x2266ff, 148);
      }
    }
  }
}
