addEventListener('error', e => { try { ui('Erro: ' + e.message) } catch (_) { } }); addEventListener('unhandledrejection', e => { try { ui('Erro: ' + (e.reason && e.reason.message || e.reason)) } catch (_) { } })

const T = THREE, $ = i => document.getElementById(i), sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }, rnd = (a, b) => a + Math.random() * (b - a), C = (r, g, b) => new T.Color(r, g, b);
const hash = (x, y) => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h) };
function vn(x, y) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); return hash(xi, yi) * (1 - u) * (1 - v) + hash(xi + 1, yi) * u * (1 - v) + hash(xi, yi + 1) * (1 - u) * v + hash(xi + 1, yi + 1) * u * v }
function fbm(x, y) { let s = 0, a = .5; for (let i = 0; i < 5; i++) { s += a * vn(x, y); x *= 2.03; y *= 2.03; a *= .5 } return s }
const rz = x => x > 0 ? Math.sin(x * .02) * 20 : 0;
const HX = 400, HZ = 60, hDrive = (x, z) => { const dx = Math.max(0, Math.abs(x - HX) - 3), r0 = rz(HX), dz = z < r0 ? r0 - z : z > HZ ? z - HZ : 0; return Math.hypot(dx, dz) }, hK = (x, z) => sm(0, 22, Math.min(Math.hypot(x - HX, z - HZ) - 18, hDrive(x, z))), hNear = (x, z, r) => Math.hypot(x - HX, z - HZ) < r || (Math.abs(x - HX) < r * .3 && z > rz(HX) - 20 && z < HZ);
// O lago fica no lado leste do quintal, fora da casa, da horta e do acesso à estrada.
// A forma irregular é compartilhada pela água e pelas margens para não deixar frestas.
const LAKE_CFG = Object.freeze({ x: HX + 29, z: HZ + 30, rx: 15.5, rz: 11.5, waterY: .48, depth: 3.6, bankEnd: 1.34 });
const lakeWobble = a => 1 + Math.sin(a * 3 + .7) * .028 + Math.sin(a * 7 - 1.1) * .02 + Math.sin(a * 13 + .3) * .012;
const lakeNorm = (x, z) => {
  const nx = (x - LAKE_CFG.x) / LAKE_CFG.rx, nz = (z - LAKE_CFG.z) / LAKE_CFG.rz;
  return Math.hypot(nx, nz) / lakeWobble(Math.atan2(nz, nx));
};
// Atalho geométrico para os filtros da vegetação: evita seno/atan2 milhares de vezes por quadro de geração.
const lakeNearFast = (x, z, r = 1) => {
  const nx = (x - LAKE_CFG.x) / LAKE_CFG.rx, nz = (z - LAKE_CFG.z) / LAKE_CFG.rz, rr = r * 1.07;
  return nx * nx + nz * nz < rr * rr;
};
// Mantemos a elevação original fora do lago. Dentro, o fundo desce suavemente;
// na margem, uma curva curta mistura o barranco com o relevo natural do bosque.
const terrainBase = (x, z) => {
  let k = sm(28, 90, Math.hypot(x, z));
  if (x > 0) k *= sm(0, 22, Math.abs(z - rz(x)));
  return ((fbm(x * .005 + 10, z * .005 + 10) - .5) * 100 + vn(x * .06, z * .06) * 1.6) * k * hK(x, z);
};
const H = (x, z) => {
  const base = terrainBase(x, z), d = lakeNorm(x, z);
  if (d <= 1) return LAKE_CFG.waterY - LAKE_CFG.depth * (1 - d * d);
  if (d < LAKE_CFG.bankEnd) return LAKE_CFG.waterY + (base - LAKE_CFG.waterY) * sm(1, LAKE_CFG.bankEnd, d);
  return base;
};
// Celular/tablet = ponteiro grosso e sem mouse. Notebook touch e janela pequena de PC continuam em modo desktop (mouse + captura).
const IS_MOBILE = !matchMedia('(any-pointer:fine)').matches && (matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0);
const cv = $('c'), R = new T.WebGLRenderer({ canvas: cv, antialias: !IS_MOBILE, powerPreference: 'high-performance', precision: 'highp' });

