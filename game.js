const $ = id => document.getElementById(id);
const store = (k, d) => JSON.parse(localStorage.getItem(k) ?? JSON.stringify(d));
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));

// ---------- Scaling ----------
let scale = 1;
function fit() {
  scale = Math.min(innerWidth / 1920, innerHeight / 1080);
  $('stage').style.transform = `translate(-50%,-50%) scale(${scale})`;
}
addEventListener('resize', fit); fit();

// ---------- Audio ----------
const sounds = {};
for (const kind of ['music', 'sfx'])
  for (const [name, file] of Object.entries(AUDIO_CONFIG[kind])) {
    const a = sounds[name] = new Audio('audio/' + file);
    a.loop = name === 'engine' || (kind === 'music' && !['easy', 'medium', 'hard'].includes(name));
    a.kind = kind;
    a.name = name;
  }
const vol = store('volume', { level: 0.7, muted: false });
if (vol.level === undefined) vol.level = vol.music ?? 0.7;
let music = null, bed = null;
function applyVolume() {
  for (const a of Object.values(sounds)) a.volume = vol.level * (a.name === 'medley' ? 0.5 : 1);
  save('volume', vol);
}
function play(name) { const a = sounds[name]; if (!a) return; a.currentTime = 0; a.play().catch(() => {}); }
function stop(name) { if (sounds[name]) sounds[name].pause(); }
function playMusic(name) { if (music === name) return; if (music) stop(music); music = name; play(name); }
function playBed(name) { if (bed === name) return; if (bed) stop(bed); bed = name; play(name); }
function stopBed() { if (bed) { stop(bed); bed = null; } }
function stopAll() { for (const a of Object.values(sounds)) a.pause(); music = bed = null; }

// Crystal chimes (synthesized; missing sfx files stay silent)
let actx = null;
function chime(freq, dur = 0.15, type = 'sine') {
  actx = actx || new (window.AudioContext || window.webkitAudioContext)();
  if (actx.state === 'suspended') actx.resume();
  const t0 = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.22 * vol.level, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(actx.destination);
  o.start(t0); o.stop(t0 + dur + 0.05);
}

// ---------- Scene ----------
const LEVELS = {
  easy: { time: 30, speed: 30, react: 1.3, double: 0, crystals: { blue: 58, green: 3 } },
  medium: { time: 120, speed: 45, react: 1.05, double: 0.3, crystals: { blue: 310, green: 18 } },
  hard: { time: 180, speed: 60, react: 0.85, double: 0.6, crystals: { blue: 580, green: 33 } }
};
const LANES = [-4, 0, 4];
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
renderer.setSize(1920, 1080, false);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x02030a, 90, 280);
const camera = new THREE.PerspectiveCamera(65, 16 / 9, 0.1, 1200);
scene.add(new THREE.HemisphereLight(0xcdd8ee, 0x26262c, 0.9));
const sun = new THREE.DirectionalLight(0xffffff, 0.6); sun.position.set(-5, 10, 4); scene.add(sun);

const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.random() * list.length | 0];

// Nebula skybox: procedural equirectangular starfield, doubles as the environment map
function nebulaTexture() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024;
  const x = c.getContext('2d');
  x.fillStyle = '#02030a'; x.fillRect(0, 0, 2048, 1024);
  for (let i = 0; i < 42; i++) {
    const cx = rand(0, 2048), cy = rand(0, 1024), r = rand(90, 400), hue = pick([205, 250, 265, 285, 320]);
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `hsla(${hue},85%,${rand(22, 48)}%,${rand(0.05, 0.17)})`);
    g.addColorStop(0.55, `hsla(${hue},85%,30%,${rand(0.02, 0.07)})`);
    g.addColorStop(1, 'hsla(0,0%,0%,0)');
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
  }
  for (let i = 0; i < 1400; i++) {
    const b = rand(0.25, 1);
    x.fillStyle = `rgba(255,255,255,${b})`;
    const s = b > 0.85 ? rand(1.5, 3) : rand(0.5, 1.4);
    x.fillRect(rand(0, 2048), rand(0, 1024), s, s);
  }
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}
const nebTex = nebulaTexture();
scene.background = nebTex;
scene.environment = new THREE.PMREMGenerator(renderer).fromEquirectangular(nebTex).texture;

const lambert = c => new THREE.MeshLambertMaterial({ color: c });
const glow = c => new THREE.MeshBasicMaterial({ color: c });
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
function mesh(geo, mat, sx, sy, sz, x = 0, y = 0, z = 0, parent = scene) {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz); m.position.set(x, y, z); parent.add(m); return m;
}

