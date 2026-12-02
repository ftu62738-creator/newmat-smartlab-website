import '../../vendor/three-classic.js';
/* NEWMAT / spatial study — configuration illustration, never a live control view.
 * Load vendor/three.global.js before this file. No network dependencies.
 * window.createLabScene({canvas,onReady,onSelect,interactive}) → focus/progress/pause/interaction/resize/dispose.
 */
(function (global) {
  'use strict';
  global.createLabScene = function createLabScene(options) {
    const { canvas, onReady = function () {}, onSelect = function () {} } = options || {};
    const T = global.THREE;
    if (!canvas || !T) throw new Error('createLabScene requires a canvas and window.THREE.');
    const preference = global.matchMedia?.('(prefers-reduced-motion: reduce)');
    let disposed = false, paused = false, reduced = Boolean(preference?.matches), visible = true, frame = 0, progress = 0;
    let interactive = Boolean(options?.interactive);
    let contextLost = false, ready = false, restoring = false, readyTicket = 0;
    let focus = 'overview', width = 1, height = 1, dragDistance = 0, pinched = false, pinchDistance = 0;
    let orbitYaw = 0, targetYaw = 0, orbitPitch = 0, targetPitch = 0, zoom = 1, targetZoom = 1;
    const pointers = new Map();
    const originalCanvas = { touchAction:canvas.style.touchAction, cursor:canvas.style.cursor, tabindex:canvas.getAttribute('tabindex'), role:canvas.getAttribute('role'), label:canvas.getAttribute('aria-label') };
    const limits = { minPhi:.45, maxPhi:1.30, minZoom:.72, maxZoom:1.8 };
    const pointer = new T.Vector2(), raycaster = new T.Raycaster();
    const point = new T.Vector3(), look = new T.Vector3(0, 1.7, 0), targetLook = look.clone();
    const eye = new T.Vector3(11.7, 8.9, 14.2), targetEye = eye.clone();
    const scene = new T.Scene();
    scene.background = new T.Color('#11191d');
    scene.fog = new T.FogExp2('#11191d', 0.027);
    const camera = new T.PerspectiveCamera(36, 1, 0.1, 120);
    camera.position.copy(eye);
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 1.7));
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    const geometries = new Set(), materials = new Set(), textures = new Set();
    const pickable = [], groupSets = { emulsion: [], resin: [], evaluation: [] };
    const rememberGeometry = g => (geometries.add(g), g);
    const rememberMaterial = m => (materials.add(m), m);
    const standard = p => rememberMaterial(new T.MeshStandardMaterial(p));
    const physical = p => rememberMaterial(new T.MeshPhysicalMaterial(p));
    function brushedTexture() {
      const c = document.createElement('canvas'); c.width = 512; c.height = 128;
      const ctx = c.getContext('2d'); ctx.fillStyle = '#979797'; ctx.fillRect(0, 0, 512, 128);
      let seed = 74;
      for (let i = 0; i < 540; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const y = seed % 128, a = .02 + ((seed >>> 8) % 9) / 100;
        ctx.strokeStyle = 'rgba(255,255,255,' + a + ')'; ctx.lineWidth = .35;
        ctx.beginPath(); ctx.moveTo(0, y + .3); ctx.lineTo(512, y + .3); ctx.stroke();
      }
      const tx = new T.CanvasTexture(c); tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.repeat.set(2, 2);
      textures.add(tx); return tx;
    }
    const brush = brushedTexture();
    const mat = {
      // The grey brush map multiplies roughness; preserve directional metallic
      // reflection without returning to the previous near-mirror surface.
      steel: standard({ color: '#4d5c66', metalness: .92, roughness: .48, roughnessMap: brush }),
      polished: standard({ color: '#a0aab2', metalness: 1, roughness: .28 }),
      darkSteel: standard({ color: '#263945', metalness: .82, roughness: .40, roughnessMap: brush }),
      graphite: standard({ color: '#152935', metalness: .48, roughness: .45 }),
      motor: standard({ color: '#172f48', metalness: .42, roughness: .39 }),
      black: standard({ color: '#071018', metalness: .22, roughness: .44 }),
      ceramic: physical({ color: '#b3c0ca', metalness: .35, roughness: .28, clearcoat: .35 }),
      white: standard({ color: '#dfe9ea', metalness: .1, roughness: .32 }),
      rubber: standard({ color: '#070b0e', metalness: 0, roughness: .75 }),
      amber: physical({ color: '#f4d7a2', metalness: 0, roughness: .085, transmission: .94, thickness: .38, ior: 1.46, clearcoat: 0 }),
      milk: physical({ color: '#e5e4dc', roughness: .22, metalness: 0, clearcoat: .65, clearcoatRoughness: .13 }),
      preMilk: physical({ color: '#b8c5c7', roughness: .19, metalness: 0, clearcoat: .7 }),
      glass: physical({ color: '#ffffff', roughness: .025, metalness: 0, transmission: 1, thickness: .045, ior: 1.46, transparent: true, opacity: 1, side: T.DoubleSide, envMapIntensity: 1.4 }),
      glassThin: physical({ color: '#ffffff', roughness: .025, metalness: 0, transmission: 1, thickness: .02, ior: 1.46, transparent: true, opacity: .78, side: T.DoubleSide, envMapIntensity: 1.1 }),
      copper: standard({ color: '#a57a42', metalness: .89, roughness: .25 }),
      accent: standard({ color: '#ddac69', metalness: .68, roughness: .23 }),
      line: standard({ color: '#66808d', metalness: .6, roughness: .4 }),
      led: standard({ color: '#d1e7e8', emissive: '#c3d9db', emissiveIntensity: .5, metalness: .3, roughness: .26 }),
    };
    Object.entries(mat).forEach(([name, material]) => { material.name = 'NEWMAT_' + name; });
    const world = new T.Group(); scene.add(world);
    function mesh(geo, material, parent = world, position) {
      const o = new T.Mesh(rememberGeometry(geo), material); if (position) o.position.set(...position);
      o.castShadow = material !== mat.glass && material !== mat.glassThin;
      o.receiveShadow = true; parent.add(o); return o;
    }
    function box(w, h, d, material, p, xyz, bevel = .045) {
      // A rounded industrial extrusion; all edges carry a real chamfer highlight.
      const r = Math.min(bevel, w / 3, d / 3), shape = new T.Shape();
      shape.moveTo(-w / 2 + r, -d / 2); shape.lineTo(w / 2 - r, -d / 2);
      shape.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r); shape.lineTo(w / 2, d / 2 - r);
      shape.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2); shape.lineTo(-w / 2 + r, d / 2);
      shape.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r); shape.lineTo(-w / 2, -d / 2 + r);
      shape.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
      const g = new T.ExtrudeGeometry(shape, { depth: Math.max(.01, h - r * 2), bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: r, bevelThickness: r, curveSegments: 4 });
      g.rotateX(-Math.PI / 2); g.translate(0, -h / 2 + r, 0);
      return mesh(g, material, p, xyz);
    }
    const cylGeoCache = new Map();
    function cylinder(rt, rb, h, material, p, xyz, segments = 36, open = false) {
      const k = [rt, rb, h, segments, open].join('/');
      if (!cylGeoCache.has(k)) cylGeoCache.set(k, rememberGeometry(new T.CylinderGeometry(rt, rb, h, segments, 1, open)));
      return mesh(cylGeoCache.get(k), material, p, xyz);
    }
    function torus(radius, tube, material, p, xyz) {
      const o = mesh(new T.TorusGeometry(radius, tube, 8, 48), material, p, xyz); o.rotation.x = Math.PI / 2; return o;
    }
    function link(a, b, radius, material, parent = world) {
      const av = new T.Vector3(...a), bv = new T.Vector3(...b), delta = bv.clone().sub(av);
      const o = cylinder(radius, radius, delta.length(), material, parent);
      o.position.copy(av.add(bv).multiplyScalar(.5)); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize()); return o;
    }
    function pipe(points, radius, material, p = world) {
      const curve = new T.CatmullRomCurve3(points.map(a => new T.Vector3(...a)), false, 'catmullrom', .24);
      return mesh(new T.TubeGeometry(curve, 24, radius, 8, false), material, p);
    }
    function label(text, w, h, p, xyz, color = '#dce6e9') {
      const c = document.createElement('canvas'); c.width = 512; c.height = 128;
      const ctx = c.getContext('2d'); ctx.clearRect(0, 0, 512, 128);
      ctx.fillStyle = color; ctx.font = '500 74px Arial'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.fillText(text, 256, 67);
      const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; textures.add(tx);
      const m = rememberMaterial(new T.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, toneMapped: false }));
      return mesh(new T.PlaneGeometry(w, h), m, p, xyz);
    }
    function mark(group, key, labelText) {
      if (!group.name) group.name = key + '_' + labelText;
      group.userData = { focus: key, label: labelText };
      group.traverse(o => { if (o.isMesh) { o.userData.focus = key; o.userData.label = labelText; pickable.push(o); } });
      groupSets[key].push(group);
    }
    // Reflective studio environment: broad strips read on glass, curved metal, and fluid.
    const envScene = new T.Scene(); envScene.background = new T.Color('#080d12');
    function panel(w, h, position, intensity, tint) {
      const color = new T.Color(tint || '#ffffff').multiplyScalar(intensity);
      const p = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color, side: T.DoubleSide }));
      p.position.set(...position); p.lookAt(0, 0, 0); envScene.add(p);
    }
    panel(15, 4.7, [0, 12, 1], 5.8); panel(2.4, 15, [-10, 4, 2], 6.1, '#edf4ff');
    panel(1.1, 14, [10, 4, -2], 4.5, '#ffe2b8'); panel(12, 1.5, [0, 5, -12], 3.8);
    panel(9, 2.4, [0, 4, 11], .75, '#c7d2dc');
    // A broad upper-rear softbox is reflected in the horizontal metal bench;
    // it lifts the subject without illuminating the visible dark background.
    panel(13, 3, [-3.5, 8, -9], 3.4, '#edf4fa');
    let environment;
    function rebuildEnvironment() {
      const generator = new T.PMREMGenerator(renderer);
      try {
        const next = generator.fromScene(envScene, .035);
        environment?.dispose(); environment = next; scene.environment = next.texture;
      } finally { generator.dispose(); }
    }
    rebuildEnvironment(); scene.environmentIntensity = .85;
    const fill = new T.HemisphereLight('#b8cbd9', '#03070a', .28); scene.add(fill);
    const key = new T.SpotLight('#f4f6f4', 860, 38, .62, .68, 2); key.position.set(-3, 12, 5); key.castShadow = true;
    key.target.position.set(0, 1.8, -.5); scene.add(key.target);
    key.shadow.mapSize.set(2048, 2048); key.shadow.camera.near = 1; key.shadow.camera.far = 35;
    key.shadow.normalBias = .025; key.shadow.bias = -.00015; key.shadow.radius = 3; scene.add(key);
    const rim = new T.DirectionalLight('#c0d5e7', 1.05); rim.position.set(4, 8, -8); scene.add(rim);
    const warm = new T.PointLight('#f1bc7b', 38, 20, 2); warm.position.set(-7, 5, 4); scene.add(warm);
    const sweep = new T.PointLight('#d4e3ed', 24, 18, 2); sweep.position.set(4, 5.7, 2); scene.add(sweep);
    // Subject-only soft keys: separate the three working zones without lifting the room.
    function zoneLight(color, strength, position, target, angle) {
      const light = new T.SpotLight(color, strength, 22, angle, .76, 2);
      light.position.set(...position); light.target.position.set(...target);
      scene.add(light, light.target); return light;
    }
    const resinSoft = zoneLight('#fff1d8', 345, [-7.3, 8.2, 5.5], [-3.9, 2.7, .2], .55);
    const rearSoft = zoneLight('#cfdfeb', 235, [-2.2, 8.0, -6], [-2.0, 2.5, -2.7], .56);
    const evaluationSoft = zoneLight('#e5edf0', 240, [-10.2, 6.5, 3.8], [-7.1, 1.9, -.3], .48);
    const frontBounce = zoneLight('#e7eff3', 1100, [0, 4.8, 8.2], [.0, 2.6, .1], .88);
    const floor = mesh(new T.PlaneGeometry(2000, 2000), standard({ color: '#02060b', metalness: .03, roughness: .94, envMapIntensity: .025 }), scene, [0, .329, 0]); floor.rotation.x = -Math.PI / 2; floor.castShadow = false;
    // The workbench stands on its feet; no separate display plinth or plaques.
    const bench = new T.Group(); world.add(bench);
    box(12.95, .18, 3.45, mat.steel, bench, [.35, 1.27, .28], .065);
    box(12.85, .08, 3.35, mat.polished, bench, [.35, 1.39, .28], .025);
    box(12.75, .29, .12, mat.graphite, bench, [.35, 1.09, 1.88], .035);
    for (const x of [-5.8, -.15, 6.4]) for (const z of [-1.05, 1.57]) {
      box(.13, .88, .13, mat.darkSteel, bench, [x, .77, z], .02);
      cylinder(.12, .15, .07, mat.rubber, bench, [x, .365, z], 20);
    }
    for (const z of [-1.06, 1.6]) link([-5.8, .62, z], [6.4, .62, z], .045, mat.darkSteel, bench);
    // Rear service rail gives every component a believable mechanical support.
    for (const x of [-5.62, .32, 6.25]) {
      cylinder(.055, .055, 3.72, mat.polished, bench, [x, 3.21, -1.14]);
      cylinder(.12, .12, .09, mat.steel, bench, [x, 1.46, -1.14]);
    }
    link([-5.62, 4.71, -1.14], [6.25, 4.71, -1.14], .045, mat.steel, bench);
    link([-5.62, 3.48, -1.14], [6.25, 3.48, -1.14], .035, mat.steel, bench);
    function makeReactor(x, number, kind, radius, liquidMaterial) {
      const g = new T.Group(); g.position.set(x, 1.43, .38); world.add(g);
      g.name = 'Reactor_' + String(number).padStart(2, '0') + '_' + kind;
      const r = radius, base = .14, bodyY = 1.14, bodyHeight = 1.58;
      box(1.48, .10, 1.52, mat.darkSteel, g, [0, .045, 0], .05);
      for (const dx of [-r - .16, r + .16]) {
        cylinder(.036, .036, 2.3, mat.polished, g, [dx, 1.23, -.24], 18);
        cylinder(.09, .09, .11, mat.steel, g, [dx, .17, -.24], 24);
        cylinder(.067, .067, .12, mat.darkSteel, g, [dx, 1.77, -.24], 20);
        link([dx, 1.77, -.24], [dx * .77, 1.77, -.18], .033, mat.polished, g);
        const fastener = cylinder(.038, .038, .09, mat.steel, g, [dx, 1.77, -.17], 6); fastener.rotation.x = Math.PI / 2;
        link([dx, .43, -.24], [dx * .61, .43, -.08], .035, mat.steel, g);
      }
      torus(r * .81, .024, mat.steel, g, [0, .43, 0]);
      const profile = [[0, -.83], [.21, -.83], [r * .8, -.76], [r, -.61], [r, .58], [r * .97, .71], [r * .9, .75]].map(v => new T.Vector2(v[0], v[1]));
      const vessel = mesh(new T.LatheGeometry(profile, 64), mat.glass, g, [0, bodyY, 0]); vessel.renderOrder = 4;
      const jacket = cylinder(r * 1.065, r * 1.065, 1.19, mat.glassThin, g, [0, bodyY + .04, 0], 48, true); jacket.renderOrder = 5;
      torus(r * 1.065, .014, mat.glassThin, g, [0, bodyY + .635, 0]);
      torus(r * 1.065, .014, mat.glassThin, g, [0, bodyY - .555, 0]);
      const liquidHeight = kind === 'resin' ? .76 : kind === 'pre' ? .83 : 1.00;
      const liquid = cylinder(r * .92, r * .78, liquidHeight, liquidMaterial, g, [0, .5 + liquidHeight / 2, 0], 56);
      liquid.renderOrder = 1;
      const meniscus = torus(r * .918, .011, liquidMaterial, g, [0, .5 + liquidHeight, 0]); meniscus.renderOrder = 2;
      cylinder(.024, .024, 2.23, mat.polished, g, [0, 1.45, 0], 14);
      const paddle = box(r * 1.37, .055, .17, mat.steel, g, [0, .83, 0], .02); paddle.rotation.y = .3;
      box(.08, .38, .11, mat.steel, g, [0, .98, 0], .012);
      const lidY = 1.96;
      cylinder(r * 1.10, r * 1.1, .10, mat.polished, g, [0, lidY, 0]);
      cylinder(r * 1.09, r * 1.09, .027, mat.rubber, g, [0, lidY - .063, 0]);
      torus(r * 1.045, .029, mat.steel, g, [0, lidY + .05, 0]);
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        cylinder(.027, .027, .05, mat.darkSteel, g, [Math.cos(a) * r * .96, lidY + .077, Math.sin(a) * r * .96], 6);
      }
      cylinder(.13, .16, .26, mat.steel, g, [0, 2.13, 0]);
      box(.40, .53, .39, mat.motor, g, [0, 2.51, 0], .055);
      cylinder(.10, .10, .05, mat.steel, g, [0, 2.81, 0], 24);
      for (let i = 0; i < 5; i++) box(.23, .012, .016, mat.darkSteel, g, [0, 2.36 + i * .062, .208], .002);
      for (let i = 0; i < 4; i++) {
        box(.012, .29, .018, mat.darkSteel, g, [-.14 + i * .092, 2.50, -.208], .002);
      }
      const motorPlate = box(.33, .04, .31, mat.steel, g, [0, 2.23, 0], .015);
      for (const dx of [-.12, .12]) for (const dz of [-.10, .10]) cylinder(.014, .014, .022, mat.darkSteel, g, [dx, 2.26, dz], 6);
      // Condenser, jacket hoses and valved outlet are fixed configuration details.
      const cx = -r * .57, cz = -.25;
      cylinder(.082, .082, .71, mat.glassThin, g, [cx, 2.51, cz], 24, true);
      cylinder(.032, .032, .8, mat.glassThin, g, [cx, 2.51, cz], 20, true);
      for (const y of [2.15, 2.87]) torus(.087, .014, mat.steel, g, [cx, y, cz]);
      pipe([[cx, 2.9, cz], [cx, 3.03, -.5], [cx - .12, 3.03, -.88], [cx - .1, 2.87, -1.3]], .018, mat.rubber, g);
      cylinder(.063, .063, .15, mat.steel, g, [r * .53, 2.1, -.13], 20);
      pipe([[r * .53, 2.16, -.13], [r * .58, 2.36, -.3], [r * .72, 2.38, -.66], [r * .78, 2.14, -1.25]], .017, mat.line, g);
      for (const y of [.75, 1.51]) {
        const port = cylinder(.041, .041, .16, mat.glassThin, g, [r * 1.06, y, 0], 18); port.rotation.z = Math.PI / 2;
        pipe([[r * 1.18, y, 0], [r * 1.28, y, -.1], [r * 1.25, y - .15, -.75], [r * 1.18, .16, -.88]], .022, mat.rubber, g);
      }
      cylinder(.044, .065, .25, mat.glass, g, [0, .3, 0], 20);
      const valve = cylinder(.035, .035, .28, mat.steel, g, [0, .29, .06], 18); valve.rotation.z = Math.PI / 2;
      box(.18, .04, .045, mat.graphite, g, [.2, .29, .06], .012);
      mark(g, kind === 'resin' ? 'resin' : 'emulsion', kind === 'resin' ? '树脂合成' : kind === 'pre' ? '预乳液配制' : '乳液聚合');
      return g;
    }
    makeReactor(-4.8, 6, 'resin', .48, mat.amber).position.z=.33;
    makeReactor(-2.86, 5, 'resin', .48, mat.amber).position.z=.33;
    makeReactor(-.82, 4, 'pre', .46, mat.preMilk).position.z=.20;
    makeReactor(1.12, 3, 'pre', .46, mat.preMilk).position.z=.20;
    makeReactor(3.16, 2, 'emulsion', .56, mat.milk).position.z=.58;
    makeReactor(5.1, 1, 'emulsion', .56, mat.milk).position.z=.58;
    // Two quiet rear units describe post-processing without depicting connected flow.
    for (const x of [-3.75, .16]) {
      const g = new T.Group(); g.position.set(x, 0, -3.22); world.add(g);
      box(2.55, .12, 1.48, mat.steel, g, [0, 1.39, 0], .045);
      for (const dx of [-1.05, 1.05]) for (const dz of [-.53, .53]) box(.10, .98, .10, mat.darkSteel, g, [dx, .89, dz], .01);
      const tank = cylinder(.49, .49, 1.11, mat.steel, g, [-.39, 2.05, 0], 48);
      cylinder(.53, .53, .07, mat.polished, g, [-.39, 2.63, 0]);
      cylinder(.53, .50, .10, mat.darkSteel, g, [-.39, 1.49, 0]);
      torus(.50, .018, mat.polished, g, [-.39, 1.64, 0]);
      cylinder(.07, .07, .31, mat.steel, g, [-.39, 2.81, 0]);
      box(.31, .34, .29, mat.graphite, g, [-.39, 3.07, 0], .035);
      cylinder(.28, .28, .77, mat.glass, g, [.66, 1.91, .06], 32);
      cylinder(.25, .25, .12, mat.amber, g, [.66, 1.61, .06], 32);
      cylinder(.28, .28, .05, mat.darkSteel, g, [.66, 2.32, .06]);
      pipe([[-.1, 2.69, 0], [.17, 2.82, 0], [.66, 2.75, 0], [.66, 2.35, 0]], .035, mat.steel, g);
      tank.userData.category = 'post-processing'; mark(g, x < 0 ? 'resin' : 'emulsion', '后处理工位');
    }
    // Evaluation wing: precision instruments, sample deck and an idle manipulator.
    const evaluation = new T.Group(); evaluation.position.set(-7.15, 0, -.35); world.add(evaluation);
    box(2.18, .13, 4.5, mat.steel, evaluation, [0, 1.4, 0], .045);
    box(1.96, .94, 4.2, mat.graphite, evaluation, [0, .86, 0], .09);
    for (const z of [-1.55, -.6, .35, 1.30]) {
      box(1.8, .72, .85, mat.ceramic, evaluation, [.01, .87, z], .035);
      box(.37, .045, .015, mat.graphite, evaluation, [.58, .88, z + .44], .006);
      for (let i = 0; i < 5; i++) box(.64, .014, .015, mat.darkSteel, evaluation, [-.35, .68 + i * .06, z + .442], .002);
    }
    box(1.56, .78, 1.17, mat.ceramic, evaluation, [0, 1.88, -1.19], .08);
    box(1.35, .52, .022, mat.graphite, evaluation, [0, 1.90, -.586], .045);
    const circularPort = cylinder(.22, .22, .035, mat.polished, evaluation, [-.30, 1.9, -.56], 44); circularPort.rotation.x = Math.PI / 2;
    const portBlack = cylinder(.16, .16, .038, mat.black, evaluation, [-.30, 1.9, -.537], 40); portBlack.rotation.x = Math.PI / 2;
    box(.29, .10, .025, mat.black, evaluation, [.38, 1.99, -.56], .012);
    const tray = box(1.1, .07, .77, mat.darkSteel, evaluation, [.02, 1.54, .46], .04);
    for (let ix = 0; ix < 4; ix++) for (let iz = 0; iz < 3; iz++) {
      const xx = -.34 + ix * .22, zz = .23 + iz * .22;
      cylinder(.061, .061, .29, mat.glassThin, evaluation, [xx, 1.72, zz], 16);
      cylinder(.055, .055, .07, mat.preMilk, evaluation, [xx, 1.62, zz], 16);
      cylinder(.067, .067, .04, mat.graphite, evaluation, [xx, 1.88, zz], 16);
    }
    const robot = new T.Group(); robot.position.set(.25, 1.48, 1.45); evaluation.add(robot);
    cylinder(.23, .29, .19, mat.darkSteel, robot, [0, .09, 0]);
    cylinder(.18, .20, .28, mat.ceramic, robot, [0, .30, 0]);
    const joints = [[0, .47, 0], [.12, 1.08, -.09], [-.27, 1.36, -.53], [-.36, 1.22, -.88]];
    for (let i = 0; i < joints.length; i++) {
      const joint = cylinder(i ? .10 : .16, i ? .10 : .16, .20, mat.darkSteel, robot, joints[i], 28); joint.rotation.z = Math.PI / 2;
      if (i < joints.length - 1) link(joints[i], joints[i + 1], i === 0 ? .105 : .082, mat.ceramic, robot);
    }
    link(joints[3], [-.36, 1.00, -.88], .055, mat.steel, robot);
    box(.21, .08, .12, mat.darkSteel, robot, [-.36, .99, -.88], .015);
    for (const xx of [-.44, -.28]) box(.032, .19, .052, mat.steel, robot, [xx, .87, -.88], .008);
    mark(evaluation, 'evaluation', '样品与检测');
    // Batch immobile machining detail by material within each selectable assembly.
    // Geometry remains original; fewer draw calls leave budget for glass and shadows.
    function batchAssembly(group) {
      group.updateWorldMatrix(true, true);
      const inverse = group.matrixWorld.clone().invert(), buckets = new Map();
      group.traverse(o => {
        if (!o.isMesh) return;
        const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
        g.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, o.matrixWorld));
        if (!buckets.has(o.material)) buckets.set(o.material, { items: [], count: 0, cast: false, order: 0 });
        const b = buckets.get(o.material); b.items.push(g); b.count += g.attributes.position.count;
        b.cast = b.cast || o.castShadow; b.order = Math.max(b.order, o.renderOrder);
      });
      group.clear();
      for (const [material, b] of buckets) {
        const g = new T.BufferGeometry();
        for (const [key, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
          const values = new Float32Array(b.count * size); let offset = 0;
          for (const item of b.items) {
            const attribute = item.getAttribute(key);
            if (attribute) values.set(attribute.array, offset);
            offset += item.attributes.position.count * size;
          }
          g.setAttribute(key, new T.BufferAttribute(values, size));
        }
        g.computeBoundingSphere(); g.computeBoundingBox();
        const o = mesh(g, material, group); o.castShadow = b.cast; o.renderOrder = b.order;
        o.userData.focus = group.userData.focus; o.userData.label = group.userData.label;
        pickable.push(o); b.items.forEach(item => item.dispose());
      }
    }
    pickable.length = 0;
    Object.values(groupSets).flat().forEach(batchAssembly);
    const poses = {
      overview: { eye: [8.8, 7.9, 18.2], look: [-.65, 2.05, -.45] },
      emulsion: { eye: [7.1, 5.0, 7.3], look: [2.85, 2.6, .0] },
      resin: { eye: [-7.0, 5.2, 7.5], look: [-3.5, 2.5, -.4] },
      evaluation: { eye: [-11.6, 4.9, 5.0], look: [-7.1, 1.8, -.2] }
    };
    // Fit actual machinery rather than the unoccupied top corners of one giant box.
    // Square/portrait canvases use a deeper diagonal view to give the apparatus area.
    const fitFactors = {}, resolvedPoses = {}, framedSamples = {};
    function geometrySamples(group) {
      const samples = []; group.updateWorldMatrix(true, true);
      group.traverse(o => {
        if (!o.isMesh) return;
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        const bounds = o.geometry.boundingBox;
        for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
          samples.push(new T.Vector3(x, y, z).applyMatrix4(o.matrixWorld));
        }
      });
      return samples;
    }
    framedSamples.overview = geometrySamples(world);
    const installationBounds = new T.Box3().setFromPoints(framedSamples.overview).expandByScalar(.35);
    const clearanceRay = new T.Ray(), clearancePoint = new T.Vector3(), clearanceDirection = new T.Vector3();
    const orbitSpherical = new T.Spherical();
    for (const name of ['emulsion', 'resin', 'evaluation']) {
      framedSamples[name] = groupSets[name].filter(g => g.userData.label !== '后处理工位').flatMap(geometrySamples);
    }
    function fitCameras() {
      const probeCamera = new T.PerspectiveCamera(36, width / height, .1, 120);
      for (const name of Object.keys(poses)) {
        const p = { eye: [...poses[name].eye], look: [...poses[name].look] };
        if (name === 'overview' && width / height < 1.18) { p.eye = [16.8, 13.8, 12.8]; p.look = [-.6, 1.75, -.55]; }
        if (name === 'overview' && width / height < .7) { p.eye = [20.5, 15.8, 9.3]; p.look = [-.4, 1.75, -.55]; }
        resolvedPoses[name] = p;
        const target = new T.Vector3(...p.look);
        const delta = new T.Vector3(...p.eye).sub(target); let scale = .65;
        for (let attempt = 0; attempt < 110; attempt++) {
          probeCamera.position.copy(delta).multiplyScalar(scale).add(target); probeCamera.lookAt(target); probeCamera.updateMatrixWorld();
          let fits = true;
          for (const vertex of framedSamples[name]) {
            point.copy(vertex).project(probeCamera);
            if (Math.abs(point.x) > .95 || Math.abs(point.y) > .91 || point.z < -1) { fits = false; break; }
          }
          if (fits) break; scale *= 1.025;
        }
        fitFactors[name] = scale;
      }
    }
    function keepOutsideInstallation(position, target) {
      // A bounded orbit must not cut through neighbouring reactors when the
      // selected semantic zone lies inside the wider six-reactor installation.
      clearanceDirection.copy(position).sub(target);
      const radius = clearanceDirection.length();
      if (!radius || !installationBounds.containsPoint(target)) return;
      clearanceRay.set(target, clearanceDirection.divideScalar(radius));
      if (clearanceRay.intersectBox(installationBounds, clearancePoint)) {
        const minimum = target.distanceTo(clearancePoint)+.45;
        if (radius < minimum) position.copy(target).addScaledVector(clearanceDirection, minimum);
      }
    }
    function basePhi() {
      const p = resolvedPoses[focus] || poses[focus];
      const dy = p.eye[1]-p.look[1];
      return Math.acos(dy/Math.hypot(p.eye[0]-p.look[0],dy,p.eye[2]-p.look[2]));
    }
    function changePitch(delta) {
      const base = basePhi();
      targetPitch = T.MathUtils.clamp(base+targetPitch+delta,limits.minPhi,limits.maxPhi)-base;
    }
    function computePose() {
      const p = resolvedPoses[focus] || poses[focus], distanceScale = fitFactors[focus] || 1;
      targetLook.set(...p.look);
      targetEye.set(...p.eye).sub(targetLook).multiplyScalar(distanceScale);
      orbitSpherical.setFromVector3(targetEye);
      orbitSpherical.theta += orbitYaw + (!interactive && focus === 'overview' ? progress*.04 : 0);
      orbitSpherical.phi = T.MathUtils.clamp(orbitSpherical.phi+orbitPitch,limits.minPhi,limits.maxPhi);
      orbitSpherical.radius *= zoom * (interactive ? 1 : 1-progress*.03);
      targetEye.setFromSpherical(orbitSpherical).add(targetLook);
      keepOutsideInstallation(targetEye,targetLook);
    }
    let lightTime = 0;
    function renderOnce(snap) {
      if (disposed || contextLost || !visible || document.hidden) return;
      if (renderer.getContext().isContextLost()) { lost(); return; }
      if (snap || reduced) { orbitYaw=targetYaw; orbitPitch=targetPitch; zoom=targetZoom; }
      else {
        orbitYaw=T.MathUtils.lerp(orbitYaw,targetYaw,.22);
        orbitPitch=T.MathUtils.lerp(orbitPitch,targetPitch,.22);
        zoom=T.MathUtils.lerp(zoom,targetZoom,.22);
      }
      computePose();
      if (snap || reduced) { eye.copy(targetEye); look.copy(targetLook); }
      else { eye.lerp(targetEye, interactive ? .22 : .065); look.lerp(targetLook, interactive ? .22 : .065); }
      keepOutsideInstallation(eye,look);
      if (!snap && !paused && !reduced && !interactive) lightTime += .025;
      sweep.position.x = 5.5 * Math.sin(lightTime * .11 + .4);
      sweep.position.z = 2.8 + Math.cos(lightTime * .09) * 1.7;
      warm.position.x = -5.8 + Math.sin(lightTime * .07) * 1.3;
      camera.position.copy(eye); camera.lookAt(look);
      try { renderer.render(scene, camera); } catch (_) { lost(); return; }
      if (renderer.getContext().isContextLost()) { lost(); return; }
      if (!ready) {
        ready = true;
        const wasRestored = restoring, ticket = ++readyTicket;
        restoring = false;
        // Notify only after a real frame, and preserve the asynchronous init API.
        queueMicrotask(() => {
          if (disposed || contextLost || ticket !== readyTicket) return;
          onReady(wasRestored ? { renderer: 'three', restored: true } : { renderer: 'three', illustration: true, groups: Object.keys(groupSets), draws: renderer.info.render.calls, triangles: renderer.info.render.triangles });
        });
      }
    }
    let last = 0;
    function unsettled() {
      return Math.abs(orbitYaw-targetYaw)>.0001 || Math.abs(orbitPitch-targetPitch)>.0001 || Math.abs(zoom-targetZoom)>.0001
        || eye.distanceToSquared(targetEye)>.00001 || look.distanceToSquared(targetLook)>.00001;
    }
    function animate(now) {
      frame = 0; if (disposed || contextLost || paused || !visible || document.hidden) return;
      // Cap unnecessary GPU work while retaining smooth camera motion.
      if (now-last >= 1000/40 || reduced) { last=now; renderOnce(reduced); }
      if (!disposed && !contextLost && !paused && visible && !document.hidden && !reduced && (!interactive || unsettled())) frame=requestAnimationFrame(animate);
    }
    function start() { if (!frame && !paused && visible && !disposed && !contextLost && !document.hidden) { last=0; frame=requestAnimationFrame(animate); } }
    function stop() { cancelAnimationFrame(frame); frame=0; last=0; }
    function resize() {
      if (disposed || contextLost) return;
      const rect = canvas.getBoundingClientRect(); width = Math.max(1, rect.width); height = Math.max(1, rect.height);
      renderer.setSize(width, height, false); camera.aspect = width / height; camera.updateProjectionMatrix(); fitCameras(); renderOnce(true); start();
    }
    function setFocus(next) {
      if (disposed || !poses[next]) return;
      clearPointers(); focus=next;
      orbitYaw=targetYaw=orbitPitch=targetPitch=0; zoom=targetZoom=1;
      canvas.dataset.focus = focus; if (paused) renderOnce(true); else start();
    }
    function setProgress(value) { if(disposed)return; progress = T.MathUtils.clamp(Number(value) || 0, 0, 1); if (paused) renderOnce(true); else start(); }
    function setPaused(value) {
      if(disposed)return;
      paused=Boolean(value);
      if(paused){clearPointers();stop();}else{syncInteractionState();start();}
    }
    function setInteractive(value) {
      if(disposed)return;
      interactive=Boolean(value);
      if(!interactive)clearPointers();else syncInteractionState();
      if(paused)renderOnce(true);else start();
    }
    const canInput=()=>interactive&&!paused&&!disposed&&!contextLost&&visible&&!document.hidden;
    function syncInteractionState() {
      const enabled=interactive&&!paused&&!disposed&&!contextLost;
      canvas.style.touchAction=enabled?'none':originalCanvas.touchAction;
      canvas.style.cursor=enabled?(pointers.size?'grabbing':'grab'):originalCanvas.cursor;
      canvas.tabIndex=enabled?0:-1;
      canvas.setAttribute('role','img');
      canvas.setAttribute('aria-label',enabled?'实验室三维布局。拖动旋转，滚轮或双指缩放；方向键旋转，加减键缩放。可选择设备查看相应研究分区。':'实验室三维布局');
      canvas.dataset.labInteractive=String(enabled);
    }
    function clearPointers() {
      const ids=[...pointers.keys()];pointers.clear();pinchDistance=0;pinched=false;dragDistance=0;
      ids.forEach(id=>{try{if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);}catch(_){}});
      syncInteractionState();
    }
    function pointerDistance(){const pair=[...pointers.values()];return pair.length===2?Math.hypot(pair[0].x-pair[1].x,pair[0].y-pair[1].y):0;}
    function hit(event) {
      const r = canvas.getBoundingClientRect(); pointer.set(((event.clientX - r.left) / r.width) * 2 - 1, -((event.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera); return raycaster.intersectObjects(pickable, false)[0]?.object || null;
    }
    function down(e) {
      if(!canInput()||(e.pointerType!=='touch'&&e.button!==0)||pointers.size>=2)return;
      e.preventDefault();canvas.focus({preventScroll:true});
      if(!pointers.size){dragDistance=0;pinched=false;}
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(pointers.size===2)pinched=true;
      pinchDistance=pointerDistance();try{canvas.setPointerCapture(e.pointerId);}catch(_){}
      syncInteractionState();
    }
    function move(e) {
      const previous=pointers.get(e.pointerId);
      if(!previous||!canInput())return;
      e.preventDefault();const dx=e.clientX-previous.x,dy=e.clientY-previous.y;
      dragDistance+=Math.abs(dx)+Math.abs(dy);previous.x=e.clientX;previous.y=e.clientY;
      if(pointers.size===2){
        const next=pointerDistance();
        if(pinchDistance>8&&next>8)targetZoom=T.MathUtils.clamp(targetZoom*pinchDistance/next,limits.minZoom,limits.maxZoom);
        pinchDistance=next;
      }else{targetYaw-=dx/Math.max(width,1)*Math.PI*1.4;changePitch(-dy/Math.max(height,1)*Math.PI*.7);}
      start();
    }
    function up(e) {
      if(!pointers.has(e.pointerId))return;
      const select=canInput()&&pointers.size===1&&!pinched&&dragDistance<7;
      pointers.delete(e.pointerId);pinchDistance=pointerDistance();
      try{if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);}catch(_){}
      if(select){const item=hit(e);if(item?.userData.focus){setFocus(item.userData.focus);onSelect({focus:item.userData.focus,label:item.userData.label});}}
      syncInteractionState();
    }
    function cancel(e) {
      if(!pointers.has(e.pointerId))return;
      pointers.delete(e.pointerId);pinchDistance=pointerDistance();pinched=true;
      try{if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);}catch(_){}
      syncInteractionState();
    }
    function wheel(e){
      if(!canInput())return;
      const units=e.deltaMode===1?16:e.deltaMode===2?height:1,delta=T.MathUtils.clamp(e.deltaY*units,-240,240);
      const nextZoom=T.MathUtils.clamp(targetZoom*Math.exp(delta*.0015),limits.minZoom,limits.maxZoom);
      if(Math.abs(nextZoom-targetZoom)<.000001)return;
      e.preventDefault();targetZoom=nextZoom;start();
    }
    function keydown(e){
      if(!canInput()||document.activeElement!==canvas||e.altKey||e.ctrlKey||e.metaKey)return;
      const angle=e.shiftKey?.2:.09;let handled=true;
      switch(e.key){
        case'ArrowLeft':targetYaw+=angle;break;
        case'ArrowRight':targetYaw-=angle;break;
        case'ArrowUp':changePitch(-angle);break;
        case'ArrowDown':changePitch(angle);break;
        case'+':case'=':targetZoom=Math.max(limits.minZoom,targetZoom*.9);break;
        case'-':case'_':targetZoom=Math.min(limits.maxZoom,targetZoom/.9);break;
        default:handled=false;
      }
      if(handled){e.preventDefault();start();}
    }
    function documentVisibility(){if(document.hidden){clearPointers();stop();}else start();}
    function preferenceChanged(){reduced=Boolean(preference?.matches);stop();if(!paused)start();}
    function lost(e) {
      e?.preventDefault();
      if (disposed || contextLost) return;
      contextLost = true; ready = false; readyTicket++;
      clearPointers();stop();
      onReady({ renderer: 'poster', reason: 'context-lost' });
    }
    function restored() {
      if (disposed || !contextLost || renderer.getContext().isContextLost()) return;
      contextLost = false; ready = false; restoring = true; last = 0;
      // PMREM pixels live only on the GPU and must be regenerated after a loss.
      try { rebuildEnvironment(); syncInteractionState();resize(); } catch (_) { lost(); }
    }
    canvas.addEventListener('pointerdown', down,{passive:false}); canvas.addEventListener('pointermove', move,{passive:false});
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', cancel);
    canvas.addEventListener('lostpointercapture',cancel);canvas.addEventListener('wheel',wheel,{passive:false});canvas.addEventListener('keydown',keydown);
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', restored);
    document.addEventListener('visibilitychange',documentVisibility);preference?.addEventListener('change',preferenceChanged);
    const observer = new ResizeObserver(resize); observer.observe(canvas);
    const visibility = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; if (visible) start(); else { clearPointers();stop(); } }, { threshold:.01 }); visibility.observe(canvas);
    syncInteractionState();resize();
    return {
      setFocus, setProgress, setPaused, setInteractive,resize,
      async exportGLB() {
        if (disposed) throw new Error('The laboratory scene has been disposed.');
        if (!T.GLTFExporter) throw new Error('Load vendor/gltf-exporter.global.js before exporting.');
        const exporter = new T.GLTFExporter(); world.updateWorldMatrix(true, true);
        world.name = 'NEWMAT_Six_Reactor_Configuration_Study';
        world.userData = { illustration: true, note: 'Configuration illustration, not an as-built digital twin or operating-status record.' };
        return await exporter.parseAsync(world, { binary: true, onlyVisible: true, maxTextureSize: 1024, includeCustomExtensions: false });
      },
      dispose() {
        if (disposed) return; disposed = true;clearPointers();stop(); observer.disconnect(); visibility.disconnect();
        canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', cancel); canvas.removeEventListener('webglcontextlost', lost); canvas.removeEventListener('webglcontextrestored', restored);
        canvas.removeEventListener('lostpointercapture',cancel);canvas.removeEventListener('wheel',wheel);canvas.removeEventListener('keydown',keydown);
        document.removeEventListener('visibilitychange',documentVisibility);preference?.removeEventListener('change',preferenceChanged);
        geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose()); textures.forEach(t => t.dispose()); environment?.dispose();
        envScene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
        key.shadow.dispose(); renderer.dispose();
        canvas.style.touchAction=originalCanvas.touchAction;canvas.style.cursor=originalCanvas.cursor;
        for(const [attribute,value]of[['tabindex',originalCanvas.tabindex],['role',originalCanvas.role],['aria-label',originalCanvas.label]]){if(value===null)canvas.removeAttribute(attribute);else canvas.setAttribute(attribute,value);}
        delete canvas.dataset.labInteractive;
      }
    };
  };
})(window);

