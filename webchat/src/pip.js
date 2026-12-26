import * as THREE from 'three';

export function mountPip({ canvas, container, fallback, trackSelector = '[data-pip-track]', renderInitial = true } = {}) {
  if (!canvas || !container) return null;
  function start() {
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.3;
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    cam.position.set(0, 0.05, 8.9);
    cam.lookAt(0, 0, 0);
    cam.zoom = 1.25;
    cam.updateProjectionMatrix();
    scene.add(new THREE.HemisphereLight(0xffebd0, 0x463d32, 3.0));
    const key = new THREE.DirectionalLight(0xffe3c5, 3.3);
    key.position.set(-3, 5, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xff812b, 3);
    rim.position.set(4, 2, -4);
    scene.add(rim);
    const fill = new THREE.DirectionalLight(0xbad4f2, 1.2);
    fill.position.set(4, -2, 5);
    scene.add(fill);
    const orange = new THREE.MeshStandardMaterial({ color: 0xfc8019, roughness: 0.29, metalness: 0.12 });
    const edge = new THREE.MeshStandardMaterial({ color: 0xc85309, roughness: 0.35, metalness: 0.15 });
    const white = new THREE.MeshStandardMaterial({ color: 0xfff5de, roughness: 0.26 });
    const ink = new THREE.MeshStandardMaterial({ color: 0x25221c, roughness: 0.43 });
    const light = new THREE.MeshStandardMaterial({ color: 0xffe9b0, emissive: 0xffb957, emissiveIntensity: 0.4, roughness: 0.25 });
    const group = new THREE.Group();
    scene.add(group);
    const body = new THREE.Shape();
    body.moveTo(-0.78, 0.98);
    body.quadraticCurveTo(-0.78, 1.22, -0.54, 1.22);
    body.lineTo(0.54, 1.22);
    body.quadraticCurveTo(0.78, 1.22, 0.78, 0.98);
    body.lineTo(0.78, -1.18);
    body.lineTo(0, -0.81);
    body.lineTo(-0.78, -1.18);
    body.closePath();
    const geometry = new THREE.ExtrudeGeometry(body, { depth: 0.25, bevelEnabled: true, bevelSize: 0.095, bevelThickness: 0.1, bevelSegments: 4, steps: 1 });
    geometry.translate(0, 0, -0.125);
    const mesh = new THREE.Mesh(geometry, [orange, edge]);
    group.add(mesh);
    const sphere = (material, x, y, z, sx, sy, sz, parent = group) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), material);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      parent.add(m);
      return m;
    };
    function tube(points, material, radius = 0.035, parent = group) {
      const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
      const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, radius, 8, false), material);
      parent.add(m);
      return m;
    }
    const eyes = [], pupils = [], brows = [], roundFrames = [], squareFrames = [], sunLenses = [];
    for (const x of [-0.32, 0.32]) {
      const e = new THREE.Group();
      e.position.set(x, 0.45, 0.22);
      group.add(e);
      eyes.push(e);
      sphere(white, 0, 0, 0.065, 0.265, 0.265, 0.115, e);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.028, 12, 40), ink);
      ring.position.z = 0.125;
      e.add(ring);
      roundFrames.push(ring);
      const square = new THREE.Group();
      square.position.z = 0.13;
      e.add(square);
      squareFrames.push(square);
      tube([[-0.23, -0.23, 0], [-0.23, 0.23, 0], [0.23, 0.23, 0], [0.23, -0.23, 0], [-0.23, -0.23, 0]], ink, 0.025, square);
      const shades = sphere(new THREE.MeshStandardMaterial({ color: 0x33363b, roughness: 0.13, metalness: 0.45 }), 0, 0, 0.2, 0.25, 0.21, 0.025, e);
      sunLenses.push(shades);
      square.visible = false;
      shades.visible = false;
      const pupil = new THREE.Group();
      pupil.position.set(0.025, -0.01, 0.165);
      e.add(pupil);
      pupils.push(pupil);
      sphere(ink, 0, 0, 0, 0.083, 0.11, 0.04, pupil);
      sphere(light, -0.021, 0.05, 0.031, 0.025, 0.025, 0.014, pupil);
      const brow = new THREE.Group();
      brow.position.set(x, 0.83, 0.29);
      group.add(brow);
      brows.push(brow);
      tube([[-0.13, -0.015, 0], [0, 0.035, 0], [0.13, -0.015, 0]], ink, 0.025, brow);
    }
    const bridge = tube([[-0.05, 0.45, 0.35], [0, 0.47, 0.36], [0.05, 0.45, 0.35]], ink, 0.025);
    const smile = tube([[-0.18, -0.095, 0.27], [-0.095, -0.18, 0.3], [0.01, -0.2, 0.31], [0.12, -0.16, 0.3], [0.2, -0.08, 0.27]], ink, 0.032);
    const worried = tube([[-0.16, -0.19, 0.27], [-0.08, -0.12, 0.3], [0, -0.1, 0.31], [0.08, -0.12, 0.3], [0.16, -0.19, 0.27]], ink, 0.028);
    const surprised = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.025, 10, 30), ink);
    surprised.position.set(0, -0.14, 0.3);
    surprised.scale.y = 1.2;
    group.add(surprised);
    const arms = [];
    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(side * 0.73, 0.05, 0);
      group.add(arm);
      arms.push(arm);
      tube([[0, 0, 0], [side * 0.26, -0.17, 0.04], [side * 0.32, -0.39, 0.09]], edge, 0.075, arm);
      sphere(orange, side * 0.33, -0.39, 0.09, 0.13, 0.16, 0.14, arm);
    }
    const book = new THREE.Group();
    book.position.set(0.46, -0.52, 0.52);
    book.rotation.set(-0.25, -0.12, 0.14);
    group.add(book);
    const pageMaterial = new THREE.MeshStandardMaterial({ color: 0xfff2c8, roughness: 0.75 });
    const coverMaterial = new THREE.MeshStandardMaterial({ color: 0x244b3e, roughness: 0.5 });
    book.add(new THREE.Mesh(new THREE.BoxGeometry(0.53, 0.44, 0.08), coverMaterial));
    const pageMesh = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.39, 0.065), pageMaterial);
    pageMesh.position.z = 0.046;
    book.add(pageMesh);
    for (let i = 0; i < 3; i++) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.015, 0.01), ink);
      line.position.set(0, 0.1 - i * 0.08, 0.085);
      book.add(line);
    }
    book.visible = false;
    worried.visible = false;
    surprised.visible = false;
    const legs = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.38, -0.88, 0.015);
      group.add(leg);
      legs.push(leg);
      tube([[0, 0, 0], [side * 0.06, -0.24, 0.01], [side * 0.03, -0.53, 0.03]], ink, 0.057, leg);
      sphere(ink, side * 0.03, -0.53, 0.03, 0.085, 0.085, 0.085, leg);
      sphere(orange, side * 0.065, -0.58, 0.105, 0.155, 0.095, 0.225, leg);
      sphere(ink, side * 0.065, -0.64, 0.105, 0.15, 0.035, 0.22, leg);
    }
    const hats = {};
    const capMat = new THREE.MeshStandardMaterial({ color: 0x254e75, roughness: 0.42 });
    const cap = new THREE.Group();
    cap.position.set(0, 1.29, 0.03);
    group.add(cap);
    hats.cap = cap;
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.61, 28, 18, 0, Math.PI * 2, 0, Math.PI / 2), capMat);
    crown.scale.set(1, 0.64, 0.83);
    cap.add(crown);
    const brim = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16), capMat);
    brim.scale.set(0.53, 0.058, 0.39);
    brim.position.set(0, 0.02, 0.38);
    cap.add(brim);
    sphere(orange, 0, 0.12, 0.49, 0.085, 0.085, 0.018, cap);
    const grad = new THREE.Group();
    grad.position.set(0, 1.27, 0.03);
    group.add(grad);
    hats.grad = grad;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.46, 0.24, 24), ink);
    base.position.y = 0.1;
    grad.add(base);
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.27, 0.085, 1.05), ink);
    board.position.y = 0.26;
    board.rotation.y = 0.48;
    grad.add(board);
    tube([[0.5, 0.28, 0.27], [0.64, 0.22, 0.4], [0.67, -0.12, 0.42]], light, 0.023, grad);
    sphere(light, 0.67, -0.16, 0.42, 0.05, 0.1, 0.05, grad);
    const beanie = new THREE.Group();
    beanie.position.set(0, 1.24, 0.03);
    group.add(beanie);
    hats.beanie = beanie;
    const knit = new THREE.MeshStandardMaterial({ color: 0x7b3656, roughness: 0.85 });
    const knitCrown = new THREE.Mesh(new THREE.SphereGeometry(0.59, 28, 18, 0, Math.PI * 2, 0, Math.PI / 2), knit);
    knitCrown.scale.set(1, 0.86, 0.8);
    beanie.add(knitCrown);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.53, 0.09, 12, 40), knit);
    band.rotation.x = Math.PI / 2;
    band.scale.y = 0.8;
    beanie.add(band);
    sphere(light, 0, 0.54, 0, 0.115, 0.115, 0.115, beanie);
    Object.values(hats).forEach(h => (h.visible = false));

    tube([[-0.53, 1.08, 0.22], [0, 1.09, 0.24], [0.52, 1.08, 0.22]], light, 0.017);
    const floor = new THREE.Group();
    floor.position.y = -1.8;
    scene.add(floor);
    const mat = new THREE.MeshBasicMaterial({ color: 0xff7a1f, transparent: true, opacity: 0.26 });
    for (const radius of [1.05, 1.28]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.01, 8, 96), mat);
      ring.rotation.x = Math.PI / 2;
      floor.add(ring);
    }
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.85, 64), new THREE.MeshBasicMaterial({ color: 0x6e3112, transparent: true, opacity: 0.09 }));
    glow.rotation.x = -Math.PI / 2;
    floor.add(glow);

    let pointer = 0, pointerY = 0;
    const trackTarget = (trackSelector && container.closest(trackSelector)) || container;
    const onTrackMove = e => {
      const b = trackTarget.getBoundingClientRect();
      if (!b.width || !b.height) return;
      const nx = (e.clientX - b.left) / b.width - 0.5;
      const ny = (e.clientY - b.top) / b.height - 0.5;
      pointer = Math.max(-0.65, Math.min(0.65, nx));
      pointerY = Math.max(-0.55, Math.min(0.55, ny));
    };
    const onTrackLeave = () => { pointer = 0; pointerY = 0; };
    trackTarget.addEventListener('pointermove', onTrackMove, { passive: true });
    trackTarget.addEventListener('pointerleave', onTrackLeave);

    function resize() {
      const w = container.clientWidth, h = container.clientHeight;
      if (w && h) {
        renderer.setSize(w, h, false);
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
        renderer.render(scene, cam);
      }
    }
    new ResizeObserver(resize).observe(container);
    resize();

    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const canAnimate = () => !reduced.matches && document.body.dataset.pipMotion !== 'off';
    function render(t) {
      const mode = document.body.dataset.pip || 'idle';
      const motion = canAnimate();
      const seconds = t / 1000;
      const thinking = mode === 'thinking', reading = mode === 'reading', happy = mode === 'happy', concerned = mode === 'concerned', listening = mode === 'listening';
      const lerp = (object, key, target) => (object[key] += (target - object[key]) * (motion ? 0.12 : 1));
      const overrideX = container.dataset.pipLookX, overrideY = container.dataset.pipLookY;
      const gazeX = overrideX !== undefined ? Number(overrideX) : pointer;
      const gazeY = overrideY !== undefined ? Number(overrideY) : pointerY;
      const bounce = happy ? Math.abs(Math.sin(seconds * 5)) * 0.22 : Math.sin(seconds) * (thinking ? 0.13 : 0.08);
      lerp(group.position, 'y', motion ? bounce : 0);
      lerp(group.rotation, 'y', motion ? -0.12 + Math.sin(seconds * 1.1) * 0.09 + gazeX * 0.52 : -0.14);
      lerp(group.rotation, 'x', reading ? 0.12 : listening ? -0.08 : motion ? gazeY * 0.16 : 0);
      lerp(group.rotation, 'z', concerned ? -0.14 : thinking ? 0.1 : motion ? Math.sin(seconds * 1.6) * 0.04 : 0);
      const wave = motion && mode === 'idle' && seconds % 10 < 2;
      lerp(arms[0].rotation, 'z', happy ? -1.9 : reading ? -0.52 : concerned ? -0.15 : wave ? -1.72 + Math.sin(seconds * 9) * 0.35 : 0);
      lerp(arms[1].rotation, 'z', happy ? 1.9 : thinking ? 1.18 + Math.sin(seconds * 2) * 0.1 : reading ? 0.72 : listening ? 0.45 : 0);
      lerp(arms[1].rotation, 'x', thinking ? -0.3 : reading ? -0.2 : 0);
      book.visible = reading;
      smile.visible = !concerned && !thinking;
      worried.visible = concerned;
      surprised.visible = thinking;
      const blink = motion && t % 4800 > 4650 ? Math.max(0.08, Math.abs(((t % 4800) - 4725) / 75)) : 1;
      eyes.forEach(e => lerp(e.scale, 'y', blink * (happy ? 0.83 : concerned ? 0.9 : 1)));
      pupils.forEach(p => {
        lerp(p.position, 'x', thinking ? 0.075 : reading ? 0.035 : gazeX * 0.085);
        lerp(p.position, 'y', reading ? -0.09 : thinking ? 0.055 : -gazeY * 0.07);
      });
      brows.forEach((b, i) => {
        lerp(b.position, 'y', listening ? 0.89 : concerned ? 0.85 : 0.83);
        lerp(b.rotation, 'z', concerned ? (i === 0 ? -0.27 : 0.27) : thinking ? (i === 0 ? 0.13 : -0.1) : 0);
      });
      floor.rotation.y = motion ? t / 6000 : 0;
      legs.forEach((leg, i) => lerp(leg.rotation, 'z', happy ? (i ? -0.24 : 0.24) : motion ? Math.sin(seconds * 2 + i * Math.PI) * 0.075 : 0));
      legs.forEach((leg, i) => lerp(leg.rotation, 'x', happy && motion ? Math.sin(seconds * 6 + i * Math.PI) * 0.16 : 0));
      const hat = container.dataset.hat || 'none', glasses = container.dataset.glasses || 'round';
      Object.entries(hats).forEach(([k, v]) => (v.visible = k === hat));
      roundFrames.forEach(r => (r.visible = glasses === 'round'));
      squareFrames.forEach(r => (r.visible = glasses === 'square'));
      sunLenses.forEach(r => (r.visible = glasses === 'sun'));
      bridge.visible = glasses !== 'none';
      canvas.dataset.emotion = mode;
      canvas.dataset.hat = hat;
      canvas.dataset.glasses = glasses;
      renderer.render(scene, cam);
      canvas.dataset.rendered = 'true';
      if (fallback) fallback.hidden = true;
    }

    let visible = false;
    function playback() {
      const show = visible && !document.hidden;
      renderer.setAnimationLoop(show && canAnimate() ? render : null);
      if (show && !canAnimate()) render(performance.now());
    }
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; playback(); }).observe(container);
    new MutationObserver(playback).observe(container, { attributes: true, attributeFilter: ['data-hat', 'data-glasses'] });
    new MutationObserver(playback).observe(document.body, { attributes: true, attributeFilter: ['data-pip', 'data-pip-motion'] });
    reduced.addEventListener('change', playback);
    document.addEventListener('visibilitychange', playback);
    if (renderInitial) render(0);
    return { render };
  }
  try {
    return start();
  } catch (e) {
    canvas.hidden = true;
    if (fallback) fallback.hidden = false;
    console.warn('3D preview unavailable; using static Pip.');
    return null;
  }
}

const defaultCanvas = document.getElementById('pip-canvas');
const defaultContainer = document.getElementById('pip-scene');
const defaultFallback = document.getElementById('pip-fallback');
if (defaultCanvas && defaultContainer) {
  mountPip({ canvas: defaultCanvas, container: defaultContainer, fallback: defaultFallback });
}