// Star field
const starPos = [];
for (let i = 0; i < 1800; i++) starPos.push(rand(-600, 600), rand(5, 450), -600);
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false })));

// Random trench detail, built in recycled chunks
const CHUNK = 40, chunks = [], dummy = new THREE.Object3D(), tint = new THREE.Color();
function detail(group, geo, mat, count, shade) {
  const inst = new THREE.InstancedMesh(geo, mat, count);
  for (let i = 0; i < count; i++) {
    const z = rand(-CHUNK / 2, CHUNK / 2), floor = i % 3 === 0, side = i % 2 ? 1 : -1;
    dummy.rotation.set(0, 0, 0);
    if (floor) {
      dummy.position.set(rand(-8.5, 8.5), 0, z);
      dummy.scale.set(rand(0.5, 2.5), rand(0.1, 0.7), rand(0.5, 4));
    } else {
      dummy.position.set(side * 9.5, rand(0, 17), z);
      dummy.scale.set(rand(0.3, 1.8), rand(0.4, 3), rand(0.5, 4));
      if (geo === cylGeo) dummy.rotation.z = Math.PI / 2;
    }
    dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix);
    inst.setColorAt(i, tint.setScalar(rand(0.6, 1.1) * shade));
  }
  inst.frustumCulled = false; group.add(inst);
}
// Hull greebling: armour plates carrying small machinery, pipe runs and vents.
// Decoration only: floor pieces stay low and wall pieces stay outside the lanes.
function greeble(group) {
  const boxes = [], pipes = [];
  // u runs along the surface, v is height above it; surf 0 = floor, -1 / 1 = walls
  const put = (list, surf, u, v, z, w, h, d, shade, alongZ) => list.push({ surf, u, v, z, w, h, d, shade, alongZ });
  for (const surf of [0, -1, 1]) {
    const span = () => surf ? rand(0.3, 16) : rand(-9, 9);
    for (let i = 0; i < 38; i++) {
      const u = span(), z = rand(-19, 19), w = rand(1, 3.2), d = rand(1.5, 5), h = rand(0.05, surf ? 0.45 : 0.12);
      put(boxes, surf, u, h / 2, z, w, h, d, rand(0.55, 0.95));
      for (let j = 0; j < 7; j++) {
        const s = rand(0.12, 0.55), top = rand(0.06, surf ? 0.5 : 0.18);
        put(boxes, surf, u + rand(-w, w) / 2.4, h + top / 2, z + rand(-d, d) / 2.4, s, top, s * rand(0.5, 2.5), rand(0.4, 1.25));
      }
      if (i % 4 === 0) for (let j = 0; j < 6; j++) // vent slats
        put(boxes, surf, u, h + 0.08, z - d / 3 + j * d / 8, w * 0.7, 0.12, d / 20, 0.25);
    }
    for (let i = 0; i < 9; i++) { // pipe runs with collars
      const u = span(), z = rand(-10, 10), len = rand(8, 20), r = rand(0.1, surf ? 0.34 : 0.16);
      put(pipes, surf, u, r, z, r, len, r, rand(0.7, 1.1), true);
      for (let k = -len / 2; k <= len / 2; k += 2.5) put(pipes, surf, u, r, z + k, r * 1.35, 0.22, r * 1.35, 0.45, true);
    }
  }
  for (const [list, geo] of [[boxes, boxGeo], [pipes, cylGeo]]) {
    const inst = new THREE.InstancedMesh(geo, lambert(0x8b9099), list.length);
    list.forEach((g, i) => {
      dummy.rotation.set(g.alongZ ? Math.PI / 2 : 0, 0, 0);
      if (!g.surf) { dummy.position.set(g.u, g.v, g.z); dummy.scale.set(g.w, g.alongZ ? g.h : g.h, g.d); }
      else {
        dummy.position.set(g.surf * (9.65 - g.v), g.u, g.z);
        if (g.alongZ) dummy.scale.set(g.w, g.h, g.d); else dummy.scale.set(g.h, g.w, g.d);
      }
      if (g.alongZ) dummy.scale.set(g.w * 2, g.h, g.d * 2);
      dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, tint.setScalar(g.shade));
    });
    inst.frustumCulled = false; group.add(inst);
  }
}
// Wall displacement: random height maps push a fine grid into stepped armour and grooves.
const wallGeo = new THREE.PlaneGeometry(CHUNK, 18, 120, 54);
function wallMaterial() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const x = c.getContext('2d');
  const block = (l, t, w, h, v) => { x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(l | 0, t | 0, w | 0, h | 0); };
  block(0, 0, 1024, 512, 110);
  for (let i = 0; i < 170; i++) { // raised and sunken panels, each with a groove round it
    const w = rand(30, 170), h = rand(20, 100), l = rand(-20, 1000), t = rand(-20, 490);
    block(l - 5, t - 5, w + 10, h + 10, 20);
    block(l, t, w, h, rand(60, 255) | 0);
    if (i % 3 === 0) block(l + w * 0.2, t + h * 0.25, w * 0.6, h * 0.5, rand(40, 255) | 0);
  }
  for (let i = 0; i < 5; i++) block(0, rand(20, 490), 1024, rand(8, 16), 0); // long trenches
  const map = new THREE.CanvasTexture(c);
  // Subsurface-scattering look: physical material with a warm sheen fuzzing the panel edges
  return new THREE.MeshPhysicalMaterial({
    color: 0xa4aab5, map, displacementMap: map, displacementScale: 0.6,
    bumpMap: map, bumpScale: 0.05, flatShading: true, roughness: 0.85,
    sheen: 0.8, sheenRoughness: 0.55, sheenColor: new THREE.Color(0xff9a5e)
  });
}
const wallMats = [wallMaterial(), wallMaterial(), wallMaterial()];
function displacedWalls(group) {
  for (const s of [-1, 1]) mesh(wallGeo, pick(wallMats), 1, 1, 1, s * 9.98, 9, 0, group).rotation.y = -s * Math.PI / 2;
}
function buildTrench() {
  chunks.splice(0).forEach(c => { scene.remove(c); c.children.forEach(m => m.dispose && m.dispose()); });
  for (let i = 0; i < 8; i++) {
    const g = new THREE.Group();
    mesh(boxGeo, lambert(0x40444c), 20, 1, CHUNK, 0, -0.5, 0, g);
    for (const s of [-1, 1]) mesh(boxGeo, lambert(0x555a63), 1, 18, CHUNK, s * 10.5, 9, 0, g);
    detail(g, boxGeo, lambert(0x8b9099), 150, 1);
    detail(g, cylGeo, lambert(0x8b9099), 30, 0.9);
    for (let j = 0; j < 4; j++)
      mesh(boxGeo, glow(pick([0xff5a3c, 0xffd9a0, 0x6ab8ff])), 0.2, 0.3, 1, pick([-8.6, 8.6]), rand(2, 13), rand(-20, 20), g);
    greeble(g);
    displacedWalls(g);
    g.position.z = -i * CHUNK; scene.add(g); chunks.push(g);
  }
}

