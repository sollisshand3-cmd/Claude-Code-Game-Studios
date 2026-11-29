// PROTOTYPE - NOT FOR PRODUCTION
// Question: adakah hari persediaan yang tenang-tapi-menyeramkan, diikuti dunia yang runtuh secara logik, membuatkan pemain mahu terus bertahan?
// Date: 2026-11-29
// Rendering: renderer, isometric camera, day-night lights, weather look, water mirror, post effects,
// graphics settings, shared materials and a geometry builder for merged low-poly meshes.
'use strict';

const GFX = {};
const SETTINGS_DEFAULT = { quality: 'tinggi', res: 'auto', scale: 1, shadows: 'tinggi', textures: 'tinggi', water: true, fps: 60, post: true, grass: 'tinggi', showFps: false, music: 0.6, sfx: 0.8 };
let SETTINGS = Object.assign({}, SETTINGS_DEFAULT);
try { const s = JSON.parse(localStorage.getItem('sehari_settings') || 'null'); if (s) Object.assign(SETTINGS, s); } catch (e) { /* storage blocked */ }
function saveSettings() { try { localStorage.setItem('sehari_settings', JSON.stringify(SETTINGS)); } catch (e) { /* ignore */ } }

const QUALITY_PRESETS = {
  rendah: { scale: 0.75, shadows: 'mati', textures: 'rendah', water: false, post: false, grass: 'rendah' },
  sederhana: { scale: 1, shadows: 'rendah', textures: 'rendah', water: false, post: true, grass: 'sederhana' },
  tinggi: { scale: 1, shadows: 'tinggi', textures: 'tinggi', water: true, post: true, grass: 'tinggi' },
  ultra: { scale: 1.25, shadows: 'ultra', textures: 'tinggi', water: true, post: true, grass: 'ultra' },
};

// ---------- geometry builder: merges boxes / shapes into one non-indexed vertex-coloured mesh ----------
class GeoBuilder {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.uv = []; }
  addGeo(geo, m, color) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    const c = new THREE.Color(color);
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const v = new THREE.Vector3();
    const vc = g.attributes.color;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m); this.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); this.nor.push(v.x, v.y, v.z);
      if (vc) this.col.push(vc.getX(i) * c.r, vc.getY(i) * c.g, vc.getZ(i) * c.b); else this.col.push(c.r, c.g, c.b);
      if (u) this.uv.push(u.getX(i), u.getY(i)); else this.uv.push(0, 0);
    }
    if (g !== geo) g.dispose();
  }
  box(w, h, d, x, y, z, color, ry = 0, rx = 0, rz = 0) {
    const g = GeoBuilder.unitBox;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(w, h, d));
    // uv scaled by size so the detail texture tiles per metre
    const start = this.uv.length;
    this.addGeo(g, m, color);
    for (let i = start; i < this.uv.length; i += 2) { this.uv[i] *= Math.max(w, d); this.uv[i + 1] *= h; }
  }
  shape(geo, x, y, z, color, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
    this.addGeo(geo, m, color);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    return g;
  }
  get empty() { return this.pos.length === 0; }
}
GeoBuilder.unitBox = new THREE.BoxGeometry(1, 1, 1);