const PR_MAX = Math.min(devicePixelRatio, IS_MOBILE ? 1.1 : 2.25), PR_MIN = IS_MOBILE ? .5 : .6; let prCur = PR_MAX; R.setPixelRatio(prCur); R.shadowMap.enabled = true; R.shadowMap.type = IS_MOBILE ? T.PCFShadowMap : T.PCFSoftShadowMap; if (IS_MOBILE) R.shadowMap.autoUpdate = false; R.outputEncoding = T.sRGBEncoding; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.16; R.physicallyCorrectLights = true; R.useLegacyLights = false;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(70, 1, .1, 2600); cam.rotation.order = 'YXZ'; scene.add(cam); scene.fog = new T.FogExp2(0x88aacc, .0006);
addEventListener('resize', rs); function rs() { R.setSize(innerWidth, innerHeight); if (comp) comp.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix() } rs();
const U = { uSnow: { value: 0 }, uWet: { value: 0 } };
function patch(m, sn = 1, ex) { m.onBeforeCompile = s => { s.uniforms.uSnow = U.uSnow; s.uniforms.uWet = U.uWet; s.fragmentShader = 'uniform float uSnow;uniform float uWet;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb*(1.-.4*uWet),vec3(.9,.93,1.),uSnow*' + sn.toFixed(2) + ');'); ex && ex(s) }; return m }
const M = (c, r = .8, m = 0, x) => patch(new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...x }), .7);
function tex(f, w = 256, h = 256, rep = 1) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep, rep); t.encoding = T.sRGBEncoding; t.anisotropy = IS_MOBILE ? 2 : Math.min(16, R.capabilities.getMaxAnisotropy()); return t }
const blob = (rgb) => tex((g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); r.addColorStop(0, `rgba(${rgb},1)`); r.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = r; g.fillRect(0, 0, w, w) }, 64, 64);
// luz e céu
const hemi = new T.HemisphereLight(0xbfd8ff, 0x24301d, 1.45), sun = new T.DirectionalLight(0xffffff, 5.2); sun.castShadow = true; sun.shadow.radius = 2; scene.add(hemi, sun, sun.target);
sun.shadow.mapSize.set(IS_MOBILE ? 512 : 4096, IS_MOBILE ? 512 : 4096); const sc = sun.shadow.camera; sc.left = sc.bottom = IS_MOBILE ? -85 : -210; sc.right = sc.top = IS_MOBILE ? 85 : 210; sc.near = 10; sc.far = IS_MOBILE ? 400 : 700; sun.shadow.bias = -.00025; sun.shadow.normalBias = .35;
const skyU = { top: { value: C(0, 0, 0) }, hor: { value: C(0, 0, 0) }, sunD: { value: new T.Vector3(0, 1, 0) }, sunC: { value: C(1, .8, .5) }, fl: { value: C(0, 0, 0) }, ns: { value: 0 }, ov: { value: 0 } };
const dome = new T.Mesh(new T.SphereGeometry(1800, 32, 16), new T.ShaderMaterial({
  side: T.BackSide, depthWrite: false, uniforms: skyU, vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform vec3 top,hor,sunD,sunC,fl;uniform float ns,ov;varying vec3 vP;void main(){vec3 d=normalize(vP);float h=d.y;vec3 c=mix(hor,top,pow(clamp(h,0.,1.),.45));c=mix(hor,c,smoothstep(-.12,0.,h));
float s=max(dot(d,sunD),0.);c+=sunC*(pow(s,700.)*10.+pow(s,10.)*.3)*(1.-ov*.9);float m=max(dot(d,-sunD),0.);c+=vec3(.85,.9,1.)*smoothstep(.9992,.9996,m)*ns*(1.-ov);c+=fl;gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <encodings_fragment>
}`})); dome.frustumCulled = false; dome.renderOrder = -2; scene.add(dome);
const sp = new Float32Array(4800); for (let i = 0; i < 1600; i++) { const a = rnd(0, 6.283), y = Math.pow(Math.random(), .6), r = Math.sqrt(1 - y * y); sp.set([Math.cos(a) * r * 1700, y * 1700, Math.sin(a) * r * 1700], i * 3) }
const stars = new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(sp, 3)), new T.PointsMaterial({ size: 2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false })); stars.frustumCulled = false; stars.renderOrder = -1; scene.add(stars);
// nuvens
const cloudG = new T.Group(), cloudT = tex((g, w) => { for (let i = 0; i < 26; i++) { const x = rnd(50, 206), y = rnd(80, 176), r = rnd(30, 60), q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(255,255,255,.35)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w) } }, 256, 256), clouds = [];
for (let i = 0; i < (IS_MOBILE ? 22 : 40); i++) { const m = new T.SpriteMaterial({ map: cloudT, transparent: true, depthWrite: false, fog: false, opacity: 0 }), s = new T.Sprite(m); s.position.set(rnd(-1400, 1400), rnd(260, 420), rnd(-1400, 1400)); const k = rnd(500, 1000); s.scale.set(k, k * .55, 1); s.userData.th = Math.random(); cloudG.add(s); clouds.push(s) } scene.add(cloudG);
// terreno
const N = IS_MOBILE ? 180 : 260, tg = new T.PlaneGeometry(1000, 1000, N, N); tg.rotateX(-Math.PI / 2); const pa = tg.attributes.position, col = new Float32Array(pa.count * 3);
for (let i = 0; i < pa.count; i++)pa.setY(i, H(pa.getX(i), pa.getZ(i))); tg.computeVertexNormals(); const na = tg.attributes.normal;
for (let i = 0; i < pa.count; i++) {
  const x = pa.getX(i), z = pa.getZ(i), y = pa.getY(i), sl = 1 - na.getY(i), n = Math.min(1, Math.max(0, (fbm(x * .045 + 3, z * .045 + 3) - .25) * 1.8)) * .7 + vn(x * .35, z * .35) * .3, c = [.13 + .09 * n, .22 + .12 * n, .07];
  if (y > 22 || sl > .1) { const t = Math.min(1, Math.max(sl * 4, (y - 22) / 15)); c[0] += (.36 - c[0]) * t; c[1] += (.34 - c[1]) * t; c[2] += (.3 - c[2]) * t }
  if (x > 325 && Math.abs(z - rz(x)) < 4) { c[0] = .2 + n * .02; c[1] = .2 + n * .02; c[2] = .21 + n * .02 } else if ((x > 8 && Math.abs(z - rz(x)) < 3.2) || Math.hypot(x, z) < 16 || (Math.abs(x - HX) < 3 && z > rz(HX) && z < HZ - 6) || (Math.abs(x - HX) < 11 && Math.abs(z - HZ) < 9)) { c[0] = .3 + n * .05; c[1] = .22 + n * .04; c[2] = .14 } col.set(c, i * 3)
}
tg.setAttribute('color', new T.BufferAttribute(col, 3));
// ═══ TEXTURAS DE SOLO (detalhe + normal map gerado por código, com repetição sem emenda) ═══
const [gDet, gNrm] = (() => {
  const Z = 512, c = document.createElement('canvas'); c.width = c.height = Z; const g = c.getContext('2d'); g.fillStyle = '#b8b8ae'; g.fillRect(0, 0, Z, Z);
  const dab = (x, y, w, h) => { for (const a of [0, -Z]) for (const b of [0, -Z]) g.fillRect(x + a, y + b, w, h) };
  for (let i = 0; i < 9000; i++) { const k = Math.random(); g.fillStyle = k < .35 ? 'rgba(35,55,15,.18)' : k < .6 ? 'rgba(200,190,150,.16)' : k < .85 ? 'rgba(90,65,40,.16)' : 'rgba(255,255,240,.10)'; dab(rnd(0, Z), rnd(0, Z), rnd(1, 4), rnd(1, 6)) }
  const d = g.getImageData(0, 0, Z, Z).data, hh = (x, y) => { const i = (((y + Z) % Z) * Z + (x + Z) % Z) * 4; return d[i] + d[i + 1] * .6 + d[i + 2] * .2 }, n = g.createImageData(Z, Z);
  for (let y = 0; y < Z; y++)for (let x = 0; x < Z; x++) { const dx = (hh(x + 1, y) - hh(x - 1, y)) * .012, dy = (hh(x, y + 1) - hh(x, y - 1)) * .012, l = Math.hypot(dx, dy, 1), i = (y * Z + x) * 4; n.data[i] = (-dx / l * .5 + .5) * 255; n.data[i + 1] = (-dy / l * .5 + .5) * 255; n.data[i + 2] = (1 / l * .5 + .5) * 255; n.data[i + 3] = 255 }
  const c2 = document.createElement('canvas'); c2.width = c2.height = Z; c2.getContext('2d').putImageData(n, 0, 0);
  const mk = (cv, sr) => { const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(160, 160); t.anisotropy = IS_MOBILE ? 4 : Math.min(16, R.capabilities.getMaxAnisotropy()); if (sr) t.encoding = T.sRGBEncoding; return t }; return [mk(c, 1), mk(c2, 0)]
})();
const ground = new T.Mesh(tg, patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, map: gDet, normalMap: gNrm, normalScale: new T.Vector2(1.4, 1.4) }), 1, s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 tA=mapTexelToLinear(texture2D(map,vUv)),tB=mapTexelToLinear(texture2D(map,vUv*.137+vec2(.31,.77)));diffuseColor*=vec4(mix(tA.rgb,tB.rgb,.5)*1.1,1.);') })); ground.receiveShadow = true; scene.add(ground);
// helpers
function box(w, h, d, mat, x = 0, y = 0, z = 0, p = scene) { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; p.add(m); return m }
function beam(a, b, t, mat, p = scene) { const m = new T.Mesh(new T.BoxGeometry(t, t, a.distanceTo(b)), mat); m.position.copy(a).add(b).multiplyScalar(.5); m.lookAt(b); m.castShadow = m.receiveShadow = true; p.add(m); return m }
function sph(r, sx, sy, sz, x, y, z, mat, p) { const m = new T.Mesh(new T.SphereGeometry(r, 16, 12), mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = true; p.add(m); return m }
const woodT = tex((g, w) => { g.fillStyle = '#6a4a30'; g.fillRect(0, 0, w, w); for (let i = 0; i < 8; i++) { g.fillStyle = '#2a1a0e'; g.fillRect(i * 32, 0, 2, w) } for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '30,15,5' : '150,110,70'},.12)`; g.fillRect(Math.random() * w, Math.random() * w, 1, rnd(6, 40)) } }, 256, 256, 2);
const wood = M(0xffffff, .82, 0, { map: woodT }), steel = M(0x6b7278, .32, .8), dk = M(0x111214, .48), glass = new T.MeshPhysicalMaterial({ color: 0x99bbcc, transparent: true, opacity: .2, roughness: .04, metalness: .35, clearcoat: .8, clearcoatRoughness: .08 }), roofM = M(0x6b2b22, .5, .45);
// ═══ VEGETAÇÃO ═══
function jag(g, a) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z); if (r < .02) continue; const k = 1 + (hash(x * 9.1 + y * 3.7, z * 7.3 + y * 1.3) - .5) * a; p.setXYZ(i, x * k, y - hash(z * 5.3 + y * 2.1, x * 4.7) * a * r * .5, z * k) } g.computeVertexNormals(); return g }
const needleT = tex((g, w) => { g.fillStyle = '#c4c4c4'; g.fillRect(0, 0, w, w); for (let i = 0; i < 2600; i++) { const x = rnd(0, w), y = rnd(0, w), a = rnd(-.9, .9), l = rnd(5, 14); g.strokeStyle = Math.random() < .5 ? 'rgba(20,30,10,.35)' : 'rgba(240,250,200,.28)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke() } }, 256, 256, 3),
  barkT = tex((g, w) => { g.fillStyle = '#a09080'; g.fillRect(0, 0, w, w); for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(${Math.random() < .6 ? '20,12,6' : '190,170,145'},.25)`; g.fillRect(rnd(0, w), rnd(0, w), rnd(1, 4), rnd(20, 90)) } }, 256, 256, 2),
  rockT = tex((g, w) => { g.fillStyle = '#909088'; g.fillRect(0, 0, w, w); for (let i = 0; i < 3500; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '30,30,28' : '200,200,190'},.14)`; g.fillRect(rnd(0, w), rnd(0, w), rnd(1, 6), rnd(1, 6)) } }, 256, 256, 1);
// árvores (só numa parte do mapa)
const grid = new Map(), gk = (x, z) => Math.floor(x / 10) * 4096 + Math.floor(z / 10);
function addT(x, z, r) { const k = gk(x, z); (grid.get(k) || grid.set(k, []).get(k)).push({ x, z, r }) }
var GATE; function push(p, r, allowLake = false) {
  let hit = GATE && GATE.block(p, r) ? 1 : 0;
  // Veículos e animais continuam respeitando a margem; a pessoa pode entrar na água.
  const ld = lakeNorm(p.x, p.z), limit = 1 + r / Math.min(LAKE_CFG.rx, LAKE_CFG.rz);
  if (!allowLake && ld < limit) {
    let nx = (p.x - LAKE_CFG.x) / LAKE_CFG.rx, nz = (p.z - LAKE_CFG.z) / LAKE_CFG.rz;
    let n = Math.hypot(nx, nz); if (n < .001) { nx = 1; nz = 0; n = 1 }
    const target = limit * lakeWobble(Math.atan2(nz, nx)), scale = target / n;
    p.x = LAKE_CFG.x + nx * scale * LAKE_CFG.rx; p.z = LAKE_CFG.z + nz * scale * LAKE_CFG.rz; hit = 1;
  }
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) {
    const l = grid.get(gk(p.x + i * 10, p.z + j * 10));
    if (l) for (const t of l) {
      // As pedras colocadas para compor a margem são decorativas para quem está entrando na água;
      // isso evita que uma colisão invisível transforme o contorno do lago numa cerca.
      if (allowLake && ld < 1.55 && lakeNearFast(t.x, t.z, 1.32)) continue;
      const dx = p.x - t.x, dz = p.z - t.z, d = Math.hypot(dx, dz), m = r + t.r;
      if (d < m && d > .001) { p.x += dx / d * (m - d); p.z += dz / d * (m - d); hit = 1 }
    }
  }
  return hit;
}
const T12_XZ = [-40, 170], nearT12 = (x, z, r) => Math.hypot(x - T12_XZ[0], z - T12_XZ[1]) < r;

// Lago e margem como um único conjunto: a água tem reflexos PBR e ondulação barata no shader,
// enquanto pedras e juncos usam instâncias em vez de criar dezenas de objetos independentes.
const lakeWaveUniforms = { time: { value: 0 }, center: { value: new T.Vector2(LAKE_CFG.x, LAKE_CFG.z) }, radii: { value: new T.Vector2(LAKE_CFG.rx, LAKE_CFG.rz) } };
function createLake() {
  const root = new T.Group();
  root.name = 'Lago natural próximo à casa';
  root.position.set(LAKE_CFG.x, 0, LAKE_CFG.z);
  scene.add(root);

  // A ondulação da borda usa a mesma função que o terreno, evitando que a água escape do barranco.
  const waterGeo = new T.CircleGeometry(1, 128);
  waterGeo.rotateX(-Math.PI / 2);
  const wp = waterGeo.attributes.position, wc = new Float32Array(wp.count * 3);
  const deep = new T.Color(0x0b2932), shallow = new T.Color(0x317d78), mixed = new T.Color();
  for (let i = 0; i < wp.count; i++) {
    const x = wp.getX(i), z = wp.getZ(i), d = Math.hypot(x, z);
    if (d > .001) {
      const a = Math.atan2(z, x), w = lakeWobble(a);
      wp.setXYZ(i, x * LAKE_CFG.rx * w, 0, z * LAKE_CFG.rz * w);
    }
    const edge = sm(.08, 1, Math.min(1, d)) * .88;
    mixed.copy(deep).lerp(shallow, edge);
    wc[i * 3] = mixed.r; wc[i * 3 + 1] = mixed.g; wc[i * 3 + 2] = mixed.b;
  }
  waterGeo.setAttribute('color', new T.BufferAttribute(wc, 3));
  waterGeo.computeVertexNormals();
  const waterMat = new T.MeshPhysicalMaterial({
    color: 0xffffff, vertexColors: true, roughness: .19, metalness: .08,
    clearcoat: .95, clearcoatRoughness: .075, side: T.DoubleSide, transparent: true, depthWrite: false
  });
  waterMat.onBeforeCompile = shader => {
    shader.uniforms.uLakeTime = lakeWaveUniforms.time;
    shader.uniforms.uLakeCenter = lakeWaveUniforms.center;
    shader.uniforms.uLakeRadii = lakeWaveUniforms.radii;
    shader.vertexShader = 'varying vec3 vLakeWorld;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvLakeWorld=(modelMatrix*vec4(transformed,1.0)).xyz;'
    );
    shader.fragmentShader = 'uniform float uLakeTime; uniform vec2 uLakeCenter; uniform vec2 uLakeRadii; varying vec3 vLakeWorld;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      float lakeWaveA=sin((vLakeWorld.x*.46+vLakeWorld.z*.23)+uLakeTime*.72);
      float lakeWaveB=sin((vLakeWorld.z*.53-vLakeWorld.x*.19)-uLakeTime*.49);
      float lakeCrest=pow(max(0.0,lakeWaveA*.56+lakeWaveB*.44-.70),2.0);
      float lakeEdge=smoothstep(.70,1.0,length((vLakeWorld.xz-uLakeCenter)/uLakeRadii));
      diffuseColor.rgb*=.965+lakeWaveA*.018+lakeWaveB*.014;
      diffuseColor.rgb+=vec3(.11,.19,.18)*lakeCrest;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.15,.34,.32),lakeEdge*.28);
      // translucidez: fundo e pedrinhas aparecem na borda rasa; centro fica mais escuro e opaco
      diffuseColor.a=mix(.93,.5,smoothstep(.45,1.0,lakeEdge));
      // espuma fina e irregular lambendo a margem
      float lakeFoamN=sin(vLakeWorld.x*3.1+vLakeWorld.z*2.3+uLakeTime*.6)*.5+sin(vLakeWorld.z*5.7-vLakeWorld.x*1.9-uLakeTime*.9)*.5;
      float lakeFoam=smoothstep(.935,.995,lakeEdge)*smoothstep(-.35,.6,lakeFoamN+sin(lakeEdge*70.0-uLakeTime*1.1)*.45);
      diffuseColor.rgb+=vec3(.5,.54,.52)*lakeFoam*.55;
      diffuseColor.a=max(diffuseColor.a,lakeFoam*.8);`
    ).replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      {
        vec2 lxz=vLakeWorld.xz; float lt=uLakeTime;
        vec2 lg=vec2(.46,.23)*cos(dot(lxz,vec2(.46,.23))+lt*.72)*.35
          +vec2(-.19,.53)*cos(dot(lxz,vec2(-.19,.53))-lt*.49)*.30
          +vec2(1.7,.9)*cos(dot(lxz,vec2(1.7,.9))+lt*1.6)*.075
          +vec2(-1.1,1.9)*cos(dot(lxz,vec2(-1.1,1.9))-lt*1.3)*.065
          +vec2(3.7,-2.9)*cos(dot(lxz,vec2(3.7,-2.9))+lt*2.4)*.025;
        normal=normalize(normal+(viewMatrix*vec4(-lg.x,0.,-lg.y,0.)).xyz);
      }`
    );
  };
  const water = new T.Mesh(waterGeo, waterMat);
  water.name = 'Superfície do lago';
  water.position.y = LAKE_CFG.waterY + .025;
  water.castShadow = water.receiveShadow = false;
  water.renderOrder = 2;
  root.add(water);

  // Vitórias-régias em manchas, flores e pedrinhas visíveis no fundo raso (instanciadas: poucas chamadas de desenho).
  {
    const lo = new T.Object3D(), lc = new T.Color();
    const padCount = IS_MOBILE ? 34 : 60, padGeo = new T.CircleGeometry(.5, 16, .38, Math.PI * 2 - .38).rotateX(-Math.PI / 2);
    const pads = new T.InstancedMesh(padGeo, M(0xffffff, .7, 0, { side: T.DoubleSide }), padCount), padCl = Array.from({ length: 7 }, (_, i) => ({ a: hash(i, 421) * Math.PI * 2, d: .5 + hash(i, 431) * .4, s: .07 + hash(i, 433) * .08 })), flowers = [];
    for (let i = 0; i < padCount; i++) {
      const cl = padCl[i % padCl.length], a = cl.a + (hash(i, 439) + hash(i, 443) - 1) * cl.s * 2.4, d = Math.max(.3, Math.min(.93, cl.d + (hash(i, 449) - .5) * .12)), wb = lakeWobble(a);
      const x = Math.cos(a) * LAKE_CFG.rx * d * wb, z = Math.sin(a) * LAKE_CFG.rz * d * wb, sz = .55 + hash(i, 457) * .75;
      lo.position.set(x, LAKE_CFG.waterY + .05 + hash(i, 461) * .012, z); lo.rotation.set((hash(i, 463) - .5) * .06, hash(i, 467) * Math.PI * 2, 0); lo.scale.set(sz, 1, sz); lo.updateMatrix(); pads.setMatrixAt(i, lo.matrix);
      const g = .7 + hash(i, 479) * .45; lc.setRGB(.18 * g, .4 * g, .13 * g); pads.setColorAt(i, lc);
      if (i % 7 == 0) flowers.push({ x, z });
    }
    pads.name = 'Vitórias-régias'; pads.frustumCulled = false; pads.castShadow = false; pads.receiveShadow = true; root.add(pads);
    if (flowers.length) {
      const fl = new T.InstancedMesh(new T.SphereGeometry(.13, 8, 6), M(0xf2b5cc, .6), flowers.length);
      flowers.forEach((f, i) => { lo.position.set(f.x, LAKE_CFG.waterY + .1, f.z); lo.rotation.set(0, 0, 0); lo.scale.set(1, .6, 1); lo.updateMatrix(); fl.setMatrixAt(i, lo.matrix) });
      fl.name = 'Flores de lótus'; fl.frustumCulled = false; root.add(fl);
    }
    const pebN = IS_MOBILE ? 40 : 90, peb = new T.InstancedMesh(jag(new T.IcosahedronGeometry(.2, 0), .35), M(0xffffff, .9, 0, { map: rockT }), pebN);
    for (let i = 0; i < pebN; i++) {
      const a = hash(i, 487) * Math.PI * 2, d = .62 + hash(i, 491) * .36, wb = lakeWobble(a), x = Math.cos(a) * LAKE_CFG.rx * d * wb, z = Math.sin(a) * LAKE_CFG.rz * d * wb, sz = .5 + hash(i, 499) * 1.1;
      lo.position.set(x, H(LAKE_CFG.x + x, LAKE_CFG.z + z) + .04, z); lo.rotation.set(hash(i, 503) * 3, hash(i, 509) * 6, hash(i, 521) * 3); lo.scale.set(sz, sz * .55, sz); lo.updateMatrix(); peb.setMatrixAt(i, lo.matrix);
      const s = .55 + hash(i, 523) * .4; lc.setRGB(s, s * .97, s * .9); peb.setColorAt(i, lc);
    }
    peb.name = 'Pedrinhas do fundo'; peb.frustumCulled = false; peb.castShadow = false; peb.receiveShadow = true; root.add(peb);
  }

  // Três faixas suaves dão aparência de solo úmido junto à água, areia escura e vegetação na borda.
  const shoreGeo = new T.BufferGeometry(), segments = 128, rings = [1.005, 1.055, 1.16];
  const shorePos = [], shoreCol = [], shoreIdx = [];
  const palette = [new T.Color(0x454635), new T.Color(0x81775a), new T.Color(0x53603b)];
  for (let r = 0; r < rings.length; r++) {
    for (let i = 0; i <= segments; i++) {
      const a = i / segments * Math.PI * 2, wobble = lakeWobble(a), rr = rings[r] * wobble;
      const x = Math.cos(a) * LAKE_CFG.rx * rr, z = Math.sin(a) * LAKE_CFG.rz * rr;
      const y = H(LAKE_CFG.x + x, LAKE_CFG.z + z) + .035;
      shorePos.push(x, y, z);
      const c = palette[r]; shoreCol.push(c.r, c.g, c.b);
    }
  }
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < segments; i++) {
    const a = r * (segments + 1) + i, b = a + segments + 1;
    shoreIdx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  shoreGeo.setAttribute('position', new T.Float32BufferAttribute(shorePos, 3));
  shoreGeo.setAttribute('color', new T.Float32BufferAttribute(shoreCol, 3));
  shoreGeo.setIndex(shoreIdx); shoreGeo.computeVertexNormals();
  const shore = new T.Mesh(shoreGeo, new T.MeshStandardMaterial({ vertexColors: true, roughness: .96, side: T.DoubleSide }));
  shore.name = 'Margem úmida e faixa de areia'; shore.receiveShadow = true; root.add(shore);

  // A vegetação cresce em manchas irregulares, como em uma margem úmida real, em vez de formar um anel perfeito.
  // Os modelos são instanciados: a densidade sobe bastante sem multiplicar as chamadas de desenho.
  const dummy = new T.Object3D(), tint = new T.Color();
  const reedCenters = Array.from({ length: IS_MOBILE ? 25 : 38 }, (_, i) => ({
    a: hash(i, 131) * Math.PI * 2,
    d: .965 + hash(i, 137) * .205,
    spread: .035 + hash(i, 139) * .095
  }));
  const reedCount = IS_MOBILE ? 145 : 235;
  const reedGeo = new T.CylinderGeometry(.014, .038, 1, 5).translate(0, .5, 0);
  const reedMat = M(0x82995b, .92), reeds = new T.InstancedMesh(reedGeo, reedMat, reedCount), cattailTops = [];
  for (let i = 0; i < reedCount; i++) {
    const cl = reedCenters[Math.floor(hash(i, 151) * reedCenters.length)];
    const a = cl.a + (hash(i, 157) + hash(i, 163) - 1) * cl.spread;
    const d = Math.max(.94, Math.min(1.19, cl.d + (hash(i, 167) - .5) * .095)), wobble = lakeWobble(a);
    const x = Math.cos(a) * LAKE_CFG.rx * d * wobble, z = Math.sin(a) * LAKE_CFG.rz * d * wobble;
    const wx = LAKE_CFG.x + x, wz = LAKE_CFG.z + z;
    const baseY = d < 1 ? LAKE_CFG.waterY - .16 : H(wx, wz) + .025;
    const h = .72 + hash(i, 173) * .92;
    dummy.position.set(x, baseY, z);
    dummy.rotation.set((hash(i, 179) - .5) * .42, hash(i, 181) * Math.PI * 2, (hash(i, 191) - .5) * .42);
    dummy.scale.set(.78 + hash(i, 193) * .48, h, .78 + hash(i, 197) * .48); dummy.updateMatrix();
    reeds.setMatrixAt(i, dummy.matrix);
    const shade = .72 + hash(i, 199) * .43; tint.setRGB(shade * .88, shade * 1.04, shade * .68); reeds.setColorAt(i, tint);
    // Algumas hastes ganham a inflorescência marrom típica da taboa.
    if (i % 3 === 0) cattailTops.push({ x, y: baseY + h * .83, z, scale: .78 + hash(i, 211) * .48, yaw: hash(i, 223) * Math.PI * 2 });
  }
  reeds.name = 'Juncos e taboas instanciados da margem'; reeds.frustumCulled = false; reeds.castShadow = false; reeds.receiveShadow = false; root.add(reeds);
  const cattailGeo = new T.SphereGeometry(.055, 7, 8), cattailMat = M(0x59402a, .96), cattails = new T.InstancedMesh(cattailGeo, cattailMat, cattailTops.length);
  cattailTops.forEach((v, i) => {
    dummy.position.set(v.x, v.y, v.z); dummy.rotation.set(.08, v.yaw, -.08); dummy.scale.set(.78, 1.65 * v.scale, .78); dummy.updateMatrix();
    cattails.setMatrixAt(i, dummy.matrix); const shade = .78 + hash(i, 227) * .3; tint.setRGB(shade, shade * .88, shade * .72); cattails.setColorAt(i, tint);
  });
  cattails.name = 'Inflorescências de taboa'; cattails.frustumCulled = false; cattails.castShadow = false; cattails.receiveShadow = false; root.add(cattails);

  // Lâminas curvas de capim com pontas finas, variação de altura e tons de verde ajudam a misturar a faixa úmida com o solo.
  const bladeGeo = (() => {
    const positions = [], uvs = [], colors = [], indices = [], rows = 7;
    const base = new T.Color(0x394f25), middle = new T.Color(0x678a36), tip = new T.Color(0x9aaa4b), c = new T.Color();
    for (let j = 0; j <= rows; j++) {
      const t = j / rows, half = .058 * Math.pow(1 - t, .78) + .0015, bend = .095 * t * t + .018 * Math.sin(t * Math.PI);
      positions.push(bend - half, t * .92, 0, bend + half, t * .92, .003 * t);
      uvs.push(0, t, 1, t);
      c.copy(base).lerp(middle, Math.min(1, t * 1.55)); if (t > .62) c.lerp(tip, (t - .62) / .38);
      for (let k = 0; k < 2; k++) colors.push(c.r, c.g, c.b);
      if (j < rows) { const o = j * 2; indices.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(positions, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); g.setAttribute('color', new T.Float32BufferAttribute(colors, 3)); g.setIndex(indices); g.computeVertexNormals(); return g;
  })();
  const grassCount = IS_MOBILE ? 390 : 690;
  const grass = new T.InstancedMesh(bladeGeo, M(0xffffff, .93, 0, { vertexColors: true, side: T.DoubleSide }), grassCount);
  const grassCenters = Array.from({ length: IS_MOBILE ? 27 : 43 }, (_, i) => ({
    a: hash(i, 229) * Math.PI * 2,
    d: 1.075 + hash(i, 233) * .235,
    spread: .035 + hash(i, 239) * .11
  }));
  for (let i = 0; i < grassCount; i++) {
    const cl = grassCenters[Math.floor(hash(i, 241) * grassCenters.length)];
    const a = cl.a + (hash(i, 251) + hash(i, 257) - 1) * cl.spread;
    const d = Math.max(1.015, Math.min(1.335, cl.d + (hash(i, 263) - .5) * .13)), wobble = lakeWobble(a);
    const x = Math.cos(a) * LAKE_CFG.rx * d * wobble, z = Math.sin(a) * LAKE_CFG.rz * d * wobble;
    const wx = LAKE_CFG.x + x, wz = LAKE_CFG.z + z;
    dummy.position.set(x, H(wx, wz) + .025, z);
    dummy.rotation.set((hash(i, 269) - .5) * .26, hash(i, 271) * Math.PI * 2, (hash(i, 277) - .5) * .3);
    const h = .58 + hash(i, 281) * .86, w = .72 + hash(i, 283) * .72; dummy.scale.set(w, h, .72 + hash(i, 293) * .5); dummy.updateMatrix();
    grass.setMatrixAt(i, dummy.matrix);
    const shade = .72 + hash(i, 307) * .42; tint.setRGB(shade * .9, shade * 1.02, shade * (.64 + hash(i, 311) * .16)); grass.setColorAt(i, tint);
  }
  grass.name = 'Capim alto em tufos na margem'; grass.frustumCulled = false; grass.castShadow = false; grass.receiveShadow = false; root.add(grass);

  // Arbustos baixos usam uma textura orgânica com manchas foliares; a distribuição acompanha a margem, mas deixa pequenas aberturas para a água.
  const leafTex = tex((g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, h); grad.addColorStop(0, '#526d34'); grad.addColorStop(.52, '#738b40'); grad.addColorStop(1, '#344c27'); g.fillStyle = grad; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1900; i++) { const k = Math.random(); g.fillStyle = k < .34 ? 'rgba(25,48,17,.28)' : k < .7 ? 'rgba(154,174,70,.23)' : 'rgba(199,190,105,.15)'; g.beginPath(); g.ellipse(rnd(0, w), rnd(0, h), rnd(1, 4), rnd(1, 2.5), rnd(-1, 1), 0, Math.PI * 2); g.fill(); }
  }, 128, 128, 2);
  const bushCount = IS_MOBILE ? 29 : 49, bushGeo = jag(new T.IcosahedronGeometry(.43, 1), .55);
  const bushes = new T.InstancedMesh(bushGeo, M(0xffffff, .97, 0, { map: leafTex }), bushCount);
  const bushCenters = Array.from({ length: IS_MOBILE ? 18 : 28 }, (_, i) => ({ a: hash(i, 313) * Math.PI * 2, d: 1.17 + hash(i, 317) * .28, spread: .025 + hash(i, 331) * .07 }));
  for (let i = 0; i < bushCount; i++) {
    const cl = bushCenters[Math.floor(hash(i, 337) * bushCenters.length)];
    const a = cl.a + (hash(i, 347) + hash(i, 349) - 1) * cl.spread, d = Math.max(1.13, Math.min(1.53, cl.d + (hash(i, 353) - .5) * .12)), wobble = lakeWobble(a);
    const x = Math.cos(a) * LAKE_CFG.rx * d * wobble, z = Math.sin(a) * LAKE_CFG.rz * d * wobble;
    const wx = LAKE_CFG.x + x, wz = LAKE_CFG.z + z;
    dummy.position.set(x, H(wx, wz) + .13, z); dummy.rotation.set(hash(i, 359) * .22, hash(i, 367) * Math.PI * 2, hash(i, 373) * .22);
    const q = .54 + hash(i, 379) * .64; dummy.scale.set(q * (1.0 + hash(i, 383) * .35), q * (.7 + hash(i, 389) * .4), q * (1.0 + hash(i, 397) * .35)); dummy.updateMatrix();
    bushes.setMatrixAt(i, dummy.matrix); const shade = .72 + hash(i, 401) * .36; tint.setRGB(shade * .88, shade, shade * .75); bushes.setColorAt(i, tint);
  }
  bushes.name = 'Arbustos nativos da margem'; bushes.frustumCulled = false; bushes.castShadow = false; bushes.receiveShadow = false; root.add(bushes);

  // Pedras de tamanhos diferentes quebram a silhueta perfeita da margem sem aumentar draw calls.
  const rockCount = 44, rockGeo = jag(new T.IcosahedronGeometry(.48, 1), .38);
  const rocks = new T.InstancedMesh(rockGeo, M(0xffffff, .97, 0, { map: rockT }), rockCount);
  for (let i = 0; i < rockCount; i++) {
    const a = (i / rockCount) * Math.PI * 2 + (hash(i, 73) - .5) * .22;
    const d = 1.08 + hash(i, 79) * .19, wobble = lakeWobble(a);
    const x = Math.cos(a) * LAKE_CFG.rx * d * wobble, z = Math.sin(a) * LAKE_CFG.rz * d * wobble;
    const wx = LAKE_CFG.x + x, wz = LAKE_CFG.z + z;
    dummy.position.set(x, H(wx, wz) + .06, z);
    dummy.rotation.set(hash(i, 83) * .3, hash(i, 89) * Math.PI * 2, hash(i, 97) * .3);
    const size = .42 + hash(i, 101) * .8; dummy.scale.set(size, size * (.48 + hash(i, 103) * .34), size * (.75 + hash(i, 107) * .5)); dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
    const shade = .73 + hash(i, 109) * .36; tint.setRGB(shade, shade, shade * .96); rocks.setColorAt(i, tint);
    addT(wx, wz, .22 * size);
  }
  rocks.name = 'Pedras naturais instanciadas'; rocks.frustumCulled = false; rocks.castShadow = !IS_MOBILE; rocks.receiveShadow = false; root.add(rocks);
  return { root, water, shore, reeds, cattails, grass, bushes, rocks };
}
const LAKE = createLake();
const FC = [-130, -130], treeMs = []; (function() {
  const lay = [[3.7, 5, 4.3], [3.3, 5.4, 6.2], [2.7, 5, 8.6], [2, 4.4, 10.8], [1.3, 3.6, 12.9]], pts = [];
  for (let n = 0; n < 24000 && pts.length < (IS_MOBILE ? 1800 : 3800); n++) {
    const a = rnd(0, 6.283), r = Math.sqrt(Math.random()) * 465, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x, z) < 42 || nearT12(x, z, 42) || hNear(x, z, 75) || lakeNearFast(x, z, 1.38) || fbm(x * .025, z * .025) < .34) continue; if (x > 8 && Math.abs(z - rz(x)) < 11) continue; pts.push([x, z, rnd(.72, 1.9)])
  }
  const fm = M(0xffffff, .92, 0, { map: needleT }), tm = M(0x8a6a50, 1, 0, { map: barkT }), ms = [new T.InstancedMesh(new T.CylinderGeometry(.35, .6, 13, IS_MOBILE ? 6 : 8).translate(0, 6.5, 0), tm, pts.length), ...lay.map(l => new T.InstancedMesh(jag(new T.ConeGeometry(l[0], l[1], IS_MOBILE ? 7 : 10, 2), .5).translate(0, l[2], 0), fm, pts.length))], d = new T.Object3D(), c = new T.Color();
  pts.forEach((p, i) => { d.position.set(p[0], H(p[0], p[1]) - .3, p[1]); d.rotation.y = rnd(0, 6); d.scale.set(p[2], p[2] * rnd(.88, 1.18), p[2]); d.updateMatrix(); ms.forEach(m => m.setMatrixAt(i, d.matrix)); c.setRGB(rnd(.025, .075) * 1.8, rnd(.10, .22) * 1.8, rnd(.035, .075) * 1.8); ms.slice(1).forEach(m => m.setColorAt(i, c)); addT(p[0], p[1], .72 * p[2]) });
  ms.forEach(m => { m.castShadow = m.receiveShadow = !IS_MOBILE; m.frustumCulled = false; scene.add(m); treeMs.push(m) });
  // vento: copas e troncos balançam no vertex shader (custo de CPU zero)
  for (const m of [fm, tm]) {
    const ob = m.onBeforeCompile; m.onBeforeCompile = s => {
      ob(s); s.uniforms.uTime = GU.uTime; s.uniforms.uWind = GU.uWind;
      s.vertexShader = 'uniform float uTime,uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
{vec3 ip=instanceMatrix[3].xyz;float ph=ip.x*.11+ip.z*.17,hh=max(position.y,0.)/14.,k=hh*hh*(.09+.3*clamp(uWind,0.,1.5));
transformed.x+=(sin(uTime*1.25+ph)+.5*sin(uTime*2.3+ph*1.9))*k;transformed.z+=(sin(uTime*1.05+ph*1.3)+.5*sin(uTime*2.7+ph))*k*.7;}`)
    }
  }
  // sombra de contato (oclusão ambiente falsa) sob cada árvore: 1 draw call instanciado, inclinado conforme o terreno
  {
    const im = new T.InstancedMesh(new T.CircleGeometry(1, 12).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: blob('0,0,0'), transparent: true, opacity: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), pts.length);
    pts.forEach((p, i) => { const x = p[0], z = p[1], gx = (H(x + 1.5, z) - H(x - 1.5, z)) / 3, gz = (H(x, z + 1.5) - H(x, z - 1.5)) / 3; d.position.set(x, H(x, z) + .07, z); d.rotation.set(-Math.atan(gz), 0, Math.atan(gx)); d.scale.setScalar(2.1 * p[2]); d.updateMatrix(); im.setMatrixAt(i, d.matrix) });
    im.frustumCulled = false; im.renderOrder = 1; scene.add(im)
  }
})();
(function() {
  const shrubCount = IS_MOBILE ? 750 : 2400, rockCount = IS_MOBILE ? 300 : 1000, sm = new T.InstancedMesh(jag(new T.IcosahedronGeometry(.55, 1), .5), M(0x5a8a48, .95, 0, { map: needleT }), shrubCount), rm = new T.InstancedMesh(jag(new T.DodecahedronGeometry(.42, 1), .7), M(0xa0a29a, .98, 0, { map: rockT }), rockCount), d = new T.Object3D();
  for (let i = 0; i < shrubCount;) { const a = rnd(0, 6.283), r = Math.sqrt(Math.random()) * 455, x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.hypot(x, z) < 20 || nearT12(x, z, 20) || hNear(x, z, 32) || lakeNearFast(x, z, 1.24) || (x > 8 && Math.abs(z - rz(x)) < 7)) continue; d.position.set(x, H(x, z) + .35, z); d.rotation.y = rnd(0, 6); const q = rnd(.55, 1.35); d.scale.set(q, rnd(.5, 1.2) * q, q); d.updateMatrix(); sm.setMatrixAt(i++, d.matrix) }
  for (let i = 0; i < rockCount;) { const x = rnd(-470, 470), z = rnd(-470, 470); if (Math.hypot(x, z) < 25 || nearT12(x, z, 25) || hNear(x, z, 28) || lakeNearFast(x, z, 1.22)) continue; d.position.set(x, H(x, z) + .18, z); d.rotation.set(rnd(0, .6), rnd(0, 6), rnd(0, .6)); d.scale.set(rnd(.5, 1.5), rnd(.35, .9), rnd(.5, 1.5)); d.updateMatrix(); rm.setMatrixAt(i++, d.matrix) }
  sm.castShadow = rm.castShadow = !IS_MOBILE; sm.receiveShadow = rm.receiveShadow = true; sm.frustumCulled = rm.frustumCulled = false; scene.add(sm, rm); treeMs.push(sm, rm)
})();
// ═══ GRAMA REALISTA: tufos instanciados em chunks ao redor da câmera, vento no shader ═══
const GC = 32, GRD = IS_MOBILE ? 2 : 4, GN = IS_MOBILE ? 900 : 2600, GU = { uTime: { value: 0 }, uWind: { value: 0 }, uFar: { value: IS_MOBILE ? 58 : 95 } }, gcs = new Map(), gfree = []; let gq = [], gk0 = '', gJob = null;
const gBl = Array.from({ length: 16 }, () => ({ x: rnd(12, 116), bh: rnd(.4, 1) * 256, bw: rnd(4, 8), ln: rnd(-.3, .3) * 128 * .35 })),
  gPath = (g, b, h) => { g.beginPath(); g.moveTo(b.x - b.bw, h); g.quadraticCurveTo(b.x - b.bw * .3 + b.ln * .2, h - b.bh * .6, b.x + b.ln, h - b.bh); g.quadraticCurveTo(b.x + b.bw * .3 + b.ln * .2, h - b.bh * .6, b.x + b.bw, h); g.closePath() },
  gGr = (g, y0, y1) => { const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, '#3f6226'); gr.addColorStop(.5, '#5a8530'); gr.addColorStop(1, '#8fb04e'); return gr },
  // cor SEM transparência (o fundo também é verde → a filtragem da textura não mistura com preto) + máscara de recorte separada
  gT = tex((g, w, h) => { g.fillStyle = gGr(g, h, 0); g.fillRect(0, 0, w, h); for (const b of gBl) { g.fillStyle = gGr(g, h, h - b.bh); gPath(g, b, h); g.fill() } }, 128, 256, 1),
  gA = tex((g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; for (const b of gBl) { gPath(g, b, h); g.fill() } }, 128, 256, 1);
gT.wrapS = gT.wrapT = gA.wrapS = gA.wrapT = T.ClampToEdgeWrapping; gA.encoding = T.LinearEncoding;
const gG = (() => {
  const P = [], Uv = [], I = []; for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3, c = Math.cos(a) * .55, s = Math.sin(a) * .55, o = P.length / 3; P.push(-c, -.08, -s, c, -.08, s, c, 1, s, -c, 1, -s); Uv.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(o, o + 1, o + 2, o, o + 2, o + 3) }
  const g = new T.BufferGeometry(); g.setIndex(I); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(Uv, 2)); g.setAttribute('normal', new T.Float32BufferAttribute(P.map((v, i) => i % 3 == 1 ? 1 : 0), 3)); return g
})();
const gM = new T.MeshStandardMaterial({ map: gT, alphaMap: gA, alphaTest: .5, side: T.DoubleSide, roughness: .9, metalness: 0 });
gM.onBeforeCompile = s => {
  Object.assign(s.uniforms, GU, { uSnow: U.uSnow, uWet: U.uWet });
  s.vertexShader = 'uniform float uTime,uWind,uFar,uSnow;\n' + s.vertexShader.replace('#include <project_vertex>', `vec4 wp=modelMatrix*instanceMatrix*vec4(transformed,1.);
vec3 bs=(modelMatrix*vec4(instanceMatrix[3].xyz,1.)).xyz;
float fd=1.-smoothstep(uFar*.65,uFar,distance(bs.xz,cameraPosition.xz));
wp.xyz=bs+(wp.xyz-bs)*vec3(1.,fd*(1.-.5*uSnow),1.);
float ph=bs.x*.31+bs.z*.23,gs=sin(uTime*1.7+ph)*.6+sin(uTime*3.1+ph*2.3)*.25+.5,bd=position.y*position.y*length(instanceMatrix[1].xyz)*(.08+uWind*.5);
wp.x+=gs*bd*(.7+uWind);wp.z+=gs*bd*.35;
vec4 mvPosition=viewMatrix*wp;gl_Position=projectionMatrix*mvPosition;`);
  s.fragmentShader = 'uniform float uSnow,uWet;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb*(1.-.35*uWet),vec3(.9,.93,1.),uSnow*.8);').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);')
};
function gNew() { const g = new T.BufferGeometry(); g.index = gG.index; g.attributes = gG.attributes; const m = new T.InstancedMesh(g, gM, GN); m.receiveShadow = true; m.visible = false; scene.add(m); return m }
function* gFill(m, ci, cj) {
  let sd = (Math.imul(ci, 73856093) ^ Math.imul(cj, 19349663)) >>> 0; const r = () => (sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296, d = new T.Object3D(), c = new T.Color(), x0 = ci * GC, z0 = cj * GC; let n = 0, lo = 1e9, hi = -1e9;
  for (let t = 0; t < GN * 2 && n < GN; t++) {
    if (t % 150 == 149) yield; const x = x0 + r() * GC, z = z0 + r() * GC; if (Math.abs(x) > 492 || Math.abs(z) > 492 || Math.hypot(x, z) < 15 || (Math.abs(x - HX) < 10.5 && Math.abs(z - HZ) < 8.5) || (Math.abs(x - HX) < 3.5 && z > rz(HX) && z < HZ) || lakeNearFast(x, z, 1.18) || (x > 8 && Math.abs(z - rz(x)) < 3.8)) continue;
    if (r() > (fbm(x * .025, z * .025) < .34 ? 1 : .55) * (.45 + vn(x * .05, z * .05) * .9)) continue;
    const y = H(x, z), gx = (H(x + 1.5, z) - y) / 1.5, gz = (H(x, z + 1.5) - y) / 1.5, rk = Math.max((1 - 1 / Math.sqrt(1 + gx * gx + gz * gz)) * 4, (y - 22) / 15); if (r() < rk * 1.4) continue;
    d.position.set(x, y - .03, z); d.rotation.set((r() - .5) * .25, r() * 6.283, (r() - .5) * .25); const h = .5 + r() * .75, w = .8 + r() * .9; d.scale.set(w, h * (1 - rk * .6), w); d.updateMatrix(); m.setMatrixAt(n, d.matrix);
    const dry = Math.max(0, fbm(x * .02 + 50, z * .02 + 50) - .5) * 2.4; c.setRGB(.75 + .35 * r() + dry * .35, .85 + .25 * r() - dry * .15, .5 + .25 * r() - dry * .1); m.setColorAt(n, c); n++; lo = Math.min(lo, y); hi = Math.max(hi, y + 1)
  }
  if (!n) lo = hi = 0; m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
  m.geometry.boundingSphere = new T.Sphere(new T.Vector3(x0 + GC / 2, (lo + hi) / 2, z0 + GC / 2), Math.hypot(GC * .71, (hi - lo) / 2) + 2); m.userData.ci = ci; m.userData.cj = cj; m.visible = n > 0
}
function grassUpd() {
  GU.uTime.value = tt; GU.uWind.value = W.w; const ci = Math.floor(cam.position.x / GC), cj = Math.floor(cam.position.z / GC), k = ci + ',' + cj;
  if (k != gk0) {
    gk0 = k; for (const [key, m] of gcs) if (Math.abs(m.userData.ci - ci) > GRD || Math.abs(m.userData.cj - cj) > GRD) { if (gJob && gJob.m === m) gJob = null; m.visible = false; gfree.push(m); gcs.delete(key) }
    gq = []; for (let i = -GRD; i <= GRD; i++)for (let j = -GRD; j <= GRD; j++)if (!gcs.has((ci + i) + ',' + (cj + j)) && Math.abs((ci + i + .5) * GC) < 500 && Math.abs((cj + j + .5) * GC) < 500) gq.push([ci + i, cj + j, i * i + j * j]); gq.sort((a, b) => a[2] - b[2])
  }
  const t0 = performance.now(), bud = IS_MOBILE ? (gq.length > 15 ? 1.15 : .8) : (gq.length > 30 ? 10 : 3.5);
  while (performance.now() - t0 < bud) {
    if (!gJob) { if (!gq.length) break; const [a, b] = gq.shift(), m = gfree.pop() || gNew(); m.visible = false; gJob = { g: gFill(m, a, b), m }; gcs.set(a + ',' + b, m) }
    let q; try { q = gJob.g.next() } catch (e) { console.error(e); q = { done: true } } if (q.done) gJob = null
  }
}
// TORRE DE VIGIA
const TW = new T.Group(); scene.add(TW); const cs = [[1, 1], [1, -1], [-1, -1], [-1, 1]], lv = [0, 5.5, 11, 16.5, 22], P = (c, y) => { const h = 4.5 - 1.5 * y / 22; return new T.Vector3(c[0] * h, y, c[1] * h) };
cs.forEach((c, i) => { const n = cs[(i + 1) % 4]; beam(P(c, -1), P(c, 22), .3, steel, TW); box(1.3, .6, 1.3, M(0x888880, .95), c[0] * 4.55, -.1, c[1] * 4.55, TW); for (let j = 0; j < 5; j++)beam(P(c, lv[j]), P(n, lv[j]), .14, steel, TW); for (let j = 0; j < 4; j++) { beam(P(c, lv[j]), P(n, lv[j + 1]), .09, steel, TW); beam(P(n, lv[j]), P(c, lv[j + 1]), .09, steel, TW) } });
for (const s of [-1, 1]) { beam(new T.Vector3(s * .3, 0, 4.6), new T.Vector3(s * .3, 22, 3.1), .06, steel, TW) } for (let i = 0; i < 62; i++) { const t = i / 61; box(.6, .04, .04, steel, 0, 22 * t, 4.6 - 1.5 * t, TW) }
box(11.4, .25, 10.6, wood, 0, 21.9, -2, TW); box(5, .25, 1.2, wood, -3.2, 21.9, 3.55, TW); box(5, .25, 1.2, wood, 3.2, 21.9, 3.55, TW); box(11.4, .3, .3, steel, 0, 21.65, 3.6, TW); box(11.4, .3, .3, steel, 0, 21.65, -7, TW); for (const s of [-1, 1]) { box(.3, .3, 10.6, steel, s * 5.4, 21.65, -2, TW); for (const z of [3.3, -6.7]) beam(new T.Vector3(s * 3.1, 20.2, z > 0 ? 3.1 : -3.1), new T.Vector3(s * 5.4, 21.6, z), .12, steel, TW) }
for (let i = -3; i <= 3; i++) { const p = i * 1.8, q = -1.7 + i * 1.77; for (const [x, z] of [[p, 3.6], [p, -7], [5.4, q], [-5.4, q]]) if (!(z == 3.6 && Math.abs(x) < .7)) box(.07, 1.1, .07, steel, x, 22.55, z, TW) }
for (const y of [23.1, 22.6]) { box(10.8, .06, .06, steel, 0, y, -7, TW); for (const s of [-1, 1]) { box(.06, .06, 10.6, steel, s * 5.4, y, -1.7, TW); box(4.7, .06, .06, steel, s * 3.05, y, 3.6, TW) } }

const cab = new T.Group(); cab.name = 'towerCab'; cab.position.y = 22.1; TW.add(cab);
// ═══ BANDEIRA DOS EUA no topo do telhado (onda no shader; compartilhada pela Torre 12 via clone) ═══
const flagT = tex((g, w, h) => {
  const sh = h / 13; for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#b22234'; g.fillRect(0, i * sh, w, sh + 1) }
  const cw = .76 * h, ch = 7 * sh; g.fillStyle = '#3c3b6e'; g.fillRect(0, 0, cw, ch); g.fillStyle = '#ffffff';
  const star = (cx, cy, r) => { g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * .382 : r; g[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) } g.closePath(); g.fill() };
  for (let row = 0; row < 9; row++) { const n = row % 2 ? 5 : 6; for (let c = 0; c < n; c++)star((row % 2 ? (c * 2 + 2) : (c * 2 + 1)) * .063 * h, (row + 1) * .054 * h, .0308 * h) }
}, 760, 400, 1);
flagT.wrapS = flagT.wrapT = T.ClampToEdgeWrapping;
const FLAG_W = 2.6, FLAG_H = FLAG_W / 1.9;
const flagM = new T.MeshStandardMaterial({ map: flagT, side: T.DoubleSide, roughness: .9, metalness: 0 });
flagM.onBeforeCompile = s => {
  s.uniforms.uTime = GU.uTime; s.uniforms.uWind = GU.uWind;
  s.vertexShader = `uniform float uTime,uWind;
float flagW(vec2 p){float fx=clamp((p.x-.05)/${FLAG_W.toFixed(2)},0.,1.),w=clamp(uWind,0.,1.5),a=fx*(.07+.22*w);
 return (sin(uTime*(3.5+w*3.)-p.x*3.4+p.y*1.3)+.35*sin(uTime*5.3-p.x*6.+p.y*2.))*a;}
`+ s.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
{float e=.03,dz=(flagW(position.xy+vec2(e,0.))-flagW(position.xy-vec2(e,0.)))/(2.*e);objectNormal=normalize(vec3(-dz,0.,1.));}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{float fx=clamp((position.x-.05)/${FLAG_W.toFixed(2)},0.,1.);transformed.z+=flagW(position.xy);transformed.y-=fx*fx*.06*(1.-clamp(uWind,0.,1.));}`)
};
const flagRig = new T.Group(); flagRig.name = 'flagRig'; flagRig.position.set(0, 26.2, -1.22); flagRig.rotation.y = -.6; TW.add(flagRig);
{
  const pole = new T.Mesh(new T.CylinderGeometry(.035, .055, 5.2, 10).translate(0, 2.6, 0), steel), ball = new T.Mesh(new T.SphereGeometry(.09, 12, 8), M(0xd4af37, .3, .9)),
    fl = new T.Mesh(new T.PlaneGeometry(FLAG_W, FLAG_H, 20, 8).translate(FLAG_W / 2 + .05, 0, 0), flagM);
  ball.position.y = 5.28; fl.position.y = 5.0 - FLAG_H / 2; fl.frustumCulled = false; pole.castShadow = true;
  for (const o of [pole, ball, fl]) o.userData.noCol = true; flagRig.add(pole, ball, fl)
}