// Distant laser streaks
const lasers = [];
for (let i = 0; i < 10; i++)
  lasers.push(mesh(boxGeo, glow(i % 2 ? 0x4dff66 : 0xff4040), 0.25, 0.25, 7, rand(-8, 8), rand(12, 26), rand(-280, 0)));

// Engine bloom: soft additive glow sprites at each exhaust
function radialTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
const bloomTex = radialTexture();
const engineGlows = [];

// Anisotropic brushed-metal reflections, applied only to the ship's few materials
function anisotropic(shader) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <output_fragment>', `
  {
    vec3 V = normalize(vViewPosition);
    vec3 Z = normalize((viewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
    vec3 T = normalize(Z - normal * dot(normal, Z) + vec3(1e-4));
    vec3 B = cross(normal, T);
    vec3 dirs[3]; vec3 cols[3];
    dirs[0] = vec3(-0.5, 0.6, -0.6); cols[0] = vec3(0.55, 0.70, 1.00);
    dirs[1] = vec3( 0.6, 0.4, -0.7); cols[1] = vec3(1.00, 0.78, 0.55);
    dirs[2] = vec3( 0.0, 1.0,  0.2); cols[2] = vec3(0.60, 0.65, 0.75);
    for (int i = 0; i < 3; i++) {
      vec3 L = normalize((viewMatrix * vec4(dirs[i], 0.0)).xyz);
      vec3 H = normalize(L + V);
      float nh = max(dot(normal, H), 0.05);
      float x = dot(H, T) / 0.12, y = dot(H, B) / 0.6;
      float spec = exp(-(x * x + y * y) / (nh * nh));
      outgoingLight += cols[i] * spec * (0.25 + diffuseColor.rgb) * 0.42 * smoothstep(-0.1, 0.3, dot(normal, L));
    }
  }
  #include <output_fragment>`);
}
const brushed = material => { material.onBeforeCompile = anisotropic; return material; };

// ----------Ship-----------
// Ship: T-65B X-wing (Trench Run rear silhouette & recessed hexagonal tail)
const ship = new THREE.Group();

// Materials
const hull = brushed(lambert(0xe2e5e9));
const dark = brushed(lambert(0x4a5058));
const accent = brushed(lambert(0x888e96));
const redStripe = brushed(lambert(0xb8292f));
const droidBlue = brushed(lambert(0x28569c));

// 1. Hexagonal Wedge Fuselage (Flat top/bottom, angled side bevels)
const noseTip = mesh(new THREE.CylinderGeometry(0.06, 0.22, 1.3, 6), dark, 1.0, 1.0, 1.0, 0, -0.06, -3.55, ship);
noseTip.rotation.x = -Math.PI / 2;

const noseFront = mesh(new THREE.CylinderGeometry(0.22, 0.50, 2.2, 6), hull, 1.15, 1.0, 0.85, 0, -0.02, -1.85, ship);
noseFront.rotation.x = -Math.PI / 2;

// Nose red stripes & side cheeks
for (const s of [-1, 1]) {
  mesh(boxGeo, redStripe, 0.05, 0.14, 1.8, s * 0.42, -0.02, -1.8, ship);
  mesh(boxGeo, accent, 0.14, 0.20, 1.5, s * 0.46, -0.14, -1.3, ship);
}

// Main Hexagonal Body (No protruding black box!)
const body = mesh(new THREE.CylinderGeometry(0.50, 0.56, 2.55, 6), hull, 1.18, 1.0, 0.88, 0, 0, 0.48, ship);
body.rotation.x = -Math.PI / 2;

// 2. Recessed Hexagonal Tail Bay (Grey interior inset inside the white hull)
// Outer beveled hull collar
const tailRim = mesh(new THREE.CylinderGeometry(0.56, 0.52, 0.22, 6), hull, 1.18, 1.0, 0.88, 0, 0, 1.86, ship);
tailRim.rotation.x = -Math.PI / 2;

// Recessed grey inner bulkhead & mechanical core (widened for thinner white bevel)
const tailRecess = mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.24, 6), accent, 1.18, 1.0, 0.88, 0, 0, 1.84, ship);
tailRecess.rotation.x = -Math.PI / 2;

