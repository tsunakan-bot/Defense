import { CONFIG, loadThreeJS, sound } from './config.js';
import { PlayerSystem } from './player.js';
import { WorldManager } from './entities.js';

class Game {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xeef3f9);
    this.scene.fog = new THREE.FogExp2(0xeef3f9, 0.0020);
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 600);
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    document.getElementById('game-container').appendChild(this.renderer.domElement);

    this.scene.add(new THREE.AmbientLight(0xffffff, 1.3));
    const dl = new THREE.DirectionalLight(0xffffff, 1.4);
    dl.position.set(15, 35, 25);
    this.scene.add(dl);

    this.player = new PlayerSystem(this.scene, this.camera);
    this.world = new WorldManager(this.scene, this.camera);

    this.input = { up: false, down: false, left: false, right: false };
    this.touch = { on: false, x: 0, y: 0 };
    this.started = false;
    this.over = false;
    this.score = 0; this.kills = 0; this.combo = 0; this.maxCombo = 0; this.comboT = 0;

    this.bind();
    this.last = performance.now();
    requestAnimationFrame(this.loop.bind(this));
  }

  startWithView(isFirst) {
    sound.init();
    this.player.setView(isFirst);
    document.getElementById('start-screen').classList.add('hidden');
    this.started = true;
  }

  bind() {
    document.getElementById('btn-first').addEventListener('click', () => this.startWithView(true));
    document.getElementById('btn-third').addEventListener('click', () => this.startWithView(false));

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
    const key = (e, s) => {
      sound.init();
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') this.input.up = s;
      if (k === 's' || k === 'arrowdown') this.input.down = s;
      if (k === 'a' || k === 'arrowleft') this.input.left = s;
      if (k === 'd' || k === 'arrowright') this.input.right = s;
    };
    window.addEventListener('keydown', e => key(e, true));
    window.addEventListener('keyup', e => key(e, false));

    window.addEventListener('touchstart', e => {
      sound.init();
      if (e.touches.length) {
        this.touch = { on: true, x: e.touches[0].clientX, y: e.touches[0].clientY };
      }
    }, { passive: false });
    window.addEventListener('touchmove', e => {
      if (!this.touch.on || !e.touches.length || !this.started) return;
      e.preventDefault();
      const tx = e.touches[0].clientX, ty = e.touches[0].clientY;
      const sensX = (CONFIG.BOUNDS_X * 2.2) / Math.min(window.innerWidth, 420);
      const sensY = (CONFIG.BOUNDS_Y * 2.2) / Math.min(window.innerHeight, 650);
      this.player.targetPos.x = THREE.MathUtils.clamp(
        this.player.targetPos.x + (tx - this.touch.x) * sensX, -CONFIG.BOUNDS_X, CONFIG.BOUNDS_X
      );
      this.player.targetPos.y = THREE.MathUtils.clamp(
        this.player.targetPos.y - (ty - this.touch.y) * sensY, -CONFIG.BOUNDS_Y, CONFIG.BOUNDS_Y
      );
      this.touch.x = tx; this.touch.y = ty;
    }, { passive: false });
    window.addEventListener('touchend', () => { this.touch.on = false; });

    document.getElementById('retry-btn').addEventListener('click', () => {
      this.over = false; this.started = false;
      this.score = 0; this.kills = 0; this.combo = 0; this.maxCombo = 0;
      this.player.reset(); this.world.reset();
      document.getElementById('result-screen').classList.add('hidden');
      document.getElementById('start-screen').classList.remove('hidden');
    });
  }

  kill(pts, big) {
    this.kills++; this.combo++; this.comboT = 2.5;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.score += pts * (1 + Math.floor(this.combo / 5));
    this.player.hp = Math.min(CONFIG.MAX_HP, this.player.hp + CONFIG.KILL_HEAL);
    sound.boom(big);
  }

  hurtFX() {
    this.world.shake = Math.max(this.world.shake, 1.1);
    const f = document.getElementById('damage-flash');
    f.style.opacity = '1'; setTimeout(() => { f.style.opacity = '0'; }, 140);
  }

  collide() {
    const pPos = this.player.mesh.position;
    for (let i = this.player.bullets.length - 1; i >= 0; i--) {
      const b = this.player.bullets[i];
      let hit = false;
      for (let j = this.world.obstacles.length - 1; j >= 0; j--) {
        const o = this.world.obstacles[j];
        if (b.mesh.position.distanceTo(o.mesh.position) < o.r) {
          hit = true;
          if (!o.indest && --o.hp <= 0) {
            this.world.boom(o.mesh.position, 0xf39c12, false);
            this.scene.remove(o.mesh);
            this.world.obstacles.splice(j, 1);
          }
          break;
        }
      }
      if (!hit) {
        for (const e of this.world.enemies) {
          if (e.alive && b.mesh.position.distanceTo(e.mesh.position) < 2.6) {
            hit = true;
            if (--e.hp <= 0) {
              e.alive = false;
              this.world.boom(e.mesh.position, 0x0088ee, false);
              this.kill(100, false);
            }
            break;
          }
        }
      }
      if (!hit && b.mesh.position.z < CONFIG.BOSS_Z + 80) {
        hit = true;
        this.world.boss.hp = Math.max(0, this.world.boss.hp - 4);
      }
      if (hit) { this.scene.remove(b.mesh); this.player.bullets.splice(i, 1); }
    }

    for (let i = this.player.missiles.length - 1; i >= 0; i--) {
      const m = this.player.missiles[i];
      let ex = false;
      for (const e of this.world.enemies) {
        if (e.alive && m.mesh.position.distanceTo(e.mesh.position) < 4.5) {
          e.alive = false; ex = true;
          this.world.boom(e.mesh.position, 0xff6600, true);
          this.kill(250, true);
        }
      }
      if (ex) {
        this.scene.remove(m.mesh);
        this.scene.remove(m.line);
        this.player.missiles.splice(i, 1);
      }
    }

    for (const o of this.world.obstacles) {
      if (pPos.distanceTo(o.mesh.position) < o.r + 1.2 && this.player.damage(CONFIG.DMG_OBSTACLE)) this.hurtFX();
    }
    for (const bp of this.world.bossShots) {
      if (pPos.distanceTo(bp.mesh.position) < bp.r + 1.2 && this.player.damage(CONFIG.DMG_BOSS)) this.hurtFX();
    }
    for (const e of this.world.enemies) {
      if (e.alive && pPos.distanceTo(e.mesh.position) < 2.6) {
        e.alive = false;
        if (this.player.damage(CONFIG.DMG_ENEMY)) this.hurtFX();
      }
    }
    for (const r of this.world.rings) {
      if (!r.passed && pPos.distanceTo(r.mesh.position) < 4.8) {
        r.passed = true;
        this.player.boost = CONFIG.BOOST_TIME;
        sound.boost();
        this.score += 300;
      }
    }

    if (this.player.hp <= 0 && !this.over) {
      this.over = true;
      const rk = this.score >= 15000 ? 'S' : this.score >= 8000 ? 'A' : this.score >= 3500 ? 'B' : 'C';
      document.getElementById('res-rank').textContent = rk;
      document.getElementById('res-score').textContent = this.score.toLocaleString();
      document.getElementById('res-kills').textContent = this.kills;
      document.getElementById('res-combo').textContent = this.maxCombo;
      document.getElementById('result-screen').classList.remove('hidden');
    }
  }

  ui() {
    document.getElementById('boss-hp-fill').style.width = `${(this.world.boss.hp / this.world.boss.maxHp) * 100}%`;
    document.getElementById('player-hp-fill').style.width = `${(this.player.hp / CONFIG.MAX_HP) * 100}%`;

    const aimPos = this.player.mesh.position.clone().add(new THREE.Vector3(0, 0, -60)).project(this.camera);
    const ret = document.getElementById('center-reticle');
    ret.style.left = `${(aimPos.x * 0.5 + 0.5) * window.innerWidth}px`;
    ret.style.top = `${(-aimPos.y * 0.5 + 0.5) * window.innerHeight}px`;
  }

  loop(now) {
    requestAnimationFrame(this.loop.bind(this));
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!this.started || this.over) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    if (this.world.hitStop > 0) {
      this.world.hitStop -= dt;
      this.renderer.render(this.scene, this.camera);
      return;
    }
    if (this.comboT > 0 && (this.comboT -= dt) <= 0) this.combo = 0;

    const spd = this.player.speed();
    this.player.update(dt, this.input, this.world.enemies);
    this.world.update(dt, spd, this.player.mesh.position);
    this.collide();
    this.ui();
    this.renderer.render(this.scene, this.camera);
  }
}

loadThreeJS().then(() => new Game());
