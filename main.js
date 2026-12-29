import { CONFIG } from './config.js';
import { sound } from './audio.js';
import { PlayerSystem } from './player.js';
import { EntityManager } from './entities.js';
import { EffectsManager } from './effects.js';

class Game {
  constructor() {
    this.container = document.getElementById('game-container');
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x050811, 0.0024);

    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 600);
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.container.appendChild(this.renderer.domElement);

    this.setupLights();

    this.player = new PlayerSystem(this.scene, this.camera);
    this.entities = new EntityManager(this.scene);
    this.effects = new EffectsManager(this.scene, this.camera);

    this.input = { up: false, down: false, left: false, right: false };
    this.touchActive = false;
    this.lastTouchX = 0;
    this.lastTouchY = 0;

    this.isGameOver = false;
    this.score = 0;
    this.kills = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;

    this.bindEvents();
    this.lastTime = performance.now();
    requestAnimationFrame(this.loop.bind(this));
  }

  setupLights() {
    const ambient = new THREE.AmbientLight(0x6688cc, 1.2);
    this.scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.8);
    dirLight.position.set(15, 30, 20);
    this.scene.add(dirLight);
  }

  bindEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // キーボード操作
    const handleKey = (e, state) => {
      sound.init();
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') this.input.up = state;
      if (k === 's' || k === 'arrowdown') this.input.down = state;
      if (k === 'a' || k === 'arrowleft') this.input.left = state;
      if (k === 'd' || k === 'arrowright') this.input.right = state;
    };
    window.addEventListener('keydown', e => handleKey(e, true));
    window.addEventListener('keyup', e => handleKey(e, false));

    // スマホ用タッチ・ドラッグ操作
    window.addEventListener('touchstart', (e) => {
      sound.init();
      if (e.touches.length > 0) {
        this.touchActive = true;
        this.lastTouchX = e.touches[0].clientX;
        this.lastTouchY = e.touches[0].clientY;
      }
    }, { passive: false });

    window.addEventListener('touchmove', (e) => {
      if (!this.touchActive || e.touches.length === 0) return;
      e.preventDefault();
      const tx = e.touches[0].clientX;
      const ty = e.touches[0].clientY;
      const dx = (tx - this.lastTouchX) * 0.085;
      const dy = (ty - this.lastTouchY) * 0.085;

      this.player.mesh.position.x = THREE.MathUtils.clamp(
        this.player.mesh.position.x + dx,
        -CONFIG.BOUNDS_X,
        CONFIG.BOUNDS_X
      );
      this.player.mesh.position.y = THREE.MathUtils.clamp(
        this.player.mesh.position.y - dy,
        -CONFIG.BOUNDS_Y,
        CONFIG.BOUNDS_Y
      );

      this.lastTouchX = tx;
      this.lastTouchY = ty;
    }, { passive: false });

    window.addEventListener('touchend', () => {
      this.touchActive = false;
    });

    window.addEventListener('pointerdown', () => sound.init());
    document.getElementById('retry-btn').addEventListener('click', () => this.restart());
  }

  restart() {
    this.isGameOver = false;
    this.score = 0;
    this.kills = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.player.reset();
    this.entities.reset();
    document.getElementById('result-screen').classList.add('hidden');
  }

  addKillScore(basePoints, isMissileKill) {
    this.kills++;
    this.combo++;
    this.comboTimer = 2.5;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.score += basePoints * (1 + Math.floor(this.combo / 5));

    this.player.hp = Math.min(CONFIG.MAX_HP, this.player.hp + CONFIG.KILL_HP_RECOVER);
    sound.playExplosion(isMissileKill);
  }

  checkCollisions() {
    const pPos = this.player.mesh.position;

    for (let bi = this.player.bullets.length - 1; bi >= 0; bi--) {
      const b = this.player.bullets[bi];
      let hit = false;

      for (let oi = this.entities.obstacles.length - 1; oi >= 0; oi--) {
        const o = this.entities.obstacles[oi];
        if (b.mesh.position.distanceTo(o.mesh.position) < o.radius) {
          hit = true;
          if (!o.indestructible) {
            o.hp--;
            if (o.hp <= 0) {
              this.effects.spawnExplosion(o.mesh.position, 0xffaa44, false);
              this.scene.remove(o.mesh);
              this.entities.obstacles.splice(oi, 1);
            }
          }
          break;
        }
      }

      if (!hit) {
        for (const e of this.entities.enemies) {
          if (!e.alive) continue;
          if (b.mesh.position.distanceTo(e.mesh.position) < 2.6) {
            hit = true;
            e.hp -= 1;
            if (e.hp <= 0) {
              e.alive = false;
              this.effects.spawnExplosion(e.mesh.position, 0x00ffff, false);
              this.addKillScore(100, false);
            }
            break;
          }
        }
      }

      if (!hit && b.mesh.position.z < CONFIG.BOSS_Z + 80) {
        hit = true;
        this.entities.boss.hp = Math.max(0, this.entities.boss.hp - 4);
      }

      if (hit) {
        this.scene.remove(b.mesh);
        this.player.bullets.splice(bi, 1);
      }
    }

    for (let mi = this.player.missiles.length - 1; mi >= 0; mi--) {
      const m = this.player.missiles[mi];
      let exploded = false;

      for (const e of this.entities.enemies) {
        if (!e.alive) continue;
        if (m.mesh.position.distanceTo(e.mesh.position) < 4.5) {
          e.alive = false;
          exploded = true;
          this.effects.spawnExplosion(e.mesh.position, 0xffaa00, true);
          this.addKillScore(250, true);
        }
      }

      if (exploded) {
        this.scene.remove(m.mesh);
        this.scene.remove(m.trailLine);
        this.player.missiles.splice(mi, 1);
      }
    }

    for (const o of this.entities.obstacles) {
      if (pPos.distanceTo(o.mesh.position) < o.radius + 1.2) {
        if (this.player.takeDamage(CONFIG.DAMAGE_OBSTACLE)) {
          this.triggerDamageEffect();
        }
      }
    }

    for (const bp of this.entities.bossProjectiles) {
      if (pPos.distanceTo(bp.mesh.position) < bp.radius + 1.2) {
        if (this.player.takeDamage(CONFIG.DAMAGE_BOSS_ATTACK)) {
          this.triggerDamageEffect();
        }
      }
    }

    for (const e of this.entities.enemies) {
      if (e.alive && pPos.distanceTo(e.mesh.position) < 2.6) {
        e.alive = false;
        if (this.player.takeDamage(CONFIG.DAMAGE_ENEMY_COLLISION)) {
          this.triggerDamageEffect();
        }
      }
    }

    for (const r of this.entities.rings) {
      if (!r.passed && pPos.distanceTo(r.mesh.position) < 4.8) {
        r.passed = true;
        this.player.triggerBoost();
        this.score += 300;
      }
    }

    if (this.player.hp <= 0 && !this.isGameOver) {
      this.showGameOverResult();
    }
  }

  triggerDamageEffect() {
    this.effects.triggerShake(1.1);
    const flash = document.getElementById('damage-flash');
    flash.style.opacity = '1';
    setTimeout(() => { flash.style.opacity = '0'; }, 140);
  }

  updateUI() {
    const bossPct = (this.entities.boss.hp / this.entities.boss.maxHp) * 100;
    document.getElementById('boss-hp-fill').style.width = `${bossPct}%`;

    const playerPct = (this.player.hp / CONFIG.MAX_HP) * 100;
    document.getElementById('player-hp-fill').style.width = `${playerPct}%`;

    const reticle = document.getElementById('center-reticle');
    reticle.style.left = `${window.innerWidth / 2}px`;
    reticle.style.top = `${window.innerHeight / 2}px`;

    const markerLayer = document.getElementById('lockon-markers');
    markerLayer.innerHTML = '';
    const isFull = this.player.lockedTargets.length >= CONFIG.MISSILE_MAX_LOCKS;

    for (const target of this.player.lockedTargets) {
      const proj = target.mesh.position.clone().project(this.camera);
      if (proj.z > 1) continue;
      const x = (proj.x * 0.5 + 0.5) * window.innerWidth;
      const y = (-proj.y * 0.5 + 0.5) * window.innerHeight;

      const el = document.createElement('div');
      el.className = `lock-marker ${isFull ? 'full-lock' : ''}`;
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      markerLayer.appendChild(el);
    }
  }

  showGameOverResult() {
    this.isGameOver = true;
    const rank =
      this.score >= 15000 ? 'S' :
      this.score >= 8000 ? 'A' :
      this.score >= 3500 ? 'B' : 'C';

    document.getElementById('res-rank').textContent = rank;
    document.getElementById('res-score').textContent = this.score.toLocaleString();
    document.getElementById('res-kills').textContent = this.kills;
    document.getElementById('res-combo').textContent = this.maxCombo;
    document.getElementById('result-screen').classList.remove('hidden');
  }

  loop(now) {
    requestAnimationFrame(this.loop.bind(this));

    const rawDt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.isGameOver) return;

    if (this.effects.hitStopTimer > 0) {
      this.effects.hitStopTimer -= rawDt;
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.comboTimer > 0) {
      this.comboTimer -= rawDt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    const speed = this.player.getCurrentSpeed();
    this.player.update(rawDt, this.input, this.entities.enemies);
    this.entities.update(rawDt, speed, this.player.mesh.position);
    this.effects.update(rawDt, speed);
    this.checkCollisions();
    this.updateUI();
    this.renderer.render(this.scene, this.camera);
  }
}
new Game();