// ---------- textures, drawn in code ----------
function canvasTex(size, fn, repeat = true) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); fn(g, size);
  const t = new THREE.CanvasTexture(c);
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function noiseFill(g, s, base, spread, count, sizeMax, seedv = 7) {
  let st = seedv;
  const r = () => { st = (st * 16807) % 2147483647; return st / 2147483647; };
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let i = 0; i < count; i++) {
    const v = Math.floor((r() - 0.5) * spread);
    g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v) / 255})`;
    const w = 1 + r() * sizeMax; g.fillRect(r() * s, r() * s, w, w);
  }
}

function initGfx() {
  const cv = document.getElementById('view');
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: !CHEAP && (SETTINGS.quality === 'tinggi' || SETTINGS.quality === 'ultra'), powerPreference: 'high-performance' });
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.0;
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.shadowMap.type = THREE.PCFShadowMap;
  r.localClippingEnabled = false;
  GFX.r = r;
  const scene = new THREE.Scene();
  GFX.scene = scene;
  scene.fog = new THREE.Fog(0x9aa7b0, 60, 200);
  scene.background = new THREE.Color(0x0a0d12);

  const cam = new THREE.OrthographicCamera(-10, 10, 10, -10, 1, 400);
  GFX.cam = cam;
  GFX.camAngle = Math.PI / 4; GFX.camAngleTarget = Math.PI / 4;
  GFX.camTarget = new THREE.Vector3(); GFX.zoom = tune.cam_zoom; GFX.zoomTarget = tune.cam_zoom;
  GFX.shake = 0;

  // lights
  const hemi = new THREE.HemisphereLight(0xbfd8ff, 0x4a4030, 0.6); scene.add(hemi); GFX.hemi = hemi;
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
  sun.castShadow = true;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  const sc = sun.shadow.camera; sc.left = -34; sc.right = 34; sc.top = 34; sc.bottom = -34; sc.near = 1; sc.far = 220;
  scene.add(sun); scene.add(sun.target); GFX.sun = sun;
  const flash = new THREE.SpotLight(0xfff2cc, 0, 24, 0.5, 0.45, 1.3);
  flash.castShadow = false; scene.add(flash); scene.add(flash.target); GFX.flash = flash;
  GFX.pool = [];
  for (let i = 0; i < 6; i++) { const p = new THREE.PointLight(0xffc977, 0, 14, 1.6); p.castShadow = false; scene.add(p); GFX.pool.push(p); }

  // shared materials
  const detail = canvasTex(128, (g, s) => noiseFill(g, s, '#ffffff', 70, 1400, 2, 11));
  const asphalt = canvasTex(256, (g, s) => { noiseFill(g, s, '#ffffff', 90, 6000, 2, 3); let st = 5; const lr = () => { st = (st * 16807) % 2147483647; return st / 2147483647; }; g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 1; for (let i = 0; i < 9; i++) { g.beginPath(); let x = lr() * s, y = lr() * s; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (lr() - 0.5) * 30; y += (lr() - 0.5) * 30; g.lineTo(x, y); } g.stroke(); } });
  const planks = canvasTex(128, (g, s) => { noiseFill(g, s, '#ffffff', 50, 900, 2, 5); g.fillStyle = 'rgba(0,0,0,0.22)'; for (let i = 0; i < 8; i++) g.fillRect(0, i * 16, s, 1.5); });
  const siding = canvasTex(128, (g, s) => { noiseFill(g, s, '#ffffff', 40, 700, 2, 9); g.fillStyle = 'rgba(0,0,0,0.13)'; for (let i = 0; i < 10; i++) g.fillRect(0, i * 13, s, 2); });
  const shingles = canvasTex(128, (g, s) => { noiseFill(g, s, '#ffffff', 60, 900, 2, 13); g.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 0; y < 8; y++) { g.fillRect(0, y * 16, s, 1.5); for (let x = 0; x < 8; x++) g.fillRect(x * 16 + (y % 2) * 8, y * 16, 1.5, 16); } });
  const tiles = canvasTex(128, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); g.fillStyle = 'rgba(0,0,0,0.18)'; for (let i = 0; i < 4; i++) { g.fillRect(0, i * 32, s, 2); g.fillRect(i * 32, 0, 2, s); } });
  GFX.tex = { detail, asphalt, planks, siding, shingles, tiles };

  const std = o => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.9, metalness: 0 }, o));
  window.MAT = {
    terrain: std({ vertexColors: true, flatShading: true, roughness: 0.95 }),
    road: std({ color: 0x3a3c40, roughness: 0.85, map: asphalt }),
    line: std({ color: 0xd8c25a, roughness: 0.8 }),
    walk: std({ color: 0x9a978f, roughness: 0.9, map: detail }),
    walls: std({ vertexColors: true, map: siding, roughness: 0.88 }),
    inner: std({ vertexColors: true, map: detail, roughness: 0.9 }),
    roof: std({ vertexColors: true, flatShading: true, map: shingles, roughness: 0.8 }),
    floorWood: std({ color: 0x9a7048, map: planks, roughness: 0.75 }),
    floorTile: std({ color: 0xc9c5b8, map: tiles, roughness: 0.5 }),
    floorLab: std({ color: 0xaeb6b4, map: tiles, roughness: 0.4 }),
    furn: std({ vertexColors: true, flatShading: true, map: detail, roughness: 0.8 }),
    props: std({ vertexColors: true, flatShading: true, roughness: 0.75 }),
    glassDark: std({ color: 0x223040, roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.55 }),
    glassLit: new THREE.MeshStandardMaterial({ color: 0x332a10, emissive: 0xffc66a, emissiveIntensity: 1.4, roughness: 0.3 }),
    glassLab: new THREE.MeshStandardMaterial({ color: 0x103018, emissive: 0x39ff6a, emissiveIntensity: 1.6, roughness: 0.3 }),
    door: std({ color: 0x6b4428, map: planks, roughness: 0.8 }),
    board: std({ color: 0xa07a48, map: planks, roughness: 0.85 }),
    built: std({ color: 0xb58a55, map: planks, roughness: 0.85 }),
    tree: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    rock: std({ vertexColors: true, flatShading: true, roughness: 0.95 }),
    lampBulbOn: new THREE.MeshBasicMaterial({ color: 0xffe3a0 }),
    lampBulbOff: std({ color: 0x555555 }),
    pool: new THREE.MeshBasicMaterial({ color: 0xffb860, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false }),
    poolLab: new THREE.MeshBasicMaterial({ color: 0x40ff70, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }),
    ghostOk: new THREE.MeshBasicMaterial({ color: 0x5cff8a, transparent: true, opacity: 0.45, depthWrite: false }),
    ghostBad: new THREE.MeshBasicMaterial({ color: 0xff4a3a, transparent: true, opacity: 0.45, depthWrite: false }),
    flame: new THREE.MeshBasicMaterial({ color: 0xffa030, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
    xray: new THREE.MeshBasicMaterial({ color: 0x9fd6ff, transparent: true, opacity: 0.35, depthTest: true, depthFunc: THREE.GreaterDepth, depthWrite: false }),
  };
  MAT.pool.userData.base = 0.25;
  MAT.lightPoolTex = canvasTex(64, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); }, false);
  MAT.pool.map = MAT.lightPoolTex; MAT.poolLab.map = MAT.lightPoolTex;
  GFX.texMats = [[MAT.road, asphalt], [MAT.walk, detail], [MAT.walls, siding], [MAT.inner, detail], [MAT.roof, shingles], [MAT.floorWood, planks], [MAT.floorTile, tiles], [MAT.floorLab, tiles], [MAT.furn, detail], [MAT.door, planks], [MAT.board, planks], [MAT.built, planks]];
  GFX.wetMats = [MAT.road, MAT.terrain, MAT.walk, MAT.roof];

  // grass wind sway
  MAT.grass = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  GFX.windUniform = { value: 0 };
  GFX.windStrength = { value: 0.25 };
  MAT.grass.onBeforeCompile = sh => {
    sh.uniforms.uWind = GFX.windUniform; sh.uniforms.uWindS = GFX.windStrength;
    sh.vertexShader = 'uniform float uWind; uniform float uWindS;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       vec4 wp = instanceMatrix * vec4(position,1.0);
       float sway = sin(uWind*1.7 + wp.x*0.35 + wp.z*0.27) * uWindS * position.y;
       transformed.x += sway; transformed.z += sway*0.6;`);
  };

  // post pass
  GFX.post = { rt: null, quad: null };
  const postMat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0 }, uGrain: { value: 0.04 }, uHurt: { value: 0 }, uDesat: { value: 0 }, uVirus: { value: 0 }, uBlur: { value: 0 }, uAberr: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uFlash: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uVig,uGrain,uHurt,uDesat,uVirus,uBlur,uAberr,uFlash; uniform vec2 uRes; varying vec2 vUv;
      void main(){
        vec2 uv=vUv; vec2 d=uv-0.5;
        vec3 col=texture2D(tDiffuse,uv).rgb;
        if(uBlur>0.01){ float k=uBlur*0.006; col=col*0.36+texture2D(tDiffuse,uv+vec2(k,0.)).rgb*0.16+texture2D(tDiffuse,uv-vec2(k,0.)).rgb*0.16+texture2D(tDiffuse,uv+vec2(0.,k)).rgb*0.16+texture2D(tDiffuse,uv-vec2(0.,k)).rgb*0.16; }
        if(uAberr>0.01){ float a=uAberr*0.008; col.r=texture2D(tDiffuse,uv+d*a).r; col.b=texture2D(tDiffuse,uv-d*a).b; }
        float l=dot(col,vec3(0.299,0.587,0.114)); col=mix(col,vec3(l),clamp(uDesat,0.,1.));
        col=mix(col,col*vec3(0.78,1.12,0.72),clamp(uVirus,0.,1.));
        float r=length(d*vec2(uRes.x/uRes.y,1.)); float v=smoothstep(1.05,0.25,r*(1.0+uVig*0.8)); col*=mix(0.55,1.0,v);
        col=mix(col,vec3(0.45,0.0,0.0),clamp(uHurt,0.,1.)*smoothstep(0.25,0.85,r));
        col+=vec3(uFlash);
        float n=fract(sin(dot(floor(uv*uRes)+fract(uTime)*91.7,vec2(12.9898,78.233)))*43758.5453);
        col+=(n-0.5)*uGrain;
        gl_FragColor=vec4(max(col,0.),1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    depthTest: false, depthWrite: false,
  });
  GFX.post.mat = postMat;
  GFX.post.scene = new THREE.Scene();
  GFX.post.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat); quad.frustumCulled = false;
  GFX.post.scene.add(quad);

  // water mirror
  GFX.refl = { rt: new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType }), cam: new THREE.OrthographicCamera(), mat: new THREE.Matrix4(), plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -WL) };
  MAT.water = new THREE.ShaderMaterial({
    uniforms: { tRefl: { value: GFX.refl.rt.texture }, uTexMat: { value: GFX.refl.mat }, uTime: { value: 0 }, uReflOn: { value: 1 }, uDeep: { value: new THREE.Color(0x123038) }, uSky: { value: new THREE.Color(0x6a8090) }, uRain: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 1000 } },
    vertexShader: `uniform mat4 uTexMat; varying vec4 vRefl; varying vec3 vW; varying float vFogDepth;
      void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vRefl=uTexMat*w; vec4 mv=viewMatrix*w; vFogDepth=-mv.z; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D tRefl; uniform float uTime,uReflOn,uRain; uniform vec3 uDeep,uSky,uSunDir,uSunCol; uniform vec3 fogColor; uniform float fogNear,fogFar;
      varying vec4 vRefl; varying vec3 vW; varying float vFogDepth;
      float hh(vec2 p){ return sin(p.x*0.8+uTime*1.2)*0.5+sin(p.y*1.1-uTime*0.9)*0.5+sin((p.x+p.y)*2.3+uTime*2.1)*0.22+sin((p.x-p.y)*5.0-uTime*3.0)*0.08*(1.+uRain*4.); }
      void main(){
        vec2 p=vW.xz; float e=0.12;
        vec2 gr=vec2(hh(p+vec2(e,0.))-hh(p-vec2(e,0.)), hh(p+vec2(0.,e))-hh(p-vec2(0.,e)))/(2.*e);
        vec3 n=normalize(vec3(-gr.x*0.18,1.,-gr.y*0.18));
        vec2 uv=vRefl.xy/vRefl.w+n.xz*0.035;
        vec3 refl=uReflOn>0.5? texture2D(tRefl,uv).rgb : uSky*0.8;
        vec3 col=mix(uDeep, refl, 0.62);
        vec3 h=normalize(uSunDir+vec3(0.,1.,0.));
        float sp=pow(max(dot(n,h),0.),90.);
        col+=uSunCol*sp*1.4;
        float fogF=smoothstep(fogNear,fogFar,vFogDepth); col=mix(col,fogColor,fogF);
        gl_FragColor=vec4(col,0.9);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
  });

  addEventListener('resize', resizeGfx);
  applySettings();
}

function resizeGfx() {
  const r = GFX.r; if (!r) return;
  let w = innerWidth, h = innerHeight;
  const res = SETTINGS.res;
  if (res !== 'auto') { const [rw, rh] = res.split('x').map(Number); const k = Math.min(rw / w, rh / h); w = Math.round(w * k); h = Math.round(h * k); }
  const scale = CHEAP ? 0.5 : SETTINGS.scale;
  r.setPixelRatio(1);
  const pw = Math.max(1, Math.round(w * scale * (res === 'auto' && !CHEAP ? Math.min(devicePixelRatio || 1, 2) : 1)));
  const ph = Math.max(1, Math.round(h * scale * (res === 'auto' && !CHEAP ? Math.min(devicePixelRatio || 1, 2) : 1)));
  r.setSize(pw, ph, false);
  r.domElement.style.width = '100vw'; r.domElement.style.height = '100vh';
  GFX.aspect = innerWidth / innerHeight;
  GFX.pw = pw; GFX.ph = ph;
  if (GFX.post.rt) GFX.post.rt.dispose();
  GFX.post.rt = new THREE.WebGLRenderTarget(pw, ph, { type: THREE.HalfFloatType, samples: SETTINGS.quality === 'ultra' || SETTINGS.quality === 'tinggi' ? 4 : 0 });
  GFX.post.mat.uniforms.uRes.value.set(pw, ph);
  const rs = SETTINGS.quality === 'ultra' ? 1024 : 512;
  GFX.refl.rt.setSize(Math.round(rs * GFX.aspect), rs);
}

function applySettings() {
  const r = GFX.r; if (!r) return;
  const sh = CHEAP ? 'mati' : SETTINGS.shadows;
  r.shadowMap.enabled = sh !== 'mati';
  const size = sh === 'ultra' ? 4096 : sh === 'tinggi' ? 2048 : 1024;
  if (GFX.sun.shadow.mapSize.x !== size) { GFX.sun.shadow.mapSize.set(size, size); if (GFX.sun.shadow.map) { GFX.sun.shadow.map.dispose(); GFX.sun.shadow.map = null; } }
  GFX.sun.castShadow = sh !== 'mati';
  GFX.flash.castShadow = sh === 'ultra';
  const hi = SETTINGS.textures === 'tinggi';
  for (const [m, t] of GFX.texMats) { const want = hi ? t : null; if (m.map !== want) { m.map = want; m.needsUpdate = true; } }
  for (const t of Object.values(GFX.tex)) t.anisotropy = hi ? 8 : 1;
  MAT.water.uniforms.uReflOn.value = SETTINGS.water && !CHEAP ? 1 : 0;
  resizeGfx();
  if (typeof applyGrassSetting === 'function') applyGrassSetting();
  saveSettings();
}

// ---------- isometric camera ----------
function updateCamera(dt, target) {
  GFX.camAngle += wrapA(GFX.camAngleTarget - GFX.camAngle) * Math.min(1, dt * 7);
  GFX.zoom += (GFX.zoomTarget - GFX.zoom) * Math.min(1, dt * 8);
  if (target) GFX.camTarget.lerp(target, Math.min(1, dt * tune.cam_follow));
  const cam = GFX.cam, a = GFX.camAngle, el = 0.66; // ~38 degrees of elevation
  const d = 120;
  const sx = GFX.shake > 0 ? (rng() - 0.5) * GFX.shake : 0, sz = GFX.shake > 0 ? (rng() - 0.5) * GFX.shake : 0;
  GFX.shake = Math.max(0, GFX.shake - dt * 2.5);
  const t = GFX.camTarget;
  cam.position.set(t.x + Math.sin(a) * Math.cos(el) * d + sx, t.y + Math.sin(el) * d, t.z + Math.cos(a) * Math.cos(el) * d + sz);
  cam.up.set(0, 1, 0);
  cam.lookAt(t.x + sx, t.y, t.z + sz);
  const h = GFX.zoom / 2, w = h * (GFX.aspect || 1.6);
  cam.left = -w; cam.right = w; cam.top = h; cam.bottom = -h; cam.near = 1; cam.far = 400;
  cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  // shadow camera follows the view, snapped to texels to avoid shimmer
  const s = GFX.sun, ext = Math.max(24, GFX.zoom * 1.25);
  const sc = s.shadow.camera; sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.updateProjectionMatrix();
  const texel = (ext * 2) / s.shadow.mapSize.x;
  const fx = Math.round(t.x / texel) * texel, fz = Math.round(t.z / texel) * texel;
  s.target.position.set(fx, 0, fz);
  s.position.set(fx + GFX.sunDir.x * 100, GFX.sunDir.y * 100, fz + GFX.sunDir.z * 100);
  s.target.updateMatrixWorld();
}

// Screen -> ground point
const _ray = new THREE.Raycaster(), _ndc = new THREE.Vector2(), _plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), _hit = new THREE.Vector3();
function screenToGround(mx, my, y = 0) {
  _ndc.set((mx / innerWidth) * 2 - 1, -(my / innerHeight) * 2 + 1);
  _ray.setFromCamera(_ndc, GFX.cam);
  _plane.constant = -y;
  return _ray.ray.intersectPlane(_plane, _hit) ? _hit.clone() : null;
}
function worldToScreen(v) { const p = v.clone().project(GFX.cam); return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight, vis: p.z < 1 && p.z > -1 }; }

// ---------- lighting by time of day and weather ----------
// keys: hour, sun colour, sun intensity, hemi sky, hemi ground, hemi intensity, fog colour, exposure
const LIGHT_KEYS = [
  [0, 0x6c84c8, 0.253, 0x1a2747, 0x0b0e14, 0.725, 0x0b1222, 1.15],
  [4.5, 0x6c84c8, 0.23, 0x1c2a4a, 0x0b0e14, 0.696, 0x0d1426, 1.15],
  [5.6, 0xff8a5c, 0.575, 0x5a4a6e, 0x231a20, 0.725, 0x4a3a52, 1.05],
  [6.6, 0xffb27a, 1.61, 0x9ab0d0, 0x4a3a2c, 0.87, 0xd2a688, 1.0],
  [8.5, 0xfff0d8, 2.645, 0xbcd4ff, 0x5a4c38, 0.943, 0xb8c6d2, 1.0],
  [12, 0xfff6e8, 2.99, 0xc6dcff, 0x5c4e3a, 1.015, 0xbfcbd6, 1.0],
  [16, 0xffe6c0, 2.645, 0xbccfee, 0x5a4a34, 0.943, 0xc0c0c0, 1.0],
  [17.8, 0xff9a52, 1.84, 0x9d8ab8, 0x4a3226, 0.87, 0xd28a5a, 1.0],
  [18.8, 0xff6a4a, 0.805, 0x5e4a80, 0x2a1a22, 0.754, 0x5a3a5e, 1.05],
  [19.8, 0x7a86c8, 0.287, 0x23305a, 0x0d1018, 0.725, 0x141a30, 1.12],
  [24, 0x6c84c8, 0.253, 0x1a2747, 0x0b0e14, 0.725, 0x0b1222, 1.15],
];
const _ca = new THREE.Color(), _cb = new THREE.Color();
function lerpKey(h, idx) {
  let k = 0; while (k < LIGHT_KEYS.length - 2 && LIGHT_KEYS[k + 1][0] <= h) k++;
  const A = LIGHT_KEYS[k], B = LIGHT_KEYS[k + 1], t = (h - A[0]) / (B[0] - A[0]);
  if (typeof A[idx] === 'number' && idx !== 1 && idx !== 3 && idx !== 4 && idx !== 6) return lerp(A[idx], B[idx], t);
  return _ca.set(A[idx]).lerp(_cb.set(B[idx]), t).clone();
}
GFX.sunDir = new THREE.Vector3(0.4, 0.8, 0.3).normalize();
function updateLighting(hour, wx, flashOn) {
  const sunCol = lerpKey(hour, 1), sunI = lerpKey(hour, 2), sky = lerpKey(hour, 3), gnd = lerpKey(hour, 4), hemiI = lerpKey(hour, 5), fog = lerpKey(hour, 6), expo = lerpKey(hour, 7);
  const day = hour > 5.6 && hour < 19.2;
  // sun travels east -> west; moon at night from the other side
  const t = day ? (hour - 5.6) / (19.2 - 5.6) : ((hour + 24 - 19.2) % 24) / (24 - 19.2 + 5.6);
  const az = Math.PI * (0.15 + t * 0.7), el = Math.max(0.18, Math.sin(t * Math.PI)) * 1.1;
  GFX.sunDir.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el) * 0.6 + 0.3).normalize();
  const cloud = wx.cloud, rain = wx.rain, fogW = wx.fog;
  const dim = 1 - cloud * 0.72;
  GFX.sun.color.copy(sunCol).lerp(_ca.set(0x9aa4b0), cloud * 0.6);
  GFX.sun.intensity = sunI * dim + wx.lightning * 6;
  GFX.hemi.color.copy(sky).lerp(_ca.set(day ? 0x8a949e : 0x20262e), cloud * 0.55);
  GFX.hemi.groundColor.copy(gnd);
  GFX.hemi.intensity = hemiI * (1 - cloud * 0.25) + wx.lightning * 3;
  const fc = fog.clone().lerp(_ca.set(day ? 0x8c949a : 0x161a20), Math.max(cloud * 0.5, fogW * 0.7));
  GFX.scene.fog.color.copy(fc); GFX.scene.background.copy(fc).multiplyScalar(0.6);
  const vz = GFX.zoom;
  GFX.scene.fog.near = 100 + vz * 0.5 - fogW * 85 - rain * 12;
  GFX.scene.fog.far = 175 + vz - fogW * 55 - rain * 18;
  GFX.r.toneMappingExposure = expo;
  for (const m of GFX.wetMats) m.roughness = lerp(m === MAT.terrain ? 0.95 : 0.85, 0.32, wx.wet);
  const u = MAT.water.uniforms;
  u.uSunDir.value.copy(GFX.sunDir); u.uSunCol.value.copy(GFX.sun.color).multiplyScalar(day ? Math.min(1, GFX.sun.intensity / 2) : 0.3);
  u.uSky.value.copy(GFX.hemi.color); u.uRain.value = rain;
  u.uDeep.value.set(day ? 0x16343c : 0x060c12);
  u.fogColor.value.copy(GFX.scene.fog.color); u.fogNear.value = GFX.scene.fog.near; u.fogFar.value = GFX.scene.fog.far;
  GFX.night = !day || hour > 18.6 || hour < 6.2;
  GFX.darkness = clamp(1 - (sunI * dim) / 2.2, 0, 1);
}

// ---------- the frame ----------
function renderWorld(time, fx) {
  const r = GFX.r, scene = GFX.scene, cam = GFX.cam;
  MAT.water.uniforms.uTime.value = time;
  GFX.windUniform.value = time;
  // water mirror pass
  if (MAT.water.uniforms.uReflOn.value > 0.5 && GFX.waterMesh && GFX.waterMesh.visible) {
    const rc = GFX.refl.cam;
    rc.copy(cam);
    const p = cam.position, tgt = GFX.camTarget;
    rc.position.set(p.x, 2 * WL - p.y, p.z);
    rc.up.set(0, 1, 0);
    rc.lookAt(tgt.x, 2 * WL - tgt.y, tgt.z);
    rc.updateMatrixWorld(); rc.updateProjectionMatrix();
    GFX.refl.mat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    GFX.refl.mat.multiply(rc.projectionMatrix).multiply(rc.matrixWorldInverse);
    GFX.waterMesh.visible = false;
    const grassVis = GFX.grassMesh ? GFX.grassMesh.visible : false;
    if (GFX.grassMesh) GFX.grassMesh.visible = false;
    const sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    r.clippingPlanes = [GFX.refl.plane];
    r.setRenderTarget(GFX.refl.rt); r.clear(); r.render(scene, rc);
    r.clippingPlanes = [];
    r.shadowMap.autoUpdate = sh;
    if (GFX.grassMesh) GFX.grassMesh.visible = grassVis;
    GFX.waterMesh.visible = true;
  }
  if (SETTINGS.post && !CHEAP) {
    const u = GFX.post.mat.uniforms;
    u.uTime.value = time; u.uVig.value = fx.vig; u.uHurt.value = fx.hurt; u.uDesat.value = fx.desat; u.uVirus.value = fx.virus;
    u.uBlur.value = fx.blur; u.uAberr.value = fx.aberr; u.uGrain.value = 0.035 + fx.grain; u.uFlash.value = fx.flash;
    r.setRenderTarget(GFX.post.rt); r.clear(); r.render(scene, cam);
    u.tDiffuse.value = GFX.post.rt.texture;
    r.setRenderTarget(null); r.render(GFX.post.scene, GFX.post.cam);
  } else {
    r.setRenderTarget(null); r.render(scene, cam);
  }
}
