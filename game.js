// --- ゲームの状態 ---
let points = 0;
let power = 1;
let powerCost = 10;
let autoDrones = 0;
let autoCost = 25;
let stage = 1;

// --- Three.js 基本セットアップ ---
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(8, 8, 10);
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

// ライトの設定
const light = new THREE.DirectionalLight(0xffffff, 1);
light.position.set(10, 20, 15);
scene.add(light);
scene.add(new THREE.AmbientLight(0x404040));

// --- 削る対象（ボクセルの塊）の生成 ---
const coreGroup = new THREE.Group();
scene.add(coreGroup);
let voxels = [];

function spawnCube(size) {
  while (coreGroup.children.length > 0) {
    coreGroup.remove(coreGroup.children[0]);
  }
  voxels = [];

  const geometry = new THREE.BoxGeometry(0.9, 0.9, 0.9);
  const offset = (size - 1) / 2;

  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      for (let z = 0; z < size; z++) {
        const dist = Math.hypot(x - offset, y - offset, z - offset);
        const color = new THREE.Color().setHSL(0.6 - dist * 0.1, 0.8, 0.5);
        const material = new THREE.MeshLambertMaterial({ color });
        const cube = new THREE.Mesh(geometry, material);
        cube.position.set(x - offset, y - offset, z - offset);
        coreGroup.add(cube);
        voxels.push(cube);
      }
    }
  }
  updateUI();
}

// --- ブロックを削る処理 ---
function mineBlocks(amount) {
  for (let i = 0; i < amount; i++) {
    if (voxels.length === 0) break;
    voxels.sort((a, b) => a.position.length() - b.position.length());
    const target = voxels.pop();
    coreGroup.remove(target);
    points += stage;
  }

  if (voxels.length === 0) {
    stage++;
    points += stage * 20;
    spawnCube(Math.min(4 + stage, 10));
  }
  updateUI();
}

// --- クリックイベント ---
window.addEventListener('pointerdown', (e) => {
  if (e.target.tagName === 'BUTTON') return;
  mineBlocks(power);
});

// --- アップグレード処理 ---
document.getElementById('upgradePower').onclick = () => {
  if (points >= powerCost) {
    points -= powerCost;
    power++;
    powerCost = Math.floor(powerCost * 1.6);
    updateUI();
  }
};

document.getElementById('upgradeAuto').onclick = () => {
  if (points >= autoCost) {
    points -= autoCost;
    autoDrones++;
    autoCost = Math.floor(autoCost * 1.8);
    updateUI();
  }
};

// 自動採掘ループ
setInterval(() => {
  if (autoDrones > 0) mineBlocks(autoDrones);
}, 1000);

// --- UI更新 ---
function updateUI() {
  document.getElementById('stage').innerText = stage;
  document.getElementById('remain').innerText = voxels.length;
  document.getElementById('points').innerText = points;
  document.getElementById('costPower').innerText = powerCost;
  document.getElementById('costAuto').innerText = autoCost;
  document.getElementById('upgradePower').disabled = points < powerCost;
  document.getElementById('upgradeAuto').disabled = points < autoCost;
}

// --- アニメーションループ ---
function animate() {
  requestAnimationFrame(animate);
  coreGroup.rotation.y += 0.005;
  coreGroup.rotation.x += 0.002;
  renderer.render(scene, camera);
}

spawnCube(5);
animate();
