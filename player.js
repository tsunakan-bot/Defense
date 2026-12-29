import { CONFIG, sound } from './config.js';

export class PlayerSystem {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.hp = CONFIG.MAX_HP;
    this.inv = 0;
    this.boost = 0;
    this.bulletTimer = 0;
    this.missileCd = 0;
    this.locked = new Array();
    this.bullets = new Array();
    this.missiles = new Array();

    this.mesh = this.buildMesh();
    this.scene.add(this.mesh);
  }

  buildMesh() {
    const g = new THREE.Group();
    const bodyGeo = new THREE.ConeGeometry(0.9, 3.6, 6);
    bodyGeo.rotateX(-Math.PI / 2);
    g.add(new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial({ color: 0xddeeff, metalness: 0.7, roughness: 0.25 })));

    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.12, 1.3),
      new THREE.MeshStandardMaterial({ color: 0x00aaff, emissive: 0x003366 })
    );
    wing.position.z = 0.4;
    g.add(wing);

    this.thruster = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8), new THREE.MeshBasicMaterial({ color: 0x00ffff }));
    this.thruster.position.z = 1.9;
    g.add(this.thruster);
    return g;
  }

  reset() {
    this.hp = CONFIG.MAX_HP;
    this.inv = 0;
    this.boost = 0;
    this.mesh.position.set(0, 0, 0);
    this.locked = new Array();
    this.bullets.forEach(b => this.scene.remove(b.mesh));
    this.missiles.forEach(m => { this.scene.remove(m.mesh); this.scene.remove(m.line); });
    this.bullets = new Array();
    this.missiles = new Array();
  }

  damage(dmg) {
    if (this.inv > 0) return false;
    this.hp = Math.max(0, this.hp - dmg);
    this.inv = CONFIG.INV_TIME;
    sound.hurt();
    return true;
  }

  speed() {
    return CONFIG.BASE_SPEED + (this.boost > 0 ? CONFIG.BOOST_SPEED : 0);
  }

  update(dt, input, enemies) {
    if (this.inv > 0) this.inv -= dt;
    if (this.boost > 0) this.boost -= dt;
    if (this.missileCd > 0) this.missileCd -= dt;
    if (this.hp > 0 && this.hp < CONFIG.MAX_HP) this.hp = Math.min(CONFIG.MAX_HP, this.hp + CONFIG.HP_REGEN * dt);

    const mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const my = (input.up ? 1 : 0) - (input.down ? 1 : 0);
    this.mesh.position.x = THREE.MathUtils.clamp(this.mesh.position.x + mx * CONFIG.PLAYER_SPEED * dt, -CONFIG.BOUNDS_X, CONFIG.BOUNDS_X);
    this.mesh.position.y = THREE.MathUtils.clamp(this.mesh.position.y + my * CONFIG.PLAYER_SPEED * dt, -CONFIG.BOUNDS_Y, CONFIG.BOUNDS_Y);

    this.mesh.rotation.z = THREE.MathUtils.lerp(this.mesh.rotation.z, -mx * 0.55, 10 * dt);
    this.mesh.rotation.x = THREE.MathUtils.lerp(this.mesh.rotation.x, my * 0.3, 10 * dt);
    this.mesh.visible = this.inv <= 0 || Math.floor(this.inv * 20) % 2 === 0;
    this.thruster.scale.setScalar(this.boost > 0 ? 1.8 : 1.0 + Math.random() * 0.3);

    this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, this.mesh.position.x * 0.72, 8 * dt);
    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, this.mesh.position.y * 0.72 + 2.8, 8 * dt);
    this.camera.position.z = 14;
    this.camera.lookAt(this.mesh.position.x * 0.85, this.mesh.position.y * 0.85, -45);
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, this.boost > 0 ? 86 : 74, 6 * dt);
    this.camera.updateProjectionMatrix();

    if ((this.bulletTimer -= dt) <= 0) {
      this.bulletTimer = CONFIG.BULLET_RATE;
      this.shoot(enemies);
    }

    this.scanTargets(enemies);
    if (this.locked.length >= CONFIG.MISSILE_MIN && this.missileCd <= 0) this.launchMissiles();

    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.mesh.position.addScaledVector(b.dir, CONFIG.BULLET_SPEED * dt);
      if ((b.life -= dt) <= 0) { this.scene.remove(b.mesh); this.bullets.splice(i, 1); }
    }

    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.age += dt;
      if (m.target && m.target.alive) {
        const want = m.target.mesh.position.clone().sub(m.mesh.position).normalize();
        const cur = m.vel.clone().normalize().lerp(want, Math.min(1, (3.0 + m.age * 16) * dt)).normalize();
        m.vel.copy(cur).multiplyScalar(CONFIG.MISSILE_SPEED);
      }
      m.mesh.position.addScaledVector(m.vel, dt);
      m.mesh.lookAt(m.mesh.position.clone().add(m.vel));
      m.pts.push(m.mesh.position.clone());
      if (m.pts.length > 12) m.pts.shift();
      m.line.geometry.setFromPoints(m.pts);
      if ((m.life -= dt) <= 0) { this.scene.remove(m.mesh); this.scene.remove(m.line); this.missiles.splice(i, 1); }
    }
  }

  shoot(enemies) {
    let best = null, bestAng = Infinity;
    const fwd = new THREE.Vector3(0, 0, -1);
    for (const e of enemies) {
      if (!e.alive) continue;
      const to = e.mesh.position.clone().sub(this.mesh.position);
      if (to.length() > CONFIG.BULLET_RANGE || to.z > -4) continue;
      const ang = fwd.angleTo(to.normalize());
      if (ang < CONFIG.BULLET_ANGLE && ang < bestAng) { bestAng = ang; best = e; }
    }
    const dir = best ? best.mesh.position.clone().sub(this.mesh.position).normalize() : fwd;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 2.4), new THREE.MeshBasicMaterial({ color: 0x00ffff }));
    mesh.position.copy(this.mesh.position).add(new THREE.Vector3(0, 0, -2));
    mesh.lookAt(mesh.position.clone().add(dir));
    this.scene.add(mesh);
    this.bullets.push({ mesh, dir, life: 1.2 });
  }

  scanTargets(enemies) {
    this.locked = this.locked.filter(e => e.alive && e.mesh.position.z < -8 && e.mesh.position.z > -CONFIG.MISSILE_RANGE);
    if (this.locked.length >= CONFIG.MISSILE_MAX) return;
    const fwd = new THREE.Vector3(0, 0, -1);
    for (const e of enemies) {
      if (!e.alive || this.locked.includes(e)) continue;
      const to = e.mesh.position.clone().sub(this.mesh.position);
      if (to.length() > CONFIG.MISSILE_RANGE || to.z > -10) continue;
      if (fwd.angleTo(to.normalize()) < CONFIG.MISSILE_ANGLE) {
        this.locked.push(e);
        const full = this.locked.length === CONFIG.MISSILE_MAX;
        sound.lock(this.locked.length, full);
        if (full) break;
      }
    }
  }

  launchMissiles() {
    const targets = this.locked.slice();
    this.locked = new Array();
    this.missileCd = CONFIG.MISSILE_CD;
    sound.missile();

    targets.forEach((target, idx) => {
      const side = idx % 2 === 0 ? 1 : -1;
      const ang = (0.65 + (idx % 3) * 0.25) * side;
      const out = new THREE.Vector3(Math.sin(ang) * 1.4, 0.35 + (idx % 2) * 0.35, -0.5).normalize();
      const geo = new THREE.ConeGeometry(0.32, 1.8, 5);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffaa00 }));
      mesh.position.copy(this.mesh.position).add(new THREE.Vector3(side * 1.8, 0, -1));
      this.scene.add(mesh);

      const pts = new Array(mesh.position.clone(), mesh.position.clone());
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xff6600 }));
      this.scene.add(line);
      this.missiles.push({ mesh, line, pts, target, vel: out.multiplyScalar(CONFIG.MISSILE_SPEED), age: 0, life: 3.0 });
    });
  }
}