const tailCore = mesh(new THREE.CylinderGeometry(0.35, 0.39, 0.26, 6), dark, 1.05, 1.0, 0.95, 0, -0.02, 1.85, ship);
tailCore.rotation.x = -Math.PI / 2;

// Subtle dark horizontal vents/panel framing on the rear hull
mesh(boxGeo, dark, 0.52, 0.06, 0.35, 0, 0.43, 1.72, ship);
mesh(boxGeo, dark, 0.52, 0.06, 0.35, 0, -0.43, 1.72, ship);

// 3. Angular Cockpit Canopy & R2 Astromech Droid
const canopy = mesh(new THREE.CylinderGeometry(0.24, 0.42, 1.35, 6), glow(0x1b2838), 0.95, 1.0, 0.75, 0, 0.44, -0.45, ship);
canopy.rotation.x = -Math.PI / 2;
mesh(boxGeo, hull, 0.46, 0.07, 0.08, 0, 0.60, -0.55, ship);

// R2-D2 Astromech Droid socket behind canopy
mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.14, 12), dark, 1, 1, 1, 0, 0.44, 0.55, ship);
mesh(new THREE.SphereGeometry(0.19, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), hull, 1, 1, 1, 0, 0.50, 0.55, ship);
mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.08, 12), droidBlue, 1, 1, 1, 0, 0.61, 0.55, ship);

