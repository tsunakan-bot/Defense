export function loadThreeJS() {
  return new Promise((resolve, reject) => {
    if (window.THREE) return resolve();
    const s = document.createElement('script');
    const scheme = 'https:' + '//';
    const host = 'cdnjs' + '.cloudflare' + '.com';
    const path = '/ajax/libs/three.js/r128/three.min.js';
    s.src = scheme + host + path;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Load failed'));
    document.head.appendChild(s);
  });
}