const shell = new T.Group(); shell.name = 'towerShell'; shell.scale.set(1.4, 1, 1.4); shell.position.z = -1.22; cab.add(shell); const windows = [];
[0, 1, 2, 3].forEach(k => {
  const g = new T.Group(); g.rotation.y = k * Math.PI / 2; shell.add(g); const L = 6.2, door = k == 0;
  if (door) for (const s of [-1, 1]) box((L - 1.4) / 2, 1, .16, wood, s * (.7 + (L - 1.4) / 4), .5, 3.05, g); else box(L, 1, .16, wood, 0, .5, 3.05, g);
  box(L, .5, .16, wood, 0, 2.35, 3.05, g);
  for (const x of door ? [-L / 2, -.7, .7, L / 2] : [-L / 2, -1.55, 1.55, L / 2]) box(.16, 2.6, .16, wood, x, 1.3, 3.05, g);
  if (!door) {
    const wg = new T.Group(); wg.position.set(0, 1.55, 3.0); g.add(wg);
    const wp = new T.Mesh(new T.PlaneGeometry(2.75, 1.22), glass); wp.rotation.y = 0; wg.add(wp);
    const frameM = M(0x5a4631, .85, 0), shM = M(0x6b4a31, .82, 0);
    box(2.9, .08, .08, frameM, 0, .63, .02, wg); box(2.9, .08, .08, frameM, 0, -.63, .02, wg);
    box(.08, 1.3, .08, frameM, -1.45, 0, .02, wg); box(.08, 1.3, .08, frameM, 1.45, 0, .02, wg);
    const shutters = [];
    for (const sx of [-1, 1]) {
      const sh = new T.Mesh(new T.BoxGeometry(1.32, 1.18, .09), shM);
      sh.position.set(sx * .73, 0, .09); sh.castShadow = sh.receiveShadow = true; wg.add(sh); shutters.push(sh);
      box(1.02, .05, .025, frameM, sx * .73, 0, 0.14, sh);
      box(.06, 1.02, .025, frameM, sx * .73, 0, 0.14, sh);
    }
    windows.push({ g: wg, shutters, open: false });
  }
});
const roof = new T.Mesh(new T.ConeGeometry(5.2, 1.6, 4), roofM); roof.rotation.y = Math.PI / 4; roof.position.y = 3.4; roof.castShadow = true; shell.add(roof); box(6.2, .1, 6.0, roofM, 0, 2.62, 0, shell);
box(4.2, .08, .9, wood, 0, .95, -5, cab); for (const [x, z] of [[-1.95, -5.4], [1.95, -5.4], [-1.95, -4.6], [1.95, -4.6]]) box(.07, .95, .07, wood, x, .48, z, cab); box(3.6, .01, .7, M(0xd8ccaa, 1), 0, 1, -5, cab);
const fnd = new T.Group(); fnd.position.set(0, .9, -1.3); cab.add(fnd); const cy = new T.Mesh(new T.CylinderGeometry(.5, .55, .9, 24), M(0x556655, .5, .6)); cy.position.y = -.45 + .45; fnd.add(cy); cy.position.y = 0; const ring = new T.Mesh(new T.TorusGeometry(.5, .025, 8, 32), steel); ring.rotation.x = Math.PI / 2; ring.position.y = .47; fnd.add(ring);
box(.02, .4, .02, steel, 0, .65, .5, fnd); box(.02, .4, .02, steel, 0, .65, -.5, fnd); box(.9, .5, .3, M(0x2a3a2a, .5), 1.3, 1.15, -1.9, cab); box(.5, .06, .25, dk, 1.3, 1.42, -1.9, cab);
// cama da torre: estrutura, colchão e travesseiro
const bedM = M(0x4a3426, .72, 0), mattressM = M(0xc8c0ae, .95, 0), blanketM = M(0x425946, .9, 0);
box(2.35, .24, 3.05, bedM, 1.35, .28, -1.15, cab);
box(2.05, .34, 2.75, mattressM, 1.35, .56, -1.15, cab);
box(2.02, .08, 1.75, blanketM, 1.35, .78, -1.58, cab);
box(2.02, .06, 1.0, mattressM, 1.35, .79, -.12, cab);
box(1.55, .14, .58, mattressM, 1.35, .96, .03, cab);
box(1.7, .12, .12, bedM, 1.35, 1.16, .32, cab);
box(1.9, .3, .9, M(0x4a5a3a, .9), 1.2, .35, 1.1, cab);
const pcT = new T.Group(); pcT.position.set(-3.1, .55, -5); pcT.rotation.y = Math.PI; cab.add(pcT);
const pcDeskM = M(0x3d2a1c, .72, 0); box(1.65, .16, .72, pcDeskM, 0, .08, 0, pcT);
for (const x of [-.7, .7]) box(.11, .65, .11, pcDeskM, x, -.32, .23, pcT);
const pcScreenM = M(0x101417, .28, .35), pcBezel = M(0x1f2629, .48, .2);
box(1.12, .72, .08, pcBezel, 0, .55, -.08, pcT); box(.98, .54, .025, pcScreenM, 0, .56, -.126, pcT);
const pcBase = M(0x262c2e, .38, .3); box(.22, .12, .32, pcBase, 0, .16, -.05, pcT); box(.78, .05, .3, pcBase, 0, .11, -.02, pcT);
const kbM = M(0x303638, .55, .18); box(.78, .035, .28, kbM, 0, .18, .15, pcT);
const pcLed = new T.Mesh(new T.SphereGeometry(.018, 10, 8), new T.MeshStandardMaterial({ color: 0x63d69a, emissive: 0x2a9f6a, emissiveIntensity: 1.6 })); pcLed.position.set(.39, .55, -.15); pcT.add(pcLed);
const bedT = new T.Group(); bedT.position.set(3.2, .58, -3.8); bedT.visible = false; cab.add(bedT);
const lamp = new T.PointLight(0xffb060, 0, 9); lamp.position.set(0, 2.2, -1.3); cab.add(lamp);
const signT = tex((g, w, h) => { g.fillStyle = '#4a2f1a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f0e4c0'; g.font = 'bold 30px serif'; g.textAlign = 'center'; g.fillText('FIRE LOOKOUT', w / 2, 90); g.font = '20px serif'; g.fillText('U.S. FOREST SERVICE', w / 2, 130); g.fillText('Elev. 22 m · Wood Ridge', w / 2, 170) }, 256, 256);
box(.1, .1, .1, wood, 5.6, 1, 3, TW); box(.12, 2, .12, wood, 5, 1, 3, TW); box(.12, 2, .12, wood, 6.4, 1, 3, TW); const sg = new T.Group(); sg.position.set(5.7, 1.7, 3.1); TW.add(sg); box(1.72, 1.32, .06, wood, 0, 0, 0, sg); const sgF = new T.Mesh(new T.PlaneGeometry(1.6, 1.2), new T.MeshStandardMaterial({ map: signT })); sgF.position.z = .032; sg.add(sgF);
// arma
function rifle() {
  const g = new T.Group(), v = new T.Group(); g.add(v); const w = M(0x5a3a22, .5), s = M(0x1a1c1e, .35, .9);
  box(.05, .11, .36, w, 0, -.03, .22, v); box(.045, .07, .26, s, 0, .0, -.05, v); box(.05, .05, .32, w, 0, -.02, -.3, v); const b = new T.Mesh(new T.CylinderGeometry(.013, .015, .55, 10), s); b.rotation.x = Math.PI / 2; b.position.set(0, .01, -.5); v.add(b);
  const sc = new T.Mesh(new T.CylinderGeometry(.02, .024, .22, 12), s); sc.rotation.x = Math.PI / 2; sc.position.set(0, .06, -.06); v.add(sc); box(.012, .03, .03, s, .035, .02, .02, v); box(.04, .05, .07, s, 0, -.06, -.02, v); g.userData.v = v; return g
}
const gunT = rifle(); gunT.position.set(-1.45, 1.03, -5); gunT.rotation.y = .4; cab.add(gunT); const gunH = rifle(); gunH.position.set(.2, -.2, -.4); gunH.visible = false; cam.add(gunH); const flashL = new T.PointLight(0xffc27a, 0, 28, 2); flashL.position.set(.2, -.1, -1.1); cam.add(flashL);
const flashlightT = new T.Group(); flashlightT.position.set(.15, 1.07, -5); flashlightT.rotation.y = .18; cab.add(flashlightT);
const flBody = M(0x20262a, .35, .55), flLens = M(0xc8d7da, .15, .7);
box(.14, .14, .52, flBody, 0, 0, 0, flashlightT); const flHead = new T.Mesh(new T.CylinderGeometry(.11, .13, .16, 16).rotateX(Math.PI / 2), flBody); flHead.position.z = -.3; flashlightT.add(flHead);
const flGlass = new T.Mesh(new T.CylinderGeometry(.075, .09, .025, 16).rotateX(Math.PI / 2), flLens); flGlass.position.z = -.385; flashlightT.add(flGlass);
{ const rm = M(0x0c0e0f, .9, .1); for (const z of [.12, .24]) box(.155, .155, .035, rm, 0, 0, z, flashlightT); box(.16, .16, .05, flBody, 0, 0, .27, flashlightT); box(.04, .05, .06, M(0xc03a2b, .5, .1), 0, .1, .05, flashlightT); box(.03, .02, .25, flBody, 0, .085, -.1, flashlightT) } const flashlightH = flashlightT.clone(); flashlightH.position.set(-.44, -.2, -.46); flashlightH.rotation.y = .08; flashlightH.visible = false; cam.add(flashlightH);
const flashlightL = new T.SpotLight(0xfff1c2, 0, 42, .48, .42, 1.6), flashTarget = new T.Object3D(); flashlightL.position.set(-.42, -.18, -.42); flashTarget.position.set(-.42, -.05, -7); cam.add(flashlightL, flashTarget); flashlightL.target = flashTarget;
const weatherMeterT = new T.Group(); weatherMeterT.position.set(1.3, 1.17, -5); weatherMeterT.rotation.y = -.12; cab.add(weatherMeterT);
const wmBody = M(0x252b2f, .45, .55), wmScreenM = M(0xd9e6dd, .18, .05), wmDark = M(0x111417, .35, .6);
box(.45, .72, .18, wmBody, 0, .22, 0, weatherMeterT); box(.31, .22, .028, wmScreenM, 0, .38, -.102, weatherMeterT);
box(.32, .06, .16, wmDark, 0, -.14, -.03, weatherMeterT); const imp = new T.Group(); imp.position.set(0, .67, 0); weatherMeterT.add(imp);
for (const a of [0, 2.0944, 4.1888]) { const arm = box(.025, .025, .28, wmDark, 0, 0, .13, imp); arm.rotation.y = a }
box(.03, .3, .03, wmDark, .17, .52, 0, weatherMeterT); for (const x of [-.1, 0, .1]) box(.05, .03, .02, M(0x8fd2ae, .4, .1), x, .15, -.105, weatherMeterT); for (const x of [-.17, .17]) box(.06, .03, .14, M(0x0c0e0f, 1), x, -.19, -.03, weatherMeterT); const weatherMeterH = weatherMeterT.clone(); weatherMeterH.position.set(.23, -.2, -.47); weatherMeterH.rotation.y = .06; weatherMeterH.visible = false; cam.add(weatherMeterH);
const radioT = new T.Group(); radioT.position.set(-2.77, .76, -5.17); cab.add(radioT);
const radioBody = M(0x1b2424, .62, .35), radioScreen = M(0x91a78f, .2, .05);
box(.75, .42, .22, radioBody, 0, 0, 0, radioT); box(.28, .13, .025, radioScreen, -.12, .07, -.125, radioT);
for (let i = 0; i < 3; i++)box(.025, .025, .025, M(i == 0 ? 0xcc3322 : 0x58635f, .25, .25), .23 - i * .08, .13, -.13, radioT);
const ant = new T.Mesh(new T.CylinderGeometry(.018, .018, .42, 8), radioBody); ant.position.set(.29, .39, 0); ant.rotation.z = -.16; radioT.add(ant);
radioT.userData.decorative = true;
// TAREFAS DO GUARDA FLORESTAL
const rangerTasks = new T.Group(), debrisTasks = [], rangerSigns = [];
scene.add(rangerTasks);
function makeTaskLog(x, z, i) {
  const g = new T.Group(), bm = M(0x5a3824, .95), dkm = M(0x2a1a12, .9), y = H(x, z) + .26;
  g.position.set(x, y, z);
  const log = new T.Mesh(new T.CylinderGeometry(.18, .25, 2.2, 10), bm); log.rotation.z = Math.PI / 2; log.rotation.y = rnd(-.25, .25); log.castShadow = log.receiveShadow = true; g.add(log);
  const branch = new T.Mesh(new T.CylinderGeometry(.06, .09, .8, 7), dkm); branch.rotation.z = 1.05; branch.rotation.y = -.4; branch.position.set(.45, .1, 0); branch.castShadow = branch.receiveShadow = true; g.add(branch);
  const leaf = new T.Mesh(new T.ConeGeometry(.18, .55, 7), M(0x2e4d27, 1)); leaf.position.set(-.55, .2, .08); leaf.castShadow = true; g.add(leaf);
  rangerTasks.add(g); debrisTasks.push({ g, x, z, done: false, id: i });
}
[35, 85, 150, 225, 315].forEach((x, i) => makeTaskLog(x, rz(x) + rnd(-2.5, 2.5), i));

function makeRangerSign(x, z, title, sub, rot = 0) {
  const g = new T.Group(), postM = M(0x5b452f, .95), boardM = M(0x6b4a2a, .9);
  g.position.set(x, H(x, z), z);
  box(.14, 2.1, .14, postM, 0, 1.05, 0, g);
  const texSign = tex((c, w, h) => {
    c.fillStyle = '#4b3622'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d7c39a'; c.lineWidth = 7; c.strokeRect(5, 5, w - 10, h - 10);
    c.fillStyle = '#efe5ca'; c.textAlign = 'center'; c.font = 'bold 24px system-ui'; c.fillText(title, w / 2, 62);
    c.font = '16px system-ui'; c.fillText(sub, w / 2, 104); c.font = '13px system-ui'; c.fillText('U.S. FOREST SERVICE', w / 2, 140);
  }, 256, 160);
  const b = new T.Mesh(new T.BoxGeometry(1.9, 1.05, .12), boardM); b.castShadow = b.receiveShadow = true;
  const face = new T.Mesh(new T.PlaneGeometry(1.78, .94), new T.MeshStandardMaterial({ map: texSign, roughness: .9 })); face.position.set(0, 0, .067);
  const sb = new T.Group(); sb.position.y = 1.95; sb.rotation.y = rot; sb.add(b, face); g.add(sb); rangerTasks.add(g); rangerSigns.push({ g, x, z, done: false, title });
}
makeRangerSign(52, rz(52) + 5.6, 'TRAIL ETIQUETTE', 'Stay on marked trail', .08);
makeRangerSign(155, rz(155) - 5.6, 'WILDLIFE AREA', 'Keep your distance', -.12);
makeRangerSign(285, rz(285) + 5.4, 'FIRE DANGER', 'Report smoke by radio', .04);

const binocularStation = new T.Group(); binocularStation.position.set(-3.35, .15, -1.22);
(function() {
  const bm = M(0x34393c, .5, .65), dm = M(0x151719, .45, .8), lens = M(0x6a8e9d, .18, .45);
  box(.12, 1.05, .12, dm, 0, .35, 0, binocularStation); const head = new T.Group(); head.position.y = .9; binocularStation.add(head);
  for (const x of [-.13, .13]) { const body = new T.Mesh(new T.CylinderGeometry(.075, .09, .45, 12), bm); body.rotation.x = Math.PI / 2; body.position.set(x, 0, 0); head.add(body); const gl = new T.Mesh(new T.CylinderGeometry(.055, .07, .04, 12), lens); gl.rotation.x = Math.PI / 2; gl.position.set(x, 0, -.23); head.add(gl) }
})();
cab.add(binocularStation);
{
  const W_ = wood, mt = M(0x1b1d1f, .5, .6);
  box(1.9, .3, 3.2, W_, 3.2, .15, -3.8, cab); box(1.8, .22, 3, M(0x8a93a0, .95), 3.2, .41, -3.8, cab); box(1.84, .12, 1.7, M(0x5c2f2a, 1), 3.2, .56, -3.3, cab); box(1.1, .14, .5, M(0xe8e4dc, 1), 3.2, .58, -5.05, cab);
  box(3.2, .02, 2.4, M(0x6b3a2f, 1), 0, .02, -1.3, cab); box(2.8, .025, 2, M(0xb08a52, 1), 0, .03, -1.3, cab);
  const st = new T.Mesh(new T.CylinderGeometry(.34, .38, .95, 20), mt); st.position.set(3.5, .45, 1.5); st.castShadow = true; cab.add(st);
  const pp = new T.Mesh(new T.CylinderGeometry(.07, .07, 1.5, 10), mt); pp.position.set(3.5, 1.7, 1.5); cab.add(pp);
  box(.55, .06, .55, W_, -3.1, .5, -3.9, cab); box(.55, .6, .06, W_, -3.1, .85, -3.6, cab); box(.06, .5, .06, W_, -3.1, .25, -3.9, cab);
  const bulb = new T.Mesh(new T.SphereGeometry(.09, 12, 8), new T.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffb060, emissiveIntensity: 2 })); bulb.position.set(0, 2.3, -1.3); cab.add(bulb); box(.01, .35, .01, mt, 0, 2.47, -1.3, cab)
}

function rangerInteraction() {
  if (campInteract()) return true;
  if (S.mode != 'foot') return false;
  for (const D of debrisTasks) {
    if (D.done) continue;
    if (S.pos.distanceTo(new T.Vector3(D.x, H(D.x, D.z), D.z)) < 2.8) {
      D.done = true; S.taskDebris++; S.score += 40; scene.remove(D.g); blip(520, .09, 'square', .06); toast('🧹 Detrito removido da trilha. +40', 3200); return true;
    }
  }
  for (const Q of rangerSigns) {
    if (Q.done) continue;
    if (S.pos.distanceTo(new T.Vector3(Q.x, H(Q.x, Q.z) + 1.2, Q.z)) < 2.7) {
      Q.done = true; S.taskSigns++; S.score += 20; blip(760, .08); toast('🪧 Placa verificada: ' + Q.title + ' · +20', 3200); return true;
    }
  }
  return false;
}
function toggleBinoc() {
  if (S.mode != 'tower') return;
  const wp = binocularStation.getWorldPosition(new T.Vector3());
  if (S.pos.distanceTo(wp) > 3.2) { toast('Aproxime-se da estação de binóculos.', 2500); return }
  S.binoc = !S.binoc; S.rm = 0; blip(S.binoc ? 1100 : 500, .1, 'sine', .07);
  toast(S.binoc ? '🔭 Binóculos ativados — procure fumaça e vida selvagem.' : 'Binóculos guardados.', 2600);
}
function checkWildlifeReport() {
  if (!S.binoc || S.mode != 'tower' || S.wildlifeDone) return false;
  const o = cam.getWorldPosition(new T.Vector3()), f = cam.getWorldDirection(new T.Vector3());
  const v = new T.Vector3(B.x, H(B.x, B.z) + 1.7, B.z).sub(o), d = v.length(), dot = Math.max(-1, Math.min(1, v.normalize().dot(f)));
  if (d < 360 && Math.acos(dot) < Math.max(.045, Math.atan(18 / d))) { S.wildlifeDone = true; S.score += 120; blip(980, .16); toast('🦌 Vida selvagem monitorada e registrada pelo rádio. +120', 4500); return true }
  return false;
}