;
/*
 * NEWMAT / material study
 * Conceptual resin film: a closed, bevelled volume with four free edges.
 * This visual does not represent a measured specimen or research result.
 * Requires the local classic-script build vendor/three.global.js (r186).
 */
(function (global) {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const lerp = (a, b, t) => a + (b - a) * t;

  function staticFallback(canvas, reason, onReady) {
    let disposed = false;
    let ctx = null;
    try { ctx = canvas.getContext('2d'); } catch (_) { /* The host poster remains visible. */ }
    function resize() {
      if (disposed) return;
      const rect = canvas.getBoundingClientRect();
      if (!ctx) { canvas.style.opacity = '0'; return; }
      const ratio = Math.min(global.devicePixelRatio || 1, 1.25);
      canvas.width = Math.max(1, Math.round(rect.width * ratio));
      canvas.height = Math.max(1, Math.round(rect.height * ratio));
      const w = canvas.width, h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const background = ctx.createRadialGradient(w * .66, h * .47, 0, w * .56, h * .5, w * .7);
      background.addColorStop(0, '#1c282e'); background.addColorStop(.55, '#151f24'); background.addColorStop(1, '#11191d');
      ctx.fillStyle = background; ctx.fillRect(0, 0, w, h);
      ctx.save(); ctx.translate(w * .53, h * .51); ctx.rotate(-.16);
      const scale = Math.min(w * .62, h * .92);
      ctx.scale(scale, scale);
      const film = ctx.createLinearGradient(-.48, -.3, .5, .34);
      film.addColorStop(0, 'rgba(223,234,239,.22)');
      film.addColorStop(.3, 'rgba(237,228,207,.05)');
      film.addColorStop(.55, 'rgba(203,171,119,.16)');
      film.addColorStop(.82, 'rgba(248,239,219,.34)');
      film.addColorStop(1, 'rgba(199,218,231,.1)');
      ctx.beginPath(); ctx.moveTo(-.52, -.21);
      ctx.bezierCurveTo(-.31, -.39, .22, -.27, .43, -.37);
      ctx.bezierCurveTo(.53, -.27, .35, -.06, .54, .22);
      ctx.bezierCurveTo(.22, .39, -.15, .15, -.44, .31);
      ctx.bezierCurveTo(-.32, .08, -.59, -.08, -.52, -.21);
      ctx.closePath(); ctx.fillStyle = film; ctx.fill();
      ctx.strokeStyle = 'rgba(231,227,213,.48)'; ctx.lineWidth = .0018; ctx.stroke();
      ctx.restore();
    }
    canvas.dataset.materialState = 'fallback';
    resize();
    const observer = 'ResizeObserver' in global ? new ResizeObserver(resize) : null;
    observer?.observe(canvas);
    global.addEventListener('resize', resize, { passive: true });
    queueMicrotask(() => { if (!disposed && typeof onReady === 'function') onReady({ mode: 'fallback', reason }); });
    return { setProgress() {}, setPaused() {}, setInteractive() {}, resize, dispose() { disposed = true; observer?.disconnect(); global.removeEventListener('resize', resize); } };
  }

  global.createMaterialScene = function createMaterialScene(options) {
    options = options || {};
    const canvas = options.canvas;
    if (!canvas || typeof canvas.getContext !== 'function') throw new TypeError('createMaterialScene requires a canvas element');
    if (!global.THREE) return staticFallback(canvas, 'three-unavailable', options.onReady);
    const T = global.THREE;
    const lightStudio = options.studio !== 'dark';
    let gl;
    try {
      gl = canvas.getContext('webgl2', { alpha: true, antialias: true, depth: true, stencil: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
    } catch (_) { /* Fall back to the static material study. */ }
    if (!gl) return staticFallback(canvas, 'webgl2-unavailable', options.onReady);

    let renderer;
    try {
      renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
    } catch (_) { return staticFallback(canvas, 'renderer-unavailable', options.onReady); }
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = lightStudio ? .96 : 1.12;
    renderer.setClearColor(lightStudio ? 0xd2d1cb : 0x11191d, 1);
    renderer.transmissionResolutionScale = .9;

    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(32, 1, .1, 80);
    scene.fog = new T.FogExp2(lightStudio ? 0xd2d1cb : 0x11191d, lightStudio ? .012 : .025);
    const sculpturalGroup = new T.Group();
    scene.add(sculpturalGroup);
    const geometries = [], materials = [], textures = [];
    const ownGeo = item => (geometries.push(item), item);
    const ownMat = item => (materials.push(item), item);
    const preference = global.matchMedia('(prefers-reduced-motion: reduce)');
    const mobile = global.matchMedia('(max-width: 760px)').matches;

    // A photographic environment constructed from broad, emissive softboxes.
    // It is invisible to the camera but physically reflected by the film.
    const studio = new T.Scene();
    studio.background = lightStudio ? new T.Color(.28, .29, .3) : new T.Color(.042, .047, .050);
    const studioResources = [];
    // Feather the actual emitter, rather than blurring the entire film. Narrow
    // rectangular strips previously drew a hard white W over the clear face.
    let softboxTexture = null;
    if (!lightStudio) {
      const emitter = document.createElement('canvas'); emitter.width=emitter.height=256;
      const ctx = emitter.getContext('2d');
      if (ctx) {
        ctx.fillStyle='#fff';ctx.fillRect(0,0,256,256);
        ctx.globalCompositeOperation='destination-in';
        const horizontal=ctx.createLinearGradient(0,0,256,0);
        horizontal.addColorStop(0,'rgba(255,255,255,0)');horizontal.addColorStop(.12,'#fff');
        horizontal.addColorStop(.88,'#fff');horizontal.addColorStop(1,'rgba(255,255,255,0)');
        ctx.fillStyle=horizontal;ctx.fillRect(0,0,256,256);
        const vertical=ctx.createLinearGradient(0,0,0,256);
        vertical.addColorStop(0,'rgba(255,255,255,0)');vertical.addColorStop(.24,'#fff');
        vertical.addColorStop(.76,'#fff');vertical.addColorStop(1,'rgba(255,255,255,0)');
        ctx.fillStyle=vertical;ctx.fillRect(0,0,256,256);ctx.globalCompositeOperation='source-over';
        softboxTexture=new T.CanvasTexture(emitter);softboxTexture.colorSpace=T.SRGBColorSpace;
        textures.push(softboxTexture);
      }
    }
    function lightCard(width, height, position, color, intensity, feathered = false) {
      const geometry = new T.PlaneGeometry(width, height);
      const material = new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(intensity), side: T.DoubleSide,
        ...(feathered && softboxTexture ? {map:softboxTexture,transparent:true,depthWrite:false} : {}) });
      const card = new T.Mesh(geometry, material);
      card.position.set(...position); card.lookAt(0, 0, 0); studio.add(card);
      studioResources.push(geometry, material);
    }
    if (lightStudio) {
      lightCard(6.4,3.7,[-4.7,5.2,3.6],0xf9f7f1,3.1);
      lightCard(.38,8.2,[5.5,3.0,3.1],0xe8edf0,9.0);
      lightCard(8.0,.35,[.4,6.5,-2.1],0xffeed7,9.5);
      lightCard(4.4,1.0,[-1.1,1.2,-5.8],0xdce7ec,6.0);
      lightCard(.52,5.6,[-5.0,.9,.8],0xffe7c9,7.5);
      lightCard(8.5,.22,[-2.9,3.8,-4.4],0xffffff,10.0);
      lightCard(6.8,.16,[-4.7,4.5,-1.7],0xffe3b3,6.2);
      // Black flags are as important as lights for a clear, pale object.
      lightCard(3.0, 9.0, [-6.0, 1.8, -2.8], 0x010203, .25);
      lightCard(1.3, 7.0, [4.2, 1.2, -5.0], 0x010203, .25);
    } else {
      // Keep the room dark in the photographed view, but give clear resin a
      // bright, continuous field to reflect. A black studio made transmission
      // read as tinted glass; increasing exposure alone could not restore it.
      lightCard(10.5,7.8,[-3.2,5.0,-7.0],0xfff5e5,3.8,true);
      lightCard(6.0,4.0,[1.0,7.0,1.5],0xf7f5ef,2.4,true);
      lightCard(2.4,7.0,[5.7,3.3,2.0],0xffefd6,3.4,true);
      lightCard(1.8,6.0,[-5.0,3.1,1.0],0xe6eff6,2.4,true);
      // Low rear fill catches the rounded free edge, with no emissive film,
      // artificial outline, or thin over-bright strip across the broad face.
      lightCard(8.0,1.2,[-.7,1.4,-5.8],0xffdfb5,4.3,true);
    }
    if (!lightStudio) {
      // A continuous luminous ceiling fills the gaps between the softboxes.
      // It is seen by reflections only: the actual camera background stays
      // graphite. Clear resin needs this broad radiance, not a few bright dots.
      const domeGeometry = new T.SphereGeometry(26, 32, 20);
      const domeMaterial = new T.ShaderMaterial({
        side: T.BackSide, depthWrite: false,
        vertexShader: 'varying vec3 vStudioDirection;void main(){vStudioDirection=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
        fragmentShader: `varying vec3 vStudioDirection;
          void main(){
            vec3 d=normalize(vStudioDirection);
            float ceiling=smoothstep(-.08,.75,d.y);
            float rear=pow(max(dot(d,normalize(vec3(-.4,.5,-.77))),0.0),5.0);
            float rim=pow(max(dot(d,normalize(vec3(.75,.2,-.5))),0.0),12.0);
            vec3 radiance=vec3(.022,.026,.030)+ceiling*vec3(.52,.49,.43)
              +rear*vec3(.38,.33,.25)+rim*vec3(1.1,.82,.50);
            gl_FragColor=vec4(radiance,1.0);
          }`
      });
      studio.add(new T.Mesh(domeGeometry, domeMaterial));
      studioResources.push(domeGeometry, domeMaterial);
    }
    let pmrem = new T.PMREMGenerator(renderer);
    let environment;
    try {
      environment = pmrem.fromScene(studio, .012, .1, 60, { size: mobile ? 128 : 256 });
      scene.environment = environment.texture;
    } catch (_) {
      renderer.dispose();
      studioResources.forEach(resource => resource.dispose());
      textures.forEach(resource => resource.dispose());
      pmrem.dispose();
      return staticFallback(canvas, 'environment-unavailable', options.onReady);
    }
    // Keep the small softbox scene available to rebuild GPU-only PMREM pixels.

    const backdrop = new T.Mesh(ownGeo(new T.PlaneGeometry(48, 32)), ownMat(new T.ShaderMaterial({
      depthWrite: false,
      uniforms: { lightStudio: { value: lightStudio ? 1 : 0 } },
      vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: `varying vec2 vUv;uniform float lightStudio;
        void main(){
          vec2 q=(vUv-0.5)*vec2(1.5,1.0);
          float cool=exp(-dot(q-vec2(.13,.07),q-vec2(.13,.07))*8.0);
          float warmth=exp(-dot(q-vec2(-.10,-.14),q-vec2(-.10,-.14))*21.0);
          // Linear radiance is shared by the ordinary frame and transmission
          // buffer. B returned display RGB early, which made the two differ.
          vec2 local=(vUv-vec2(.5,.47))/vec2(.16,.11);
          float localLift=exp(-dot(local,local)*1.4);
          vec3 dark=vec3(.012,.017,.020)+cool*vec3(.001,.0012,.0015)
            +localLift*vec3(.014,.018,.021);
          vec3 pale=vec3(.49,.485,.46)+cool*vec3(.12,.12,.12)-warmth*vec3(.045,.04,.03);
          vec3 col=mix(dark,pale,lightStudio);
          gl_FragColor=vec4(col,1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    })));
    backdrop.position.z = -9;
    scene.add(backdrop);

    // A matte cyclorama supports optical clarity without a competing hot spot.
    const tableMaterial=lightStudio ? new T.MeshStandardMaterial({color:0xb6b5ac,roughness:1,metalness:0,envMapIntensity:0}) : new T.ShaderMaterial({
      vertexShader:'varying vec3 vGround;void main(){vec4 world=modelMatrix*vec4(position,1.0);vGround=world.xyz;gl_Position=projectionMatrix*viewMatrix*world;}',
      fragmentShader:`varying vec3 vGround;
        float grain(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float stone(vec2 p){
          vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
          return mix(mix(grain(i),grain(i+vec2(1.,0.)),f.x),
            mix(grain(i+vec2(0.,1.)),grain(i+vec2(1.,1.)),f.x),f.y);
        }
        void main(){
          vec2 p=vGround.xz;
          vec2 q=(p-vec2(.35,-.15))/vec2(2.8,1.65);
          float pool=exp(-dot(q,q)*1.45);
          vec2 warmAxis=(p-vec2(1.6,-.55))/vec2(.9,1.7);
          float warmPool=exp(-dot(warmAxis,warmAxis)*1.4);
          vec2 coolAxis=(p-vec2(-1.4,.45))/vec2(1.4,.85);
          float coolPool=exp(-dot(coolAxis,coolAxis)*1.7);
          // With the low photographic camera, rays through the raised corner
          // reach the floor well behind the film. Light that real floor region
          // too; a bright patch immediately under the film cannot help it.
          vec2 rearAxis=(p-vec2(-.5,-4.0))/vec2(3.0,5.5);
          float rearPool=exp(-dot(rearAxis,rearAxis)*.85);
          // Local photographic pools can be seen through the clear face.
          // They stay under the specimen and decay into the graphite floor,
          // rather than lifting the whole stage into a rectangular grey box.
          vec3 col=vec3(.012,.017,.020)+pool*vec3(.040,.043,.045)
            +warmPool*vec3(.090,.069,.041)+coolPool*vec3(.020,.024,.027)
            +rearPool*vec3(.055,.056,.055);
          // Restrained, non-repeating roughness-like tones become visible
          // through the film. There is no drawn pattern or extra scene prop.
          float textureWeight=max(pool,rearPool);
          float fine=grain(floor(p*85.0))-.5;
          float surfaceTone=stone(p*3.8)+.45*stone(p*13.0)-.725;
          col+=vec3(surfaceTone*.012+fine*.003)*textureWeight;
          gl_FragColor=vec4(col,1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    const table = new T.Mesh(ownGeo(new T.PlaneGeometry(180, 180)), ownMat(tableMaterial));
    table.rotation.x = -Math.PI / 2; table.position.y = -.88; scene.add(table);
    const shadow = new T.Mesh(ownGeo(new T.PlaneGeometry(7.6, 5.2)), ownMat(new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: 'varying vec2 vUv;void main(){vec2 p=(vUv-.5)*vec2(2.0,2.4);float a=exp(-dot(p,p)*3.0)*.12;gl_FragColor=vec4(.012,.014,.015,a);}'
    })));
    shadow.rotation.x = -Math.PI / 2; shadow.position.set(0, -.873, .15); scene.add(shadow);

    // The material is a real closed volume, not a transparent plane. Its face,
    // back and rounded edge share the same deformation and optical boundary.
    const nx = mobile ? 78 : 128, ny = mobile ? 56 : 92;
    const bevelSteps = 7, inset = lightStudio ? .987 : .982;
    const perimeter = [];
    for (let i = 0; i < nx; i++) perimeter.push([-1 + 2 * i / nx, -1]);
    for (let j = 0; j < ny; j++) perimeter.push([1, -1 + 2 * j / ny]);
    for (let i = 0; i < nx; i++) perimeter.push([1 - 2 * i / nx, 1]);
    for (let j = 0; j < ny; j++) perimeter.push([-1, 1 - 2 * j / ny]);
    const faceCount = (nx + 1) * (ny + 1);
    const vertexCount = faceCount * 2 + perimeter.length * (bevelSteps + 1);
    const indices = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      indices.push(a, b, c, b, d, c);
      indices.push(a + faceCount, c + faceCount, b + faceCount, b + faceCount, c + faceCount, d + faceCount);
    }
    for (let ring = 0; ring < bevelSteps; ring++) for (let k = 0; k < perimeter.length; k++) {
      const next = (k + 1) % perimeter.length;
      const a = faceCount * 2 + ring * perimeter.length + k;
      const b = faceCount * 2 + ring * perimeter.length + next;
      const c = a + perimeter.length, d = b + perimeter.length;
      indices.push(a, c, b, b, c, d);
    }

    function surface(u, v, pose) {
      // Normal derivatives sample just beyond the free edge. Fractional powers
      // must retain a finite extension there instead of creating NaN vertices.
      const back = Math.max(0, (1 - v) * .5), across = Math.max(0, (1 + u) * .5);
      const x = 2.44 * u * Math.sqrt(1 - .16 * Math.pow(v, 8)) + .12 * back * Math.sin(u * 2.1)
        + .012*Math.sin(v*9.0+u*3.0)*Math.pow(Math.abs(u),8);
      const z = 1.55 * v * Math.sqrt(1 - .18 * Math.pow(u, 8)) + .1 * u * u
        + .016*Math.sin(u*11.0+v*2.0)*Math.pow(Math.abs(v),8);
      const raisedCorner = Math.pow(across, 2.65) * Math.pow(back, 1.75);
      const suspendedBack = Math.pow(back, 1.45) * (.95 - .24 * Math.pow(u, 2));
      const broadCurve = .27 * Math.sin(u * 2.2 + v * .8) + .16 * u * v;
      const tension = .052 * Math.sin(u * 6.0 - v * 3.0) * Math.pow(back, .8)
        + .033 * Math.sin(u * 3.5 + v * 5.0) * (.3 + .7 * across)
        + .009 * (Math.pow(Math.abs(u),6)+Math.pow(Math.abs(v),6)) * Math.sin(u*13.0+v*7.0);
      // A pulled free corner gathers long, non-parallel folds. Small secondary
      // undulations break up the formerly smooth industrial surface, while a
      // squared fade suppresses singular curvature immediately at the corner.
      const dx=1.06-u,dv=1.03+v,radius=Math.hypot(dx,dv),angle=Math.atan2(dv,dx);
      const cornerFade=Math.pow(1-Math.exp(-3*radius*radius),2);
      const gathered=.045*cornerFade*Math.exp(-.22*radius)
        *Math.sin(17*angle+1.4*Math.sin(radius*2.3+angle*.6));
      const ridgeAxis=v+.70*u-.12-.14*Math.sin(u*2.4);
      const diagonalFold=.045*Math.exp(-Math.pow(ridgeAxis/.18,2))*(.8-.2*u);
      const secondary=.017*Math.sin(7.3*u+4.6*v+.5*Math.sin(3.1*v))*Math.sin(2.0*u-3.5*v);
      const freeEdge=.012*Math.sin(18*u+3*Math.sin(v*4)+v*5)*Math.exp(-5*Math.pow(v-.75,2));
      // A gently rolled free edge catches the light as a continuous thickness,
      // with small gathered folds restricted to the perimeter, not a noisy face.
      const rolledEdge=.075*Math.exp(-Math.pow((v-.90)/.16,2))*(.6+.4*Math.sin(u*5.1+.7));
      const rimGather=.014*Math.sin(23*u+2.2*Math.sin(u*3.7)+v*4.0)
        *Math.exp(-10*Math.pow(1-Math.abs(v),2));
      const y = -.53 + raisedCorner * [2.0, 1.38, 1.9][pose] + suspendedBack * [1.0, .8, 1.05][pose]
        + broadCurve + tension + gathered + diagonalFold + secondary + freeEdge
        +(lightStudio ? 0 : rolledEdge+rimGather);
      return new T.Vector3(x, y, z);
    }
    function frame(u, v, pose) {
      const e = .001;
      const p = surface(u, v, pose);
      const du = surface(u + e, v, pose).sub(surface(u - e, v, pose));
      const dv = surface(u, v + e, pose).sub(surface(u, v - e, pose));
      const normal = du.cross(dv).normalize();
      return { p, normal };
    }
    function buildPose(pose) {
      const positions = new Float32Array(vertexCount * 3), normals = new Float32Array(vertexCount * 3);
      const thickness = lightStudio ? .105 : .078;
      const put = (id, p, n) => { positions.set([p.x, p.y, p.z], id * 3); normals.set([n.x, n.y, n.z], id * 3); };
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const f = frame((-1 + 2 * i / nx) * inset, (-1 + 2 * j / ny) * inset, pose);
        const id = j * (nx + 1) + i;
        put(id, f.p.clone().addScaledVector(f.normal, thickness / 2), f.normal);
        put(id + faceCount, f.p.clone().addScaledVector(f.normal, -thickness / 2), f.normal.clone().negate());
      }
      for (let ring = 0; ring <= bevelSteps; ring++) {
        const angle = ring / bevelSteps * Math.PI, scale = inset + (1 - inset) * Math.sin(angle);
        for (let k = 0; k < perimeter.length; k++) {
          const [u, v] = perimeter[k], f = frame(u * scale, v * scale, pose);
          const before = perimeter[(k + perimeter.length - 1) % perimeter.length];
          const after = perimeter[(k + 1) % perimeter.length];
          const tangent = surface(after[0] * scale, after[1] * scale, pose).sub(surface(before[0] * scale, before[1] * scale, pose)).normalize();
          const outward = tangent.cross(f.normal).normalize();
          const normal = f.normal.clone().multiplyScalar(Math.cos(angle)).addScaledVector(outward, Math.sin(angle)).normalize();
          put(faceCount * 2 + ring * perimeter.length + k, f.p.addScaledVector(f.normal, thickness / 2 * Math.cos(angle)), normal);
        }
      }
      return { positions, normals };
    }
    const poses = [buildPose(0), buildPose(1), buildPose(2)];
    const filmGeometry = ownGeo(new T.BufferGeometry());
    filmGeometry.setIndex(indices);
    filmGeometry.setAttribute('position', new T.BufferAttribute(poses[0].positions, 3));
    filmGeometry.setAttribute('normal', new T.BufferAttribute(poses[0].normals, 3));
    filmGeometry.morphAttributes.position = poses.slice(1).map(pose => new T.BufferAttribute(pose.positions, 3));
    filmGeometry.morphAttributes.normal = poses.slice(1).map(pose => new T.BufferAttribute(pose.normals, 3));
    filmGeometry.computeBoundingSphere();
    const filmMaterial = ownMat(new T.MeshPhysicalMaterial({
      color: 0xffffff, metalness: 0, roughness: lightStudio ? .055 : .018,
      transmission: 1, opacity: 1, ior: 1.47, thickness: lightStudio ? .12 : .078,
      attenuationColor: lightStudio ? 0xffeed0 : 0xfffaf0, attenuationDistance: lightStudio ? 1.8 : 4.5,
      specularIntensity: 1, clearcoat: .04, clearcoatRoughness: .045,
      envMapIntensity: lightStudio ? .9 : 1.65, dispersion: .025, side: T.FrontSide
    }));
    const edgeMaterial = ownMat(filmMaterial.clone());
    edgeMaterial.thickness = .3; edgeMaterial.attenuationDistance = .85;
    edgeMaterial.color.setHex(0xfff4df); edgeMaterial.roughness = .08;
    if(!lightStudio){edgeMaterial.thickness=.12;edgeMaterial.color.setHex(0xfff8ed);edgeMaterial.attenuationColor.setHex(0xffdb9d);edgeMaterial.attenuationDistance=1.25;edgeMaterial.roughness=.032;edgeMaterial.envMapIntensity=2.1;}
    const faceIndexCount = nx * ny * 12;
    filmGeometry.addGroup(0, faceIndexCount, 0);
    filmGeometry.addGroup(faceIndexCount, indices.length - faceIndexCount, 1);
    const film = new T.Mesh(filmGeometry, [filmMaterial, edgeMaterial]);
    film.rotation.set(0, -.12, 0);
    film.position.y = .13;
    sculpturalGroup.add(film);

    scene.add(new T.HemisphereLight(0xe8edf0, 0xb0a18b, lightStudio ? 1.4 : .25));
    const key = new T.DirectionalLight(0xfff6e8, lightStudio ? 2.1 : .9); key.position.set(-2, 5, 2); scene.add(key);
    const fill = new T.DirectionalLight(0xdde7ec, lightStudio ? .65 : .18); fill.position.set(4, 2, -3); scene.add(fill);

    let disposed = false, contextLost = false, ready = false, restoring = false;
    let externalPaused = false, reduced = preference.matches;
    let interactive = Boolean(options.interactive);
    let requestedProgress = 0, currentProgress = 0, width = 1, height = 1;
    let raf = 0, lastTick = 0, lastDraw = 0, elapsed = 0;
    let visible = true, dirty = true;
    const look = new T.Vector3();
    const cameraPositions = [[3.8, 4.4, 9.0], [2.7, 2.4, 7.3], [2.3, 1.0, 5.2]];
    const cameraTargets = [[0, .62, 0], [.1, .5, .1], [.85, -.35, 1.24]];
    const orbitCenter = new T.Vector3(...cameraTargets[0]);
    const orbitOffset = new T.Vector3(...cameraPositions[0]).sub(orbitCenter);
    const orbitSpherical = new T.Spherical().setFromVector3(orbitOffset);
    orbitSpherical.radius=lightStudio ? 9.0 : 8.2;
    const orbit = {
      theta: orbitSpherical.theta, phi: orbitSpherical.phi, radius: orbitSpherical.radius,
      targetTheta: orbitSpherical.theta, targetPhi: orbitSpherical.phi, targetRadius: orbitSpherical.radius
    };
    // Touch and keys retain full azimuth. Mouse following uses a bounded arc;
    // every input keeps the camera above the tabletop and outside the specimen.
    const orbitLimits = { minPhi: .45, maxPhi: 1.32, minRadius: 6.8, maxRadius: 16.5 };
    const backdropDirection = new T.Vector3();
    const pointers = new Map();
    let pinchDistance = 0;
    const mouse = { active:false, x:0, y:0, buttons:0, anchorTheta:orbit.theta, anchorPhi:orbit.phi };
    const mouseYawRange = 1.1;
    let inputMode = 'idle', lastInput = 'none';
    const originalCanvas = {
      touchAction: canvas.style.touchAction, cursor: canvas.style.cursor,
      tabindex: canvas.getAttribute('tabindex'), role: canvas.getAttribute('role'),
      label: canvas.getAttribute('aria-label')
    };

    const canInput = () => interactive && !externalPaused && !disposed && !contextLost && visible && !document.hidden;
    const isMousePointer = event => event.pointerType !== 'touch' && event.pointerType !== 'pen';
    function syncOrbitDebug() {
      const values = {
        materialInputMode: canInput() ? inputMode : 'disabled', materialLastInput:lastInput,
        materialMouseFollowing:String(mouse.active && canInput()), materialMouseButtons:String(mouse.buttons),
        materialMouseX:mouse.x.toFixed(3), materialMouseY:mouse.y.toFixed(3), materialPointerCount:String(pointers.size),
        materialYaw:orbit.theta.toFixed(4), materialPitch:orbit.phi.toFixed(4), materialRadius:orbit.radius.toFixed(4),
        materialTargetYaw:orbit.targetTheta.toFixed(4), materialTargetPitch:orbit.targetPhi.toFixed(4), materialTargetRadius:orbit.targetRadius.toFixed(4)
      };
      for (const [key,value] of Object.entries(values)) {
        if (canvas.dataset[key] !== value) canvas.dataset[key] = value;
      }
    }
    function rebaseMouse() {
      // A subsequent mouse view is centred on the last deliberate touch/key
      // orientation, so changing input devices does not discard that view.
      mouse.anchorTheta = orbit.targetTheta; mouse.anchorPhi = orbit.targetPhi;
      mouse.active = false; mouse.buttons = 0;
    }
    function syncInteractionState() {
      const enabled = interactive && !externalPaused && !contextLost && !disposed;
      canvas.style.touchAction = enabled ? 'none' : originalCanvas.touchAction;
      canvas.style.cursor = enabled ? 'default' : originalCanvas.cursor;
      canvas.tabIndex = enabled ? 0 : -1;
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', enabled
        ? '材料三维模型。移动鼠标转动，滚轮缩放；触屏单指拖动、双指缩放。也可使用方向键转动，加减键缩放。'
        : '材料三维模型');
      canvas.dataset.materialInteractive = String(enabled);
      syncOrbitDebug();
    }
    function clearPointers() {
      const ids = [...pointers.keys()];
      pointers.clear(); pinchDistance = 0;
      mouse.active = false; mouse.buttons = 0; inputMode = 'idle';
      ids.forEach(id => { try { if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id); } catch (_) {} });
      syncInteractionState();
    }
    function snapOrbit() {
      orbit.theta = orbit.targetTheta; orbit.phi = orbit.targetPhi; orbit.radius = orbit.targetRadius;
    }
    function invalidateInteraction() {
      if (reduced) snapOrbit();
      syncOrbitDebug();
      dirty = true; wake();
    }
    function orbitMoving() {
      return Math.abs(orbit.theta-orbit.targetTheta) > .00015
        || Math.abs(orbit.phi-orbit.targetPhi) > .00015
        || Math.abs(orbit.radius-orbit.targetRadius) > .0005;
    }

    function pose() {
      // Reduced motion disables interpolation and ambient drift, not explicit
      // viewpoint selection. setProgress already snaps when motion is disabled.
      const progress = currentProgress;
      const part = progress < .55 ? 0 : 1;
      const t = smooth(part === 0 ? progress / .55 : (progress - .55) / .45);
      const a = cameraPositions[part], b = cameraPositions[part + 1];
      const ta = cameraTargets[part], tb = cameraTargets[part + 1];
      const distance = Math.max(1, 1.38 / (width / height));
      if (interactive) {
        look.copy(orbitCenter);
        orbitSpherical.set(orbit.radius*distance, orbit.phi, orbit.theta);
        camera.position.copy(orbitOffset.setFromSpherical(orbitSpherical)).add(look);
      } else {
        look.set(lerp(ta[0], tb[0], t), lerp(ta[1], tb[1], t), lerp(ta[2], tb[2], t));
        camera.position.set(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)).sub(look).multiplyScalar(distance).add(look);
      }
      camera.lookAt(look);
      // Keep the photographic backdrop behind the material throughout a full
      // orbit, instead of letting the camera cross the old fixed rear plane.
      backdropDirection.copy(camera.position).sub(look).normalize();
      backdrop.position.copy(look).addScaledVector(backdropDirection, -18);
      backdrop.lookAt(camera.position);
      film.morphTargetInfluences[0] = part === 0 ? t : 1 - t;
      film.morphTargetInfluences[1] = part === 1 ? t : 0;
      const motion = reduced || interactive ? 0 : elapsed;
      sculpturalGroup.rotation.y = Math.sin(motion * .13) * .022;
      sculpturalGroup.rotation.x = Math.sin(motion * .11) * .012;
      sculpturalGroup.rotation.z = Math.sin(motion * .09) * .006;
      scene.environmentRotation.y = -.18 + Math.sin(motion * .07) * .025;
      syncOrbitDebug();
    }
    const canRender = () => !disposed && !contextLost && visible && !document.hidden;
    const continuous = () => !externalPaused && !reduced
      && (!interactive || orbitMoving() || Math.abs(currentProgress-requestedProgress) > .0001);
    function render() {
      if (!canRender()) return;
      if (gl.isContextLost()) { onContextLost(); return; }
      pose();
      try { renderer.render(scene, camera); } catch (_) { onContextLost(); return; }
      if (gl.isContextLost()) { onContextLost(); return; }
      dirty = false;
      if (!ready) {
        ready = true; canvas.dataset.materialState = 'ready'; canvas.style.opacity = '';
        const wasRestored = restoring; restoring = false;
        if (typeof options.onReady === 'function') options.onReady({ mode: 'webgl', conceptual: true, studio: lightStudio ? 'light' : 'dark', revision: T.REVISION, ...(wasRestored ? { restored: true } : {}) });
      }
    }
    function tick(now) {
      raf = 0;
      if (!canRender()) return;
      const delta = Math.min((now - (lastTick || now)) / 1000, .06);
      lastTick = now;
      if (!externalPaused && !reduced) {
        if (!interactive) elapsed += delta;
        const damping = 1 - Math.exp(-delta * 5.8);
        currentProgress = lerp(currentProgress, requestedProgress, damping);
        if (interactive) {
          const orbitDamping = 1 - Math.exp(-delta * (mouse.active ? 9 : 13));
          orbit.theta = lerp(orbit.theta, orbit.targetTheta, orbitDamping);
          orbit.phi = lerp(orbit.phi, orbit.targetPhi, orbitDamping);
          orbit.radius = lerp(orbit.radius, orbit.targetRadius, orbitDamping);
          if (!orbitMoving()) snapOrbit();
        }
      }
      // Scroll updates do not bypass the frame cap. Explicit paused updates
      // still draw a single frame so the public controls remain responsive.
      if ((dirty || continuous()) && (now - lastDraw >= 1000 / 30 || !continuous())) { render(); lastDraw = now; }
      if (canRender() && continuous()) raf = requestAnimationFrame(tick);
    }
    function wake() { if (canRender() && !raf) { lastTick = 0; raf = requestAnimationFrame(tick); } }
    function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; lastTick = 0; }
    function resize() {
      if (disposed || contextLost) return;
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width); height = Math.max(1, rect.height);
      const pixelBudget = mobile ? 1350000 : 2350000;
      const ratio = Math.min(global.devicePixelRatio || 1, mobile ? 1.25 : 1.5, Math.sqrt(pixelBudget / (width * height)));
      renderer.setPixelRatio(ratio); renderer.setSize(Math.round(width), Math.round(height), false);
      renderer.transmissionResolutionScale = width < 760 ? .7 : .9;
      camera.aspect = width / height;
      if(width>=760&&!lightStudio)camera.setViewOffset(width,height,-width*.015,0,width,height);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
      dirty = true; wake();
    }
    function pointerDistance() {
      const pair = [...pointers.values()];
      return pair.length === 2 ? Math.hypot(pair[0].x-pair[1].x, pair[0].y-pair[1].y) : 0;
    }
    function onPointerDown(event) {
      if (!canInput() || (event.pointerType !== 'touch' && event.button !== 0)) return;
      // Clicking only focuses the canvas for keyboard use. Mouse movement
      // never needs a held button or pointer capture.
      if (isMousePointer(event)) { canvas.focus({ preventScroll:true }); return; }
      if (pointers.size >= 2) return;
      event.preventDefault();
      canvas.focus({ preventScroll: true });
      mouse.active = false; mouse.buttons = 0;
      pointers.set(event.pointerId, { x:event.clientX, y:event.clientY });
      try { canvas.setPointerCapture(event.pointerId); } catch (_) {}
      pinchDistance = pointerDistance();
      inputMode = pointers.size === 2 ? 'touch-pinch' : 'touch-drag'; lastInput = 'touch-start';
      syncInteractionState();
    }
    function onPointerMove(event) {
      if (!canInput()) return;
      if (isMousePointer(event)) {
        if (pointers.size) return;
        const rect = canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        mouse.x = clamp((event.clientX-rect.left)/rect.width*2-1,-1,1);
        mouse.y = clamp((event.clientY-rect.top)/rect.height*2-1,-1,1);
        mouse.buttons = event.buttons || 0; mouse.active = true;
        orbit.targetTheta = mouse.anchorTheta-mouse.x*mouseYawRange;
        // The lower view has less available travel because the camera must
        // remain above the table. Use the full canvas without a clamped dead zone.
        const vertical = -mouse.y;
        const pitchRange = vertical < 0
          ? Math.min(.68,mouse.anchorPhi-orbitLimits.minPhi)
          : Math.min(.24,orbitLimits.maxPhi-mouse.anchorPhi);
        orbit.targetPhi = clamp(mouse.anchorPhi+vertical*pitchRange,orbitLimits.minPhi,orbitLimits.maxPhi);
        inputMode = 'mouse-follow'; lastInput = 'mouse-move';
        invalidateInteraction();
        return;
      }
      const previous = pointers.get(event.pointerId);
      if (!previous) return;
      event.preventDefault();
      const dx = event.clientX-previous.x, dy = event.clientY-previous.y;
      previous.x = event.clientX; previous.y = event.clientY;
      if (pointers.size === 2) {
        const nextDistance = pointerDistance();
        if (pinchDistance > 8 && nextDistance > 8) {
          orbit.targetRadius = clamp(orbit.targetRadius*pinchDistance/nextDistance, orbitLimits.minRadius, orbitLimits.maxRadius);
        }
        pinchDistance = nextDistance;
        inputMode = 'touch-pinch'; lastInput = 'touch-pinch';
      } else {
        orbit.targetTheta -= dx/Math.max(width,1)*TAU*.7;
        orbit.targetPhi = clamp(orbit.targetPhi-dy/Math.max(height,1)*Math.PI*.7, orbitLimits.minPhi, orbitLimits.maxPhi);
        inputMode = 'touch-drag'; lastInput = 'touch-drag';
      }
      rebaseMouse();
      invalidateInteraction();
    }
    function onPointerLeave(event) {
      if (!isMousePointer(event)) return;
      // Finish easing to the last chosen angle, then hold it for inspection.
      // There is no automatic return or continued motion after the view settles.
      mouse.active = false; mouse.buttons = 0;
      if (!pointers.size) { inputMode = 'idle'; lastInput = 'mouse-leave'; }
      syncOrbitDebug();
    }
    function onPointerEnd(event) {
      if (!pointers.has(event.pointerId)) return;
      pointers.delete(event.pointerId); pinchDistance = pointerDistance();
      try { if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId); } catch (_) {}
      inputMode = pointers.size === 2 ? 'touch-pinch' : pointers.size ? 'touch-drag' : 'idle'; lastInput = 'touch-end';
      syncInteractionState();
    }
    function onLostPointerCapture(event) {
      if (!pointers.has(event.pointerId)) return;
      pointers.delete(event.pointerId); pinchDistance = pointerDistance();
      inputMode = pointers.size === 2 ? 'touch-pinch' : pointers.size ? 'touch-drag' : 'idle'; lastInput = 'touch-cancel';
      syncInteractionState();
    }
    function onWheel(event) {
      if (!canInput()) return;
      // Normalise line/page units. Consume wheel input only while the bounded
      // dolly actually changes; the browser receives further input at a limit.
      const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1;
      const delta = clamp(event.deltaY*units,-240,240);
      const nextRadius=clamp(orbit.targetRadius*Math.exp(delta*.0015), orbitLimits.minRadius, orbitLimits.maxRadius);
      if(Math.abs(nextRadius-orbit.targetRadius)<.000001)return;
      event.preventDefault();
      orbit.targetRadius=nextRadius;
      lastInput = 'wheel';
      invalidateInteraction();
    }
    function onKeyDown(event) {
      if (!canInput() || document.activeElement !== canvas || event.altKey || event.metaKey || event.ctrlKey) return;
      const angle = event.shiftKey ? .2 : .09;
      let handled = true;
      switch (event.key) {
        case 'ArrowLeft': orbit.targetTheta += angle; break;
        case 'ArrowRight': orbit.targetTheta -= angle; break;
        case 'ArrowUp': orbit.targetPhi = clamp(orbit.targetPhi-angle,orbitLimits.minPhi,orbitLimits.maxPhi); break;
        case 'ArrowDown': orbit.targetPhi = clamp(orbit.targetPhi+angle,orbitLimits.minPhi,orbitLimits.maxPhi); break;
        case '+': case '=': orbit.targetRadius = Math.max(orbitLimits.minRadius,orbit.targetRadius*.9); break;
        case '-': case '_': orbit.targetRadius = Math.min(orbitLimits.maxRadius,orbit.targetRadius/ .9); break;
        default: handled = false;
      }
      if (handled) { event.preventDefault(); rebaseMouse(); inputMode = 'keyboard'; lastInput = 'keyboard'; invalidateInteraction(); }
    }
    function onVisibility() { if (document.hidden) { clearPointers(); stop(); } else { dirty = true; wake(); } }
    function onPreference() { reduced = preference.matches; if (reduced) { currentProgress=requestedProgress; snapOrbit(); } dirty = true; stop(); wake(); }
    function onContextLost(event) {
      if (event && event.preventDefault) event.preventDefault();
      if (disposed || contextLost) return;
      contextLost = true; ready = false; clearPointers(); stop(); canvas.dataset.materialState = 'fallback'; canvas.style.opacity = '0';
      if (typeof options.onReady === 'function') options.onReady({ mode: 'fallback', reason: 'context-lost' });
    }
    function onContextRestored() {
      if (disposed || !contextLost || gl.isContextLost()) return;
      contextLost = false; ready = false; restoring = true; lastDraw = 0;
      try {
        environment?.dispose(); pmrem.dispose(); pmrem = new T.PMREMGenerator(renderer);
        environment = pmrem.fromScene(studio, .012, .1, 60, { size: mobile ? 128 : 256 });
        scene.environment = environment.texture;
        syncInteractionState(); dirty = true; resize();
      } catch (_) { onContextLost(); }
    }
    const intersection = 'IntersectionObserver' in global ? new IntersectionObserver(entries => {
      visible = entries[0].isIntersecting;
      if (!visible) { clearPointers(); stop(); } else { dirty = true; wake(); }
    }, { threshold: .01 }) : null;
    const resizeObserver = 'ResizeObserver' in global ? new ResizeObserver(resize) : null;
    intersection?.observe(canvas); resizeObserver?.observe(canvas);
    canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
    canvas.addEventListener('pointermove', onPointerMove, { passive: false });
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('pointerup', onPointerEnd);
    canvas.addEventListener('pointercancel', onPointerEnd);
    canvas.addEventListener('lostpointercapture', onLostPointerCapture);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('keydown', onKeyDown);
    canvas.addEventListener('webglcontextlost', onContextLost, false);
    canvas.addEventListener('webglcontextrestored', onContextRestored, false);
    document.addEventListener('visibilitychange', onVisibility);
    preference.addEventListener('change', onPreference);
    global.addEventListener('resize', resize, { passive: true });
    canvas.dataset.materialState = 'initializing'; syncInteractionState(); resize();

    return {
      setProgress(value) {
        if (disposed || !Number.isFinite(Number(value))) return;
        requestedProgress = clamp(Number(value));
        if (!continuous()) currentProgress = requestedProgress;
        dirty = true; wake();
      },
      setPaused(value) {
        if (disposed) return;
        externalPaused = Boolean(value);
        if (externalPaused) clearPointers(); else syncInteractionState();
        stop(); dirty = true; wake();
      },
      setInteractive(value) {
        if (disposed) return;
        interactive = Boolean(value);
        if (!interactive) clearPointers(); else syncInteractionState();
        dirty = true; stop(); wake();
      },
      resize,
      dispose() {
        if (disposed) return;
        disposed = true; clearPointers(); stop(); intersection?.disconnect(); resizeObserver?.disconnect();
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerleave', onPointerLeave);
        canvas.removeEventListener('pointerup', onPointerEnd);
        canvas.removeEventListener('pointercancel', onPointerEnd);
        canvas.removeEventListener('lostpointercapture', onLostPointerCapture);
        canvas.removeEventListener('wheel', onWheel);
        canvas.removeEventListener('keydown', onKeyDown);
        canvas.removeEventListener('webglcontextlost', onContextLost);
        canvas.removeEventListener('webglcontextrestored', onContextRestored);
        document.removeEventListener('visibilitychange', onVisibility);
        preference.removeEventListener('change', onPreference);
        global.removeEventListener('resize', resize);
        geometries.forEach(item => item.dispose()); materials.forEach(item => item.dispose()); textures.forEach(item => item.dispose());
        studioResources.forEach(resource => resource.dispose());
        environment?.dispose(); pmrem.dispose(); renderer.dispose(); renderer.forceContextLoss();
        canvas.style.touchAction = originalCanvas.touchAction; canvas.style.cursor = originalCanvas.cursor;
        for (const [attribute,value] of [['tabindex',originalCanvas.tabindex],['role',originalCanvas.role],['aria-label',originalCanvas.label]]) {
          if (value === null) canvas.removeAttribute(attribute); else canvas.setAttribute(attribute,value);
        }
        delete canvas.dataset.materialInteractive;
        for (const key of ['materialInputMode','materialLastInput','materialMouseFollowing','materialMouseButtons',
          'materialMouseX','materialMouseY','materialPointerCount','materialYaw','materialPitch','materialRadius',
          'materialTargetYaw','materialTargetPitch','materialTargetRadius']) delete canvas.dataset[key];
        canvas.dataset.materialState = 'disposed';
      }
    };
  };
})(window);

