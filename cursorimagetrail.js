// CursorAnime.js
// Gradient + opacity fade + glow + speed scaling + click sparks

const svg = document.getElementById('canvas');
const trailGroup = document.getElementById('trail');
const particlesGroup = document.getElementById('particles');

let w = window.innerWidth;
let h = window.innerHeight;

window.addEventListener('resize', () => {
  w = window.innerWidth;
  h = window.innerHeight;
});

// CONFIG
const N = 48;             // number of trail elements
const BASE_HUE = 190;     // starting hue (change to taste)
const HUE_STEP = 4;       // hue change per element
const MAX_SCALE = 1.15;   // head max scale when moving fast
const MIN_SCALE = 0.55;   // tail minimum scale
const FOLLOW_STIFFNESS = 0.22; // how tight elements follow previous
const ROT_JITTER = 0.6;   // small rotation jitter multiplier
const particleTTL = 700;  // ms for click sparks

// state arrays
const elems = []; // { use, x, y, vx, vy }
let prevPointer = { x: w / 2, y: h / 2 };
const pointer = { x: w / 2, y: h / 2 };

// touch & mouse support
function setPointerFromEvent(e) {
  if (e.touches && e.touches[0]) {
    pointer.x = e.touches[0].clientX;
    pointer.y = e.touches[0].clientY;
  } else {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
  }
}

window.addEventListener('mousemove', setPointerFromEvent, { passive: true });
window.addEventListener('touchmove', setPointerFromEvent, { passive: true });

// build trail elements using <use> to reference the feather path
for (let i = 0; i < N; i++) {
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttributeNS(null, 'href', '#feather');
  use.setAttribute('transform', `translate(${w/2}, ${h/2}) scale(0.8)`);
  use.setAttribute('fill', `hsl(${(BASE_HUE + i * HUE_STEP) % 360} 100% 60%)`);
  use.setAttribute('opacity', String(1 - i / (N + 6)));
  use.setAttribute('filter', 'url(#glow)');
  trailGroup.appendChild(use);

  elems.push({
    use,
    x: w / 2,
    y: h / 2,
    vx: 0,
    vy: 0
  });
}

// helper: distance
function dist(a, b) {
  const dx = a.x - b.x, dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

// click sparks
function spawnClickSparks(x, y) {
  const count = 12;
  for (let i = 0; i < count; i++) {
    const t = Math.random() * Math.PI * 2;
    const speed = 1 + Math.random() * 6;
    let vx = Math.cos(t) * speed;
    let vy = Math.sin(t) * speed;

    const node = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    node.setAttributeNS(null, 'href', '#spark');
    node.setAttribute('class', 'particle');
    node.setAttribute('fill', `hsl(${(BASE_HUE + Math.random() * 60) % 360} 100% 70%)`);
    node.setAttribute('opacity', '1');
    node.setAttribute('transform', `translate(${x}, ${y}) scale(1)`);
    particlesGroup.appendChild(node);

    const start = performance.now();
    const life = particleTTL * (0.7 + Math.random() * 0.8);

    // animate particle using requestAnimationFrame
    (function animateParticle(el, px, py, vx0, vy0, t0, ttl) {
      function frame(ts) {
        const age = ts - t0;
        const p = age / ttl;
        if (p >= 1) {
          el.remove();
          return;
        }

        const friction = 0.98;
        vx0 *= friction;
        vy0 *= friction;
        px += vx0;
        py += vy0 + 0.15 * p; // slight gravity
        const scale = 0.4 + (1 - p) * 0.8;

        el.setAttribute('transform', `translate(${px}, ${py}) scale(${scale})`);
        el.setAttribute('opacity', String(1 - p));

        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    })(node, x, y, vx, vy, start, life);
  }
}

window.addEventListener('click', (e) => {
  setPointerFromEvent(e);
  spawnClickSparks(pointer.x, pointer.y);
}, { passive: true });

// main animation loop
let lastTime = performance.now();
function run(now = performance.now()) {
  requestAnimationFrame(run);

  const dt = Math.min(40, now - lastTime);
  lastTime = now;

  // compute pointer speed (pixels per ms)
  const dx = pointer.x - prevPointer.x;
  const dy = pointer.y - prevPointer.y;
  const speed = Math.sqrt(dx * dx + dy * dy) / (dt || 1);

  // map speed to head scale
  const headScale = Math.min(MAX_SCALE, MIN_SCALE + Math.tanh(speed * 0.07) * (MAX_SCALE - MIN_SCALE));

  // head element locked to pointer
  const head = elems[0];
  head.x += (pointer.x - head.x) * 0.45;
  head.y += (pointer.y - head.y) * 0.45;

  const headAngle = Math.atan2(pointer.y - head.y, pointer.x - head.x) * 180 / Math.PI;
  head.use.setAttribute('transform', `translate(${head.x}, ${head.y}) rotate(${headAngle}) scale(${headScale})`);

  // rest follow previous elements with trailing physics
  for (let i = 1; i < N; i++) {
    const e = elems[i];
    const prev = elems[i - 1];

    const vx = prev.x - e.x;
    const vy = prev.y - e.y;

    e.x += vx * FOLLOW_STIFFNESS;
    e.y += vy * FOLLOW_STIFFNESS;

    const angleRad = Math.atan2(e.y - prev.y, e.x - prev.x);
    const angleDeg = angleRad * 180 / Math.PI;

    const t = i / N;
    const scale = MIN_SCALE + (1 - t) * (headScale - MIN_SCALE) * (0.9 + 0.2 * Math.sin(now * 0.002 + i));
    const jitter = Math.sin(now * 0.004 + i) * ROT_JITTER * (1 - t);

    const hue = (BASE_HUE + i * HUE_STEP) % 360;
    e.use.setAttribute('fill', `hsl(${hue} 100% ${60 - i * 0.25}%)`);
    e.use.setAttribute('opacity', String(Math.max(0.06, 1 - i / (N * 0.9))));
    e.use.setAttribute('transform', `translate(${e.x}, ${e.y}) rotate(${angleDeg + jitter}) scale(${scale})`);
  }

  prevPointer.x = pointer.x;
  prevPointer.y = pointer.y;
}

requestAnimationFrame(run);