// 4. S-Foil Wings, Root Engines & Wingtip KX9 Laser Cannons
for (const s of [-1, 1]) {     // Left (-1) / Right (+1)
  for (const d of [-1, 1]) {   // Bottom (-1) / Top (+1)
    const w = new THREE.Group();
    // Pivot tight against the angled side of the hexagonal fuselage
    w.position.set(s * 0.40, d * 0.15, 0.95);

    // Main swept wing foil
    const mainWing = mesh(boxGeo, hull, 3.1, 0.08, 1.15, s * 1.55, 0, 0.05, w);
    mainWing.rotation.y = -s * 0.14;

    // Trailing flap & mechanical detail
    const flap = mesh(boxGeo, accent, 2.7, 0.05, 0.45, s * 1.45, 0, 0.65, w);
    flap.rotation.y = -s * 0.14;

    // Red Five wing stripes (top wings)
    if (d === 1) {
      mesh(boxGeo, redStripe, 0.55, 0.09, 0.95, s * 1.85, 0, 0.05, w);
      mesh(boxGeo, redStripe, 0.12, 0.09, 0.85, s * 1.25, 0, 0.05, w);
    }

    // Engine Nacelle tucked tightly into the diagonal fuselage corner
    const engX = s * 0.42;
    const engY = d * 0.20;
    const engBody = mesh(cylGeo, hull, 0.34, 1.55, 0.34, engX, engY, -0.05, w);
    engBody.rotation.x = Math.PI / 2;

    // Flush dark intake cowling & inner turbine face
    const intakeLip = mesh(cylGeo, dark, 0.36, 0.14, 0.36, engX, engY, -0.82, w);
    intakeLip.rotation.x = Math.PI / 2;
    const intakeCore = mesh(cylGeo, accent, 0.24, 0.16, 0.24, engX, engY, -0.83, w);
    intakeCore.rotation.x = Math.PI / 2;

    // Rear exhaust nozzle & bright pink-white ion core
    const nozzle = mesh(cylGeo, dark, 0.25, 0.45, 0.25, engX, engY, 0.85, w);
    nozzle.rotation.x = Math.PI / 2;

    mesh(new THREE.SphereGeometry(0.18, 10, 8), glow(0xff99b8), 1, 1, 1, engX, engY, 1.08, w);

    const spr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: bloomTex,
      color: 0xff3b6b,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }));
    spr.position.set(engX, engY, 1.2);
    spr.scale.set(1.6, 1.6, 1);
    w.add(spr);
    engineGlows.push(spr);

    // Wingtip Laser Cannon Housing & Long Barrel
    const tipX = s * 3.05;
    mesh(boxGeo, hull, 0.24, 0.22, 0.85, tipX, 0, 0.22, w);
    mesh(boxGeo, redStripe, 0.25, 0.1, 0.35, tipX, 0, 0.35, w);

    const barrelBase = mesh(cylGeo, dark, 0.08, 1.1, 0.08, tipX, 0, -0.65, w);
    barrelBase.rotation.x = Math.PI / 2;

    const barrelTip = mesh(cylGeo, accent, 0.04, 1.3, 0.04, tipX, 0, -1.75, w);
    barrelTip.rotation.x = Math.PI / 2;
    mesh(boxGeo, dark, 0.12, 0.12, 0.22, tipX, 0, -2.35, w);

    // Attack Position S-Foil angle
    w.rotation.z = s * d * 0.24;
    ship.add(w);
  }
}

ship.scale.setScalar(0.85);
scene.add(ship);

// ---------- Course ----------
let objects = [], level, levelName, state = 'menu', t = 0, score = 0, lane = 1, overTimer, overReadyAt = 0;
const warn = glow(0xff7a1a), red = glow(0xff2a2a), metal = lambert(0x767c86);
const barrier = new THREE.MeshBasicMaterial({ color: 0xff2a4a, transparent: true, opacity: 0.6 });

function obstacle(l) {
  const g = new THREE.Group(), x = LANES[l];
  const type = pick(['pipes', 'barrier', l === 1 ? 'crane' : 'girder']);
  if (type === 'pipes') {
    for (const dx of [-1.4, 0, 1.4]) {
      mesh(cylGeo, metal, 1, 4, 1, dx, 2, 0, g);
      mesh(cylGeo, warn, 1.1, 0.35, 1.1, dx, 3.9, 0, g);
    }
  } else if (type === 'barrier') {
    mesh(boxGeo, barrier, 3, 6, 0.3, 0, 3, 0, g);
    for (const dx of [-1.6, 1.6]) mesh(boxGeo, warn, 0.3, 6.6, 0.6, dx, 3.3, 0, g);
  } else if (type === 'crane') {
    mesh(boxGeo, metal, 0.5, 14, 0.5, 0, 10, 0, g);
    mesh(boxGeo, warn, 3, 1.8, 1.4, 0, 2, 0, g);
    mesh(boxGeo, red, 3.1, 0.3, 1.5, 0, 2, 0, g);
  } else {
    for (const dx of [-2.4, 2.4]) mesh(boxGeo, warn, 0.5, 5, 0.5, dx, 2.5, 0, g);
    mesh(boxGeo, dark, 4.2, 3.4, 0.4, 0, 2.2, 0, g);
    mesh(boxGeo, warn, 5.3, 1.1, 1.1, 0, 4.6, 0, g);
    for (let i = 0; i < 4; i++) mesh(boxGeo, red, 0.4, 1.2, 1.2, -1.8 + i * 1.2, 4.6, 0, g);
  }
  g.position.x = x; return g;
}

