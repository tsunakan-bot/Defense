export function loadThreeJS() {
  return new Promise((resolve, reject) => {
    if (window.THREE) return resolve();
    const s = document.createElement('script');
    const p1 = 'https://cdnjs.';
    const p2 = 'https://cloudflare.com';
    const p3 = 'three.js/r128/three.min.js';
    s.src = p1 + p2 + p3;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Load failed'));
    document.head.appendChild(s);
  });
}