;
(() => {
 'use strict';
 const MEDIA={"heroVideo": "/spark/app/app_17h4cx30bjc/runtime/api/v1/storage/object/bucket_aadk4xgshnkbq/1880563594254380.mp4", "resinVideo": "/spark/app/app_17h4cx30bjc/runtime/api/v1/storage/object/bucket_aadk4xgshnkbq/1880563607737344.mp4", "membraneVideo": "/spark/app/app_17h4cx30bjc/runtime/api/v1/storage/object/bucket_aadk4xgshnkbq/1880563604028451.mp4", "contactVideo": "/spark/app/app_17h4cx30bjc/runtime/api/v1/storage/object/bucket_aadk4xgshnkbq/1880563594255372.mp4", "coatingVideo": "/spark/app/app_17h4cx30bjc/runtime/api/v1/storage/object/bucket_aadk4xgshnkbq/1880563594255404.mp4", "laminationVideo": "/spark/app/app_17h4cx30bjc/runtime/api/v1/storage/object/bucket_aadk4xgshnkbq/1880563604029443.mp4", "labTourVideo": "/spark/app/app_17h4cx30bjc/runtime/api/v1/storage/object/bucket_aadk4xgshnkbq/1880563604029459.mp4", "onsiteVideo": "/spark/app/app_17h4cx30bjc/runtime/api/v1/storage/object/bucket_aadk4xgshnkbq/1880563605429256.mp4", "onsiteTourVideo": "/spark/app/app_17h4cx30bjc/runtime/api/v1/storage/object/bucket_aadk4xgshnkbq/1880564815870035.mp4"};
 const $=id=>document.getElementById(id);
 const clamp=v=>Math.min(1,Math.max(0,v));
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let paused=reduced.matches, scrollFrame=0, labScene=null, materialScene=null;
 let materialActive=false, labActive=false, materialFailed=false;
 let labFocusIntent=false,labFocusTrigger=null,materialFocusTrigger=null;
 const mediaItems=[];
 const header=$('header'), menu=$('menuToggle'), navigation=$('navigation');
 const labStage=$('labStage'), materialStage=$('membraneMedia');
 const labFilm=$('labTourVideo');
 const tour={film:!!MEDIA.labTourVideo,visible:false,elapsed:0,last:0,index:-1,frame:0};
 const LAB_CHAPTER_SECONDS=6;
 const focusCopy={
  overview:['围绕研究，各有分工。','预乳液配制与乳液聚合组成乳液路线，另设树脂合成路线，三类工位各配置两釜。'],
  emulsion:['从配制，走向聚合。','预乳液配制与乳液聚合工位，为乳液材料研究提供实验基础。'],
  resin:['围绕目标，组织合成。','树脂合成工位与相应后处理，支持研究人员安排实验与样品准备。'],
  evaluation:['把样品，交回研究。','样品准备与检测工位，为材料观察和后续判断提供条件。']
 };
 const tourViews=Object.keys(focusCopy);
 const focusTabs=Array.from(document.querySelectorAll('[data-focus]'));
 let focusKey='overview',focusTimer=0;
 const mediaSuppressed=id=>(materialActive&&id==='membraneVideo')||(labActive&&id==='labTourVideo');
 document.body.classList.add('js-motion');
 requestAnimationFrame(()=>document.body.classList.add('is-ready'));

 function hasStartupBuffer(item){
  if(item.hasPlayed)return true;
  const video=item.video,duration=video.duration,time=video.currentTime;
  if(video.readyState<3||!Number.isFinite(duration)||duration<=0||!Number.isFinite(time))return false;
  const required=Math.min(4,Math.max(0,duration-time));
  if(required<=0)return false;
  const ranges=video.buffered;
  for(let i=0;i<ranges.length;i++){
   // Allow container timestamp rounding at the first/last decoded samples.
   if(ranges.start(i)<=time+.05&&ranges.end(i)>=time+required-.1)return true;
  }
  return false;
 }
 function playVideo(item,explicit=false){
  if(item.failed||item.playPending||!item.video.paused||(!explicit&&item.needsGesture)||!hasStartupBuffer(item))return;
  if(explicit)item.needsGesture=false;
  item.playPending=true;
  item.video.play().catch(error=>{
   if(error?.name==='AbortError')return;
   if(error?.name==='NotAllowedError')item.needsGesture=true;
  }).finally(()=>{item.playPending=false;});
 }
 function syncVideoPlayback(){
  const inactive=paused||document.hidden;
  // Warm the visible scenes and only one neighbouring scene. Far-off videos
  // keep their cached position without competing for full-file preloads.
  const next=inactive?null:mediaItems.filter(item=>item.near&&!item.visible&&!item.failed&&!mediaSuppressed(item.video.id)).sort((a,b)=>{
   const distance=item=>{const r=item.container.getBoundingClientRect();return Math.max(0,r.top-innerHeight,-r.bottom);};
   return distance(a)-distance(b);
  })[0];
  for(const item of mediaItems){
   const suppressed=mediaSuppressed(item.video.id);
   const warm=!inactive&&!suppressed&&(item.visible||item===next);
   const preload=warm?'auto':'metadata';
   if(item.video.preload!==preload)item.video.preload=preload;
   if(warm&&!item.loaded){item.loaded=true;item.video.src=item.source;item.video.load();}
   if(inactive||!item.visible||suppressed){
    if(!item.video.paused||item.playPending)item.video.pause();
   }else if(item.ready)playVideo(item);
  }
 }
 function syncMotion(){
  const inactive=paused||document.hidden;
  document.documentElement.classList.toggle('motion-off',paused);
  document.body.classList.toggle('motion-off',paused);
  labScene?.setInteractive?.(labActive);
  materialScene?.setInteractive?.(materialActive);
  labScene?.setPaused(document.hidden||(!labActive&&(paused||tour.film)));
  materialScene?.setPaused(document.hidden||!materialActive);
  syncVideoPlayback();
  if(inactive)labStage.classList.remove('tour-moving');
  requestScroll();
 }
 function retryBlockedMedia(){
  if(paused||document.hidden)return;
  for(const item of mediaItems)if(item.visible&&item.ready&&item.needsGesture&&!mediaSuppressed(item.video.id))playVideo(item,true);
 }
 document.addEventListener('pointerdown',retryBlockedMedia,{passive:true});
 document.addEventListener('keydown',retryBlockedMedia);
 reduced.addEventListener('change',()=>{paused=reduced.matches;syncMotion();});
 document.addEventListener('visibilitychange',syncMotion);

 function closeMenu(){navigation.classList.remove('open');menu.setAttribute('aria-expanded','false');menu.firstChild.textContent='菜单';menu.lastElementChild.textContent='＋';}
 menu.addEventListener('click',()=>{const opened=navigation.classList.toggle('open');menu.setAttribute('aria-expanded',String(opened));menu.firstChild.textContent=opened?'关闭':'菜单';menu.lastElementChild.textContent=opened?'−':'＋';});
 navigation.querySelectorAll('a').forEach(a=>a.addEventListener('click',closeMenu));
 document.addEventListener('click',e=>{if(!header.contains(e.target))closeMenu();});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&navigation.classList.contains('open')){closeMenu();menu.focus();}});

 const revealObserver=new IntersectionObserver(entries=>{
  for(const entry of entries)if(entry.isIntersecting){entry.target.classList.add('is-revealed');revealObserver.unobserve(entry.target);}
 },{threshold:.12,rootMargin:'0px 0px -3% 0px'});
 document.querySelectorAll('.reveal,.reveal-media,.data-section').forEach(el=>revealObserver.observe(el));

 function attachVideo(id,containerId,key){
  const source=MEDIA[key];if(!source)return;
  const video=$(id),container=$(containerId);
  video.loop=true;video.muted=true;video.defaultMuted=true;video.playsInline=true;
  const item={video,container,source,visible:false,near:false,ready:false,loaded:false,hasPlayed:false,playPending:false,needsGesture:false,failed:false};mediaItems.push(item);
  // A canplay event can mean only a few future frames. On the first play,
  // keep the poster until four contiguous seconds (or the whole short clip)
  // are buffered. Normal resume and native looping do not repeat this gate.
  const checkBuffer=()=>{
   item.ready=hasStartupBuffer(item);
   if(item.ready&&!paused&&item.visible&&!document.hidden&&!mediaSuppressed(id))playVideo(item);
  };
  for(const event of ['loadedmetadata','durationchange','loadeddata','progress','canplay','canplaythrough','seeked'])video.addEventListener(event,checkBuffer);
  video.addEventListener('playing',()=>{item.hasPlayed=true;item.ready=true;container.classList.add('video-ready');item.needsGesture=false;});
  video.addEventListener('error',()=>{item.ready=false;item.failed=true;container.classList.remove('video-ready');syncVideoPlayback();});
  const preloadObserver=new IntersectionObserver(entries=>{
   item.near=entries[0].isIntersecting;
   syncVideoPlayback();
  },{rootMargin:'600px 0px',threshold:0});
  preloadObserver.observe(container);
  const observer=new IntersectionObserver(entries=>{
   const entry=entries[0];
   // Hysteresis prevents a small scroll near the start threshold from
   // repeatedly interrupting the decoder. Fully off-screen scenes stop.
   item.visible=entry.isIntersecting&&entry.intersectionRatio>=(item.visible ? .08 : .25);
   syncVideoPlayback();
  },{threshold:[0,.08,.25]});
  observer.observe(container);
 }
 attachVideo('heroVideo','heroMedia','heroVideo');
 attachVideo('resinVideo','resinMedia','resinVideo');
 attachVideo('membraneVideo','membraneMedia','membraneVideo');
 attachVideo('contactVideo','contactMedia','contactVideo');
 attachVideo('coatingVideo','coatingMedia','coatingVideo');
 attachVideo('laminationVideo','laminationMedia','laminationVideo');
 attachVideo('labTourVideo','labStage','labTourVideo');
 attachVideo('onsiteVideo','onsiteMedia','onsiteVideo');
 attachVideo('onsiteTourVideo','onsiteTourMedia','onsiteTourVideo');

 $('labAnnotation').setAttribute('role','tabpanel');
 $('labAnnotation').setAttribute('aria-labelledby','focus-overview');
 function selectFocus(key,fromModel=false,fromTour=false){
  if(!focusCopy[key])return;
  focusKey=key;
  labStage.dataset.view=key;
  if(!fromTour)activateLab();
  focusTabs.forEach(tab=>{const active=tab.dataset.focus===key;tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;});
  $('labAnnotation').setAttribute('aria-labelledby','focus-'+key);
  $('labAnnotation').setAttribute('aria-live',fromTour?'off':'polite');
  if(!fromModel&&!(fromTour&&tour.film))labScene?.setFocus(key);
  clearTimeout(focusTimer);$('labAnnotation').classList.add('changing');
  const apply=()=>{const copy=focusCopy[key];$('labFocusTitle').textContent=copy[0];$('labFocusText').textContent=copy[1];$('labAnnotation').classList.remove('changing');};
  if(paused)apply();else focusTimer=setTimeout(apply,140);
 }
 focusTabs.forEach((tab,index)=>{
  tab.addEventListener('click',()=>selectFocus(tab.dataset.focus));
  tab.addEventListener('keydown',e=>{
   let i=index;
   if(e.key==='ArrowRight')i=(index+1)%focusTabs.length;else if(e.key==='ArrowLeft')i=(index+focusTabs.length-1)%focusTabs.length;
   else if(e.key==='Home')i=0;else if(e.key==='End')i=focusTabs.length-1;else return;
   e.preventDefault();focusTabs[i].focus({preventScroll:true});selectFocus(focusTabs[i].dataset.focus);
  });
 });
 function initializeLab(){
  if(labScene)return;
  try{
   labScene=window.createLabScene({canvas:$('labCanvas'),interactive:labActive,onReady:info=>{
    const ready=info.renderer==='three';
    labStage.classList.toggle('scene-ready',ready);labStage.dataset.renderer=ready?'three':'poster';
    $('labCanvas').setAttribute('aria-hidden',String(!ready||!labActive));
    $('labPoster').setAttribute('aria-hidden',String(ready&&labActive));
    if(ready&&labActive){labStage.classList.remove('film-mode');if(labFocusIntent&&!info.restored&&document.activeElement===labFocusTrigger)$('labCanvas').focus({preventScroll:true});labFocusIntent=false;}
    if(!ready&&labActive&&tour.film){labActive=false;labStage.classList.remove('is-interactive');labStage.classList.add('film-mode');syncMotion();}
   },onSelect:selection=>selectFocus(selection.focus,true)});
   labScene.setFocus(focusKey);labScene.setInteractive?.(labActive);labScene.setPaused(document.hidden||(!labActive&&(paused||tour.film)));
  }catch(error){labStage.dataset.renderer='poster';labActive=false;labStage.classList.remove('is-interactive');syncMotion();}
 }
 function activateLab(focusCanvas=false){
  if(labActive){if(focusCanvas&&labStage.classList.contains('scene-ready'))$('labCanvas').focus({preventScroll:true});return;}
  labFocusIntent=focusCanvas;labFocusTrigger=document.activeElement;
  labActive=true;labFilm.pause();tour.last=0;
  if(tour.frame)cancelAnimationFrame(tour.frame);tour.frame=0;
  labStage.classList.add('is-interactive');labStage.classList.remove('tour-moving');
  labStage.setAttribute('aria-label','实验室三维空间，拖动旋转、滚轮缩放');
  initializeLab();
  labScene?.setFocus(focusKey);
  if(labStage.classList.contains('scene-ready')){labStage.classList.remove('film-mode');$('labCanvas').setAttribute('aria-hidden','false');if(focusCanvas)$('labCanvas').focus({preventScroll:true});labFocusIntent=false;}
  syncMotion();
 }
 labStage.addEventListener('click',event=>{
  if(event.target.closest('button,a')||event.target.closest('.lab-overlay,.lab-annotation'))return;
  activateLab(true);
 });
 labStage.addEventListener('keydown',event=>{if(event.target===labStage&&(event.key==='Enter'||event.key===' ')){event.preventDefault();activateLab(true);}});
 labFilm.addEventListener('error',()=>{tour.film=false;labStage.classList.remove('film-mode');if(tour.visible)initializeLab();});
 function advanceLabTour(time){
  tour.frame=0;if(labActive||!tour.visible||paused||document.hidden){tour.last=0;return;}
  if(!paused&&!document.hidden){
   if(tour.film){
    const t=labFilm.currentTime;
    const index=Math.min(3,Math.floor(t/LAB_CHAPTER_SECONDS));
    focusTabs.forEach((tab,i)=>tab.style.setProperty('--chapter-progress',String(clamp((t-i*LAB_CHAPTER_SECONDS)/LAB_CHAPTER_SECONDS))));
    labStage.classList.remove('tour-moving');
    if(index!==tour.index){tour.index=index;selectFocus(tourViews[index],false,true);}
   }else{
    if(tour.last)tour.elapsed=(tour.elapsed+time-tour.last)%(LAB_CHAPTER_SECONDS*4000);
    const index=Math.min(3,Math.floor(tour.elapsed/(LAB_CHAPTER_SECONDS*1000)));
    if(index!==tour.index){tour.index=index;selectFocus(tourViews[index],false,true);}
   }
   tour.last=time;
  }else tour.last=0;
  tour.frame=requestAnimationFrame(advanceLabTour);
 }
 if(tour.film)labStage.classList.add('film-mode');

 function activateMaterial(){
  if(materialActive){if(materialStage.classList.contains('scene-ready'))$('materialCanvas').focus({preventScroll:true});return;}
  if(materialFailed)return;
  materialFocusTrigger=document.activeElement;
  materialActive=true;materialStage.classList.add('is-interactive');$('materialJourney').classList.add('exploring');
  materialStage.setAttribute('aria-label','透明膜材三维视图，随鼠标移动转动、滚轮缩放');
  $('membraneVideo').pause();
  try{
   if(!materialScene)materialScene=window.createMaterialScene({canvas:$('materialCanvas'),studio:'dark',interactive:true,onReady:info=>{
    const ready=info.mode==='webgl';
    materialStage.classList.toggle('scene-ready',ready);$('materialJourney').dataset.renderer=ready?'three':'poster';
    $('materialCanvas').setAttribute('aria-hidden',String(!ready));$('materialPoster').setAttribute('aria-hidden',String(ready));
    if(ready){
     if(!info.restored&&document.activeElement===materialFocusTrigger)$('materialCanvas').focus({preventScroll:true});
    }else if(!info.reason?.includes('context')){
     materialFailed=true;materialActive=false;materialStage.classList.remove('is-interactive');$('materialJourney').classList.remove('exploring');syncMotion();
    }
   }});
   materialScene.setInteractive?.(true);materialScene.setProgress(0);materialScene.setPaused(document.hidden);
  }catch(error){materialFailed=true;materialActive=false;materialStage.classList.remove('is-interactive');$('materialJourney').classList.remove('exploring');}
  syncMotion();
 }
 materialStage.addEventListener('click',event=>{if(!event.target.closest('a,button'))activateMaterial();});
 materialStage.addEventListener('keydown',event=>{if(event.target===materialStage&&(event.key==='Enter'||event.key===' ')){event.preventDefault();activateMaterial();}});

 // Leaving a scene restores its automatic presentation for the next visit.
 // The page needs no separate return or replay controls.
 const sceneExitObserver=new IntersectionObserver(entries=>{
  let changed=false;
  for(const entry of entries){
   if(entry.isIntersecting&&entry.intersectionRatio>=.02)continue;
   if(entry.target===materialStage&&materialActive){
    materialActive=false;materialScene?.setInteractive?.(false);materialScene?.setPaused(true);
    materialStage.classList.remove('is-interactive');$('materialJourney').classList.remove('exploring');
    $('materialCanvas').setAttribute('aria-hidden','true');$('materialPoster').setAttribute('aria-hidden','false');
    materialStage.setAttribute('aria-label','透明膜材，点击画面进入三维，移动鼠标旋转、滚轮缩放');changed=true;
   }
   if(entry.target===labStage&&labActive&&tour.film){
    labActive=false;labScene?.setInteractive?.(false);labScene?.setPaused(true);
    labStage.classList.remove('is-interactive');labStage.classList.add('film-mode');
    $('labCanvas').setAttribute('aria-hidden','true');$('labPoster').setAttribute('aria-hidden','false');
    labStage.setAttribute('aria-label','实验室空间，点击影像进入三维观察');tour.index=-1;changed=true;
   }
  }
  if(changed)syncMotion();
 },{threshold:[0,.02]});
 sceneExitObserver.observe(materialStage);sceneExitObserver.observe(labStage);

 const sections=Array.from(document.querySelectorAll('main>[data-tone]'));
 function updateScroll(){
  scrollFrame=0;header.classList.toggle('scrolled',scrollY>35);
  const probe=header.getBoundingClientRect().height+16;
  const section=sections.find(s=>{const r=s.getBoundingClientRect();return r.top<=probe&&r.bottom>probe;});
  let active=section?.id;
  if(active==='fieldReservation'||active==='laboratory'||active==='labFilm'||active==='dataLoop')active='dataLoop';
  if(active==='materialJourney'||active==='applications')active='materials';
  if(active==='datacore'||active==='datacoreFilm')active='datacoreFilm';
  navigation.querySelectorAll('a').forEach(a=>{if(a.hash==='#'+active)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');});
  const heroRect=$('top').getBoundingClientRect();
  if(heroRect.bottom>0){const p=clamp(-heroRect.top/heroRect.height);$('heroMedia').style.transform=paused?'none':'translate3d(0,'+(p*42)+'px,0)';}
  const labRect=labStage.getBoundingClientRect();
  const labVisibleHeight=Math.max(0,Math.min(labRect.bottom,innerHeight)-Math.max(labRect.top,probe));
  tour.visible=labVisibleHeight>=Math.min(labRect.height,Math.max(1,innerHeight-probe))*.4;
  if(tour.visible&&!labActive&&!tour.frame&&!paused&&!document.hidden){if(!tour.film)initializeLab();tour.frame=requestAnimationFrame(advanceLabTour);}else if(!tour.visible)tour.last=0;
 }
 function requestScroll(){if(!scrollFrame)scrollFrame=requestAnimationFrame(updateScroll);}
 addEventListener('scroll',requestScroll,{passive:true});
 addEventListener('resize',()=>{if(innerWidth>760)closeMenu();requestScroll();},{passive:true});
 addEventListener('pagehide',()=>{labScene?.setPaused(true);materialScene?.setPaused(true);mediaItems.forEach(item=>item.video.pause());});
 addEventListener('pageshow',syncMotion);
 syncMotion();updateScroll();
})();