// CARRO (picape do Serviço Florestal)
const truck = new T.Group(), tv = new T.Group(), wheels = [], hl = [], cabI = {}; truck.rotation.order = 'YXZ'; truck.add(tv); scene.add(truck);
(function() {
  const g = M(0x2c5a3a, .3, .5), wh = M(0xeeeeea, .4), em = (c) => new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.2 });
  // chassi (mais estreito que a carroceria p/ evitar z-fighting) — topo em y=.9
  box(1.9, .4, 5.2, dk, 0, .7, 0, tv);
  // capô (y .85–1.5) e cabine (y .88–1.95, z -1.15..0.9 encostando na caçamba, sem vãos)
  box(2.02, .65, 1.6, g, 0, 1.175, -1.85, tv);
  // ═══ CABINE OCA (dá para entrar com a câmera interna — tecla C) ═══
  const ib = (w, h, d, m, x, y, z) => { const o = box(w, h, d, m, x, y, z, tv); o.castShadow = false; return o }, pm = (c, r = .9) => new T.MeshStandardMaterial({ color: c, roughness: r }),
    trim = pm(0x6a5a48), dashM = pm(0x24211e, .7), seatM = pm(0x5b4636, .95), liner = pm(0xb9ae9a, .95), floorM = pm(0x1c1a18, 1),
    gm = new T.MeshStandardMaterial({ color: 0x9fc4d4, roughness: .05, metalness: .1, transparent: true, opacity: .2, depthWrite: false }),
    gl = (w, h, d, x, y, z) => { const o = box(w, h, d, gm, x, y, z, tv); o.castShadow = o.receiveShadow = false; return o };
  // paredes da cabine (laterais, painel corta-fogo, traseira) + piso — y .88–1.6
  box(.12, .72, 2.05, g, .94, 1.24, -.125, tv); box(.12, .72, 2.05, g, -.94, 1.24, -.125, tv); box(1.76, .72, .12, g, 0, 1.24, -1.09, tv); box(1.76, .72, .12, g, 0, 1.24, .84, tv); ib(1.76, .1, 1.9, floorM, 0, .93, -.125);
  // forro interno das portas e traseira
  ib(.03, .62, 1.7, trim, .865, 1.28, -.1); ib(.03, .62, 1.7, trim, -.865, 1.28, -.1); ib(1.7, .55, .03, trim, 0, 1.3, .765);
  // painel, quadro de instrumentos (com ponteiro de velocidade) e rádio
  ib(1.76, .3, .55, dashM, 0, 1.5, -.755); ib(.6, .12, .14, dashM, -.45, 1.71, -.75);
  for (const x of [-.62, -.28]) { const d = new T.Mesh(new T.CylinderGeometry(.055, .055, .01, 20).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ color: 0x222222, emissive: 0xffa040, emissiveIntensity: .5 })); d.position.set(x, 1.71, -.673); tv.add(d) }
  cabI.needle = new T.Group(); cabI.needle.position.set(-.62, 1.71, -.68); { const nd = new T.Mesh(new T.BoxGeometry(.006, .05, .004), em(0xff2200)); nd.position.y = .025; cabI.needle.add(nd) } tv.add(cabI.needle);
  ib(.32, .09, .04, floorM, 0, 1.5, -.465); ib(.12, .025, .01, em(0x33ff88), 0, 1.52, -.443);
  // volante (gira com a direção) + coluna
  { const sg = new T.Group(), rim = new T.Group(); sg.position.set(-.45, 1.55, -.4); sg.rotation.x = -.95; sg.add(rim);
    rim.add(new T.Mesh(new T.TorusGeometry(.19, .022, 8, 28), floorM)); const sp2 = new T.Mesh(new T.BoxGeometry(.03, .18, .03), floorM); sp2.position.y = -.09; rim.add(new T.Mesh(new T.BoxGeometry(.36, .03, .03), floorM), sp2, new T.Mesh(new T.CylinderGeometry(.05, .05, .04, 14).rotateX(Math.PI / 2), floorM));
    const col = new T.Mesh(new T.CylinderGeometry(.03, .03, .3, 8).rotateX(Math.PI / 2), floorM); col.position.z = -.15; sg.add(col); tv.add(sg); cabI.rim = rim }
  // bancos, console e câmbio
  for (const sx of [-.45, .45]) { ib(.72, .16, .66, seatM, sx, 1.06, .27); ib(.72, .7, .13, seatM, sx, 1.43, .6); ib(.3, .2, .1, seatM, sx, 1.9, .6) }
  ib(.16, .16, 1, floorM, 0, 1.06, -.2); ib(.03, .25, .03, floorM, 0, 1.26, -.2); ib(.07, .07, .07, trim, 0, 1.4, -.2);
  // teto, forro, colunas e vidros
  box(2.04, .08, 2.1, g, 0, 2.5, -.125, tv); ib(1.8, .03, 1.95, liner, 0, 2.445, -.125);
  for (const sx of [-1, 1]) for (const pz of [-1.1, .85]) box(.1, .86, .1, g, sx * .95, 2.03, pz, tv);
  gl(1.8, .86, .03, 0, 2.03, -1.12); gl(1.8, .86, .03, 0, 2.03, .84); gl(.03, .86, 1.8, .97, 2.03, -.125); gl(.03, .86, 1.8, -.97, 2.03, -.125);
  // retrovisor interno, espelhos externos e maçanetas
  ib(.34, .09, .03, dk, 0, 2.3, -1.0); for (const sx of [-1, 1]) { box(.1, .22, .16, dk, sx * 1.16, 1.85, -.95, tv); box(.16, .03, .03, dk, sx * 1.08, 1.8, -1.0, tv); box(.03, .04, .2, steel, sx * 1.01, 1.5, .35, tv) }
  cabI.light = new T.PointLight(0xffe2b8, 0, 5, 2); cabI.light.position.set(0, 2.3, -.1); tv.add(cabI.light);
  // caçamba: piso, laterais, frente e traseira — todas encostadas/sobrepostas
  box(1.94, .14, 1.9, dk, 0, .95, 1.9, tv); box(.1, .6, 1.9, g, .95, 1.25, 1.9, tv); box(.1, .6, 1.9, g, -.95, 1.25, 1.9, tv); box(1.98, .6, .1, g, 0, 1.25, 2.85, tv); box(1.98, .6, .1, g, 0, 1.25, .95, tv);
  // para-choques, faixa branca e entrada de ar apoiada no capô (antes flutuava em y=1.95)
  box(2.1, .3, .3, dk, 0, .7, -2.75, tv); box(2.1, .3, .3, dk, 0, .7, 2.85, tv); box(2.04, .18, 3.55, wh, 0, 1.32, .725, tv); box(1.2, .1, .5, dk, 0, 1.53, -2.0, tv);
  box(.5, .14, .25, em(0xff2200), -.3, 2.62, -.2, tv); box(.5, .14, .25, em(0x2244ff), .3, 2.62, -.2, tv);
  for (const s of [-1, 1]) { box(.4, .25, .05, em(0xfff2cc), s * .7, 1.12, -2.67, tv); box(.3, .2, .05, em(0xaa0000), s * .8, 1.15, 2.9, tv); const sp = new T.SpotLight(0xfff0d0, 0, 110, .5, .5); sp.position.set(s * .7, 1.1, -2.5); sp.target.position.set(s * .7, .4, -30); tv.add(sp, sp.target); hl.push(sp) }
  for (const [x, z] of [[-1, -1.7], [1, -1.7], [-1, 1.5], [1, 1.5]]) { const p = new T.Group(); p.position.set(x, .43, z); const m = new T.Mesh(new T.CylinderGeometry(.43, .43, .3, 22).rotateZ(Math.PI / 2), dk); m.castShadow = true; const h = new T.Mesh(new T.CylinderGeometry(.22, .22, .32, 12).rotateZ(Math.PI / 2), steel); m.add(h); p.add(m); tv.add(p); wheels.push({ p, m, f: z < 0 }) }
})();
const tr = { x: HX, z: 42, yaw: 0, v: 0, st: 0, ly: 0, cock: 0, L: 0 };
// URSO
const bear = new T.Group(), bv = new T.Group(); bear.add(bv); scene.add(bear); const legs = [];
(function() {
  const bm = M(0x4a3020, 1); sph(.7, 1, .95, 1.7, 0, 1.05, 0, bm, bv); sph(.45, 1, .8, 1, 0, 1.6, -.45, bm, bv); sph(.34, 1, .9, 1.1, 0, 1.2, -1.35, bm, bv); sph(.16, 1, .8, 1.4, 0, 1.1, -1.68, M(0x8a6a4a), bv); sph(.05, 1, 1, 1, 0, 1.16, -1.9, dk, bv); sph(.09, 1, 1, .5, .2, 1.5, -1.3, bm, bv); sph(.09, 1, 1, .5, -.2, 1.5, -1.3, bm, bv);
  for (const [x, z] of [[-.4, -.65], [.4, -.65], [-.4, .7], [.4, .7]]) { const p = new T.Group(); p.position.set(x, .85, z); const l = new T.Mesh(new T.CylinderGeometry(.17, .12, .85, 8), bm); l.position.y = -.42; l.castShadow = true; p.add(l); bv.add(p); legs.push(p) }
})();
const B = { x: -75, z: -55, tx: -75, tz: -55, fl: 0, w: 0, ph: 0, yaw: 0 };
// FUMAÇA / INCÊNDIOS
const smokeT = blob('255,255,255'), glowT = blob('255,150,40'), flameT = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d'); g.clearRect(0, 0, 128, 256); const r = g.createRadialGradient(64, 150, 8, 64, 150, 72); r.addColorStop(0, 'rgba(255,248,210,1)'); r.addColorStop(.2, 'rgba(255,210,70,.95)'); r.addColorStop(.55, 'rgba(255,92,18,.72)'); r.addColorStop(1, 'rgba(120,20,0,0)'); g.fillStyle = r; g.fillRect(0, 40, 128, 190); for (let i = 0; i < 11; i++) { g.beginPath(); const x = rnd(20, 108), y = rnd(35, 155), w = rnd(7, 22), h = rnd(35, 105); g.moveTo(x, y + h); g.bezierCurveTo(x - w, y + h * .55, x + w, y + h * .3, x + rnd(-4, 4), y); g.bezierCurveTo(x + w * .55, y + h * .4, x + w * .65, y + h * .7, x, y + h); g.fillStyle = `rgba(255,${rnd(70, 220) | 0},${rnd(10, 55) | 0},${rnd(.16, .48)})`; g.fill() } const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t })(), fires = [], puffs = [];
const FIRE_POOL = [0, 1].map(() => { const l = new T.PointLight(0xff7b2b, 0, 38, 2); scene.add(l); return l });
function spawnFire(x, z) {
  const d0 = Math.hypot(x, z); if (d0 < 175) return false;
  const g = new T.Group(), ss = [], fs = []; const y = H(x, z); g.position.set(x, y, z);
  for (let i = 0; i < 16; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: smokeT, color: 0x343434, transparent: true, depthWrite: false, opacity: 0 })); g.add(s); ss.push(s) }
  for (let i = 0; i < 12; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: flameT, color: i % 3 == 0 ? 0xfff2b0 : i % 3 == 1 ? 0xff7b18 : 0xff3b08, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: 0.82 })); g.add(s); fs.push(s) }
  const gl = new T.Sprite(new T.SpriteMaterial({ map: glowT, color: 0xff7a28, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); gl.scale.set(20, 20, 1); gl.position.y = 3; g.add(gl);
  const fl = FIRE_POOL.pop() || { intensity: 0, position: new T.Vector3() }; fl.position.set(0, 3.2, 0); if (fl.isLight) g.add(fl);
  scene.add(g); fires.push({ g, ss, fs, gl, fl, x, z, y, age: 0, out: 0, lf: 1 });
  blip(1300, .12, 'sine', .15); setTimeout(() => blip(1300, .12, 'sine', .15), 220); toast('📻 Rádio: possível ignição na região. Procure fumaça e reporte (T).', 6000); return true
}
function puff(p, c, s) { const m = new T.Sprite(new T.SpriteMaterial({ map: smokeT, color: c, transparent: true, depthWrite: false, opacity: .7 })); m.position.copy(p); scene.add(m); puffs.push({ m, a: 0, s }) }
// ═══ ACAMPAMENTOS ILEGAIS ═══
function spot(a, b, rd = 14) { for (let n = 0; n < 500; n++) { const t = rnd(0, 6.283), r = rnd(a, b), x = Math.cos(t) * r, z = Math.sin(t) * r; if (fbm(x * .025, z * .025) < .3 && !(x > 0 && Math.abs(z - rz(x)) < rd) && Math.abs(H(x + 3, z) - H(x - 3, z)) < 2 && Math.abs(H(x, z + 3) - H(x, z - 3)) < 2) return [x, z] } return [a + 40, a + 40] }
const CAMP = [], WL = [], cpG = new T.Group(); scene.add(cpG);
(function() {
  const tc = [0xc9622a, 0x2f5f9a, 0x6a8a3a, 0xb8a030], st = M(0x777770, .95), lg = M(0x3a2414, 1), bag = M(0x151515, .9);
  for (let i = 0; i < 4; i++) {
    let x, z, n = 0; do { [x, z] = spot(120, 330, 16) } while (CAMP.some(c => Math.hypot(c.x - x, c.z - z) < 90) && ++n < 40);
    const g = new T.Group(); g.position.set(x, H(x, z), z); g.rotation.y = rnd(0, 6.283);
    const t = new T.Mesh(new T.CylinderGeometry(1.2, 1.2, 2.6, 3), M(tc[i], .85)); t.rotation.x = -Math.PI / 2; t.position.set(-2, .6, 0); t.castShadow = true; g.add(t);
    for (let k = 0; k < 8; k++) { const a = k * .785; sph(.13, 1, .8, 1, 1.6 + Math.cos(a) * .5, .1, .4 + Math.sin(a) * .5, st, g) }
    for (const r of [.5, -.5]) { const l = new T.Mesh(new T.CylinderGeometry(.06, .06, .7, 6), lg); l.rotation.z = 1.4; l.rotation.y = r; l.position.set(1.6, .14, .4); g.add(l) }
    box(.7, .4, .45, M(0x2a5aa8, .5), .3, .2, 1.8, g); box(.4, .5, .4, bag, -1, .25, 2, g); box(.35, .4, .35, bag, -.5, .2, 2.2, g); box(1, .3, .3, wood, 1.6, .15, 1.6, g);
    const gl = new T.Sprite(new T.SpriteMaterial({ map: glowT, color: 0xff8a30, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); gl.scale.set(1.8, 1.8, 1); gl.position.set(1.6, .5, .4); g.add(gl);
    cpG.add(g); g.updateMatrixWorld(true); const w = gl.getWorldPosition(new T.Vector3()); CAMP.push({ x, z, g, gl, fx: w.x, fy: w.y, fz: w.z, done: 0, seen: 0, t: rnd(0, .4) })
  }
})();
function campInteract() { if (S.mode != 'foot') return false; for (const c of CAMP) { if (c.done || Math.hypot(S.pos.x - c.x, S.pos.z - c.z) > 6) continue; c.done = 1; cpG.remove(c.g); S.score += 80; S.preventedCamps++; blip(600, .1, 'square', .06); setTimeout(() => blip(800, .1, 'square', .06), 120); toast('⛺ Acampamento ilegal multado e desmontado. Fogueira apagada. +80', 4200); return true } return false }
// ═══ VIDA SELVAGEM (cervos em manadas, coelhos e raposas) ═══
function mkAnimal(k, x, z, hx, hz) {
  const g = new T.Group(), v = new T.Group(), legs = [], bm = M({ deer: 0x9a6a3c, fox: 0xc8621e, rabbit: 0x8a7a66 }[k], .9), wt = M(0xeeeae0, .9), bk = M(0x1a1410, .9); g.add(v); scene.add(g);
  const lg = (pts, py, h, r) => pts.forEach(([a, b]) => { const q = new T.Group(); q.position.set(a, py, b); const l = new T.Mesh(new T.CylinderGeometry(r, r * .7, h, 6), bm); l.position.y = -h / 2; l.castShadow = true; q.add(l); v.add(q); legs.push(q) });
  if (k == 'deer') { sph(.5, .75, .75, 1.7, 0, 1.15, 0, bm, v); sph(.2, .8, 1.7, .8, 0, 1.6, -.75, bm, v); sph(.17, .8, .8, 1.5, 0, 1.95, -1.05, bm, v); sph(.05, 1, 1, 1, 0, 1.9, -1.35, bk, v); sph(.12, .4, 1.5, .6, .13, 2.15, -.95, bm, v); sph(.12, .4, 1.5, .6, -.13, 2.15, -.95, bm, v); sph(.09, 1, 1, .6, 0, 1.2, .88, wt, v); lg([[-.22, -.55], [.22, -.55], [-.22, .6], [.22, .6]], .85, .85, .06) }
  else if (k == 'fox') { sph(.22, .8, .8, 2.1, 0, .45, 0, bm, v); sph(.13, .9, .9, 1.4, 0, .55, -.5, bm, v); sph(.03, 1, 1, 1, 0, .53, -.72, bk, v); sph(.05, .6, 1.6, .6, .06, .72, -.45, bm, v); sph(.05, .6, 1.6, .6, -.06, .72, -.45, bm, v); sph(.14, .8, .8, 2.4, 0, .45, .6, bm, v); sph(.07, .8, .8, 1.2, 0, .45, .88, wt, v); lg([[-.1, -.2], [.1, -.2], [-.1, .25], [.1, .25]], .3, .3, .035) }
  else { sph(.15, .9, .9, 1.5, 0, .2, 0, bm, v); sph(.09, 1, 1, 1.2, 0, .3, -.2, bm, v); sph(.03, 1, 4, .6, .04, .45, -.2, bm, v); sph(.03, 1, 4, .6, -.04, .45, -.2, bm, v); sph(.05, 1, 1, 1, 0, .2, .25, wt, v) }
  WL.push({ k, g, v, legs, x, z, hx, hz, tx: x, tz: z, yaw: rnd(0, 6.283), ph: 0, w: rnd(0, 6), fl: 0, r: { deer: 30, fox: 22, rabbit: 14 }[k], walk: { deer: 1.6, fox: 1.8, rabbit: 1 }[k], run: { deer: 11, fox: 8, rabbit: 9 }[k] })
}
for (let h = 0; h < 2; h++) { const [a, b] = spot(60, 380, 10); for (let i = 0; i < 5; i++)mkAnimal('deer', a + rnd(-6, 6), b + rnd(-6, 6), a, b) }
for (let i = 0; i < 12; i++) { const [a, b] = spot(40, 400, 8); mkAnimal('rabbit', a, b, a, b) } for (let i = 0; i < 3; i++) { const [a, b] = spot(80, 420, 8); mkAnimal('fox', a, b, a, b) }
function wlU(dt) {
  const px = S.mode == 'truck' ? tr.x : S.pos.x, pz = S.mode == 'truck' ? tr.z : S.pos.z, fast = S.mode == 'truck' && Math.abs(tr.v) > 5;
  for (const a of WL) {
    const dx = a.x - px, dz = a.z - pz, d = Math.hypot(dx, dz); a.g.visible = d < 420; if (d > 420) continue; let sp = 0, mx, mz; if (d < a.r * (fast ? 1.8 : 1)) a.fl = 4; a.fl = Math.max(0, a.fl - dt);
    if (a.fl > 0) { const l = d || 1; mx = dx / l; mz = dz / l; sp = a.run } else if (a.w > 0) a.w -= dt; else { mx = a.tx - a.x; mz = a.tz - a.z; const l = Math.hypot(mx, mz); if (l < 1.5) { a.w = rnd(3, 10); a.tx = a.hx + rnd(-25, 25); a.tz = a.hz + rnd(-25, 25) } else { mx /= l; mz /= l; sp = a.walk } }
    if (sp) { let df = Math.atan2(-mx, -mz) - a.yaw; df = Math.atan2(Math.sin(df), Math.cos(df)); a.yaw += df * Math.min(1, dt * (a.fl > 0 ? 6 : 3)); a.x -= Math.sin(a.yaw) * sp * dt; a.z -= Math.cos(a.yaw) * sp * dt; a.ph += dt * sp * (a.k == 'rabbit' ? 2.2 : 1.8) }
    const pt = { x: a.x, z: a.z }; push(pt, .6); a.x = Math.max(-480, Math.min(480, pt.x)); a.z = Math.max(-480, Math.min(480, pt.z)); a.g.position.set(a.x, H(a.x, a.z), a.z); a.g.rotation.y = a.yaw;
    a.legs.forEach((l, i) => l.rotation.x = sp ? Math.sin(a.ph + (i % 2 ? 0 : Math.PI) + (i > 1 ? Math.PI / 2 : 0)) * (sp > 3 ? .8 : .4) : l.rotation.x * .9); a.v.position.y = a.k == 'rabbit' && sp ? Math.abs(Math.sin(a.ph * 1.6)) * (sp > 3 ? .35 : .1) : 0
  }
}
// ═══ CELULAR: P abre · 7 GPS · 8 Sensor · Backspace volta ═══
const PH = { on: 0, app: 0, t: 0, bt: 0 }, pc = document.createElement('canvas'); pc.width = 230; pc.height = 400; pc.className = 'h'; pc.style.cssText = 'bottom:16px;left:16px;display:none'; document.body.appendChild(pc);
const pg = pc.getContext('2d'), PR = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath() };
const dirN = (dx, dz) => ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(((Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360) / 45) % 8];
function near(l, x, z) { let b = null, bd = 1e9; for (const o of l) { const d = Math.hypot(o.x - x, o.z - z); if (d < bd) { bd = d; b = o } } return b ? { o: b, d: bd } : null }
function phoneKey(c) {
  if (c == 'KeyP') { PH.on ^= 1; PH.app = 0; pc.style.display = PH.on ? 'block' : 'none'; blip(700, .05, 'sine', .05) }
  else if (PH.on) { if (c == 'Digit7') PH.app = 1; else if (c == 'Digit8') PH.app = 2; else if (c == 'Digit9' || c == 'Digit0') toast('📵 Aplicativo em breve', 1800); else if (c == 'Backspace') PH.app = 0 }
}
function phoneDraw() {
  const g = pg, P = S.mode == 'truck' ? { x: tr.x, z: tr.z } : { x: S.pos.x, z: S.pos.z }, f = cam.getWorldDirection(new T.Vector3()), fl = Math.hypot(f.x, f.z) || 1, fx = f.x / fl, fz = f.z / fl, rx = -fz, ry = fx;
  g.clearRect(0, 0, 230, 400); g.fillStyle = '#0b0d10'; PR(g, 0, 0, 230, 400, 26); g.fill(); g.fillStyle = '#14202a'; PR(g, 8, 8, 214, 384, 20); g.fill();
  g.fillStyle = '#cde'; g.font = 'bold 12px system-ui'; g.textAlign = 'left'; g.fillText(String(Math.floor(hour)).padStart(2, '0') + ':' + String(Math.floor(hour % 1 * 60)).padStart(2, '0'), 22, 28); g.textAlign = 'right'; g.fillText('📶 🔋 87%', 210, 28);
  const AF = fires.filter(o => !o.out), AK = CAMP.filter(o => !o.done), nf = near(AF, P.x, P.z), nc = near(AK, P.x, P.z), na = near(WL, P.x, P.z), nb = near([B], P.x, P.z), fm = n => n ? Math.round(n.d) + ' m ' + dirN(n.o.x - P.x, n.o.z - P.z) : '—';
  g.textAlign = 'center';
  if (PH.app == 0) { [['📍', 'GPS', '7', 1], ['📡', 'Sensor', '8', 1], ['📷', 'Câmera', '9', 0], ['📻', 'Rádio', '0', 0]].forEach((a, i) => { const x = 24 + i % 2 * 94, y = 60 + Math.floor(i / 2) * 110; g.fillStyle = a[3] ? '#2c5a3a' : '#2a2f33'; PR(g, x, y, 84, 84, 16); g.fill(); g.globalAlpha = a[3] ? 1 : .45; g.font = '34px system-ui'; g.fillStyle = '#fff'; g.fillText(a[0], x + 42, y + 46); g.font = '12px system-ui'; g.fillText(a[1] + ' [' + a[2] + ']', x + 42, y + 68); g.globalAlpha = 1 }); g.fillStyle = '#89a'; g.font = '11px system-ui'; g.fillText('P fecha · Câmera e Rádio: em breve', 115, 300) }
  else if (PH.app == 1) {
    g.fillStyle = '#fff'; g.font = 'bold 14px system-ui'; g.fillText('📍 GPS · Patrulha', 115, 52); const cx = 115, cy = 160, R0 = 96, k = R0 / 300, w2 = (x, z) => { const dx = x - P.x, dz = z - P.z; return [cx + (dx * rx + dz * ry) * k, cy - (dx * fx + dz * fz) * k] };
    g.save(); g.beginPath(); g.arc(cx, cy, R0, 0, 6.283); g.clip(); g.fillStyle = '#1d2b1d'; g.fillRect(0, 0, 230, 400); g.strokeStyle = '#3a5a3a'; g.lineWidth = 1; for (const r of [32, 64, 96]) { g.beginPath(); g.arc(cx, cy, r, 0, 6.283); g.stroke() }
    g.strokeStyle = '#8a7a5a'; g.lineWidth = 2; g.beginPath(); for (let x = 8; x < 490; x += 20) { const q = w2(x, rz(x)); x == 8 ? g.moveTo(q[0], q[1]) : g.lineTo(q[0], q[1]) } g.stroke();
    let q = w2(0, 0); g.fillStyle = '#ccc'; g.beginPath(); g.moveTo(q[0], q[1] - 5); g.lineTo(q[0] + 4, q[1] + 3); g.lineTo(q[0] - 4, q[1] + 3); g.fill(); g.fillStyle = '#ccc'; g.font = 'bold 9px system-ui'; g.fillText('T11', q[0], q[1] + 13); gpsT12(g, w2, cx, cy, R0); gpsHome(g, w2, cx, cy, R0);
    if (S.mode != 'truck') { q = w2(tr.x, tr.z); g.fillStyle = '#4cf'; g.fillRect(q[0] - 3, q[1] - 3, 6, 6) }
    for (const o of AF) { q = w2(o.x, o.z); g.fillStyle = '#ff6a20'; g.beginPath(); g.arc(q[0], q[1], 5 + Math.sin(tt * 6) * 1.5, 0, 6.283); g.fill(); g.strokeStyle = '#f33'; g.lineWidth = 1.5; g.stroke() }
    for (const o of AK) { q = w2(o.x, o.z); g.fillStyle = '#ffd23a'; g.beginPath(); g.moveTo(q[0], q[1] - 5); g.lineTo(q[0] + 5, q[1] + 4); g.lineTo(q[0] - 5, q[1] + 4); g.fill() }
    for (const o of WL) { q = w2(o.x, o.z); g.fillStyle = o.k == 'deer' ? '#6f6' : '#bfb'; g.beginPath(); g.arc(q[0], q[1], o.k == 'deer' ? 3 : 2, 0, 6.283); g.fill() }
    q = w2(B.x, B.z); g.fillStyle = '#8a4a20'; g.beginPath(); g.arc(q[0], q[1], 4, 0, 6.283); g.fill(); g.strokeStyle = '#f55'; g.lineWidth = 1; g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(cx, cy - 6); g.lineTo(cx + 4, cy + 5); g.lineTo(cx - 4, cy + 5); g.fill(); g.restore(); g.strokeStyle = '#5a7'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, R0, 0, 6.283); g.stroke(); g.fillStyle = '#f66'; g.font = 'bold 12px system-ui'; g.fillText('N', cx - fx * 106, cy + fz * 106 + 4);
    g.textAlign = 'left'; g.fillStyle = '#cde'; g.font = '12px system-ui'; g.fillText('🔥 Incêndio: ' + fm(nf), 20, 290); g.fillText('⛺ Acampamento (' + AK.length + '): ' + fm(nc), 20, 310); g.fillText('🦌 Fauna: ' + fm(na), 20, 330); g.fillText('🐻 Urso: ' + fm(nb), 20, 350); g.fillText('🗼 Torre 12: ' + (T12.ok ? fm({ o: T12, d: Math.hypot(T12.x - P.x, T12.z - P.z) }) : 'carregando…'), 20, 366); g.fillStyle = '#89a'; g.font = '10px system-ui'; g.fillText('🔥 fogo  ▲ acamp.  ● fauna  ■ picape  ◆ torre  Backspace: início', 20, 388)
  }
  else if (PH.app == 2) {
    g.fillStyle = '#fff'; g.font = 'bold 14px system-ui'; g.fillText('📡 Sensor Ambiental', 115, 52); const tp = W.t + 5 * Math.sin((hour - 9) / 24 * 6.283) - (1 - dayF) * 2, hm = Math.round(Math.min(99, Math.max(15, 70 - W.t * 1.3 + W.r * 30 + W.f * 25 + W.c * 10 + W.s * 10))), dg = Math.max(0, Math.min(1, (W.t - 2) / 28)) * (1 - W.r) * (1 - W.s) * (1 - W.c * .3);
    g.textAlign = 'left'; g.fillStyle = '#cde'; g.font = '13px system-ui'; g.fillText('🌡️ ' + tp.toFixed(1) + ' °C   💧 ' + hm + ' %', 20, 82); g.fillText('🌬️ ' + (W.w * 45).toFixed(0) + ' km/h   🔥 risco ' + Math.round(dg * 100) + '%', 20, 102);
    const bar = (y, lab, n, rng, col) => { const sg = n ? Math.max(0, 1 - n.d / rng) : 0; g.fillStyle = '#cde'; g.font = '12px system-ui'; g.fillText(lab + (sg > 0 ? ' ' + Math.round(n.d) + ' m ' + dirN(n.o.x - P.x, n.o.z - P.z) : ' — sem sinal'), 20, y); g.fillStyle = '#223'; g.fillRect(20, y + 5, 190, 8); g.fillStyle = col; g.fillRect(20, y + 5, 190 * sg, 8); return sg };
    g.fillStyle = '#89a'; g.font = '11px system-ui'; g.fillText('DETECTORES (alcance)', 20, 140); const s1 = bar(164, '🔥 Calor (450 m)', nf, 450, '#f63'), s2 = bar(200, '⛺ Fumaça/CO (260 m)', nc, 260, '#fc3'), s3 = bar(236, '🦌 Movimento (140 m)', near(WL, P.x, P.z), 140, '#6f6'), s4 = bar(272, '🐻 Urso (200 m)', nb, 200, '#f55'), best = Math.max(s1, s2, s3 * .6, s4);
    if (s4 > .3) { g.fillStyle = '#f55'; g.fillText('⚠ URSO PRÓXIMO — mantenha distância', 20, 312) } else if (s1 > .5) { g.fillStyle = '#f83'; g.fillText('⚠ CALOR INTENSO DETECTADO', 20, 312) }
    g.fillStyle = '#89a'; g.font = '10px system-ui'; g.fillText('Bipe mais rápido = sinal mais forte', 20, 376); PH.bt -= .1; if (PH.bt <= 0 && best > .05) { blip(700 + best * 900, .04, 'sine', .035); PH.bt = 1.2 - best * 1.05 }
  }
}
function extraUpd(dt) {
  wlU(dt);
  for (const c of CAMP) {
    if (c.done) continue; const d = Math.hypot(c.x - cam.position.x, c.z - cam.position.z); c.gl.material.opacity = .65 + .35 * Math.sin(tt * 14 + c.x); if (d < 220 && (c.t -= dt) <= 0) { c.t = .4; puff(new T.Vector3(c.fx, c.fy + .5, c.fz), 0x8c8c8c, .5) }
    if (!c.seen && d < 50) { c.seen = 1; toast('⛺ Acampamento ilegal à vista! Chegue perto e aperte E.', 4500) }
    if (S.mode == 'foot' && Math.hypot(c.x - S.pos.x, c.z - S.pos.z) < 6) { $('prompt').style.display = 'block'; $('prompt').textContent = 'E — multar e desmontar acampamento' }
  }
  PH.t -= dt; if (PH.on && PH.t <= 0) { PH.t = IS_MOBILE ? .22 : .1; phoneDraw() }
}
// CLIMA
const WN = ['Limpo', 'Nublado', 'Chuva', 'Tempestade', 'Neblina', 'Neve'], P6 = (c, r, s, f, w, t, st) => ({ c, r, s, f, w, t, st }), WP = [P6(.1, 0, 0, 0, .15, 24, 0), P6(.8, 0, 0, .1, .35, 16, 0), P6(.95, .75, 0, .2, .45, 12, 0), P6(1, 1, 0, .25, .9, 10, 1), P6(.55, 0, 0, 1, .05, 8, 0), P6(.9, 0, 1, .35, .3, -3, 0)];
const W = { ...WP[0] }, G = { ...WP[0] }; let hour = 17.6, wname = WN[0], flash = 0, wi = 0;
function setWeather(i) { if (!WP[i]) return; wi = i; Object.assign(G, WP[i]); toast('Clima: ' + WN[i]) }
$('wb').innerHTML = WN.map((n, i) => `<button data-i="${i}">${i + 1} ${n}</button>`).join(''); $('wb').onclick = e => e.target.dataset.i && setWeather(+e.target.dataset.i);
$('hr').oninput = e => { hour = +e.target.value; $('hrv').textContent = hour.toFixed(1) + 'h' }; $('hrv').textContent = hour.toFixed(1) + 'h';
const RN = IS_MOBILE ? 850 : 6000, rp = new Float32Array(RN * 6), rw = new Float32Array(RN * 3), SN = IS_MOBILE ? 700 : 4000, snp = new Float32Array(SN * 3);
for (let i = 0; i < RN * 3; i += 3) { rw[i] = rnd(-35, 35); rw[i + 1] = rnd(-15, 30); rw[i + 2] = rnd(-35, 35) } for (let i = 0; i < SN * 3; i += 3) { snp[i] = rnd(-35, 35); snp[i + 1] = rnd(-15, 30); snp[i + 2] = rnd(-35, 35) }
const rain = new T.LineSegments(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(rp, 3)), new T.LineBasicMaterial({ color: 0xaabbcc, transparent: true, opacity: .4, depthWrite: false }));
const snow = new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(snp, 3)), new T.PointsMaterial({ color: 0xffffff, size: .16, transparent: true, opacity: .9, depthWrite: false }));
rain.frustumCulled = snow.frustumCulled = false; scene.add(rain, snow);
const bolts = []; function strike() {
  const a = rnd(0, 6.283), d = rnd(250, 600), x = cam.position.x + Math.cos(a) * d, z = cam.position.z + Math.sin(a) * d, pts = []; let px = x, pz = z; for (let y = 500; y > 0; y -= 25) { px += rnd(-14, 14); pz += rnd(-14, 14); pts.push(new T.Vector3(px, Math.max(y, H(x, z)), pz)) }
  const l = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: 0xeeeeff, fog: false, transparent: true })); scene.add(l); bolts.push({ l, t: .3 }); flash = 1; setTimeout(() => thunder(d), d / 343 * 500); if (Math.random() < .4) spawnFire(x, z)
}
const _nL = new T.Vector3(), _nR = new T.Vector3(), _nV = new T.Vector3(), _nT = new T.Vector3(), _nU = new T.Vector3(0, 1, 0);
const sd = new T.Vector3(), topN = C(.008, .012, .04), topD = C(.1, .28, .8), horN = C(.03, .04, .09), horD = C(.55, .72, .95), horS = C(1, .42, .15), gray = C(.42, .45, .5), grayN = C(.02, .025, .03), tmp = C(0, 0, 0), W1 = C(1, 1, 1); let dayF = 1, ovF = 0;
function skyUpd(dt) {
  const a = (hour - 6) / 12 * Math.PI; sd.set(Math.cos(a) * .9, Math.sin(a), -.4).normalize(); const ev = sd.y, d = dayF = sm(-.12, .25, ev), tw = Math.exp(-Math.pow(ev / .16, 2)), ov = ovF = Math.min(1, W.c * .8 + W.r * .3 + W.s * .3 + W.f * .4);
  const t = skyU.top.value.copy(topN).lerp(topD, d), h = skyU.hor.value.copy(horN).lerp(horD, d).lerp(horS, tw * .85 * (1 - ov)), g = tmp.copy(grayN).lerp(gray, d); t.lerp(g, ov * .85); h.lerp(g, ov * .8); flash = Math.max(0, flash - dt * 3.5); skyU.fl.value.setRGB(flash * .5, flash * .5, flash * .6); skyU.sunD.value.copy(sd); skyU.ns.value = 1 - d; skyU.ov.value = ov;
  skyU.sunC.value.setRGB(1, .6, .3).lerp(W1, sm(0, .4, ev)); const L = ev > 0 ? 1 : -1; sun.color.copy(skyU.sunC.value); if (L < 0) sun.color.setRGB(.5, .6, 1); sun.intensity = (L > 0 ? 6.7 * sm(0, .2, ev) : 0.08 * sm(0, .2, -ev)) * (1 - ov * .65); sun.position.copy(sd).multiplyScalar(350); sun.target.position.set(0, 0, 0); sun.target.updateMatrixWorld();
  hemi.color.copy(t); hemi.groundColor.setRGB(.12, .14, .1).multiplyScalar(.38 + d * .55); hemi.intensity = .32 + 1.45 * d + flash * 2; scene.fog.color.copy(h); scene.fog.density = .0005 + W.f * .011 + W.r * .002 + W.s * .004 + W.c * .0002;
  stars.material.opacity = (1 - d) * (1 - ov); lamp.intensity = 1.8 * (1 - d); dome.position.copy(cam.position); cloudG.position.set(cam.position.x, 0, cam.position.z);
  const cc = tmp.copy(h).lerp(W1, .5 * d).lerp(g, ov * .5).multiplyScalar(.45 + .55 * d); clouds.forEach(s => { const m = s.material; m.color.copy(cc); m.opacity += ((sm(s.userData.th * .8, s.userData.th * .8 + .25, W.c) * (.55 + .4 * ov)) - m.opacity) * Math.min(1, dt * 1.5); s.position.x += (6 + W.w * 60) * dt; if (s.position.x > 1500) s.position.x = -1500 })
}
// ÁUDIO
let AC, nb, au = {}; function initAudio() {
  if (AC) return; AC = new (window.AudioContext || webkitAudioContext)(); nb = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++)d[i] = Math.random() * 2 - 1;
  const lp = (t, f, q) => { const s = AC.createBufferSource(); s.buffer = nb; s.loop = true; const fl = AC.createBiquadFilter(); fl.type = t; fl.frequency.value = f; fl.Q.value = q; const g = AC.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(AC.destination); s.start(); return g };
  au.wind = lp('bandpass', 450, .5); au.rain = lp('highpass', 3500, .5); const o = AC.createOscillator(); o.type = 'sawtooth'; const f = AC.createBiquadFilter(); f.frequency.value = 380; const g = AC.createGain(); g.gain.value = 0; o.connect(f).connect(g).connect(AC.destination); o.start(); au.eng = g; au.engO = o
}
function burst(t, f, dur, vol, d = 0) { if (!AC) return; const s = AC.createBufferSource(); s.buffer = nb; const fl = AC.createBiquadFilter(); fl.type = t; fl.frequency.setValueAtTime(f, AC.currentTime + d); fl.frequency.exponentialRampToValueAtTime(90, AC.currentTime + d + dur); const g = AC.createGain(); g.gain.setValueAtTime(vol, AC.currentTime + d); g.gain.exponentialRampToValueAtTime(.001, AC.currentTime + d + dur); s.connect(fl).connect(g).connect(AC.destination); s.start(AC.currentTime + d) }
function blip(f, dur, type = 'sine', vol = .1) { if (!AC) return; const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, AC.currentTime); g.gain.exponentialRampToValueAtTime(.001, AC.currentTime + dur); o.connect(g).connect(AC.destination); o.start(); o.stop(AC.currentTime + dur) }
const shot = () => { burst('lowpass', 4000, .9, 1.2); blip(70, .25, 'sine', .8); burst('lowpass', 900, 2.2, .3, .12) }, thunder = d => burst('lowpass', 300, 3.5, Math.min(1.5, 300 / d + .4)), chirp = () => { const f = rnd(2500, 4200); blip(f, .08, 'sine', .03); setTimeout(() => blip(f * 1.2, .08, 'sine', .03), 120) };
// ESTADO
const K = {}, S = { mode: 'foot', pos: new T.Vector3(HX - 1.5, 0, 49.5), yaw: 0, pitch: 0, vy: 0, hasGun: false, hasMeter: false, hasFlashlight: false, flashlightOn: false, mag: 5, res: 25, cd: 0, rl: 0, zoom: 0, ct: 0, score: 0, kick: 0, bob: 0, ly: 0, rm: 0, binoc: false, taskDebris: 0, taskSigns: 0, wildlifeDone: false, preventedFires: 0, preventedCamps: 0, reportLogged: false, pcOpen: false, sleeping: false }; S.pos.y = H(S.pos.x, S.pos.z);
function syncInitialCamera() { cam.up.set(0, 1, 0); cam.position.set(S.pos.x, S.pos.y + 1.7, S.pos.z); cam.rotation.set(S.pitch, S.yaw, 0); cam.updateMatrixWorld(true) }
syncInitialCamera();