const gemGeo = new THREE.OctahedronGeometry(0.7);
const gems = { blue: glow(0x35a8ff), green: glow(0x3dff6e) };

// Rows cycle through a shuffled bag of all three lanes, so no lane stays safe.
// At most two lanes per row, and rows are spaced by reaction time.
function buildCourse() {
  objects.forEach(o => o.mesh && scene.remove(o.mesh));
  objects = [];
  const gap = level.speed * level.react;
  let bag = [];
  for (let hit = 2.6; hit < level.time - 0.8; hit += level.react * rand(1, 1.35)) {
    if (!bag.length) bag = [0, 1, 2].sort(() => Math.random() - 0.5);
    const blocked = [bag.pop()];
    if (Math.random() < level.double) blocked.push(pick([0, 1, 2].filter(l => l !== blocked[0])));
    blocked.forEach(l => objects.push({ hit, lane: l }));
    // Blue trail or a green crystal midway between rows
    const mid = hit + level.react / 2, l = pick([0, 1, 2]);
    if (Math.random() < 0.1 * 1.1) objects.push({ hit: mid, lane: l, gem: 'green' });
    else if (Math.random() < 0.75 * 1.1) {
      const n = 2 + (Math.random() * 6 | 0), off = (n - 1) / 2;
      for (let i = 0; i < n; i++) objects.push({ hit: mid + (i - off) * 4 / level.speed, lane: l, gem: 'blue' });
    }
    // Risky green: just ahead of an obstacle, with time left to swipe away
    if (Math.random() < 0.07 * 1.1 && gap > 0) objects.push({ hit: hit - 0.45, lane: blocked[0], gem: 'green' });
  }

  // Normalize crystal totals so the max score is identical every run
  const target = level.crystals;
  const rowHits = [...new Set(objects.filter(o => !o.gem).map(o => o.hit))].sort((a, b) => a - b);
  const slots = [];
  for (let i = 0; i < rowHits.length - 1; i++) {
    const m = (rowHits[i] + rowHits[i + 1]) / 2;
    if (m > 0.5 && m < level.time - 0.5) slots.push(m);
  }
  for (const type of ['blue', 'green']) {
    let have = objects.filter(o => o.gem === type).length;
    while (have > target[type]) {
      const pos = [];
      objects.forEach((o, i) => { if (o.gem === type) pos.push(i); });
      objects.splice(pos[(Math.random() * pos.length) | 0], 1);
      have--;
    }
    while (have < target[type]) {
      objects.push({ hit: (slots.length ? pick(slots) : rand(1, level.time - 1)) + rand(-0.1, 0.1), lane: (Math.random() * 3) | 0, gem: type });
      have++;
    }
  }
}

// ---------- Game flow ----------
let clock = 0, lastCount = 0, warned = false, animT = 0;
const show = (id, on) => $(id).classList.toggle('hidden', !on);
function setScore(n) { score = n; $('score').textContent = n; }

function reset(next) {
  state = next; clock = t = 0; lastCount = 0; warned = false; lane = 1;
  objects.forEach(o => o.mesh && scene.remove(o.mesh)); objects = [];
  clearTimeout(overTimer);
  $('endVideo').pause(); show('endVideo', false);
  ship.visible = true; ship.position.set(0, 1.8, 0); ship.rotation.set(0, 0, 0);
  stop('engine'); stopBed(); buildTrench(); setScore(0);
  for (const id of ['menu', 'over', 'target', 'count']) show(id, id === 'menu' && next === 'menu');
  show('hud', next === 'countdown'); show('end', next === 'countdown');
}
function toMenu() {
  reset('menu'); stopAll(); playMusic('menu');
  for (const b of document.querySelectorAll('[data-level]')) {
    const name = b.dataset.level;
    b.querySelector('small').textContent = { easy: '30 seconds', medium: '2 minutes', hard: '3 minutes' }[name];
  }
}
function start(name) {
  levelName = name; level = LEVELS[name];
  reset('countdown'); buildCourse(); show('count', true);
  $('fill').style.width = $('ship').style.left = '0%'; $('fill').style.background = '#7fd4ff';
  stopAll();
  music = levelName; play(levelName);
}
function finish(won) {
  state = 'over'; stop('engine'); stopBed();
  $('endVideo').pause(); show('endVideo', false);
  if (score > store('best-' + levelName, 0)) save('best-' + levelName, score);
  $('result').textContent = won ? 'Death Star destroyed!' : 'Ship destroyed';
  $('final').textContent = 'Score ' + score;
  show('over', true); show('hud', false); show('end', false); show('target', false);
  clearTimeout(overTimer);
  overTimer = setTimeout(toMenu, 30000);
  overReadyAt = performance.now() + 800;
  playMusic(won ? 'medal' : 'score');
}