const droppedItems = { gun: false, meter: false, flashlight: false };
let mobileReset = () => { }, playing = false, fb = false, last = null, fireT = 25, ltm = 6, tt = 0, hudT = 0, tm = 0;
function toast(t, ms = 3500) { const e = $('toast'); e.textContent = t; e.style.opacity = 1; clearTimeout(tm); tm = setTimeout(() => e.style.opacity = 0, ms) }
const pcPanel = $('pcPanel'), pcWeather = $('pcWeather'), pcWind = $('pcWind'), pcFires = $('pcFires'), pcCamps = $('pcCamps'), pcNotes = $('pcNotes');
function pcReadout() {
  const c = W.t + 5 * Math.sin((hour - 9) / 24 * 6.283) - (1 - dayF) * 2;
  pcWeather.value = WN[wi] + ' · ' + c.toFixed(1) + ' °C';
  pcWind.value = (W.w * 45).toFixed(0) + ' km/h';
  pcFires.value = S.preventedFires + ' prevenidos · ' + fires.filter(o => !o.out).length + ' ativos';
  pcCamps.value = String(S.preventedCamps);
}
function openPC() { if (S.mode != 'tower' || S.pcOpen) return; const p = pcT.getWorldPosition(new T.Vector3()); if (S.pos.distanceTo(p) > 3) { toast('Aproxime-se do computador da torre.', 2200); return } pcReadout(); S.pcOpen = true; playing = false; mobileReset(); pcPanel.style.display = 'flex'; clearKeys(); if (document.pointerLockElement) document.exitPointerLock(); setTimeout(() => pcNotes.focus(), 50) }
function closePC() { if (!S.pcOpen) return; S.pcOpen = false; pcPanel.style.display = 'none'; clearKeys(); if (playing === false) { playing = true; if (IS_MOBILE) return; const q = cv.requestPointerLock && cv.requestPointerLock(); q && q.catch && q.catch(() => { }); setTimeout(() => { if (!document.pointerLockElement && playing) fb = true }, 450) } }
$('pcClose').onclick = closePC;
$('pcSubmit').onclick = () => { S.reportLogged = true; toast('🖥️ Dados do turno registrados. A cama foi liberada para dormir.', 3200); closePC() };
function itemWorldPos() { const q = cam.getWorldPosition(new T.Vector3()), d = cam.getWorldDirection(new T.Vector3()); q.addScaledVector(d, 1.45); q.y = S.mode == 'tower' || (t12Near(q.x, q.z) && S.pos.y > H(q.x, q.z) + .8) ? S.pos.y + .17 : H(q.x, q.z) + .17; return q }
function dropHeldItems() {
  if (S.mode != 'foot' && S.mode != 'tower') return;
  const had = S.hasGun || S.hasMeter || S.hasFlashlight; if (!had) return;
  const q = itemWorldPos();
  if (S.hasGun) { S.hasGun = false; scene.add(gunT); gunT.position.copy(q); gunT.rotation.set(0, S.yaw + .4, 0); gunT.visible = true; droppedItems.gun = true }
  if (S.hasMeter) { S.hasMeter = false; scene.add(weatherMeterT); weatherMeterT.position.copy(q).add(new T.Vector3(.35, .05, .15)); weatherMeterT.rotation.set(0, S.yaw - .1, 0); weatherMeterT.visible = true; droppedItems.meter = true }
  if (S.hasFlashlight) { S.hasFlashlight = false; S.flashlightOn = false; scene.add(flashlightT); flashlightT.position.copy(q).add(new T.Vector3(-.3, .08, .05)); flashlightT.rotation.set(0, S.yaw, 0); flashlightT.visible = true; droppedItems.flashlight = true }
  toast('Itens largados no local.', 1800);
}
function pickGun() {
  if (S.hasGun || S.hasMeter || S.mode == 'climb') return false;
  const wp = gunT.getWorldPosition(new T.Vector3());
  if ((S.mode == 'tower' && S.pos.distanceTo(wp) < 2.6) || droppedItems.gun && S.pos.distanceTo(wp) < 2.3) { S.hasGun = true; droppedItems.gun = false; gunT.visible = false; toast('Rifle pego. Clique atira · R recarrega · botão direito = luneta'); return true } return false
}
function pickMeter() {
  if (S.hasGun || S.hasMeter || S.mode == 'climb') return false;
  const wp = weatherMeterT.getWorldPosition(new T.Vector3());
  if ((S.mode == 'tower' && S.pos.distanceTo(wp) < 2.6) || droppedItems.meter && S.pos.distanceTo(wp) < 2.3) { S.hasMeter = true; droppedItems.meter = false; weatherMeterT.visible = false; toast('Aparelho climático pego. A mão direita fica dedicada a ele.'); return true } return false
}
function pickFlashlight() {
  if (S.hasFlashlight || S.mode == 'climb') return false;
  const wp = flashlightT.getWorldPosition(new T.Vector3());
  if ((S.mode == 'tower' && S.pos.distanceTo(wp) < 2.6) || droppedItems.flashlight && S.pos.distanceTo(wp) < 2.3) { S.hasFlashlight = true; droppedItems.flashlight = false; flashlightT.visible = false; S.flashlightOn = true; toast('Lanterna pega na mão esquerda. L liga/desliga.'); return true } return false
}
function gearInteract() { if (S.mode != 'foot' && S.mode != 'tower') return false; if (pickMeter()) return true; if (pickFlashlight()) return true; return false }
function pcInteract() { if (S.mode != 'tower' || S.pcOpen) return false; const p = pcT.getWorldPosition(new T.Vector3()); if (S.pos.distanceTo(p) > 3) return false; openPC(); return true }
function bedInteract() { if (S.mode != 'tower') return false; const bp = bedT.getWorldPosition(new T.Vector3()); if (S.pos.distanceTo(bp) > 2.15) return false; if (!S.reportLogged) { toast('🛏️ Antes de dormir, registre o relatório completo no PC.', 2800); return true } sleepNow(); return true }
function radioCall(done) {
  S.sleeping = true; S.radio = 1; const box = $('radioBox'), tx = $('radioTx'), n = S.preventedFires, c = S.preventedCamps, ex = ['Ouvi dizer que tem um urso rondando o vale norte. Não se arrisque, só observe e avise.', 'Uma equipe de brigadistas passa pela estrada leste ao amanhecer. Não estranhe o barulho.', 'A base vai trocar o rádio da torre no mês que vem. Aguente mais um pouco.'],
    L = ['Torre Onze, aqui é o Chefe Almeida, da base regional. Está me ouvindo? Câmbio.', n + c > 0 ? 'Li o seu relatório: ' + n + ' incêndio' + (n == 1 ? '' : 's') + ' contido' + (n == 1 ? '' : 's') + ' e ' + c + ' acampamento' + (c == 1 ? '' : 's') + ' multado' + (c == 1 ? '' : 's') + '. Bom trabalho, guarda.' : 'Li o seu relatório. Turno tranquilo, sem ocorrências. Ótimo, mas não baixe a guarda.', 'Previsão para amanhã: ' + WN[wi].toLowerCase() + ', vento perto de ' + ((W.w * 45) | 0) + ' quilômetros por hora. ' + (wi >= 2 ? 'Tempo feio, fique de olho nos raios.' : 'Boa visibilidade para a vigia.'), ex[Math.random() * ex.length | 0], 'Agora descanse. Às seis a gente se fala de novo. Câmbio e desligo.'];
  let i = 0, fin = 0; const sy = window.speechSynthesis; radioScreen.emissive.setHex(0x2f5a2f); box.style.display = 'block';
  const end = () => { if (fin) return; fin = 1; try { sy && sy.cancel() } catch (_) { } box.style.display = 'none'; S.radio = 0; S.sleeping = false; radioScreen.emissive.setHex(0); done() }; S.radioSkip = end;
  const next = () => {
    if (fin) return; if (i >= L.length) { setTimeout(end, 500); return } const t = L[i++]; tx.textContent = t; burst('highpass', 2500, .05, .35); let go = 0; const adv = () => { if (go || fin) return; go = 1; setTimeout(next, 450) };
    if (sy) { try { const u = new SpeechSynthesisUtterance(t); u.lang = 'pt-BR'; u.rate = .95; u.pitch = .6; const v = sy.getVoices().find(v => /pt[-_]BR/i.test(v.lang)); if (v) u.voice = v; u.onend = adv; u.onerror = adv; sy.speak(u) } catch (_) { } }
    setTimeout(adv, Math.max(2800, t.length * 85) + 2500)
  }; setTimeout(next, 700)
}
function sleepNow() { if (S.sleeping || S.pcOpen) return; if (!S.radioDone && (hour >= 18 || hour < 6)) { radioCall(() => { S.radioDone = true; sleepNow() }); return } S.sleeping = true; playing = false; clearKeys(); mobileReset(); $('sleepFade').style.opacity = 1; toast('🌙 Encerrando turno e salvando o registro...', 1800); setTimeout(() => { hour = 6.15; S.reportLogged = false; S.radioDone = false; S.sleeping = false; $('sleepFade').style.opacity = 0; playing = true; const q = cv.requestPointerLock && cv.requestPointerLock(); q && q.catch && q.catch(() => { }); setTimeout(() => { if (!document.pointerLockElement && playing) fb = true }, 450); toast('☀️ Bom dia. Novo turno iniciado na torre.', 2600) }, 1100) }
function updateMeterScreen() {
  if (tt < (updateMeterScreen.next || 0)) return; updateMeterScreen.next = tt + .5; // 2x por segundo basta
  const first = !updateMeterScreen.cv, cvm = updateMeterScreen.cv || (updateMeterScreen.cv = Object.assign(document.createElement('canvas'), { width: 128, height: 70 })), g = cvm.getContext('2d');
  g.fillStyle = '#0b1110'; g.fillRect(0, 0, 128, 70); g.fillStyle = '#8fd2ae'; g.font = 'bold 14px monospace'; g.fillText('WEATHER', 8, 16); g.font = '12px monospace'; g.fillText(WN[wi].toUpperCase(), 8, 33); g.fillText('W ' + (W.w * 45).toFixed(0) + ' km/h', 8, 49); g.fillText('T ' + (W.t + 5 * Math.sin((hour - 9) / 24 * 6.283) - (1 - dayF) * 2).toFixed(1) + ' C', 8, 64);
  if (first) { const tx = updateMeterScreen.tex = new T.CanvasTexture(cvm); tx.encoding = T.sRGBEncoding; wmScreenM.map = tx; wmScreenM.needsUpdate = true } else updateMeterScreen.tex.needsUpdate = true
}
function toggleTowerWindow() {
  const list = S.mode == 'tower' ? windows : S.mode == 'tower12' ? T12.windows : null;
  if (!list) return false;
  let best = null, bd = 2.7;
  for (const w of list) { const p = w.g.getWorldPosition(new T.Vector3()), d = S.pos.distanceTo(p); if (d < bd) { bd = d; best = w } }
  if (!best) return false;
  best.open = !best.open;
  best.shutters.forEach((sh, i) => { sh.rotation.y = best.open ? (i ? -.9 : .9) : 0 });
  best.shutters.forEach(sh => { sh.material.roughness = best.open ? .9 : .82 });
  blip(best.open ? 820 : 620, .07, 'sine', .05);
  toast(best.open ? '🪟 Janela aberta.' : '🪟 Janela fechada.', 1800);
  return true;
}
function tower12WindowT() {
  if (S.mode != 'tower12') return null;
  let best = null, bd = 2.7;
  for (const w of T12.windows) { const p = w.g.getWorldPosition(new T.Vector3()), d = S.pos.distanceTo(p); if (d < bd) { bd = d; best = w } }
  return best ? { d: bd, label: 'Q — abrir/fechar janela', act: toggleTowerWindow, win: true } : null;
}
const wallB = (x, z) => { const a = Math.abs(x), o = a < 4.4 && z > -5.62 && z < 3.18, i = a < 4.16 && z > -5.38 && z < 2.94; return (o && !i && !(z > 2 && a < 1)) || (a < .95 && z > 3.28 && z < 3.95) };
const MV = { lx: 0, ly: 0 }; // analogico de olhar (celular), aplicado por frame no step()
function lookBy(ry, rp) { if (S.mode === 'truck') S.ly -= ry; else S.yaw -= ry; S.pitch = Math.max(-1.5, Math.min(1.5, S.pitch - rp)) }
function look(dx, dy) { const s = .0022 * cam.fov / 70; lookBy(dx * s, dy * s) }
addEventListener('keydown', e => { if (!S.tapeOpen && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (S.pcOpen) { if (e.code == 'Escape') closePC(); return } K[e.code] = 1; if (e.code == 'Escape' && fb) { playing ? openMenu() : closeMenu(); return } if (!playing || e.repeat) return; keyP(e.code) }); addEventListener('keyup', e => K[e.code] = 0); function clearKeys() { for (const k in K) delete K[k]; S.rm = 0 } addEventListener('blur', clearKeys); document.addEventListener('visibilitychange', () => { if (document.hidden) clearKeys() });
addEventListener('mousemove', e => { if (playing && (document.pointerLockElement === cv || (fb && e.buttons & 1))) look(Math.max(-250, Math.min(250, e.movementX)), Math.max(-250, Math.min(250, e.movementY))) }); // limita picos de movementX
addEventListener('mousedown', e => { if (!playing || IS_MOBILE) return; if (e.button == 0 && !fb) fireGun(); if (e.button == 2) S.rm = 1 }); addEventListener('mouseup', e => { if (e.button == 2) S.rm = 0 }); addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('pointerlockchange', () => { if (IS_MOBILE) return; if (document.pointerLockElement === cv) fb = false; else { clearKeys(); if (playing && !fb && !S.pcOpen && !S.sleeping) openMenu() } });
function openMenu() { playing = false; clearKeys(); mobileReset(); $('menu').style.display = 'flex'; if (IS_MOBILE) $('mobileControls').style.display = 'none' } function closeMenu() { playing = true; setTimeout(() => toast('📍 Willow Creek, Washington — pegue a picape (E), siga a estrada até a entrada da floresta e suba na Torre 11.', 7000), 600); $('menu').style.display = 'none'; if (IS_MOBILE) $('mobileControls').style.display = 'block'; syncInitialCamera() }
$('go').onclick = () => { initAudio(); TP.startAmbient && TP.startAmbient(); closeMenu(); if (IS_MOBILE) { try { const d = document.documentElement, f = d.requestFullscreen || d.webkitRequestFullscreen; f && Promise.resolve(f.call(d)).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => { }) } catch (_) { } toast('Controles móveis ativados.', 2200); return } const p = cv.requestPointerLock && cv.requestPointerLock(); p && p.catch && p.catch(() => { }); setTimeout(() => { if (!document.pointerLockElement && playing) { fb = true; toast('Mouse não capturado: SETAS olham, ENTER atira, arrastar também olha', 6000) } }, 600) };
function keyP(c) {
  phoneKey(c); if (S.radio && (c == 'KeyE' || c == 'Enter' || c == 'Space')) { S.radioSkip(); return } if (c == 'KeyM') TP.cycle(); if (c == 'KeyQ' && (S.mode == 'tower' || S.mode == 'tower12')) toggleTowerWindow(); if (/^Digit[1-6]$/.test(c)) setWeather(+c[5] - 1); if (c == 'BracketLeft') hour = (hour + 23) % 24; if (c == 'BracketRight') hour = (hour + 1) % 24;
  if (c == 'KeyE') { if (S.mode == 'tower') { if (!towerE()) rangerInteraction() } else if (!gearInteract() && !rangerInteraction()) interact() } if (c == 'KeyB') toggleBinoc();
  if (c == 'KeyF') pickGun();
  if (c == 'KeyR' && S.hasGun && S.rl <= 0 && S.mag < 5 && S.res > 0) { S.rl = 2; burst('highpass', 2500, .05, .4); setTimeout(() => burst('highpass', 2500, .05, .4), 900) } if (c == 'KeyT') report(); if (c == 'KeyL') { if (S.mode == 'truck') { tr.L ^= 1; blip(600, .05, 'square', .05) } else if (S.hasFlashlight) { S.flashlightOn = !S.flashlightOn; blip(S.flashlightOn ? 900 : 450, .05, 'square', .04); toast(S.flashlightOn ? '🔦 Lanterna ligada.' : '🔦 Lanterna desligada.', 1200) } } if (c == 'KeyC') tr.cock ^= 1;
  if (c == 'KeyG') dropHeldItems(); if (c == 'Enter' && fb) fireGun()
}
const LAD = { bottom: new T.Vector3(0, 0, 5.35), top: new T.Vector3(0, 22.1, 2.95), h: 22.1, z: y => 4.6 - 1.5 * y / 22 + .62 };
const t12LadPoint = (y) => T12.G.localToWorld(new T.Vector3(0, y, LAD.z(y)));
const t12TopPoint = () => T12.G.localToWorld(new T.Vector3(1.5, LAD.h, 2.95));
const t12BottomPoint = () => T12.G.localToWorld(new T.Vector3(0, 0, 5.35));
function nearFoot() { const p = S.pos, dT = Math.hypot(p.x - tr.x, p.z - tr.z), dL = Math.hypot(p.x - LAD.bottom.x, p.z - LAD.bottom.z); if (dL < 2.6 && (dT > 4.5 || dL < dT - 2)) return 'lad'; if (T12.ok) { const q = t12BottomPoint(), d12 = Math.hypot(p.x - q.x, p.z - q.z); if (d12 < 2.6 && (dT > 4.5 || d12 < dT - 2)) return 'lad12' } if (dT < 4.5) return 'truck' }
const ladOff = up => { if (S.climbT12) { const q = up ? t12TopPoint() : t12BottomPoint(); if (up) { S.mode = 'tower12'; S.pos.copy(q); S.yaw = T12.G.rotation.y } else { S.mode = 'foot'; S.pos.copy(q); S.pos.y = H(S.pos.x, S.pos.z) } S.climbT12 = false } else if (up) { S.mode = 'tower'; S.pos.set(1.5, LAD.h, 2.95) } else { S.mode = 'foot'; S.pos.set(0, H(0, 5.9), 5.9) } S.vy = 0 };
function startClimb(fromTop, isT12 = false) { S.mode = 'climb'; S.climbT12 = !!isT12; S.ct = fromTop ? 1 : 0; S.vy = 0; S.binoc = false; S.rm = 0; S.pitch = 0; S.yaw = isT12 ? T12.G.rotation.y : 0; S.bob = 0; S.pos.copy(isT12 ? t12LadPoint(S.ct * LAD.h) : new T.Vector3(0, S.ct * LAD.h, LAD.z(S.ct * LAD.h))) }
function interact() {
  if (S.mode == 'foot') { const nf = nearFoot(); if (nf == 'truck') { S.mode = 'truck'; S.ly = 0; S.pitch = .1; S.binoc = false; toast('Picape do Serviço Florestal — WASD dirige, L faróis, C câmera, M toca-fitas') } else if (nf == 'lad') startClimb(false); else if (nf == 'lad12') startClimb(false, true) }
  else if (S.mode == 'tower' && S.pos.distanceTo(LAD.top) < 2.6) startClimb(true);
  else if (S.mode == 'tower12' && S.pos.distanceTo(t12TopPoint()) < 2.6) startClimb(true, true);
  else if (S.mode == 'climb') { if (S.ct > .85) ladOff(1); else if (S.ct < .15) ladOff(0); else toast('Vá até uma das pontas da escada para soltar.', 2000) }
  else if (S.mode == 'truck') { tr.v = 0; S.mode = 'foot'; S.binoc = false; S.pos.set(tr.x + Math.cos(tr.yaw) * -2.6, 0, tr.z + Math.sin(tr.yaw) * 2.6); S.pos.y = H(S.pos.x, S.pos.z); S.yaw = tr.yaw; S.pitch = 0 }
}
function fireGun() {
  if (S.mode == 'climb' || S.binoc || !S.hasGun || S.cd > 0 || S.rl > 0) return; if (S.mag <= 0) { blip(300, .05, 'square', .1); toast('Pente vazio — R recarrega'); return }
  S.mag--; S.cd = 1.1; S.kick = 1; shot(); flashL.intensity = 14; S.pitch += .03; const rc = new T.Raycaster(); rc.setFromCamera({ x: 0, y: 0 }, cam); const hb = rc.intersectObject(bear, true)[0], o = cam.getWorldPosition(new T.Vector3()), d = cam.getWorldDirection(new T.Vector3()), p = new T.Vector3(); let dist = 1e9;
  for (let t = 2; t < 900; t += 2) { p.copy(o).addScaledVector(d, t); if (p.y < H(p.x, p.z)) { dist = t; break } } if (hb && hb.distance < dist) { B.fl = 12; toast('Tiro de advertência — o urso fugiu!'); puff(hb.point, 0x664433, .6) } else if (dist < 1e9) puff(p, 0x8a7a60, 1.4)
}
function report() { const o = cam.getWorldPosition(new T.Vector3()), f = cam.getWorldDirection(new T.Vector3()); for (const F of fires) { if (F.out) continue; const v = new T.Vector3(F.x, F.y + 40, F.z).sub(o), d = v.length(), ang = Math.acos(Math.max(-1, Math.min(1, v.normalize().dot(f)))); if (ang < Math.max(.07, Math.atan(35 / d))) { F.out = 1; S.preventedFires++; const b = Math.max(0, 300 - F.age | 0); S.score += 100 + b; blip(880, .15); toast('✔ Incêndio reportado! Equipe a caminho. +' + (100 + b), 5000); return } } if (checkWildlifeReport()) return; toast('Nada na mira. Aponte para a coluna de fumaça ou monitore a vida selvagem com B + T.') }
// CONTROLES MOBILE
(function setupMobileControls() {
  if (!IS_MOBILE) return;
  document.body.classList.add('mob'); const more = $('mobileMore'), moreBtn = $('mobileMoreBtn'), status = $('mobileStatus'), zoneL = $('mobileLeft'), zoneR = $('mobileRight');
  let stTm = 0;
  const say = t => { status.textContent = t; status.style.display = 'block'; clearTimeout(stTm); stTm = setTimeout(() => status.style.display = 'none', 900) };
  const pulse = c => { keyP(c); say('Ação: ' + c.replace('Key', '').replace('Digit', '')) };
  const cap = (el, id) => { try { el.setPointerCapture(id) } catch (_) { } };
  // botao com captura de ponteiro: deslizar o dedo um pouco nao solta o botao; multitouch independente
  function press(b, onDown, onUp) {
    let id = null;
    b.addEventListener('pointerdown', e => { e.preventDefault(); if (id !== null) return; id = e.pointerId; cap(b, id); b.classList.add('active'); navigator.vibrate && navigator.vibrate(8); onDown && onDown() });
    const up = e => { if (e.pointerId !== id) return; id = null; b.classList.remove('active'); onUp && onUp() };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
    return () => { if (id !== null) { id = null; b.classList.remove('active'); onUp && onUp() } }
  }
  const resets = [];
  document.querySelectorAll('#mobileControls [data-mkey]').forEach(b => {
    const c = b.dataset.mkey;
    if (c === 'Space') resets.push(press(b, () => { K.Space = 1 }, () => { K.Space = 0 }));
    else if (c === 'Enter') press(b, () => { if (playing) fireGun() });
    else if (c === 'Escape') press(b, () => openMenu());
    else press(b, () => { if (playing) pulse(c) })
  });
  document.querySelectorAll('#mobileControls [data-weather]').forEach(b => press(b, () => { setWeather(+b.dataset.weather); say('Clima: ' + WN[+b.dataset.weather]) }));
  press(moreBtn, () => more.classList.toggle('open'));
  resets.push(press($('mobileSprint'), () => { K.ShiftLeft = 1 }, () => { K.ShiftLeft = 0 }));
  // analogicos: cada um rastreia o seu proprio dedo (soltar um nao afeta o outro)
  function stick(zone, knob, cb) {
    let id = null, cx = 0, cy = 0; const max = Math.max(24, Math.min(42, (Math.min(zone.clientWidth, zone.clientHeight) - 54) / 2)), set = (x, y) => { knob.style.transform = 'translate(' + x + 'px,' + y + 'px)' };
    const move = e => { if (e.pointerId !== id) return; e.preventDefault(); let dx = e.clientX - cx, dy = e.clientY - cy; const l = Math.hypot(dx, dy); if (l > max) { dx *= max / l; dy *= max / l } set(dx, dy); cb(dx / max, dy / max) };
    const end = e => { if (e.pointerId !== id) return; id = null; set(0, 0); cb(0, 0) };
    zone.addEventListener('pointerdown', e => { if (id !== null) return; e.preventDefault(); id = e.pointerId; cap(zone, id); const r = zone.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; move(e) });
    zone.addEventListener('pointermove', move); zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end); zone.addEventListener('lostpointercapture', end);
    return () => { id = null; set(0, 0); cb(0, 0) }
  }
  const dz = .18; // zona morta menor para passos mais precisos no celular
  resets.push(stick(zoneL, zoneL.querySelector('.mobileStickKnob'), (x, y) => { K.KeyW = y < -dz ? 1 : 0; K.KeyS = y > dz ? 1 : 0; K.KeyA = x < -dz ? 1 : 0; K.KeyD = x > dz ? 1 : 0; const r = Math.hypot(x, y) > .93 && y < -.4; if (r) K.ShiftLeft = 1; else if (K.autoSp) K.ShiftLeft = 0; K.autoSp = r })); // empurrar o analogico ate o fim = correr
  // analogico direito = velocidade de giro continua (segurar mantem girando), com curva suave
  const sh = v => Math.abs(v) < .12 ? 0 : Math.sign(v) * Math.pow((Math.abs(v) - .12) / .88, 1.6);
  resets.push(stick(zoneR, zoneR.querySelector('.mobileRightKnob'), (x, y) => { MV.lx = sh(x); MV.ly = sh(y) }));
  // arrastar em qualquer lugar livre da tela tambem olha
  let lid = null, lx = 0, ly = 0;
  cv.addEventListener('pointerdown', e => { if (!playing || lid !== null) return; more.classList.remove('open'); e.preventDefault(); lid = e.pointerId; lx = e.clientX; ly = e.clientY; cap(cv, lid) });
  cv.addEventListener('pointermove', e => { if (e.pointerId !== lid) return; look((e.clientX - lx) * 2.2, (e.clientY - ly) * 2.2); lx = e.clientX; ly = e.clientY });
  const lend = e => { if (e.pointerId === lid) lid = null };
  cv.addEventListener('pointerup', lend); cv.addEventListener('pointercancel', lend); cv.addEventListener('lostpointercapture', lend);
  // ao abrir menu/PC/dormir: solta tudo
  mobileReset = () => { resets.forEach(f => f()); MV.lx = MV.ly = 0; lid = null; more.classList.remove('open') };
})()

// LOOP
function step(dt) {
  tt += dt; hour = (hour + dt * .04) % 24; updateMeterScreen(); $('hr').value = hour; for (const k in W) W[k] += (G[k] - W[k]) * Math.min(1, dt * .35); U.uSnow.value = Math.min(1, Math.max(0, U.uSnow.value + (W.s > .3 ? .012 : -.004) * dt)); U.uWet.value = Math.min(1, Math.max(0, U.uWet.value + (W.r > .2 ? .05 : -.01) * dt));
  S.cd = Math.max(0, S.cd - dt); S.kick *= Math.pow(.02, dt); if (S.rl > 0) { S.rl -= dt; if (S.rl <= 0) { const n = Math.min(5 - S.mag, S.res); S.mag += n; S.res -= n } }
  const targetZoom = S.binoc ? 1 : (S.rm ? 1 : 0); S.zoom += (targetZoom - S.zoom) * Math.min(1, dt * 8); const fov = S.binoc ? 18 : 70 + ((S.hasGun ? 12 : 18) - 70) * S.zoom; if (Math.abs(cam.fov - fov) > .01) { cam.fov = fov; cam.updateProjectionMatrix() } $('scope').style.display = (S.binoc || S.zoom > .7) && S.mode != 'truck' ? 'block' : 'none';
  if (MV.lx || MV.ly) { const k = cam.fov / 70; lookBy(MV.lx * dt * 2.4 * k, MV.ly * dt * 1.6 * k) } player(dt); truckU(dt); bearU(dt); grassUpd(); extraUpd(dt); fireU(dt); weatherFx(dt); skyUpd(dt); daylightUpd(); flashL.intensity *= Math.pow(.001, dt);
  for (let i = puffs.length - 1; i >= 0; i--) { const p = puffs[i]; p.a += dt; const u = p.a / 1.6; p.m.scale.setScalar(p.s * (1 + u * 3)); p.m.material.opacity = .7 * (1 - u); p.m.position.y += dt * 1.5; if (u >= 1) { scene.remove(p.m); puffs.splice(i, 1) } }
  for (let i = bolts.length - 1; i >= 0; i--) { const b = bolts[i]; b.t -= dt; b.l.material.opacity = Math.max(0, b.t / .3); if (b.t <= 0) { scene.remove(b.l); bolts.splice(i, 1) } }
  if (W.st > .5) { ltm -= dt; if (ltm <= 0) { strike(); ltm = rnd(4, 12) } }
  const dg = Math.max(0, Math.min(1, (W.t - 2) / 28)) * (1 - W.r) * (1 - W.s) * (1 - W.c * .3); fireT -= dt; if (fireT <= 0) { const a = rnd(0, 6.283), d = rnd(200, 420), fx = Math.cos(a) * d, fz = Math.sin(a) * d; if (dg > .15) spawnFire(fx, fz); fireT = rnd(50, 110) * (1.6 - dg) }
  if (dayF > .5 && W.r < .2 && Math.random() < dt * .3) chirp();
  if (au.wind) { const sp = S.mode == 'truck' ? Math.abs(tr.v) * .01 : 0; au.wind.gain.value = (.018 + W.w * .065 + sp * .35) * (TP.ambienceVolume ? TP.ambienceVolume() : 1); au.rain.gain.value = W.r * .22; au.eng.gain.value = S.mode == 'truck' ? .05 + Math.abs(tr.v) * .002 : 0; au.engO.frequency.value = 38 + Math.abs(tr.v) * 3.2 }
  hudT -= dt; if (hudT <= 0) { hudT = .25; hud(dg) } compass()
}
function towerT() {
  if (S.mode != 'tower' || S.pcOpen) return null; const p = S.pos, v = new T.Vector3(); let b = null, win = false;
  const add = (o, r, bias, label, act, isW) => { const d = p.distanceTo(o.isObject3D ? o.getWorldPosition(v) : o); if (d >= r) return; if (isW) win = true; if (!b || d - bias < b.s) b = { d, s: d - bias, label, act, isW } };
  if (!S.hasMeter && !S.hasGun && weatherMeterT.visible) add(weatherMeterT, 1.7, 1.4, 'E — pegar aparelho climático', pickMeter);
  if (!S.hasFlashlight && flashlightT.visible) add(flashlightT, 1.7, 1.4, 'E — pegar lanterna', pickFlashlight);
  add(LAD.top, 1.9, .7, 'E — descer pela escada', () => startClimb(true));
  add(pcT, 1.8, .7, 'E — usar PC / registrar turno', openPC);
  add(bedT, 2, .7, S.reportLogged ? 'E — dormir' : 'E — dormir (relatório obrigatório)', bedInteract);
  for (const w of windows) add(w.g, 1.7, 0, 'E — abrir/fechar janela', toggleTowerWindow, true);
  if (b) b.win = win; return b
}
function towerE() { const t = towerT(); if (!t) return false; t.act(); return true }
function player(dt) {
  const sn = Math.sin(S.yaw), cs2 = Math.cos(S.yaw), turn = (K.ArrowLeft ? 1 : 0) - (K.ArrowRight ? 1 : 0), up = (K.ArrowUp ? 1 : 0) - (K.ArrowDown ? 1 : 0); if (S.mode == 'truck') { S.ly += turn * dt * 1.6; S.pitch += up * dt } else if (S.mode != 'climb') { S.yaw += turn * dt * 1.6; S.pitch += up * dt } S.pitch = Math.max(-1.5, Math.min(1.5, S.pitch));
  const f = (K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0), s = (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0), p = S.pos; let pr = '';
  if (S.mode == 'foot' || S.mode == 'tower' || S.mode == 'tower12') {
    const inT = S.mode == 'tower' || S.mode == 'tower12', inWaterBeforeMove = !inT && S.mode == 'foot' && lakeNorm(p.x, p.z) < 1,
      sp = (inWaterBeforeMove ? (K.ShiftLeft ? 3.6 : 2.25) : (K.ShiftLeft ? 7 : 4)) * (S.zoom > .5 ? .4 : 1),
      vx = (-sn * f + cs2 * s) * sp, vz = (-cs2 * f - sn * s) * sp; let nx = p.x + vx * dt, nz = p.z + vz * dt;
    if (inT) { if (S.mode == 'tower12') { const lp = T12.G.worldToLocal(new T.Vector3(nx, p.y, nz)); lp.x = Math.max(-5.25, Math.min(5.25, lp.x)); lp.z = Math.max(-6.85, Math.min(3.85, lp.z)); const wp = T12.G.localToWorld(new T.Vector3(lp.x, p.y, lp.z)); nx = wp.x; nz = wp.z; const wl = t12Wall(p, nx, nz); nx = wl[0]; nz = wl[1]; } else { nx = Math.max(-5.25, Math.min(5.25, nx)); nz = Math.max(-6.85, Math.min(3.85, nz)); if (!wallB(nx, p.z)) p.x = nx; if (!wallB(p.x, nz)) p.z = nz } } else { let wl = t12Wall(p, nx, nz); nx = wl[0]; nz = wl[1]; wl = t11Wall(p, nx, nz); nx = wl[0]; nz = wl[1]; p.x = nx; p.z = nz; push(p, .45, true); for (const c of cs) { const dx = p.x - c[0] * 4.55, dz = p.z - c[1] * 4.55, d = Math.hypot(dx, dz); if (p.y < 3 && d < .9 && d > .001) { p.x += dx / d * (.9 - d); p.z += dz / d * (.9 - d) } } p.x = Math.max(-490, Math.min(490, p.x)); p.z = Math.max(-490, Math.min(490, p.z)) }
    if (S.mode == 'tower12') { p.x = nx; p.z = nz }
    const inWater = !inT && S.mode == 'foot' && lakeNorm(p.x, p.z) < 1;
    if (inWater) {
      // Na água o personagem flutua parcialmente submerso; Espaço faz uma braçada para erguer o corpo.
      // A suavização evita que a câmera dê um salto ao cruzar a linha d'água.
      const swimY = LAKE_CFG.waterY - (K.Space ? .53 : .86) + Math.sin(tt * 2.35) * .035;
      p.y += (swimY - p.y) * Math.min(1, dt * 5.5); S.vy = 0;
    } else {
      const gy = inT ? (S.mode == 'tower12' ? T12.y + LAD.h : 22.1) : Math.max(H(p.x, p.z), t12Ground(p.x, p.y, p.z, S.vy));
      S.vy -= 20 * dt; p.y += S.vy * dt; if (p.y <= gy) { p.y = gy; S.vy = 0; if (K.Space) S.vy = 6 }
    }
    if (f || s) S.bob += dt * sp * (inWater ? 2.2 : 1.6);
    if (!inT) { const nf = nearFoot(); pr = nf == 'lad' ? 'E — subir à Torre 11 (W/S na escada)' : nf == 'lad12' ? 'E — subir a Torre 12 (W/S na escada)' : nf == 'truck' ? 'E — entrar na picape' : '' } const tq = S.mode == 'tower' ? towerT() : null; if (tq) { pr = tq.label; if (tq.win && !tq.isW) pr += ' · Q — janela' } const tq12 = S.mode == 'tower12' ? tower12WindowT() : null; if (tq12) pr = tq12.label; if (S.mode == 'tower' && p.distanceTo(binocularStation.getWorldPosition(new T.Vector3())) < 2.4) pr += (pr ? ' · ' : '') + 'B — usar binóculos';


    if (inT || S.mode == 'foot') { if (!inT && !S.hasMeter && !S.hasGun && p.distanceTo(weatherMeterT.getWorldPosition(new T.Vector3())) < 2.6) pr += (pr ? ' · ' : '') + 'E — pegar aparelho climático'; if (!inT && !S.hasFlashlight && p.distanceTo(flashlightT.getWorldPosition(new T.Vector3())) < 2.6) pr += (pr ? ' · ' : '') + 'E — pegar lanterna'; if (!S.hasGun && S.mode == 'tower' && p.distanceTo(gunT.getWorldPosition(new T.Vector3())) < 2.6) pr += (pr ? ' · ' : '') + 'F — pegar rifle'; }
  }
  else if (S.mode == 'climb') {
    const d = (K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0), oldCt = S.ct; S.ct = Math.max(0, Math.min(1, S.ct + d * dt * (K.ShiftLeft ? 1.6 : 1) / 6.5)); if (S.climbT12) p.copy(t12LadPoint(S.ct * LAD.h)); else p.set(0, S.ct * LAD.h, LAD.z(S.ct * LAD.h)); S.vy = 0; S.bob = 0; pr = 'W sobe · S desce · E solta (nas pontas)';
    if (d && Math.floor(oldCt * 22 / .55) != Math.floor(S.ct * 22 / .55)) blip(320 + Math.random() * 60, .05, 'square', .04);
    if (d < 0 && S.ct <= 0) ladOff(0); else if (d > 0 && S.ct >= 1) ladOff(1);
  }
  if (S.mode == 'truck') pr = 'E — sair da picape'; $('prompt').style.display = pr ? 'block' : 'none'; $('prompt').textContent = pr;
  const sw = S.zoom * .0015;
  if (S.mode == 'truck') {
    const q = new T.Quaternion(), e = new T.Euler(S.pitch * (tr.cock ? 1 : 0), S.ly, 0, 'YXZ');
    if (tr.cock) { cam.position.copy(truck.localToWorld(new T.Vector3(-.45, 1.88, .05))); cam.quaternion.copy(truck.quaternion).multiply(q.setFromEuler(e)) }
    else { const a = tr.yaw + S.ly, el = Math.max(.03, Math.min(1.25, .35 - S.pitch * .9)), dd = 9.5, ty = truck.position.y + 1.7; cam.position.set(tr.x + Math.sin(a) * dd * Math.cos(el), ty + Math.sin(el) * dd, tr.z + Math.cos(a) * dd * Math.cos(el)); cam.position.y = Math.max(cam.position.y, H(cam.position.x, cam.position.z) + 1); cam.lookAt(tr.x, ty, tr.z) } gunH.visible = false; weatherMeterH.visible = false; flashlightH.visible = false; flashlightL.intensity = 0; S.ly *= Math.pow(tr.cock ? .8 : .6, dt)
  }
  else {
    cam.up.set(0, 1, 0); cam.position.set(p.x, p.y + 1.7 + Math.sin(S.bob) * .035, p.z); cam.rotation.set(S.pitch + Math.sin(tt * 1.3) * sw, S.yaw + Math.cos(tt * 1.7) * sw, 0); gunH.visible = S.hasGun && !S.binoc && S.zoom < .6 && S.mode != 'climb'; const hid = S.binoc || S.mode == 'climb' || S.zoom >= .6; flashlightH.visible = S.hasFlashlight && !hid; weatherMeterH.visible = S.hasMeter && !hid && !S.hasGun; flashlightL.intensity = S.hasFlashlight && S.flashlightOn && !hid ? (1 - dayF * .6) * 160 : 0;
    const rl = S.rl > 0 ? Math.sin(Math.min(1, (2 - S.rl) / 2) * Math.PI) : 0; gunH.position.set(.2, -.2 - rl * .25, -.4 + S.kick * .09); gunH.rotation.x = S.kick * .12 + rl * .5; gunH.rotation.z = Math.sin(S.bob) * .01
  }
  {
    _nL.copy(sd); if (_nL.y <= 0) _nL.negate(); _nR.crossVectors(_nU, _nL).normalize(); _nV.crossVectors(_nL, _nR); const tx = (IS_MOBILE ? 170 : 420) / sun.shadow.mapSize.x, pa = cam.position.dot(_nR), pb = cam.position.dot(_nV);
    _nT.copy(cam.position).addScaledVector(_nR, Math.round(pa / tx) * tx - pa).addScaledVector(_nV, Math.round(pb / tx) * tx - pb); sun.position.copy(_nT).addScaledVector(_nL, 200); sun.target.position.copy(_nT); sun.shadow.camera.updateProjectionMatrix()
  }
}
function truckU(dt) {
  const drv = S.mode == 'truck', th = drv ? (K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0) : 0, stI = drv ? (K.KeyA ? 1 : 0) - (K.KeyD ? 1 : 0) : 0, fv = { x: -Math.sin(tr.yaw), z: -Math.cos(tr.yaw) };
  if (th > 0) tr.v += (tr.v < 0 ? 16 : 7) * dt; else if (th < 0) tr.v -= (tr.v > 0 ? 16 : 5.5) * dt; tr.v *= 1 - .12 * dt; tr.v -= Math.sign(tr.v) * Math.min(Math.abs(tr.v), 1.2 * dt); if (drv && K.Space) tr.v -= Math.sign(tr.v) * Math.min(Math.abs(tr.v), 20 * dt);
  const rd = Math.abs(tr.z - rz(tr.x)), mx = tr.x > 0 && rd < 5 ? 30.5 : 18; tr.v = Math.max(-8, Math.min(mx, tr.v));
  tr.st += (stI * (.55 / (1 + Math.abs(tr.v) * .05)) - tr.st) * Math.min(1, dt * 5); tr.yaw += tr.v / 3.4 * Math.tan(tr.st) * dt; fv.x = -Math.sin(tr.yaw); fv.z = -Math.cos(tr.yaw);
  const hf = H(tr.x + fv.x * 2.4, tr.z + fv.z * 2.4), hr = H(tr.x - fv.x * 2.4, tr.z - fv.z * 2.4); tr.v -= 9.8 * (hf - hr) / 4.8 * dt * .8; tr.x += fv.x * tr.v * dt; tr.z += fv.z * tr.v * dt; if (push(tr, 1.6)) tr.v *= -.3; tr.x = Math.max(-490, Math.min(490, tr.x)); tr.z = Math.max(-490, Math.min(490, tr.z));
  const rx = Math.cos(tr.yaw), rzz = -Math.sin(tr.yaw), hR = H(tr.x + rx, tr.z + rzz), hL = H(tr.x - rx, tr.z - rzz); truck.position.set(tr.x, (hf + hr) / 2, tr.z); truck.rotation.set(Math.atan((hf - hr) / 4.8), tr.yaw, Math.atan((hR - hL) / 2), 'YXZ');
  wheels.forEach(w => { w.m.rotation.x -= tr.v * dt / .43; if (w.f) w.p.rotation.y = tr.st }); hl.forEach(l => l.intensity = tr.L ? 60 : 0);
  cabI.rim.rotation.z = tr.st * 2.6; cabI.needle.rotation.z = 2.1 - Math.min(1, Math.abs(tr.v) / 30) * 4.2; cabI.light.intensity = tr.cock ? 5 : 0
}
function bearU(dt) {
  const px = S.mode == 'truck' ? tr.x : S.pos.x, pz = S.mode == 'truck' ? tr.z : S.pos.z, d = Math.hypot(px - B.x, pz - B.z); let dx, dz, sp; B.fl = Math.max(0, B.fl - dt);
  if (B.fl > 0 || d < 14 || (S.mode == 'truck' && d < 40 && Math.abs(tr.v) > 5)) { dx = B.x - px; dz = B.z - pz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; sp = 6.5; if (d < 14) B.fl = Math.max(B.fl, 3) }
  else { if (B.w > 0) { B.w -= dt; sp = 0; dx = dz = 0 } else { dx = B.tx - B.x; dz = B.tz - B.z; const l = Math.hypot(dx, dz); if (l < 2) { B.w = rnd(3, 9); const a = rnd(0, 6.283), r = rnd(10, 45); B.tx = -75 + Math.cos(a) * r; B.tz = -55 + Math.sin(a) * r; sp = 0 } else { dx /= l; dz /= l; sp = 1.3 } } }
  if (sp) { const ty = Math.atan2(-dx, -dz); let df = ty - B.yaw; df = Math.atan2(Math.sin(df), Math.cos(df)); B.yaw += df * Math.min(1, dt * 4); B.x += -Math.sin(B.yaw) * sp * dt; B.z += -Math.cos(B.yaw) * sp * dt; B.ph += dt * sp * 2.2 }
  B.x = Math.max(-480, Math.min(480, B.x)); B.z = Math.max(-480, Math.min(480, B.z)); const pt = { x: B.x, z: B.z }; push(pt, 1); B.x = pt.x; B.z = pt.z; bear.position.set(B.x, H(B.x, B.z), B.z); bear.rotation.y = B.yaw; legs.forEach((l, i) => l.rotation.x = sp ? Math.sin(B.ph + (i % 2 ? 0 : Math.PI) + (i > 1 ? Math.PI / 2 : 0)) * (sp > 3 ? .9 : .45) : l.rotation.x * .9); bv.position.y = sp ? Math.abs(Math.sin(B.ph)) * .06 : 0
}
function fireU(dt) {
  for (let i = fires.length - 1; i >= 0; i--) {
    const F = fires[i]; F.age += dt; if (F.out) F.lf -= dt / 6; const wx = Math.cos(.6) * (.3 + W.w), wz = Math.sin(.6) * (.3 + W.w);
    F.fs.forEach((s, j) => { const u = (F.age * (1.55 + .08 * Math.sin(j)) + j * .071) % 1, sw = Math.sin(F.age * 5 + j * 1.7) * (.35 + .7 * u); s.position.set(sw + Math.sin(j * 2.7) * .22, u * 9 + 1.0, Math.cos(j * 1.9 + F.age * 4) * (.45 + .4 * u)); const sc = (2.2 + 4.5 * Math.sin(Math.PI * u)) * (1 + (j % 3) * .08); s.scale.set(sc, sc * (1.35 + .35 * Math.sin(F.age * 3 + j)), 1); s.material.opacity = Math.max(0, F.lf) * (.22 + .7 * Math.sin(Math.PI * u)) });
    F.ss.forEach((s, j) => { const u = (F.age * .045 + j / 16) % 1; s.position.set(wx * u * 75, u * 125 + 5, wz * u * 75); s.scale.setScalar(7 + u * 70); s.material.opacity = (1 - u) * .42 * Math.min(1, u * 9) * Math.max(0, F.lf) });
    const flick = .82 + .18 * Math.sin(F.age * 24) + .11 * Math.sin(F.age * 47); F.fl.intensity = Math.max(0, F.lf) * (17 + 7 * flick); F.fl.position.x = Math.sin(F.age * 8) * .18; F.fl.position.z = Math.cos(F.age * 10) * .18;
    F.gl.material.opacity = Math.max(0, F.lf) * (.7 + .3 * Math.sin(F.age * 19));
    if (!F.out && F.age > 300) { F.out = 1; F.lf = 0; S.score -= 50; toast('🔥 Um incêndio saiu de controle! −50', 5000) } if (F.lf <= 0) { if (F.fl.isLight) { F.fl.intensity = 0; scene.add(F.fl); FIRE_POOL.push(F.fl) } scene.remove(F.g); fires.splice(i, 1) }
  }
}
function weatherFx(dt) {
  const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, wd = W.w * 7; rain.visible = W.r > .03; snow.visible = W.s > .03;
  if (rain.visible) { rain.material.opacity = .15 + .25 * W.r; for (let i = 0; i < RN; i++) { const j = i * 3; let x = rw[j] + wd * dt, y = rw[j + 1] - 32 * dt, z = rw[j + 2]; if (y < cy - 15) y += 45; x = cx + ((x - cx + 35) % 70 + 70) % 70 - 35; z = cz + ((z - cz + 35) % 70 + 70) % 70 - 35; if (y > cy + 30) y -= 45; rw[j] = x; rw[j + 1] = y; rw[j + 2] = z; if (IS_MOBILE) { const ri = i * 6; rp[ri] = x; rp[ri + 1] = y; rp[ri + 2] = z; rp[ri + 3] = x - wd * .02; rp[ri + 4] = y + .9; rp[ri + 5] = z } else rp.set([x, y, z, x - wd * .02, y + .9, z], i * 6) } rain.geometry.setDrawRange(0, Math.floor(RN * Math.max(.15, W.r)) * 2); rain.geometry.attributes.position.needsUpdate = true }
  if (snow.visible) { for (let i = 0; i < SN; i++) { const j = i * 3; let x = snp[j] + (Math.sin(tt + i) * .6 + wd * .5) * dt, y = snp[j + 1] - 1.7 * dt, z = snp[j + 2] + Math.cos(tt * .8 + i) * .4 * dt; if (y < cy - 15) y += 45; x = cx + ((x - cx + 35) % 70 + 70) % 70 - 35; z = cz + ((z - cz + 35) % 70 + 70) % 70 - 35; snp[j] = x; snp[j + 1] = y; snp[j + 2] = z } snow.geometry.attributes.position.needsUpdate = true }
}
const cc = $('comp').getContext('2d'), cn = { 0: 'N', 90: 'L', 180: 'S', 270: 'O' };
function compass() {
  const v = cam.getWorldDirection(new T.Vector3()), hd = ((Math.atan2(v.x, -v.z) * 180 / Math.PI) + 360) % 360; cc.clearRect(0, 0, 400, 36); cc.fillStyle = '#0007'; cc.fillRect(0, 0, 400, 26); cc.textAlign = 'center'; cc.font = 'bold 14px sans-serif';
  for (let d = Math.floor(hd / 5) * 5 - 62; d <= hd + 62; d += 5) { const a = ((d % 360) + 360) % 360, x = 200 + (d - hd) * 3.2; if (a % 15) continue; cc.fillStyle = '#fff'; cc.fillRect(x, a % 30 ? 18 : 12, 1.5, a % 30 ? 6 : 12); if (cn[a]) { cc.fillStyle = a ? '#fff' : '#f55'; cc.fillText(cn[a], x, 11) } else if (a % 30 == 0) { cc.font = '10px sans-serif'; cc.fillText(a, x, 10); cc.font = 'bold 14px sans-serif' } }
  cc.fillStyle = '#ffd23a'; cc.beginPath(); cc.moveTo(194, 36); cc.lineTo(206, 36); cc.lineTo(200, 27); cc.fill()
}
function hud(dg) {
  const h = Math.floor(hour), m = Math.floor((hour % 1) * 60), c = W.t + 5 * Math.sin((hour - 9) / 24 * 6.283) - (1 - dayF) * 2, dl = dg > .7 ? 'EXTREMO 🔴' : dg > .45 ? 'Alto 🟠' : dg > .2 ? 'Moderado 🟡' : 'Baixo 🟢';
  const taskCount = S.taskDebris + S.taskSigns + (S.wildlifeDone ? 1 : 0) + CAMP.filter(c => c.done).length; $('info').innerHTML = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} · ${WN[wi]}<br>${(c * 9 / 5 + 32).toFixed(0)}°F / ${c.toFixed(0)}°C · vento ${(W.w * 45).toFixed(0)} km/h<br>Risco de incêndio: ${dl}<br>Pontos: ${S.score}<br>Tarefas de patrulha: ${taskCount}/${9 + CAMP.length}` + (S.mode == 'truck' ? `<br>${Math.abs(tr.v * 3.6).toFixed(0)} km/h` : S.mode == 'tower' && S.binoc ? '<br>🔭 Binóculos ativos' : '');
  $('ammo').textContent = S.hasGun ? `🔫 ${S.mag} / ${S.res}` : S.hasMeter ? '📡 APARELHO CLIMÁTICO' : S.hasFlashlight ? '🔦 LANTERNA ESQ.' : ''; $('cross').style.display = S.zoom > .7 ? 'none' : 'block'
}
const flare = new T.Sprite(new T.SpriteMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,250,230,1)'); r.addColorStop(.1, 'rgba(255,228,175,.6)'); r.addColorStop(.4, 'rgba(255,190,110,.12)'); r.addColorStop(1, 'rgba(255,170,90,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c) })(), blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0 })); flare.scale.set(1100, 1100, 1); flare.renderOrder = 5; scene.add(flare); const _fv = new T.Vector3();
function flareUpd() { const up = sd.y > .02; flare.visible = up; if (!up) return; flare.position.copy(cam.position).addScaledVector(sd, 1500); const d = Math.max(0, cam.getWorldDirection(_fv).dot(sd)); flare.material.opacity = Math.min(1, sd.y * 5) * dayF * Math.max(0, 1 - ovF * 1.3) * Math.max(0, 1 - W.r * 2) * (.2 + .8 * Math.pow(d, 3)) }
const TP = { upd() { }, startAmbient() { }, ambienceVolume() { return 1 }, cycle() { } };
(function() {
  const q = id => $(id);
  const makeAudio = (file) => { const a = new Audio('./audios/' + file); a.preload = 'auto'; a.loop = true; return a };
  const tracks = { bird: makeAudio('bird.mp3'), wind: makeAudio('wind.mp3'), country: makeAudio('country.mp3'), news: makeAudio('news.mp3') };
  const files = { bird: 'bird.mp3', wind: 'wind.mp3', country: 'country.mp3', news: 'news.mp3' };
  const broken = {}, warned = {};
  const radio = { station: 'country', volume: .78, ambience: .45, speed: 1, ambientStarted: false, manualPaused: false, lastMode: S.mode, seeking: false, lastUi: 0, phase: 0, status: 'Aguardando sintonia…' };
  const stations = {
    country: { freq: '88.5', band: 'FM', label: 'FM · MÚSICA', title: 'Willow Creek Country', subtitle: 'Clássicos country para acompanhar sua patrulha.', description: 'COUNTRY ROAD' },
    news: { freq: '750', band: 'AM', label: 'AM · NOTÍCIAS', title: 'Jornal da Floresta', subtitle: 'O boletim local de Willow Creek e arredores.', description: 'JORNAL DA FLORESTA' }
  };
  const vu = q('tapeVu').getContext('2d'), hud = q('tapeHud');
  const activeTrack = () => tracks[radio.station];
  const formatTime = n => { if (!Number.isFinite(n) || n < 0) return '0:00'; n = Math.floor(n); return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0') };
  const status = t => { radio.status = t; q('radioStatus').textContent = t };
  const setPlayState = () => { const a = activeTrack(), on = !a.paused && !a.ended; q('tapePlay').innerHTML = on ? 'Ⅱ <span>PAUSAR</span>' : '▶ <span>REPRODUZIR</span>'; q('tapePlay').setAttribute('aria-label', on ? 'Pausar reprodução' : 'Iniciar reprodução'); q('radioPlayState').textContent = on ? 'NO AR' : 'PAUSADO'; q('tape').querySelector('.signalDot').classList.toggle('paused', !on) };
  const refreshNews = () => {
    const weather = WN[wi] || 'Variável', wind = Math.round(W.w * 45), active = typeof fires !== 'undefined' ? fires.filter(f => !f.out).length : 0;
    q('newsWeather').textContent = 'Tempo: ' + weather;
    q('newsWind').textContent = 'Vento estimado em ' + wind + ' km/h · hora local ' + String(Math.floor(hour)).padStart(2, '0') + 'h.';
    q('newsFire').textContent = active ? active + ' foco(s) sob observação' : 'Mata sob monitoramento';
    q('newsPatrol').textContent = active ? 'A base recomenda atenção redobrada aos sinais de fumaça.' : 'Nenhum foco ativo detectado neste momento.';
    q('newsTickerText').textContent = active ? 'ALERTA: ' + active + ' foco(s) de incêndio em monitoramento. Reporte fumaça pelo rádio.' : 'Serviço florestal: mantenha atenção à estrada, à fauna e a qualquer sinal de fumaça.';
  };
  const renderStation = () => {
    const s = stations[radio.station]; q('tape').dataset.station = radio.station;
    q('radioBand').textContent = s.label; q('radioFreq').innerHTML = s.freq + ' <small>' + s.band + '</small>';
    q('radioTitle').textContent = s.title; q('radioSubtitle').textContent = s.subtitle;
    q('stationCountry').classList.toggle('selected', radio.station === 'country'); q('stationCountry').setAttribute('aria-pressed', String(radio.station === 'country'));
    q('stationNews').classList.toggle('selected', radio.station === 'news'); q('stationNews').setAttribute('aria-pressed', String(radio.station === 'news'));
    q('radioNewsPaper').setAttribute('aria-hidden', String(radio.station !== 'news'));
    if (radio.station === 'news') refreshNews();
    setPlayState();
  };
  const showMissing = key => {
    const file = files[key] || files[radio.station]; status('Não carregou ' + file + ' · confira a pasta do jogo.');
    if (!warned[key]) { warned[key] = true; try { toast('Áudio ausente: ' + file + '. Deixe os quatro MP3s na mesma pasta do HTML.', 5200) } catch (_) { } }
  };
  Object.entries(tracks).forEach(([key, a]) => {
    a.addEventListener('error', () => { broken[key] = true; console.warn('Não foi possível carregar ' + files[key] + '; coloque os MP3s na pasta audios/.'); if (key === radio.station && S.mode === 'truck') showMissing(key); else if ((key === 'bird' || key === 'wind') && radio.ambientStarted && !warned.ambient) { warned.ambient = true; try { toast('Som ambiente não encontrado. Confira bird.mp3 e wind.mp3 na pasta audios/.', 5200) } catch (_) { } } });
    a.addEventListener('loadedmetadata', () => { if (key === radio.station && !radio.seeking) syncTimeline() });
    a.addEventListener('play', () => { if (key === radio.station) { status(radio.station === 'news' ? 'Recebendo boletim local…' : 'Sintonizado · música em reprodução'); setPlayState() } });
    a.addEventListener('pause', () => { if (key === radio.station) setPlayState() });
    a.addEventListener('ended', () => { if (key === radio.station) { a.currentTime = 0; playCurrent() } });
  });
  function applyVolumes() {
    const truck = S.mode === 'truck', d = truck ? 0 : Math.hypot(cam.position.x - tr.x, cam.position.z - tr.z);
    const distance = truck ? 1 : Math.pow(Math.max(0, 1 - d / 62), 2) * .72;
    tracks.country.volume = radio.station === 'country' ? radio.volume * distance : 0;
    tracks.news.volume = radio.station === 'news' ? radio.volume * distance : 0;
    tracks.bird.volume = radio.ambience * .66;
    tracks.wind.volume = radio.ambience * .52;
    tracks.country.playbackRate = radio.speed; tracks.news.playbackRate = radio.speed;
  }
  function playCurrent() {
    const a = activeTrack(); radio.manualPaused = false; a.loop = true; a.playbackRate = radio.speed; applyVolumes();
    let p; try { p = a.play() } catch (e) { status('Não foi possível iniciar o áudio.'); return }
    if (p && p.catch) p.catch(err => { if (err && err.name === 'NotAllowedError') status('Toque em REPRODUZIR para liberar o áudio.'); else showMissing(radio.station); setPlayState() });
    setPlayState();
  }
  function pauseCurrent() { radio.manualPaused = true; activeTrack().pause(); status('Reprodução pausada'); setPlayState() }
  function switchStation(name) {
    if (name === radio.station) return;
    Object.values({ country: tracks.country, news: tracks.news }).forEach(a => { a.pause(); try { a.currentTime = 0 } catch (_) { } });
    radio.station = name; radio.manualPaused = false; renderStation(); status(name === 'news' ? 'Sintonizando o boletim…' : 'Sintonizando Country Road…'); applyVolumes();
    if (S.mode === 'truck') playCurrent(); else status('Estação pronta · entre na picape para ouvir.');
  }
  function syncTimeline() {
    const a = activeTrack(), dur = Number.isFinite(a.duration) ? a.duration : 0;
    q('radioCurrentTime').textContent = formatTime(a.currentTime || 0); q('radioDuration').textContent = formatTime(dur);
    if (!radio.seeking) q('radioSeek').value = dur > 0 ? String(Math.round((a.currentTime / dur) * 1000)) : '0';
    q('radioVolValue').textContent = Math.round(radio.volume * 100) + '%'; q('ambientVolValue').textContent = Math.round(radio.ambience * 100) + '%';
  }
  function startAmbient() {
    if (radio.ambientStarted) return; radio.ambientStarted = true;
    if ((broken.bird || broken.wind) && !warned.ambient) { warned.ambient = true; try { toast('Som ambiente não encontrado. Confira bird.mp3 e wind.mp3 na pasta audios/.', 5200) } catch (_) { } }
    try { initAudio(); if (AC && AC.state === 'suspended') AC.resume().catch(() => { }) } catch (_) { }
    applyVolumes();
    ['bird', 'wind'].forEach(k => { const a = tracks[k]; a.loop = true; const p = a.play(); if (p && p.catch) p.catch(() => { }) });
  }
  q('stationCountry').addEventListener('click', () => switchStation('country'));
  q('stationNews').addEventListener('click', () => switchStation('news'));
  q('tapePlay').addEventListener('click', () => { const a = activeTrack(); if (a.paused || a.ended) playCurrent(); else pauseCurrent() });
  q('tapeStop').addEventListener('click', () => { const a = activeTrack(); try { a.currentTime = 0 } catch (_) { } if (S.mode === 'truck' && !radio.manualPaused) playCurrent(); else { a.pause(); syncTimeline(); status('Pronto para recomeçar'); setPlayState() } });
  q('tapeX').addEventListener('click', () => closeTape());
  q('tapeVol').addEventListener('input', e => { radio.volume = Number(e.target.value) / 100; applyVolumes(); syncTimeline() });
  q('ambientVol').addEventListener('input', e => { radio.ambience = Number(e.target.value) / 100; applyVolumes(); syncTimeline() });
  q('radioSpeed').addEventListener('change', e => { radio.speed = Number(e.target.value) || 1; tracks.country.playbackRate = radio.speed; tracks.news.playbackRate = radio.speed; status('Velocidade ajustada para ' + radio.speed.toLocaleString('pt-BR') + '×') });
  q('radioSeek').addEventListener('pointerdown', () => radio.seeking = true);
  q('radioSeek').addEventListener('input', e => { const a = activeTrack(), dur = Number.isFinite(a.duration) ? a.duration : 0; if (dur > 0) q('radioCurrentTime').textContent = formatTime(dur * Number(e.target.value) / 1000) });
  q('radioSeek').addEventListener('change', e => { const a = activeTrack(), dur = Number.isFinite(a.duration) ? a.duration : 0; if (dur > 0) a.currentTime = dur * Number(e.target.value) / 1000; radio.seeking = false; syncTimeline() });

  renderStation(); syncTimeline();
  TP.startAmbient = startAmbient;
  TP.ambienceVolume = () => radio.ambience;
  // M na picape: 1º toque liga (música country) · 2º troca para as notícias · 3º desliga
  radio.on = false;
  TP.cycle = () => {
    if (S.mode !== 'truck') return;
    if (!radio.on) {
      radio.on = true; radio.station = 'country'; radio.manualPaused = false; renderStation(); playCurrent(); toast('📻 Rádio ligado · FM 88.5 Country Road', 2200);
    } else if (radio.station === 'country') {
      switchStation('news'); toast('📻 AM 750 · Jornal da Floresta', 2200);
    } else {
      radio.on = false; radio.manualPaused = true; tracks.country.pause(); tracks.news.pause(); renderStation(); status('Rádio desligado'); toast('📻 Rádio desligado', 1800);
    }
  };
  TP.upd = () => {
    const truck = S.mode === 'truck';
    if (!IS_MOBILE) { radio.lastMode = S.mode; applyVolumes() } else if (performance.now() - (radio.lastVolumeSync || 0) > 120) { radio.lastMode = S.mode; applyVolumes(); radio.lastVolumeSync = performance.now() }
    const a = activeTrack(); hud.style.display = truck && !S.tapeOpen && playing && !a.paused ? 'block' : 'none';
    if (hud.style.display === 'block') hud.textContent = '♪ ' + stations[radio.station].title + ' · M';
    if (S.tapeOpen && performance.now() - radio.lastUi > 110) { radio.lastUi = performance.now(); syncTimeline(); if (radio.station === 'news') refreshNews(); const on = !a.paused; radio.phase += .22; vu.clearRect(0, 0, 620, 46); for (let i = 0; i < 60; i++) { const env = on ? (.16 + .84 * Math.abs(Math.sin(radio.phase * (1 + i * .035) + i * 1.19) * Math.sin(radio.phase * .63 + i * .53))) * (1 - i / 78) : .035; const h = env * 35 + 2; vu.fillStyle = on ? 'hsl(' + (92 + i * .55) + ',34%,' + (42 + env * 25) + '%)' : '#526657'; vu.fillRect(i * 10.1, 43 - h, 6.5, h) } }
  };
})();
function openTape() { if (S.mode !== 'truck' || S.pcOpen || S.tapeOpen || S.sleeping || !playing) return; S.tapeOpen = true; playing = false; clearKeys(); mobileReset(); $('tape').style.display = 'flex'; if (document.pointerLockElement) document.exitPointerLock(); }
function closeTape() { if (!S.tapeOpen) return; S.tapeOpen = false; $('tape').style.display = 'none'; clearKeys(); playing = true; if (!IS_MOBILE) { const q = cv.requestPointerLock && cv.requestPointerLock(); q && q.catch && q.catch(() => { }); setTimeout(() => { if (!document.pointerLockElement && playing) fb = true }, 450) } }
addEventListener('keydown', e => { if (S.tapeOpen && e.code === 'Escape' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'SELECT') { e.preventDefault(); closeTape() } });
addEventListener('contextmenu', e => { if (IS_MOBILE) e.preventDefault() });
const PN = IS_MOBILE ? 90 : 320, pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 3), pPh = new Float32Array(PN);
for (let i = 0; i < PN; i++) { pPos[i * 3] = rnd(-30, 30); pPos[i * 3 + 1] = rnd(0, 14); pPos[i * 3 + 2] = rnd(-30, 30); pPh[i] = Math.random() * 6.28 }
const pGeo = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(pPos, 3)).setAttribute('color', new T.BufferAttribute(pCol, 3));
const motes = new T.Points(pGeo, new T.PointsMaterial({ size: .22, map: (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(.4, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); return new T.CanvasTexture(c) })(), vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false })); motes.frustumCulled = false; scene.add(motes);
function motesUpd(dt) {
  const o = cam.position, calm = Math.max(0, 1 - W.r * 3 - W.s * 2 - W.f * 1.5); const nf = Math.max(0, 1 - dayF * 2); motes.visible = calm * nf > .03; if (!motes.visible) return; const ng = true; /* vaga-lumes: apenas à noite e sem chuva/neve/neblina */
  for (let i = 0; i < PN; i++) {
    const k = i * 3, ph = pPh[i]; pPos[k] += Math.sin(tt * .4 + ph) * dt * .5; pPos[k + 1] += Math.cos(tt * .3 + ph * 2) * dt * .3; pPos[k + 2] += Math.cos(tt * .35 + ph) * dt * .5;
    const x = pPos[k] - o.x, z = pPos[k + 2] - o.z; if (x > 30) pPos[k] -= 60; else if (x < -30) pPos[k] += 60; if (z > 30) pPos[k + 2] -= 60; else if (z < -30) pPos[k + 2] += 60;
    const g = Math.max(H(pPos[k], pPos[k + 2]), o.y - 12); if (pPos[k + 1] < g + .3) pPos[k + 1] = g + .3 + Math.random() * 1.5; if (pPos[k + 1] > g + 4.2) pPos[k + 1] = g + .6 + Math.random() * 1.5;
    const b = (.5 + .5 * Math.sin(tt * 2 + ph * 3)) * .9 * calm * nf; pCol[k] = ng ? .55 * b : .9 * b; pCol[k + 1] = ng ? .9 * b : .85 * b; pCol[k + 2] = ng ? .25 * b : .6 * b
  }
  pGeo.attributes.position.needsUpdate = pGeo.attributes.color.needsUpdate = true
}
sun.shadow.normalBias = .4;
(function() { if (IS_MOBILE) return; const c = document.createElement('canvas'); c.width = c.height = 160; const g = c.getContext('2d'), d = g.createImageData(160, 160); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 255 } g.putImageData(d, 0, 0); const e = document.createElement('div'); e.style.cssText = 'position:fixed;inset:0;pointer-events:none;opacity:.05;mix-blend-mode:overlay;background:url(' + c.toDataURL() + ')'; document.body.appendChild(e) })();

// ═══════════ UPGRADE: GLB (Torre 12, Guarda 1 NPC) + PBR + pós-processamento ═══════════
var T12 = { x: 0, z: 0, ok: false, y: 0, s: 11, windows: [] };
function gpsT12(g, w2, cx, cy, R0) {
  if (!T12.ok) return; let q = w2(T12.x, T12.z), dx = q[0] - cx, dy = q[1] - cy, d = Math.hypot(dx, dy), edge = d > R0 - 10;
  if (edge) { q = [cx + dx / d * (R0 - 10), cy + dy / d * (R0 - 10)] }
  g.save(); g.translate(q[0], q[1]); g.fillStyle = '#37c8ff'; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, -7); g.lineTo(6, 0); g.lineTo(0, 7); g.lineTo(-6, 0); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#fff'; g.font = 'bold 9px system-ui'; g.textAlign = 'center'; g.fillText('T12', 0, edge ? -10 : 17); g.restore()
}
const ASSET_DIR = 'modelos/', GLB = { guard: ['guard1.glb'] };
const FILES = {}, WAIT = {}, roleOf = n => { n = n.toLowerCase(); return /tow|torr/.test(n) ? 'tower' : /guard/.test(n) ? 'guard' : /wife|espos|mulher/.test(n) ? 'wife' : /daughter|filha/.test(n) ? 'daughter' : null }; let pickEl = null;
function ui(msg, pick) {
  if (!pickEl) { pickEl = document.createElement('div'); pickEl.style.cssText = 'position:fixed;left:50%;top:70px;transform:translateX(-50%);z-index:60;background:#000d;color:#eee;border:1px solid #567;border-radius:10px;padding:8px 12px;font:12px system-ui;max-width:92vw;text-align:center'; document.body.appendChild(pickEl) }
  pickEl.innerHTML = msg + (pick ? '<br><input type="file" id="glbPick" accept=".glb" multiple style="margin-top:6px">' : ''); pickEl.style.display = msg ? 'block' : 'none';
  const i = pickEl.querySelector('#glbPick'); if (i) i.onchange = async () => { for (const f of i.files) { const r = roleOf(f.name); if (!r) continue; FILES[r] = f; if (WAIT[r]) { const w = WAIT[r]; delete WAIT[r]; w(await f.arrayBuffer()) } } }
}
async function getBuf(role) {
  if (FILES[role]) return FILES[role].arrayBuffer();
  for (const n of GLB[role]) { try { const r = await fetch(ASSET_DIR + n); if (r.ok) return await r.arrayBuffer() } catch (e) { } }
  if (!(pickEl && pickEl.querySelector('#glbPick'))) ui('Não consegui ler os .glb automaticamente (abrir com duplo clique bloqueia isso). Selecione os arquivos <b>guard1.glb</b>, <b>wife.glb</b>, <b>daughter.glb</b>.', true);
  return new Promise(res => { WAIT[role] = res })
}
const gltfL = new T.GLTFLoader(), loadGLB = async role => { const b = await getBuf(role); return new Promise((ok, no) => gltfL.parse(b, '', ok, no)) };
// ambiente (IBL) procedural p/ PBR — intensidade segue o dia
let envTex = null; if (0) try { const pm = new T.PMREMGenerator(R), es = new T.Scene(), eg = new T.Mesh(new T.SphereGeometry(50, 32, 16), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 v;void main(){vec3 t=vec3(.35,.55,.95),h=vec3(.85,.9,.95),g=vec3(.12,.15,.1);vec3 c=v.y>0.?mix(h,t,pow(v.y,.6)):mix(h*.5,g,min(1.,-v.y*3.));gl_FragColor=vec4(c,1.);}' })); es.add(eg); envTex = pm.fromScene(es, .02).texture; pm.dispose() } catch (e) { console.warn('PMREM falhou', e) }
const envMats = []; function envOn(m, k = 1) { if (0 && envTex) { m.envMap = envTex; m.envMapIntensity = k; envMats.push([m, k]); m.needsUpdate = true } }
[steel, roofM, wood, glass].forEach(m => envOn(m, .6));
const maxA = IS_MOBILE ? 2 : R.capabilities.getMaxAnisotropy();
function pbr(root, o = {}) {
  const cl = o.clip || null; root.traverse(m => {
    if (!m.isMesh) return; m.castShadow = o.cast !== false; m.receiveShadow = true; m.frustumCulled = !m.isSkinnedMesh;
    const arr = Array.isArray(m.material) ? m.material : [m.material], out = arr.map(a => {
      let n = a;
      if (a.isMeshBasicMaterial) { n = new T.MeshStandardMaterial({ map: a.map, color: a.color, side: a.side, roughness: o.rough ?? .85, metalness: 0, transparent: a.transparent, alphaTest: a.alphaTest }); a.dispose() }
      else { n.roughness = Math.max(n.roughness ?? 1, .04); if (o.metal !== undefined) n.metalness = Math.min(n.metalness, o.metal); if (n.aoMap) n.aoMapIntensity = 1 }
      [n.map, n.normalMap, n.aoMap, n.roughnessMap, n.metalnessMap, n.emissiveMap].forEach(t => { if (t) t.anisotropy = maxA });
      if (n.map) n.map.encoding = T.sRGBEncoding; if (cl) n.clippingPlanes = cl; envOn(n, o.env ?? 1); patch(n, .55); return n
    });
    m.material = Array.isArray(m.material) ? out : out[0]
  }); return root
}
// Torre 12 em posição fixa a partir de agora.
const T12_FIXED = { x: T12_XZ[0], z: T12_XZ[1] };
function pickT12() {
  const fp = 5.6, x = T12_FIXED.x, z = T12_FIXED.z;
  let hmin = 1e9, hmax = -1e9; for (let i = -2; i <= 2; i++)for (let j = -2; j <= 2; j++) { const h = H(x + i * fp / 2, z + j * fp / 2); hmin = Math.min(hmin, h); hmax = Math.max(hmax, h) }
  return { x, z, hmin, hmax, sc: 0 }
}
const AS = { mixer: null, guard: null, yawG: 0 };
const TOWER_SC = 1.4, DECK_FR = 9.95 / 13.04, GUARD_L = [3.4, -3.4]; // escala do modelo; altura relativa do deck; posição do guarda no deck (local)
const CL = { objs: [] }, _rc = new T.Raycaster(), _dn = new T.Vector3(0, -1, 0), _o = new T.Vector3(), _d = new T.Vector3(), _n = new T.Vector3();
const t12Near = (x, z) => T12.ok && Math.hypot(x - T12.x, z - T12.z) < 8.5;
const wN = h => _n.copy(h.face.normal).transformDirection(h.object.matrixWorld);
// altura da superfície andável (degraus, patamares, deck) logo abaixo dos pés; -1e9 se não houver
function t12Ground(x, y, z, vy) {
  if (!t12Near(x, z)) return -1e9; _o.set(x, y + .6, z); _rc.set(_o, _dn); _rc.far = .6 + Math.max(.7, -(vy || 0) * .06);
  const hs = _rc.intersectObjects(CL.objs, true); for (const h of hs) if (wN(h).y > .5) return h.point.y; return -1e9
}
// paredes/guarda-corpos/pilares: raios horizontais acima da altura de degrau; desliza ao longo da parede
function t12Wall(p, nx, nz) {
  if (!t12Near(nx, nz) && !t12Near(p.x, p.z)) return [nx, nz]; let mx = nx - p.x, mz = nz - p.z;
  for (let pass = 0; pass < 2; pass++) {
    const ml = Math.hypot(mx, mz); if (ml < 1e-6) break; const dx = mx / ml, dz = mz / ml; let hit = null, hn = null;
    for (const hy of [.75, 1.45]) {
      _o.set(p.x, p.y + hy, p.z); _d.set(dx, 0, dz); _rc.set(_o, _d); _rc.far = ml + .42;
      for (const h of _rc.intersectObjects(CL.objs, true)) { const n = wN(h); if (Math.abs(n.y) < .6) { if (!hit || h.distance < hit.distance) { hit = h; hn = n.clone() } break } }
    }
    if (!hit) break; hn.y = 0; hn.normalize(); if (hn.x * dx + hn.z * dz > 0) hn.negate(); const dot = mx * hn.x + mz * hn.z; mx -= hn.x * dot; mz -= hn.z * dot
  }
  if (AS.guard && Math.abs(p.y - AS.guard.position.y) < 2.6) { const gx = p.x + mx - AS.guard.position.x, gz = p.z + mz - AS.guard.position.z, gd = Math.hypot(gx, gz); if (gd < .95 && gd > .001) { mx += gx / gd * (.95 - gd); mz += gz / gd * (.95 - gd) } }
  return [p.x + mx, p.z + mz]
}

// Torre 11 (a do jogador): colisão contra pernas, vigas, travessas, escada e placa ao nível do chão.
let CL11 = null; const T11_R = 9.5;
function t11Objs() {
  if (CL11) return CL11; CL11 = []; TW.updateMatrixWorld(true); const bb = new T.Box3();
  TW.traverse(o => { if (o.isMesh && !o.userData.noCol) { bb.setFromObject(o); if (bb.min.y < 4 && bb.max.y > -1.5) { o.geometry.computeBoundingSphere(); CL11.push(o) } } });
  return CL11
}
function t11Wall(p, nx, nz) {
  if (Math.hypot(nx, nz) > T11_R && Math.hypot(p.x, p.z) > T11_R) return [nx, nz];
  const objs = t11Objs(); let mx = nx - p.x, mz = nz - p.z;
  for (let pass = 0; pass < 2; pass++) {
    const ml = Math.hypot(mx, mz); if (ml < 1e-6) break; const dx = mx / ml, dz = mz / ml; let hit = null, hn = null;
    for (const hy of [.75, 1.45]) {
      _o.set(p.x, p.y + hy, p.z); _d.set(dx, 0, dz); _rc.set(_o, _d); _rc.far = ml + .42;
      for (const h of _rc.intersectObjects(objs, true)) { const n = wN(h); if (Math.abs(n.y) < .6) { if (!hit || h.distance < hit.distance) { hit = h; hn = n.clone() } break } }
    }
    if (!hit) break; hn.y = 0; hn.normalize(); if (hn.x * dx + hn.z * dz > 0) hn.negate(); const dot = mx * hn.x + mz * hn.z; mx -= hn.x * dot; mz -= hn.z * dot
  }
  return [p.x + mx, p.z + mz]
}

// Iluminação natural interna: luz diurna invisível que entra pelas janelas.
const DAYLIGHT = { t11: [], t12: [] };
function makeDaylightRig(windowsList, targetList) {
  for (const w of (IS_MOBILE ? windowsList.slice(0, 2) : windowsList)) {
    const p = w.g.getWorldPosition(new T.Vector3()), q = new T.Quaternion();
    w.g.getWorldQuaternion(q);
    const n = new T.Vector3(0, 0, 1).applyQuaternion(q).normalize();
    // foco largo e bem suave, logo atrás da abertura da janela, apontando para dentro da cabine
    const light = new T.SpotLight(0xfff4df, 0, 16, 1.15, 1, 2);
    light.position.copy(p).addScaledVector(n, -.3);
    light.target.position.copy(p).addScaledVector(n, -3);
    scene.add(light, light.target);
    targetList.push({ light, w, normal: n, base: p.clone(), o: null });
  }
}
const _dlS = new T.Vector3(), _dlA = new T.Vector3(), _dlW = new T.Color(1, 1, 1);
function daylightUpd() {
  _dlS.copy(sd).normalize(); const df = Math.max(0, dayF), ov = ovF || 0;
  for (const rig of [DAYLIGHT.t11, DAYLIGHT.t12]) for (const a of rig) {
    const direct = Math.max(0, a.normal.dot(_dlS)), want = a.w.open ? 1 : .12;
    a.o = a.o === null ? want : a.o + (want - a.o) * .06;               // abre/fecha a luz suavemente, sem pulo
    const k = Math.min(1, direct * 1.6) * (1 - ov * .8);             // quanto da luz é feixe de sol (vs. céu difuso)
    _dlA.copy(a.normal).multiplyScalar(-(1 - k)).addScaledVector(_dlS, -k).normalize(); // entra reto no escuro, segue o sol quando ele bate na janela
    a.light.target.position.copy(a.base).addScaledVector(_dlA, 3);
    a.light.color.copy(sun.color).lerp(_dlW, .4);          // quente no pôr do sol, branca ao meio-dia
    a.light.intensity = df * a.o * (14 * (1 - .3 * ov) + 88 * direct * (1 - ov * .85));
  }
}
// Torre 12 = réplica procedural da mesma torre do jogador.
// O modelo 3D externo tower12.glb foi removido desta versão.
function setupTower() {
  const L = pickT12(), G = TW.clone(true);
  G.name = 'Torre 12 — réplica da Torre do Jogador';
  const cloneCab = G.getObjectByName('towerCab');
  if (cloneCab) {
    const cloneShell = G.getObjectByName('towerShell');
    [...cloneCab.children].forEach(ch => { if (ch !== cloneShell) cloneCab.remove(ch) });
  }
  const t12Windows = [];
  const cloneShell = G.getObjectByName('towerShell');
  if (cloneShell) cloneShell.children.forEach(side => {
    const wg = side.children.find(ch => ch.isGroup && Math.abs(ch.position.y - 1.55) < .05);
    if (wg) {
      const shutters = wg.children.filter(ch => { const q = ch.isMesh && ch.geometry && ch.geometry.parameters; return q && Math.abs(q.width - 1.32) < .01 && Math.abs(q.height - 1.18) < .01 && Math.abs(q.depth - .09) < .01 });
      t12Windows.push({ g: wg, shutters, open: false });
    }
  });
  T12.windows = t12Windows;
  const yaw = Math.atan2(L.x, L.z), baseY = L.hmax + .05;
  T12.x = L.x; T12.z = L.z; T12.y = baseY; T12.hh = 22.1;
  G.position.set(L.x, baseY, L.z); G.rotation.y = yaw; scene.add(G); { const fr = G.getObjectByName('flagRig'); if (fr) fr.rotation.y = -.6 - yaw }
  const padM = M(0x6e6757, 1), pad = new T.Mesh(new T.CylinderGeometry(7.7, 11.4, 1.8, 4, 1), padM);
  pad.rotation.y = Math.PI / 4 + yaw; pad.position.set(L.x, baseY - .9, L.z);
  pad.castShadow = pad.receiveShadow = true; scene.add(pad);
  // Saia da base: desce até abaixo do ponto mais baixo do terreno sob a pirâmide (lado do declive não fica no ar)
  let skirt = null;
  { const cy = Math.cos(yaw), sy = Math.sin(yaw), hs = 11.4 * Math.SQRT1_2; let lo = 1e9;
    for (let i = -6; i <= 6; i++)for (let j = -6; j <= 6; j++) { const a = i / 6 * hs, b = j / 6 * hs; lo = Math.min(lo, H(L.x + a * cy + b * sy, L.z - a * sy + b * cy)) }
    const topY = baseY - 1.8, botY = lo - 1.2, h = topY - botY;
    if (h > 0) { skirt = new T.Mesh(new T.CylinderGeometry(11.4, 11.4, h, 4, 1, true), padM); skirt.rotation.y = Math.PI / 4 + yaw; skirt.position.set(L.x, topY - h / 2, L.z); skirt.castShadow = skirt.receiveShadow = true; scene.add(skirt); skirt.updateMatrixWorld(true) } }
  G.updateMatrixWorld(true); pad.updateMatrixWorld(true);
  CL.objs = []; G.traverse(o => { if (o.isMesh && !o.userData.noCol) { o.geometry.computeBoundingSphere(); CL.objs.push(o) } }); pad.geometry.computeBoundingSphere(); CL.objs.push(pad); if (skirt) { skirt.geometry.computeBoundingSphere(); CL.objs.push(skirt) }
  T12.G = G; T12.ok = true;
  makeDaylightRig(T12.windows, DAYLIGHT.t12);
  if (!DAYLIGHT.t11.length) makeDaylightRig(windows, DAYLIGHT.t11);
  return { G, deckY: 21.9 };
}

async function setupGuard(G, deckY) {
  const g = await loadGLB('guard'), root = pbr(g.scene, { env: .6, rough: .85, metal: 0 }), holder = new T.Group();
  holder.add(root); root.scale.setScalar(1.13);
  const bb = new T.Box3().setFromObject(root); root.position.y = -bb.min.y;
  const gl = G.localToWorld(new T.Vector3(GUARD_L[0], deckY + 1.2, GUARD_L[1]));
  _rc.set(gl, _dn); _rc.far = 3.5; let y = G.position.y + deckY;
  for (const h of _rc.intersectObjects(CL.objs, true)) if (wN(h).y > .5) { y = h.point.y; break }
  holder.position.set(gl.x, y, gl.z); scene.add(holder); AS.guard = holder; holder.userData.base = y;
  AS.yawG = Math.atan2(-gl.x, -gl.z); holder.rotation.y = AS.yawG;
  if (g.animations && g.animations.length) {
    AS.mixer = new T.AnimationMixer(root);
    const clip = g.animations[0].clone();
    clip.tracks = clip.tracks.filter(t => !(/Hips/.test(t.name) && /\.position$/.test(t.name)));
    AS.mixer.clipAction(clip).play();
  }
}

// ═══════════ CASA DA FAMÍLIA (longe da floresta, à beira da estrada, 400 m a leste da torre) ═══════════
const HOUSE = new T.Group(); HOUSE.position.set(HX, 0, HZ); scene.add(HOUSE);
const tileT = tex((g, w) => { g.fillStyle = '#e8e4d8'; g.fillRect(0, 0, w, w); g.fillStyle = '#4f6068'; g.fillRect(0, 0, w / 2, w / 2); g.fillRect(w / 2, w / 2, w / 2, w / 2) }, 64, 64, 1); tileT.repeat.set(5, 3);
const fT = woodT.clone(); fT.needsUpdate = true; fT.repeat.set(8, 6);
const hm = { wall: M(0xe6d9ba, .92), trim: M(0x4a3426, .8), roof: M(0x6e2f26, .85), stone: M(0x8d897f, .95, 0, { map: rockT }), floor: M(0xffffff, .7, 0, { map: fT }), tile: M(0xffffff, .45, 0, { map: tileT }), glass: new T.MeshPhysicalMaterial({ color: 0xaaccdd, transparent: true, opacity: .22, roughness: .05, metalness: .2, depthWrite: false }), gl: new T.MeshStandardMaterial({ color: 0xffe0a0, emissive: 0xffb050, emissiveIntensity: .3 }), red: M(0x8a2e2e, 1), blue: M(0x37566b, .95), pink: M(0xe9a3bd, .95), white: M(0xf1ede2, .8), dark: M(0x24201c, .7), metal: M(0xb5b8ba, .35, .8), green: M(0x4c7c46, .9), soil: M(0x3a2818, 1), brown: M(0x7a5a3a, .8), tom: M(0xc23a2a, .7) };
const hb = (w, h, d, m, x, y, z, p = HOUSE) => box(w, h, d, m, x, y, z, p), hc = (x, z, r) => addT(HX + x, HZ + z, r);
const cyl = (rt, rb, h, m, x, y, z, p = HOUSE, sg = 14) => { const q = new T.Mesh(new T.CylinderGeometry(rt, rb, h, sg), m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; p.add(q); return q };
const grp = (x, y, z, ry = 0) => { const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; HOUSE.add(g); return g };
function hCol(x0, z0, x1, z1, gaps = [], r = .32) { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / .45)); for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, u = x1 != x0 ? x : z; if (gaps.some(g => g.door && u > g.a - .05 && u < g.b + .05)) continue; hc(x, z, r) } }
function wall(ax, a0, a1, f, gaps, th = .3, Hh = 3.2) {
  const X = ax == 'x', seg = (s, e, y0, y1) => { if (e - s < .02 || y1 - y0 < .02) return; const l = e - s, c = (s + e) / 2, h = y1 - y0; X ? hb(l, h, th, hm.wall, c, y0 + h / 2, f) : hb(th, h, l, hm.wall, f, y0 + h / 2, c) },
    pt = (l, h, d, m, c, y) => X ? hb(l, h, d, m, c, y, f) : hb(d, h, l, m, f, y, c);
  let cur = a0; gaps = [...gaps].sort((p, q) => p.a - q.a);
  for (const g of gaps) {
    const y0 = g.door ? 0 : 1, y1 = g.door ? 2.25 : 2.3, c = (g.a + g.b) / 2, l = g.b - g.a; seg(cur, g.a, 0, Hh); seg(g.a, g.b, 0, y0); seg(g.a, g.b, y1, Hh); cur = g.b;
    pt(l + .2, .1, th + .1, hm.trim, c, y1 + .05); pt(.1, y1 - y0, th + .1, hm.trim, g.a, (y0 + y1) / 2); pt(.1, y1 - y0, th + .1, hm.trim, g.b, (y0 + y1) / 2);
    if (!g.door) { pt(l + .2, .1, th + .16, hm.trim, c, y0 - .05); pt(l, y1 - y0, .03, hm.glass, c, (y0 + y1) / 2).castShadow = false; pt(.05, y1 - y0, .06, hm.trim, c, (y0 + y1) / 2); pt(l, .05, .06, hm.trim, c, (y0 + y1) / 2) }
  }
  seg(cur, a1, 0, Hh); X ? hCol(a0, f, a1, f, gaps) : hCol(f, a0, f, a1, gaps)
}
// estrutura: piso, paredes, forro, telhado, empena, chaminé
hb(16, .06, 12, hm.floor, 0, .03, 0); hb(9.3, .07, 6, hm.tile, -3.35, .04, 3); hb(16.3, .15, 12.3, hm.white, 0, 3.27, 0);
wall('x', -8, 8, -6, [{ a: -7.4, b: -5.8 }, { a: -4.95, b: -3.05, door: 1 }, { a: -2.4, b: -.8 }, { a: 3, b: 4.6 }, { a: 5.4, b: 7 }]);
wall('x', -8, 8, 6, [{ a: -6.2, b: -4.4 }, { a: -1.8, b: -.2 }, { a: 3.4, b: 5.2 }]);
wall('z', -6, 6, -8, [{ a: -3.4, b: -1.8 }, { a: 2, b: 3.6 }]); wall('z', -6, 6, 8, [{ a: 2, b: 3.8 }]);
wall('z', -6, 6, 1.5, [{ a: -3.9, b: -1.3, door: 1 }], .2); wall('x', 1.5, 8, -.5, [{ a: 4.45, b: 6.35, door: 1 }], .2);
for (const s of [-1, 1]) { const r = hb(17.8, .22, 7.55, hm.roof, 0, 4.72, s * 3.5); r.rotation.x = s * .41 }
hb(17.8, .18, .35, hm.trim, 0, 6.28, 0);
{ const sh = new T.Shape(); sh.moveTo(-6.1, 0); sh.lineTo(6.1, 0); sh.lineTo(0, 3); sh.closePath(); for (const s of [-1, 1]) { const gm = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: .3, bevelEnabled: false }), hm.wall); gm.geometry.translate(0, 0, -.15); gm.rotation.y = Math.PI / 2; gm.position.set(s * 8, 3.2, 0); gm.castShadow = gm.receiveShadow = true; HOUSE.add(gm) } }
hb(1.5, 7, 2, hm.stone, 8.75, 3.5, -3.25); hb(1.8, .2, 2.3, hm.stone, 8.75, 7.1, -3.25); hc(8.75, -3.6, .8); hc(8.75, -2.9, .8);
// varanda: deck, postes, telhadinho, degrau, banco, vaso, porta aberta
hb(5, .14, 2.6, hm.trim, -4, .07, -7.3); hb(2.2, .07, .7, hm.trim, -4, .035, -8.95); for (const x of [-6.3, -1.7]) { hb(.14, 2.8, .14, hm.trim, x, 1.4, -8.45); hc(x, -8.45, .3) }
hb(5.6, .12, 3.1, hm.roof, -4, 3.02, -7.35).rotation.x = -.1; hb(1.5, .07, .45, hm.brown, -2.5, .5, -7.4); for (const x of [-3.1, -1.9]) hb(.07, .5, .4, hm.brown, x, .25, -7.4);
cyl(.25, .18, .4, hm.red, -6, .2, -7.7); sph(.35, 1, .8, 1, -6, .6, -7.7, hm.green, HOUSE); hb(.07, 2.15, 1.3, hm.trim, -4.9, 1.08, -5.2); hb(1, .02, .6, hm.dark, -4, .075, -5.3);
// ── cozinha (esposa) ──
hb(.85, 1.95, .78, hm.metal, -7.3, .98, 5.45);
for (const [x, w] of [[-5.45, 2.8], [-1.85, 2.6], [.4, 1.7]]) { hb(w, .88, .68, hm.brown, x, .44, 5.5); hb(w + .04, .05, .72, hm.white, x, .9, 5.5) }
hb(.9, .88, .68, hm.dark, -3.6, .44, 5.5); hb(.92, .04, .7, hm.metal, -3.6, .9, 5.5); for (const a of [-.2, .2]) for (const b of [-.15, .15]) cyl(.13, .13, .02, hm.dark, -3.6 + a, .93, 5.5 + b);
cyl(.16, .16, .18, hm.metal, -3.8, 1.03, 5.35); cyl(.14, .12, .05, hm.metal, -3.4, .96, 5.65); hb(1, .5, .55, hm.metal, -3.6, 2.15, 5.6); hb(.3, .8, .3, hm.metal, -3.6, 2.8, 5.7);
hb(1.7, .8, .38, hm.brown, .4, 2.1, 5.67); hb(.9, .04, .45, hm.dark, -1.85, .925, 5.5); cyl(.02, .02, .3, hm.metal, -1.85, 1.05, 5.75); hb(.03, .03, .2, hm.metal, -1.85, 1.2, 5.65);
hb(2.6, .9, 1, hm.brown, -3.4, .45, 3); hb(2.7, .06, 1.1, hm.white, -3.4, .93, 3); for (const x of [-4.2, -3.4, -2.6]) cyl(.2, .17, .55, hm.dark, x, .3, 3.95);
cyl(.2, .12, .1, hm.red, -3.4, 1.0, 3); for (const [a, b] of [[-.07, 0], [.07, .05], [0, -.07]]) sph(.07, 1, 1, 1, -3.4 + a, 1.1, 3 + b, hm.tom, HOUSE);
for (const x of [-3.9, -2.9]) { hb(.02, .5, .02, hm.dark, x, 2.75, 3); sph(.2, 1, .7, 1, x, 2.4, 3, hm.gl, HOUSE) }
hCol(-7.6, 5.6, 1.2, 5.6, [], .45); hCol(-4.5, 3, -2.3, 3, [], .55);
// ── sala de jantar ──
hb(3.8, .015, 2.5, hm.red, -3, .075, -2.5); hb(2.3, .06, 1.1, hm.brown, -3, .76, -2.5); for (const x of [-4, -2]) for (const z of [-2.9, -2.1]) hb(.07, .74, .07, hm.brown, x, .37, z);
for (const [x, z, ry] of [[-3.6, -3.3, 0], [-2.4, -3.3, 0], [-3.6, -1.7, Math.PI], [-2.4, -1.7, Math.PI]]) { const c = grp(x, 0, z, ry); hb(.45, .05, .45, hm.brown, 0, .46, 0, c); hb(.45, .55, .05, hm.brown, 0, .75, -.2, c); for (const a of [-.2, .2]) for (const b of [-.2, .2]) hb(.04, .44, .04, hm.brown, a, .22, b, c); cyl(.13, .13, .015, hm.white, 0, .8, .6, c) }
cyl(.03, .03, .14, hm.white, -3, .84, -2.5); sph(.03, 1, 1.6, 1, -3, .93, -2.5, hm.gl, HOUSE); hCol(-4, -2.5, -2, -2.5, [], .65);
hb(.5, .85, 1.8, hm.brown, -7.6, .43, -2.6); hCol(-7.6, -3.4, -7.6, -1.8, [], .4); for (const z of [-3.1, -2.5, -1.9]) { hb(.03, .42, .32, hm.trim, -7.84, 1.6, z); hb(.02, .34, .24, [hm.pink, hm.blue, hm.green][Math.round(z + 3) % 3], -7.82, 1.6, z) }
cyl(.03, .03, 1.7, hm.dark, -6.9, .85, -5.5); for (let i = 0; i < 3; i++)sph(.12, 1, .5, 1, -6.9 + (i - 1) * .12, 1.65 - i * .12, -5.5, [hm.red, hm.blue, hm.green][i], HOUSE);
// ── sala de estar ──
hb(.9, 2.3, 2.6, hm.stone, 7.4, 1.15, -3.25); hb(1.1, .12, 2.9, hm.trim, 7.3, 1.5, -3.25); hb(.1, .95, 1.3, hm.dark, 6.94, .55, -3.25); for (const dz of [-.2, .2]) { cyl(.08, .08, .9, hm.brown, 7.15, .15, -3.25 + dz).rotation.x = Math.PI / 2 } hCol(7.4, -4.4, 7.4, -2.1, [], .6);
hb(3.4, .015, 2.6, hm.blue, 4.9, .075, -3.25);
{ const s = grp(3.2, 0, -3.25, Math.PI / 2); hb(2.4, .45, .95, hm.red, 0, .3, 0, s); hb(2.4, .55, .25, hm.red, 0, .75, -.36, s); for (const x of [-1.1, 1.1]) hb(.25, .35, .95, hm.red, x, .55, 0, s); for (const x of [-.7, 0, .7]) hb(.7, .15, .7, hm.pink, x, .58, .05, s); hCol(3.1, -4.4, 3.1, -2.1, [], .6) }
{ const s = grp(5.6, 0, -5.1, Math.PI * .6); hb(.95, .4, .9, hm.blue, 0, .28, 0, s); hb(.95, .55, .2, hm.blue, 0, .7, -.35, s); for (const x of [-.5, .5]) hb(.2, .3, .9, hm.blue, x, .5, 0, s); hc(5.6, -5.1, .6) }
hb(1.3, .06, .7, hm.brown, 5, .4, -3.25); for (const x of [4.5, 5.5]) for (const z of [-3.5, -3]) hb(.06, .38, .06, hm.brown, x, .2, z); hb(.3, .04, .22, hm.white, 4.8, .45, -3.2); cyl(.05, .04, .09, hm.red, 5.3, .47, -3.3); hc(5, -3.25, .6);
hb(1.9, 2.2, .35, hm.brown, 3.1, 1.1, -.85); for (let i = 0; i < 16; i++) { const r = i >> 3, k = i % 8; hb(.07, .3, .22, M([0x8a2e2e, 0x2e5a7a, 0x4c7c46, 0xc9a030, 0x5a3a6a][(i * 7) % 5], .9), 2.45 + k * .2, .5 + r * .7, -.8) } hCol(2.3, -.9, 3.9, -.9, [], .4);
cyl(.03, .03, 1.6, hm.dark, 2.1, .8, -5.4); sph(.22, 1, .8, 1, 2.1, 1.7, -5.4, hm.gl, HOUSE); cyl(.2, .15, .35, hm.red, 7.3, .18, -5.3); sph(.4, 1, 1.1, 1, 7.3, .7, -5.3, hm.green, HOUSE); hc(7.3, -5.3, .4);
// ── quarto da filha ──
cyl(1.3, 1.3, .02, hm.pink, 4.7, .075, 2.4, HOUSE, 32);
{
  const b = grp(6.9, 0, 4.7); hb(2.1, .3, 1.4, hm.brown, 0, .2, 0, b); hb(2, .2, 1.3, hm.white, 0, .45, 0, b); hb(1.2, .22, 1.34, hm.pink, .4, .5, 0, b); hb(.4, .14, .8, hm.white, -.75, .6, 0, b); hb(.1, .8, 1.5, hm.brown, -1.07, .6, 0, b);
  hb(.6, .12, .6, hm.blue, .5, .62, .3, b).rotation.y = .5; hCol(6.4, 4.7, 7.4, 4.7, [], .8)
}
hb(1.4, .05, .6, hm.brown, 3.2, .75, 5.55); for (const x of [2.55, 3.85]) hb(.05, .75, .5, hm.brown, x, .37, 5.55); hb(.3, .02, .4, hm.white, 3.5, .78, 5.5); cyl(.07, .09, .04, hm.dark, 2.7, .79, 5.65); hb(.5, .02, .34, hm.metal, 3.3, .78, 5.5); hb(.5, .3, .02, hm.dark, 3.3, .93, 5.65).rotation.x = -.25; hb(.2, .05, .16, hm.pink, 3.75, .8, 5.45); cyl(.015, .015, .3, hm.dark, 2.7, .95, 5.65); sph(.1, 1, .7, 1, 2.7, 1.15, 5.65, hm.gl, HOUSE); hCol(2.6, 5.55, 3.8, 5.55, [], .5);
{ const c = grp(3.2, 0, 4.85); hb(.45, .05, .45, hm.pink, 0, .46, 0, c); hb(.45, .5, .05, hm.pink, 0, .73, -.2, c); for (const a of [-.2, .2]) for (const b of [-.2, .2]) hb(.04, .44, .04, hm.brown, a, .22, b, c) }
hb(.6, 2.1, 1.5, hm.white, 1.95, 1.05, 3.1); hb(.02, 2, .03, hm.trim, 2.27, 1.05, 3.1); for (const z of [2.8, 3.4]) sph(.025, 1, 1, 1, 2.28, 1.05, z, hm.metal, HOUSE); hCol(1.95, 2.5, 1.95, 3.7, [], .5);
hb(.8, .45, .5, hm.red, 7.3, .23, .7); hc(7.3, .7, .5); for (const [x, z, m] of [[4.2, 2.8, hm.red], [4.45, 2.95, hm.blue], [4.3, 3.2, hm.green]]) hb(.2, .2, .2, m, x, .19, z); sph(.14, 1, 1, 1, 5.4, .2, 2.2, hm.tom, HOUSE); hb(.03, .7, .5, hm.blue, 4.2, 1.8, 5.96); hb(.03, .7, .5, hm.pink, 5.3, 1.9, 5.96);
for (let i = 0; i < 14; i++) { const t = i / 13; sph(.05, 1, 1, 1, 7.82, 2.55 - .35 * Math.sin(t * Math.PI), 2.1 + t * 3.8, hm.gl, HOUSE) }
for (let i = 0; i < 10; i++)hb(.14, .01, .14, hm.gl, 2.5 + hash(i, 3) * 5, 3.18, .3 + hash(i, 7) * 5.2).rotation.y = i;
for (const [x, z] of [[-3.4, 3], [-3, -2.5], [4.6, -3.2], [4.8, 2.6]]) sph(.14, 1, .6, 1, x, 3.15, z, hm.gl, HOUSE);
// luzes internas e lareira
const hL = [[-3.4, 2.7, 3], [-3, 2.7, -2.5], [4.6, 2.7, -3.2], [4.8, 2.7, 2.6]].slice(0, IS_MOBILE ? 3 : 4).map(a => { const l = new T.PointLight(0xffd9a0, 0, 13, 2); l.position.set(...a); HOUSE.add(l); return l });
const fireL = new T.PointLight(0xff8a3a, 0, 9, 2); fireL.position.set(6.4, .9, -3.25); HOUSE.add(fireL);
const flames = [0, 1, 2].map(i => { const s = new T.Sprite(new T.SpriteMaterial({ map: flameT, color: 0xff8a20, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); s.position.set(7.0, .5, -3.25 + (i - 1) * .3); s.scale.set(.5, .8, 1); HOUSE.add(s); return s });
// quintal: balanço, horta, lenha, caixa de correio
const swings = []; {
  const g = grp(14, 0, 4); box(.14, .14, 4.2, hm.brown, 0, 2.5, 0, g); for (const z of [-2, 2]) { for (const s of [-1, 1]) { beam(new T.Vector3(s, 0, z), new T.Vector3(0, 2.5, z), .12, hm.brown, g); hc(14 + s * .8, 4 + z, .3) } }
  for (const z of [-.7, .7]) { const p = new T.Group(); p.position.set(0, 2.5, z); g.add(p); for (const x of [-.22, .22]) box(.02, 1.75, .02, hm.dark, x, -.88, 0, p); box(.55, .05, .26, hm.red, 0, -1.76, 0, p); swings.push(p) }
}
for (let i = 0; i < 3; i++) { const x = -7 + i * 3; hb(2.4, .4, 1.1, hm.brown, x, .2, 12); hb(2.2, .05, .9, hm.soil, x, .4, 12); for (let j = 0; j < 6; j++) { sph(.2, 1, 1.1, 1, x - .9 + j * .36, .6, 12 + (j % 2 ? .15 : -.15), hm.green, HOUSE); if (j % 2 == i % 2) sph(.07, 1, 1, 1, x - .9 + j * .36, .45, 12.3, hm.tom, HOUSE) } hCol(x - 1.2, 12, x + 1.2, 12, [], .6) }
for (let r = 0; r < 3; r++)for (let k = 0; k < 5 - r; k++)cyl(.14, .14, 1.4, hm.brown, -12, .15 + r * .26, 1 + k * .3 + r * .15, HOUSE, 8).rotation.x = Math.PI / 2; hCol(-12, .9, -12, 1.9, [], .8);
cyl(.35, .4, .5, hm.brown, -12, .25, 6); hc(-12, 6, .5);
{ const m = new T.Group(); m.position.set(HX + 3.8, 0, rz(HX) + 2.5); scene.add(m); box(.1, 1.1, .1, hm.trim, 0, .55, 0, m); box(.3, .25, .5, hm.red, 0, 1.2, 0, m); addT(HX + 3.8, rz(HX) + 2.5, .4) }
// ═══ FAMÍLIA: esposa na cozinha, filha no quarto (GLB junto do guard1.glb) ═══
GLB.wife = ['Wife.glb', 'wife.glb', 'esposa.glb', 'mulher.glb']; GLB.daughter = ['Daughter.glb', 'daughter.glb', 'filha.glb']; GLB.guard.push('Guard1.glb');
const FAM = [];
async function famNPC(role, c) {
  try {
    const g = await loadGLB(role), root = pbr(g.scene, { env: .6, rough: .85, metal: 0 }), hd = new T.Group(); hd.add(root);
    root.updateMatrixWorld(true); let y0 = 1e9, y1 = -1e9, v = new T.Vector3(); root.traverse(o => { if (o.isBone) { o.getWorldPosition(v); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y) } }); let bh = (y1 - y0) * 1.08; if (!(bh > .05 && isFinite(bh))) { const b0 = new T.Box3().setFromObject(root); bh = b0.max.y - b0.min.y } root.scale.multiplyScalar(c.h / Math.max(.01, bh)); root.updateMatrixWorld(true); y0 = 1e9; root.traverse(o => { if (o.isBone) { o.getWorldPosition(v); y0 = Math.min(y0, v.y) } }); if (y0 > 1e8) { y0 = new T.Box3().setFromObject(root).min.y } root.position.y = -y0 + .03;
    hd.position.set(HX + c.x, 0, HZ + c.z); hd.rotation.y = c.yaw; scene.add(hd); hc(c.x, c.z, .5);
    let mx = null; if (g.animations && g.animations.length) { mx = new T.AnimationMixer(root); const cl = g.animations[0].clone(); cl.tracks = cl.tracks.filter(t => !(/Hips/.test(t.name) && /\.position$/.test(t.name))); mx.clipAction(cl).play() }
    FAM.push({ role, g: hd, mx, yaw: c.yaw, x: HX + c.x, z: HZ + c.z, i: 0 })
  } catch (e) { console.error('NPC ' + role, e); window.famErr = 1; ui('Erro ao carregar ' + role + ': ' + (e && e.message || e)) }
}
const FAM_CFG = { wife: { x: -3.6, z: 4.65, yaw: 0, h: 1.9 }, daughter: { x: 4.4, z: 2.3, yaw: 2.89, h: 1.7 } }; // alturas em metros
const setupFamily = () => Promise.all(Object.entries(FAM_CFG).map(([r, c]) => famNPC(r, c)));
const FAM_TALK = {
  wife: {
    day: ["— O almoço já vai sair. Você tem comido direito lá na torre?", "— Cuidado com o urso na mata do oeste. Promete que não vai se arriscar?", "— Esta casa fica quieta demais sem você. Volte logo."],
    night: ["— Já é tarde, amor... Venha comer algo quente antes de voltar pra torre.", "— Leve um casaco. A noite na floresta esfria rápido.", "— Cuidado com o urso na mata do oeste. Promete que não vai se arriscar?"]
  },
  daughter: {
    day: ["— Oi, pai. Tá, eu sei, o quarto tá uma bagunça... depois eu arrumo.", "— Pai, a Júlia me chamou pra ir na cidade sábado. Posso ir? Por favoooor?", "— Sério que você ainda dorme naquela torre? Que legal... e meio assustador.", "— Tirei dez na prova de biologia. Fui eu, tá? Nada de dizer que foi sorte."],
    night: ["— Pai, ainda tô acordada... é que tô terminando um trabalho da escola.", "— Boa noite, pai. Volta com cuidado, tá? Mensagem quando chegar na torre!", "— Ouvi o rádio hoje... você é tipo herói da floresta, né? Não conta pra ninguém que eu disse."]
  }
};
function famLines(r) {
  const t = FAM_TALK[r], L = [...(hour >= 18 || hour < 6 ? t.night : t.day)], f = S.preventedFires || 0;
  if (f > 0) L.push(r == 'wife' ? "— Ouvi no rádio que você conteve " + f + " incêndio" + (f > 1 ? "s" : "") + "! Tenho tanto orgulho de você." : "— Pai, a escola toda comentou dos incêndios que você apagou. Tô com orgulho, viu."); return L
}
function famNear() { if (S.mode != 'foot') return null; let b = null, bd = 2.8; for (const f of FAM) { const d = Math.hypot(S.pos.x - f.x, S.pos.z - f.z); if (d < bd) { bd = d; b = f } } return b }
function familyInteract() { const f = famNear(); if (!f) return false; const L = famLines(f.role); toast(L[f.i++ % L.length], 5200); blip(f.role == 'wife' ? 420 : 640, .06, 'sine', .04); return true }
const _ri = rangerInteraction; rangerInteraction = function() { return familyInteract() || _ri() };
let _sT = 0;
function famUpd(dt) {
  const n = Math.max(0, 1 - dayF); hm.gl.emissiveIntensity = .35 + 1.5 * n; hL.forEach(l => l.intensity = 9 + 30 * n);
  const fk = .85 + .15 * Math.sin(tt * 21) + .1 * Math.sin(tt * 37); fireL.intensity = 11 * fk; flames.forEach((s, i) => { s.scale.set(.45 + .1 * Math.sin(tt * 18 + i), .7 + .2 * Math.sin(tt * 23 + i * 2), 1); s.position.y = .5 + .05 * Math.sin(tt * 15 + i) });
  swings.forEach((s, i) => s.rotation.x = Math.sin(tt * 1.1 + i * 1.7) * .14 * (.4 + W.w));
  const px = S.mode == 'truck' ? tr.x : S.pos.x, pz = S.mode == 'truck' ? tr.z : S.pos.z;
  if (Math.hypot(px - HX, pz - HZ) < 260) { _sT -= dt; if (_sT <= 0) { _sT = .5; puff(new T.Vector3(HX + 8.75, 7.5, HZ - 3.25), 0xb8b8b8, 1.5) } }
  for (const f of FAM) { if (f.mx) f.mx.update(dt); const dx = S.pos.x - f.x, dz = S.pos.z - f.z, tg = Math.hypot(dx, dz) < 6 && S.mode == 'foot' ? Math.atan2(dx, dz) : f.yaw; let da = tg - f.g.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); f.g.rotation.y += da * Math.min(1, dt * 3) }
  if (playing) { const f = famNear(); if (f) { const p = $('prompt'); p.textContent = (p.style.display == 'block' && p.textContent ? p.textContent + ' · ' : '') + 'E — falar com ' + (f.role == 'wife' ? 'a esposa' : 'a filha'); p.style.display = 'block' } }
}
function gpsHome(g, w2, cx, cy, R0) { let q = w2(HX, HZ), dx = q[0] - cx, dy = q[1] - cy, d = Math.hypot(dx, dy), edge = d > R0 - 10; if (edge) q = [cx + dx / d * (R0 - 10), cy + dy / d * (R0 - 10)]; g.save(); g.translate(q[0], q[1]); g.fillStyle = '#ffb23a'; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, -7); g.lineTo(7, 0); g.lineTo(5, 0); g.lineTo(5, 6); g.lineTo(-5, 6); g.lineTo(-5, 0); g.lineTo(-7, 0); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.font = 'bold 9px system-ui'; g.textAlign = 'center'; g.fillText('CASA', 0, edge ? -10 : 17); g.restore() }


// ═══════════ WILLOW CREEK, WA · entrada de madeira da floresta com cancela automática + Torre 11 ═══════════
(function() {
  const GX = 325, GZ = rz(GX), ang = -Math.atan(Math.cos(GX * .02) * .4), ca = Math.cos(ang), sa = Math.sin(ang);
  const W2 = (lx, lz) => [GX + lx * ca + lz * sa, GZ - lx * sa + lz * ca];
  const G = new T.Group(); G.position.set(GX, 0, GZ); G.rotation.y = ang; scene.add(G);
  const signMat = (l1, l2, bg, f1, f2) => M(0xffffff, .8, 0, { map: tex((g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = f1; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16); g.textAlign = 'center'; g.fillStyle = f1; g.font = 'bold 44px system-ui'; g.fillText(l1, w / 2, 66); g.fillStyle = f2; g.font = '28px system-ui'; g.fillText(l2, w / 2, 108) }, 512, 128) });
  // portal
  for (const s of [-1, 1]) { box(.6, 6.4, .6, wood, 0, 1.7, s * 4.9, G); box(.9, .3, .9, steel, 0, .1, s * 4.9, G) }
  box(.5, .5, 10.8, wood, 0, 4.9, 0, G);
  for (const s of [-1, 1]) beam(new T.Vector3(0, 3.6, s * 4.9), new T.Vector3(0, 4.8, s * 3.4), .22, wood, G);
  box(.14, 1.5, 6.2, signMat('NATIONAL FOREST', 'Forest Service · Tower 11 ➜', '#3b2a1a', '#e9dfc6', '#f0b04a'), 0, 3.9, 0, G);
  // cancela
  const ax = 1.2, pivot = new T.Group(); pivot.position.set(ax, 1.25, -3.9); G.add(pivot);
  box(.5, 1.6, .5, wood, ax, .5, -3.9, G); box(.4, 1.5, .4, wood, ax, .45, 4.1, G);
  const lampMat = new T.MeshStandardMaterial({ color: 0xff2200, emissive: 0xff2200, emissiveIntensity: 1.6 }); box(.3, .3, .3, lampMat, ax, 1.45, -3.9, G);
  for (let i = 0; i < 8; i++)box(.16, .18, .95, i % 2 ? M(0xf1ede2, .6) : M(0xc22a22, .6), 0, 0, .475 + i * .95, pivot);
  box(.3, .3, .9, steel, 0, 0, -.6, pivot);
  // cercas laterais acompanhando o terreno
  const fp = [];
  for (const s of [-1, 1]) for (let lz = 5.6; lz <= 27; lz += 2.5) {
    const [wx, wz] = W2(0, s * lz), y = H(wx, wz); fp.push([wx, y, wz, s, lz]);
    beam(new T.Vector3(wx, y - .8, wz), new T.Vector3(wx, y + 1.5, wz), .22, wood); addT(wx, wz, .9);
    if (lz > 5.7) { const [qx, qz] = W2(0, s * (lz - 1.25)); addT(qx, qz, .8) }
  }
  for (let i = 1; i < fp.length; i++) { const a = fp[i - 1], b = fp[i]; if (a[3] != b[3] || b[4] - a[4] < 2) continue; for (const h of [.7, 1.3]) beam(new T.Vector3(a[0], a[1] + h, a[2]), new T.Vector3(b[0], b[1] + h, b[2]), .1, wood) }
  for (const s of [-1, 1]) { const [wx, wz] = W2(0, s * 4.9); addT(wx, wz, .6) }
  // placa "Bem-vindo a Willow Creek" na estrada, perto da casa
  {
    const sx = HX - 45, sz = rz(sx) + 6, y = H(sx, sz), dir = -Math.atan(Math.cos(sx * .02) * .4), g2 = new T.Group(); g2.position.set(sx, y, sz); g2.rotation.y = dir; scene.add(g2);
    for (const s of [-1, 1]) box(.2, 3.6, .2, wood, 0, .8, s * 2.2, g2);
    box(.12, 1.4, 5.2, signMat('WILLOW CREEK', 'Washington · Pop. 1,240', '#1f4d2e', '#ffffff', '#d8ead8'), 0, 2.2, 0, g2); addT(sx, sz, .5)
  }
  // placa da Torre 11 ao pé da torre
  {
    const g3 = new T.Group(); g3.position.set(7.5, H(7.5, -9), -9); g3.rotation.y = .35; scene.add(g3);
    for (const s of [-1, 1]) box(.15, 2.2, .15, wood, s * 1.4, 1.0, 0, g3);
    box(3.4, .9, .1, signMat('TOWER 11', 'Lookout Station', '#3b2a1a', '#e9dfc6', '#f0b04a'), 0, 1.9, 0, g3)
  }
  GATE = {
    x: GX, z: GZ, a: 0, tgt: 0, arm: pivot, lamp: lampMat,
    block(p, r) {
      if (this.a > .5) return 0; const dx = p.x - GX, dz = p.z - GZ, lx = dx * ca - dz * sa, lz = dx * sa + dz * ca;
      if (Math.abs(lz) > 3.9 || Math.abs(lx - ax) > r + .2) return 0; const nl = ax + (lx >= ax ? 1 : -1) * (r + .21); p.x = GX + nl * ca + lz * sa; p.z = GZ - nl * sa + lz * ca; return 1
    }
  };
})();
let _warmed = false;
function warmUp() {
  if (_warmed) return; _warmed = true;
  setTimeout(() => {
    try {
      const saved = [], seen = new Set();
      scene.traverse(o => {
        saved.push([o, o.frustumCulled]); o.frustumCulled = false;
        const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
        for (const m of ms) for (const k in m) { const v = m[k]; if (v && v.isTexture && !seen.has(v)) { seen.add(v); try { R.initTexture(v) } catch (e) { } } }
      });
      R.compile(scene, cam); R.render(scene, cam);
      for (const [o, f] of saved) o.frustumCulled = f;
    } catch (e) { console.warn('warmUp', e) }
  }, 400)
}
function gateU(dt) {
  const g = GATE; if (!g) return; const tk = S.mode == 'truck', px = tk ? tr.x : S.pos.x, pz = tk ? tr.z : S.pos.z, d = Math.hypot(px - g.x, pz - g.z),
    want = d < (tk ? (g.tgt ? 75 : 60) : (g.tgt ? 20 : 12)) ? 1 : 0;
  if (want != g.tgt) { g.tgt = want; g.lamp.color.setHex(want ? 0x22ff66 : 0xff2200); g.lamp.emissive.copy(g.lamp.color); try { blip(want ? 330 : 220, .25, 'square', .04) } catch (e) { } if (want && tk) toast('🚧 Cancela da Floresta Nacional abrindo…', 2200) }
  const tg = want * 1.35, da = tg - g.a; g.a += Math.sign(da) * Math.min(Math.abs(da), dt * 1.6); g.arm.rotation.x = -g.a
}

(async () => {
  try {
    ui('Carregando guarda…');
    const tw = setupTower();
    await Promise.all([setupGuard(tw.G, tw.deckY), setupFamily()]);
    if (!window.famErr) ui(''); warmUp();
  } catch (e) {
    console.error('Falha ao carregar GLB:', e); warmUp();
    ui('Falha ao carregar o Guarda 1: ' + (e && e.message || e) + ' — a Torre 12 agora usa a mesma torre do jogador.');
  }
})();
// pós-processamento: bloom suave; render em sRGB p/ manter ACES/gamma atuais
var comp = null, bloomP = null, gradeU = null;
try {
  if (!/nobloom/.test(location.search) && !IS_MOBILE && T.EffectComposer && T.UnrealBloomPass && T.ShaderPass) {
    const w = innerWidth * R.getPixelRatio(), h = innerHeight * R.getPixelRatio(), rt = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, format: T.RGBAFormat, encoding: T.sRGBEncoding, samples: 4 });
    comp = new T.EffectComposer(R, rt); comp.addPass(new T.RenderPass(scene, cam)); bloomP = new T.UnrealBloomPass(new T.Vector2(innerWidth, innerHeight), .26, .6, .86); comp.addPass(bloomP);
    gradeU = { tDiffuse: { value: null }, uTime: { value: 0 }, uDay: { value: 1 }, uOv: { value: 0 }, uAsp: { value: innerWidth / innerHeight } };
    comp.addPass(new T.ShaderPass({ uniforms: gradeU, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'uniform sampler2D tDiffuse;uniform float uTime,uDay,uOv,uAsp;varying vec2 vUv;' +
      'float hs(vec2 p){p=fract(p*vec2(443.897,441.423));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}' +
      'void main(){vec2 d=vUv-.5;float r2=dot(d,d);vec2 o=d*r2*.008;' +
      'vec3 c=vec3(texture2D(tDiffuse,vUv+o).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-o).b);' + /* aberração cromática leve nas bordas */
      'float l=dot(c,vec3(.2126,.7152,.0722));' +
      'c=mix(vec3(l),c,mix(1.,.8,uOv)*mix(.9,1.07,uDay));' + /* tempo fechado dessatura; noite fica mais fria */
      'c=clamp(c,0.,1.);c=mix(c,c*c*(3.-2.*c),.24);' + /* curva S: contraste filmico */
      'c*=mix(vec3(.9,.97,1.1),vec3(1.035,1.,.95),uDay);' + /* azul à noite, quente de dia */
      'c*=1.-smoothstep(.18,.62,length(d*vec2(uAsp>1.?1.:uAsp,uAsp>1.?1./uAsp:1.)*1.15))*.42;' + /* vinheta */
      'float n=hs(vUv*vec2(1920.,1080.)+fract(uTime)*97.)-.5;c+=n*.04*(1.-l*.7);' + /* grão de filme */
      'gl_FragColor=vec4(clamp(c,0.,1.),1.);}' }));
    document.querySelectorAll('body > div').forEach(e => { if (e.style.mixBlendMode === 'overlay') e.remove() }); /* grão em DOM não é mais necessário */
    addEventListener('resize', () => { comp.setPixelRatio(R.getPixelRatio()); comp.setSize(innerWidth, innerHeight); if (gradeU) gradeU.uAsp.value = innerWidth / innerHeight });
  }
} catch (e) { console.warn('Composer desativado', e); comp = null }
R.shadowMap.type = IS_MOBILE ? T.PCFShadowMap : T.PCFSoftShadowMap; sun.shadow.bias = -.0002; sun.shadow.normalBias = .35;

(function() {
  if (!IS_MOBILE) return;
  pc.style.bottom = 'auto'; pc.style.top = '60px'; pc.style.left = '8px'; pc.style.transformOrigin = 'top left'; pc.style.transform = 'scale(.7)'; // celular não cobre o analógico
  const bind = (id, fn) => { const b = $(id); if (!b) return; b.addEventListener('pointerdown', e => { e.preventDefault(); navigator.vibrate && navigator.vibrate(8); b.classList.add('active'); fn() });['pointerup', 'pointercancel', 'pointerleave'].forEach(t => b.addEventListener(t, () => b.classList.remove('active'))) };
  bind('mGps', () => { if (!playing) return; if (!PH.on) keyP('KeyP'); keyP('Digit7') });
  bind('mAim', () => { if (playing) S.rm = S.rm ? 0 : 1 });
  ['gesturestart', 'dblclick'].forEach(t => document.addEventListener(t, e => e.preventDefault()));
  addEventListener('pointerdown', () => { try { navigator.wakeLock && navigator.wakeLock.request('screen') } catch (e) { } try { screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => { }) } catch (e) { } }, { once: true });
})();
function mobSync() {
  const md = S.mode; if (mobSync.md !== md) { mobSync.md = md; document.body.dataset.mode = md; $('mJump').innerHTML = md == 'truck' ? '🛑<small>FREIO</small>' : '⤒<small>PULAR</small>' }
  const hg = !!S.hasGun; if (mobSync.hg !== hg) { mobSync.hg = hg; document.body.classList.toggle('hasgun', hg) }
  const pr = $('prompt'), seg = pr.style.display == 'none' ? null : pr.textContent.split(' · ').find(x => /^E\s*—/.test(x)), t = seg ? seg.replace(/^E\s*—\s*/, '').trim() : '';
  if (mobSync.pt !== t) { mobSync.pt = t; const b = $('mAct'); b.textContent = t ? '✋ ' + t : '✋ AGIR'; b.classList.toggle('hot', !!t) }
  $('mAim').classList.toggle('active', !!S.rm)
}
function assetsUpd(dt) {
  try {
    famUpd(dt); gateU(dt); if (IS_MOBILE) { assetsUpd._mobSyncT = (assetsUpd._mobSyncT || 0) - dt; if (assetsUpd._mobSyncT <= 0) { assetsUpd._mobSyncT = .09; mobSync() } }
    const k = .25 + .9 * dayF; for (const [m, b] of envMats) m.envMapIntensity = b * k;
    if (AS.mixer) AS.mixer.update(dt);
    if (AS.guard) { const dx = S.pos.x - AS.guard.position.x, dz = S.pos.z - AS.guard.position.z, d = Math.hypot(dx, dz), tgt = d < 90 ? Math.atan2(dx, dz) : AS.yawG; let da = tgt - AS.guard.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); AS.guard.rotation.y += da * Math.min(1, dt * 1.5); AS.guard.position.y = AS.guard.userData.base }
  } catch (e) { if (!assetsUpd.e) { assetsUpd.e = 1; console.error('assetsUpd', e) } }
}
const PERF = /perf/.test(location.search); let _ft = .016, _ftT = 0, _fr = 0, _mobileMotesT = 0;
function adaptRes(dt) {
  // A resolução só muda a cada 1,2 s e com folga entre os limites, evitando oscilações visíveis.
  _ft += (dt - _ft) * .08; _ftT += dt; if (_ftT < 1.2) return; _ftT = 0; let n = prCur;
  const slowFrame = IS_MOBILE ? .024 : .022, fastFrame = IS_MOBILE ? .017 : .0168;
  const downStep = IS_MOBILE ? .18 : .12, upStep = IS_MOBILE ? .035 : .05;
  if (_ft > slowFrame) n = Math.max(PR_MIN, prCur - downStep); else if (_ft < fastFrame) n = Math.min(PR_MAX, prCur + upStep);
  if (Math.abs(n - prCur) > .01) {
    prCur = n; R.setPixelRatio(prCur);
    if (comp) { comp.setPixelRatio(prCur); comp.setSize(innerWidth, innerHeight) }
  }
}
function lakeUpd() { lakeWaveUniforms.time.value = tt; }
function loop(now) { requestAnimationFrame(loop); if (PERF) { const raw = now - (loop.p || now); loop.p = now; if (raw > 45) console.warn('travada', raw | 0, 'ms em x=' + (cam.position.x | 0) + ' z=' + (cam.position.z | 0)) } const dt = last ? Math.min(.05, (now - last) / 1000) : .016; last = now; adaptRes(dt); if (IS_MOBILE) R.shadowMap.needsUpdate = (_fr++ % 3) === 0; if (playing) { try { step(dt) } catch (err) { if (!loop.err) { loop.err = 1; console.error('Erro no step():', err); ui('Erro no jogo: ' + (err && err.message || err)) } } } else { skyUpd(dt) } flareUpd(); if (IS_MOBILE) { _mobileMotesT += dt; if (_mobileMotesT >= 1 / 15) { motesUpd(_mobileMotesT); _mobileMotesT = 0 } } else motesUpd(dt); TP.upd(); assetsUpd(dt); lakeUpd(); if (comp) { if (gradeU) { gradeU.uTime.value = now * .001; gradeU.uDay.value = dayF; gradeU.uOv.value = ovF } if (bloomP) bloomP.strength = .24 + .3 * (1 - dayF) + .08 * ovF; comp.render() } else R.render(scene, cam) }

requestAnimationFrame(loop);