// ---------- Finale video ----------
const endVideo = $('endVideo');
endVideo.addEventListener('ended', () => { if (state === 'video') finish(true); });
function startVideo() {
  state = 'video'; clock = 0;
  objects.forEach(o => o.mesh && scene.remove(o.mesh)); objects = [];
  show('hud', false); show('end', false); show('target', false); show('count', false);
  endVideo.currentTime = 0;
  show('endVideo', true);
  endVideo.play().catch(() => finish(true));
  stopBed();
  playMusic('finale');
}
function skipVideo() {
  if (state !== 'video') return;
  endVideo.pause(); finish(true);
}

// ---------- Targeting display ----------
const tc = $('target').getContext('2d');
function drawTarget(left) {
  const line = (color, ...p) => { tc.strokeStyle = color; tc.beginPath(); tc.moveTo(p[0], p[1]); tc.lineTo(p[2], p[3]); tc.stroke(); };
  tc.fillStyle = '#000'; tc.fillRect(0, 0, 340, 260);
  tc.lineWidth = 4; tc.strokeStyle = '#ffd83d'; tc.strokeRect(4, 4, 332, 252);
  tc.lineWidth = 2;
  for (const x of [20, 90, 250, 320]) { line('#ffd83d', x, 45, 170, 125); line('#ffd83d', x, 205, 170, 125); }
  const k = left / 10;
  for (let i = 0; i < 4; i++) {
    const s = ((i + (left * 2 % 1)) / 4) * (0.3 + 0.7 * k);
    tc.strokeStyle = '#ff3b30'; tc.strokeRect(170 - 150 * s, 125 - 80 * s, 300 * s, 160 * s);
  }
  tc.strokeStyle = '#ffd83d'; tc.strokeRect(160, 115, 20, 20);
  tc.fillStyle = '#ffd83d'; tc.textAlign = 'center';
  tc.font = '24px Bahnschrift, sans-serif'; tc.fillText('TARGETING', 170, 32);
  tc.fillStyle = '#ff3b30'; tc.font = '34px Bahnschrift, sans-serif'; tc.fillText(left.toFixed(1), 170, 244);
}

// ---------- Input ----------
function moveTo(n) {
  if (state !== 'play' && state !== 'countdown') return;
  const next = Math.max(0, Math.min(2, n));
  if (next !== lane) { lane = next; play('lane'); }
}
function move(dir) { moveTo(lane + dir); }
let touch = null;
$('stage').addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse') return;
  if (e.target.closest('button,input')) return;
  if (state === 'video') return skipVideo();
  touch = { id: e.pointerId, x: e.clientX, done: false };
});
addEventListener('pointermove', e => {
  if (!touch || touch.done || e.pointerId !== touch.id) return;
  const dx = e.clientX - touch.x;
  if (Math.abs(dx) > 30 * scale) { move(Math.sign(dx)); touch.done = true; }
});
addEventListener('pointerup', e => {
  if (!touch || e.pointerId !== touch.id) return;
  if (!touch.done) moveTo(Math.floor(e.clientX / innerWidth * 3));
  touch = null;
});
addEventListener('pointercancel', () => touch = null);

// Mouse input (drag or click left/right half) — separate from pointer events so it always works
let mouseDown = null;
$('stage').addEventListener('mousedown', e => {
  if (e.target.closest('button,input')) return;
  if (state === 'video') return skipVideo();
  mouseDown = { x: e.clientX, done: false };
});
addEventListener('mousemove', e => {
  if (!mouseDown) return;
  if (!(e.buttons & 1)) { mouseDown = null; return; }
  const dx = e.clientX - mouseDown.x;
  if (Math.abs(dx) > 30 * scale) { move(Math.sign(dx)); mouseDown.done = true; }
});
addEventListener('mouseup', e => {
  if (!mouseDown) return;
  if (!mouseDown.done) moveTo(Math.floor(e.clientX / innerWidth * 3));
  mouseDown = null;
});
addEventListener('keydown', e => {
  if (state === 'video') return skipVideo();
  if (e.key === 'ArrowLeft') move(-1); if (e.key === 'ArrowRight') move(1);
});
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => e.preventDefault(), { passive: false });

let holdTimer;
const release = () => { clearTimeout(holdTimer); $('end').style.background = ''; $('end').style.transition = ''; };
$('end').onpointerdown = () => {
  $('end').style.transition = 'background-size .7s linear';
  $('end').style.background = 'linear-gradient(#ff4f7b,#ff4f7b) left/0% 100% no-repeat #161b22';
  $('end').offsetWidth; $('end').style.backgroundSize = '100% 100%';
  holdTimer = setTimeout(() => { release(); toMenu(); }, 700);
};
$('end').onpointerup = $('end').onpointerleave = $('end').onpointercancel = release;
document.querySelectorAll('[data-level]').forEach(b => b.onclick = () => start(b.dataset.level));
$('replay').onclick = () => { if (performance.now() < overReadyAt) return; start(levelName); };
$('back').onclick = () => { if (performance.now() < overReadyAt) return; toMenu(); };
$('exit').onclick = () => window.close();
$('volume').value = vol.level;
$('volume').oninput = e => { vol.level = +e.target.value; applyVolume(); };

// ---------- Main loop ----------
function step(dt) {
  animT += dt;
  for (const s of engineGlows) s.material.opacity = 0.72 + 0.25 * (0.5 + 0.5 * Math.sin(animT * 24 + s.position.x * 9 + s.position.y * 5));
  const speed = level && state !== 'menu' ? level.speed : 20;
  if (state !== 'over') {
    for (const c of chunks) { c.position.z += speed * dt; if (c.position.z > CHUNK) c.position.z -= CHUNK * chunks.length; }
    for (const l of lasers) { l.position.z += (speed + 80) * dt; if (l.position.z > 10) l.position.z = -280; }
  }
  if (state === 'countdown' || state === 'play')
    ship.position.x += (LANES[lane] - ship.position.x) * Math.min(1, dt * 16);
  if (state === 'play' || state === 'countdown') ship.rotation.z = (ship.position.x - LANES[lane]) * 0.18;

  if (state === 'countdown') {
    clock += dt;
    const n = 3 - Math.floor(clock);
    $('count').textContent = n > 0 ? n : 'GO!';
    if (n > 0 && n !== lastCount) { lastCount = n; play('countdown'); }
    if (clock > 3.6) { state = 'play'; show('count', false); playBed('medley'); play('engine'); }
  } else if (state === 'play') {
    t += dt;
    const left = level.time - t;
    for (const o of objects) {
      if (o.done) continue;
      const z = (t - o.hit) * level.speed;
      if (z < -270) continue;
      if (!o.mesh) {
        o.mesh = o.gem ? mesh(gemGeo, gems[o.gem], 1, 1.4, 1, LANES[o.lane], 1.8) : obstacle(o.lane);
        if (!o.gem) scene.add(o.mesh);
      }
      o.mesh.position.z = z;
      if (o.gem) o.mesh.rotation.y += dt * 3;
      const near = Math.abs(ship.position.x - LANES[o.lane]) < 2.2;
      if (near && z > -1.5 && z < 2) {
        if (!o.gem) { ship.visible = false; play('crash'); $('flash').style.opacity = 0.6;
          setTimeout(() => $('flash').style.opacity = 0, 150); finish(false); return; }
        setScore(score + (o.gem === 'green' ? 10 : 1)); play(o.gem);
        if (o.gem === 'blue') chime(880); else chime(1318.5, 0.28, 'triangle');
        $('score').classList.add('pop'); setTimeout(() => $('score').classList.remove('pop'), 150);
      } else if (z < 8) continue;
      scene.remove(o.mesh); o.done = true;
    }
    const pct = Math.min(100, t / level.time * 100) + '%';
    $('fill').style.width = $('ship').style.left = pct;
    if (left <= 10) {
      if (!warned) { warned = true; show('target', true); play('alert'); playMusic('final10'); $('fill').style.background = '#ffb52e'; }
      drawTarget(Math.max(0, left));
    }
    if (left <= 0) startVideo();
  }

  camera.position.set(ship.position.x * 0.5, 5.8, 11);
  camera.lookAt(ship.position.x * 0.3, 3.2, -20);
}

let last = performance.now();
function loop(now) {
  step(Math.min(0.05, (now - last) / 1000)); last = now;
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
applyVolume(); toMenu(); requestAnimationFrame(loop);
