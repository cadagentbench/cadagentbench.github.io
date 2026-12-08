/* Three.js and OrbitControls are lazy-loaded only when a 3D CAD file is opened,
   so the page, leaderboard, file tree, and animations initialize immediately even over slow links. */
let threeDepsPromise = null;
function loadThreeDeps() {
  if (!threeDepsPromise) {
    threeDepsPromise = Promise.all([
      import('../vendor/three.module.min.js'),
      import('../vendor/OrbitControls.js'),
    ]).then(([THREE, { OrbitControls }]) => ({ THREE, OrbitControls }));
  }
  return threeDepsPromise;
}

/* =========================================================================
   1. SCROLL REVEAL & NAV SCROLL-SPY DYNAMICS
   ========================================================================= */
function initDynamics() {
  const reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const vh = window.innerHeight || 900;
    const obs = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          e.target.classList.add('is-visible');
          obs.unobserve(e.target);
        }
      }
    }, { threshold: 0, rootMargin: '0px 0px 80px 0px' });
    reveals.forEach((el) => {
      const rect = el.getBoundingClientRect();
      // Only hide sections currently below the viewport; anything already in view stays immediately visible
      if (rect.top > vh * 0.95) {
        el.classList.add('will-reveal');
        obs.observe(el);
      }
    });
  }

  // Active nav link scroll-spy
  const navLinks = Array.from(document.querySelectorAll('.nav-links a[href^="#"]'));
  const sections = navLinks.map((a) => document.querySelector(a.getAttribute('href'))).filter(Boolean);
  if ('IntersectionObserver' in window && sections.length) {
    const spy = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          const id = '#' + e.target.id;
          navLinks.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === id));
        }
      }
    }, { rootMargin: '-25% 0px -65% 0px' });
    sections.forEach((s) => spy.observe(s));
  }
}

/* =========================================================================
   2. LEADERBOARD DATA (exact match to Paper Table 2)
   ========================================================================= */
const LEADERBOARD = [
  { model: 'Gemini 4 Argon',      logo: 'google',    harness: 'Antigravity', overall: 75.0, mass: 0.918, visual: 0.916, solved: 89.0, feasible: 61.0, reward: 1.082, time: 60.9 },
  { model: 'Gemini 3.8 Flash',    logo: 'google',    harness: 'Antigravity', overall: 51.0, mass: 0.759, visual: 0.755, solved: 47.0, feasible: 55.0, reward: 0.619, time: 53.3 },
  { model: 'GPT-6.1 Sol',         logo: 'openai',    harness: 'Codex',       overall: 73.0, mass: 0.995, visual: 0.961, solved: 76.0, feasible: 70.0, reward: 1.054, time: 26.4 },
  { model: 'GPT-6.1 Terra',       logo: 'openai',    harness: 'Codex',       overall: 62.0, mass: 0.930, visual: 0.886, solved: 62.0, feasible: 62.0, reward: 0.738, time: 21.6 },
  { model: 'Claude Opus 5.5',     logo: 'anthropic', harness: 'Claude Code', overall: 63.0, mass: 0.980, visual: 0.922, solved: 65.0, feasible: 61.0, reward: 0.994, time: 44.1 },
  { model: 'Claude Sonnet 5.5',   logo: 'anthropic', harness: 'Claude Code', overall: 26.5, mass: 0.673, visual: 0.689, solved: 30.0, feasible: 23.0, reward: 0.322, time: 38.1 },
  { model: 'Claude Haiku 4.5',    logo: 'anthropic', harness: 'Claude Code', overall: 0.5,  mass: 0.100, visual: 0.139, solved: 1.0,  feasible: 0.0,  reward: 0.000, time: 22.7 },
  { model: 'DeepSeek V4.1 Flash', logo: 'deepseek',  harness: 'Terminus-2',  overall: 34.0, mass: 0.211, visual: 0.210, solved: 20.0, feasible: 48.0, reward: 0.509, time: 67.8 },
  { model: 'Qwen3.8-27B',         logo: 'qwen',      harness: 'Terminus-2',  overall: 13.5, mass: 0.181, visual: 0.220, solved: 6.0,  feasible: 21.0, reward: 0.247, time: 84.1 },
  { model: 'GLM-5.3-Flash',       logo: 'zai',       harness: 'Terminus-2',  overall: 11.0, mass: 0.208, visual: 0.263, solved: 11.0, feasible: 11.0, reward: 0.124, time: 81.5 },
  { model: 'DeepSeek V4-Pro',     logo: 'deepseek',  harness: 'Terminus-2',  overall: null, mass: null,  visual: null,  solved: null, feasible: 21.0, reward: 0.225, time: 90.8, textOnly: true },
];

const HARNESS_ORDER = ['Antigravity', 'Codex', 'Claude Code', 'Terminus-2'];

const BEST_VALS = {
  overall: [75.0, 73.0],
  mass: [0.995, 0.980],
  visual: [0.961, 0.922],
  solved: [89.0, 76.0],
  feasible: [70.0, 62.0],
  reward: [1.082, 1.054],
};

const DESIGN_KEYS = new Set(['feasible', 'reward']);

function fmtCell(key, val, digits = 1) {
  if (val === null || val === undefined) return '<span class="mark-no">&ndash;</span>';
  const s = val.toFixed(digits);
  const b = BEST_VALS[key];
  const amberCls = DESIGN_KEYS.has(key) ? ' is-amber' : '';
  if (b && Math.abs(val - b[0]) < 1e-6) return `<span class="best${amberCls}">${s}</span>`;
  if (b && Math.abs(val - b[1]) < 1e-6) return `<span class="second">${s}</span>`;
  return s;
}

function initLeaderboard() {
  const thead = document.getElementById('lb-head');
  const tbody = document.getElementById('lb-body');
  const filterBtns = document.querySelectorAll('.filter-btn');
  if (!thead || !tbody) return;

  let mode = 'all';
  let sortKey = null;
  let sortAsc = false;

  const COLUMNS = {
    all: [
      { key: 'model',    label: 'Model',        sortable: false },
      { key: 'overall',  label: 'Success (%)',  sortable: true, digits: 1, bar: true },
      { key: 'mass',     label: 'Mass',         sortable: true, digits: 3 },
      { key: 'visual',   label: 'Visual',       sortable: true, digits: 3 },
      { key: 'solved',   label: 'Solved (%)',   sortable: true, digits: 1 },
      { key: 'feasible', label: 'Feasible (%)', sortable: true, digits: 1 },
      { key: 'reward',   label: 'Reward',       sortable: true, digits: 3 },
      { key: 'time',     label: 'Time (m)',     sortable: true, digits: 1, lowerBetter: true },
    ],
    recon: [
      { key: 'model',  label: 'Model',        sortable: false },
      { key: 'mass',   label: 'Mass Score',   sortable: true, digits: 3 },
      { key: 'visual', label: 'Visual Score', sortable: true, digits: 3 },
      { key: 'solved', label: 'Solved (%)',   sortable: true, digits: 1, bar: true },
      { key: 'time',   label: 'Time (m)',     sortable: true, digits: 1, lowerBetter: true },
    ],
    design: [
      { key: 'model',    label: 'Model',        sortable: false },
      { key: 'feasible', label: 'Feasible (%)', sortable: true, digits: 1, bar: true },
      { key: 'reward',   label: 'Reward',       sortable: true, digits: 3 },
      { key: 'time',     label: 'Time (m)',     sortable: true, digits: 1, lowerBetter: true },
    ],
  };

  function rowHtml(r, cols) {
    const sup = r.textOnly ? '<sup>&dagger;</sup>' : '';
    const cells = cols.map((c) => {
      if (c.key === 'model') {
        return `<td><span class="model-cell"><img class="model-logo" src="static/img/logos/${r.logo}.png" alt="">${r.model}${sup}</span></td>`;
      }
      if (c.bar && r[c.key] !== null && r[c.key] !== undefined) {
        const pct = Math.max(0, Math.min(100, r[c.key])) * 0.85;
        const barCls = DESIGN_KEYS.has(c.key) ? ' is-amber' : '';
        return `<td class="bar-cell"><span class="bar-fill${barCls}" style="width:${pct.toFixed(1)}%"></span>${fmtCell(c.key, r[c.key], c.digits)}</td>`;
      }
      return `<td>${fmtCell(c.key, r[c.key], c.digits)}</td>`;
    });
    return `<tr>${cells.join('')}</tr>`;
  }

  function render() {
    const cols = COLUMNS[mode];
    const superHead = mode === 'all'
      ? `<tr class="super-head"><th></th><th class="center">Overall</th><th colspan="3" class="center sh-recon">Reconstruction</th><th colspan="2" class="center sh-design">Design</th><th class="center">Efficiency</th></tr>`
      : '';
    thead.innerHTML = superHead + '<tr>' + cols.map((c) => {
      if (!c.sortable) return `<th>${c.label}</th>`;
      const active = sortKey === c.key;
      const arrow = active ? (sortAsc ? '&#9650;' : '&#9660;') : (c.lowerBetter ? '&darr;' : '&uarr;');
      return `<th class="sortable${active ? ' sort-active' : ''}" data-key="${c.key}">${c.label}<span class="sort-ind">${arrow}</span></th>`;
    }).join('') + '</tr>';

    thead.querySelectorAll('th.sortable').forEach((th) => {
      th.addEventListener('click', () => {
        const key = th.dataset.key;
        const col = cols.find((x) => x.key === key);
        if (sortKey === key) {
          sortAsc = !sortAsc;
        } else {
          sortKey = key;
          sortAsc = Boolean(col && col.lowerBetter);
        }
        render();
      });
    });

    let rows = LEADERBOARD.filter((r) => !(mode === 'recon' && r.textOnly));
    if (!sortKey) {
      let html = '';
      for (const h of HARNESS_ORDER) {
        const sub = rows.filter((r) => r.harness === h);
        if (!sub.length) continue;
        html += `<tr class="group-row"><td colspan="${cols.length}">Harness: ${h}</td></tr>`;
        html += sub.map((r) => rowHtml(r, cols)).join('');
      }
      tbody.innerHTML = html;
    } else {
      rows = [...rows].sort((a, b) => {
        const va = a[sortKey];
        const vb = b[sortKey];
        if (va === null && vb === null) return 0;
        if (va === null) return 1;
        if (vb === null) return -1;
        return sortAsc ? va - vb : vb - va;
      });
      tbody.innerHTML = rows.map((r) => rowHtml(r, cols)).join('');
    }
  }

  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      filterBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      mode = btn.dataset.mode;
      sortKey = null;
      render();
    });
  });

  render();
}

/* =========================================================================
   3. THREE.JS LIGHT STUDIO 3D CAD VIEWER (with gentle auto-orbit + camera glide)
   ========================================================================= */
const meshCache = new Map();

async function fetchMesh(url) {
  if (meshCache.has(url)) return meshCache.get(url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch mesh ${url}`);
  const data = await res.json();
  meshCache.set(url, data);
  return data;
}

const ROLE_STYLES = {
  part: {
    focused: { color: 0x8f9dad, opacity: 1.0,  edge: 0x1c232e, edgeOp: 0.85 },
    context: { color: 0x9aa6b5, opacity: 0.30, edge: 0x4b5563, edgeOp: 0.45 },
  },
  envelope: {
    focused: { color: 0x1f5694, opacity: 0.16, edge: 0x1f5694, edgeOp: 0.90 },
    context: { color: 0x1f5694, opacity: 0.08, edge: 0x4b79ab, edgeOp: 0.50 },
  },
  keepout: {
    focused: { color: 0xc5221f, opacity: 0.72, edge: 0x7a1715, edgeOp: 0.85 },
    context: { color: 0xc5221f, opacity: 0.22, edge: 0xb03a37, edgeOp: 0.50 },
  },
  interface: {
    focused: { color: 0x188038, opacity: 0.86, edge: 0x0e4d21, edgeOp: 0.90 },
    context: { color: 0x188038, opacity: 0.48, edge: 0x186931, edgeOp: 0.65 },
  },
};

class CADViewport {
  constructor(THREE, OrbitControls, container, onUserInteract) {
    this.THREE = THREE;
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf4f6f9);

    const w = container.clientWidth || 640;
    const h = container.clientHeight || 460;
    this.camera = new THREE.PerspectiveCamera(36, w / h, 0.5, 10000);
    this.camera.up.set(0, 0, 1);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.screenSpacePanning = true;
    this.controls.autoRotate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.controls.autoRotateSpeed = 0.85;

    this.controls.addEventListener('start', () => {
      if (this.controls.autoRotate) {
        this.controls.autoRotate = false;
        if (onUserInteract) onUserInteract();
      }
      this.glideTarget = null;
    });

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.86));
    const key = new THREE.DirectionalLight(0xffffff, 1.05);
    key.position.set(220, -260, 320);
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0xdce6f2, 0.65);
    fill.position.set(-240, 200, 140);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xffffff, 0.40);
    rim.position.set(0, 260, -180);
    this.scene.add(rim);

    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.grid = null;
    this.wireframe = false;
    this.defaultCam = { pos: new THREE.Vector3(200, -200, 160), target: new THREE.Vector3() };
    this.glideTarget = null;

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);

    this._raf = null;
    this._alive = true;
    this._animate();
  }

  resize() {
    if (!this._alive || !this.container) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w > 0 && h > 0) {
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    }
  }

  _animate() {
    if (!this._alive) return;
    this._raf = requestAnimationFrame(() => this._animate());
    if (this.glideTarget) {
      this.camera.position.lerp(this.glideTarget.pos, 0.14);
      this.controls.target.lerp(this.glideTarget.target, 0.14);
      if (this.camera.position.distanceTo(this.glideTarget.pos) < 0.35) {
        this.camera.position.copy(this.glideTarget.pos);
        this.controls.target.copy(this.glideTarget.target);
        this.glideTarget = null;
      }
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  clear() {
    while (this.root.children.length > 0) {
      const ch = this.root.children[0];
      this.root.remove(ch);
      ch.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      });
    }
    if (this.grid) {
      this.scene.remove(this.grid);
      this.grid.geometry.dispose();
      this.grid.material.dispose();
      this.grid = null;
    }
  }

  addPart(meshData, role, isFocused) {
    const THREE = this.THREE;
    const group = new THREE.Group();
    const st = (ROLE_STYLES[role] || ROLE_STYLES.part)[isFocused ? 'focused' : 'context'];

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(meshData.v, 3));
    geo.setIndex(meshData.f);
    geo.computeVertexNormals();

    const transparent = st.opacity < 0.99;
    const polyOff = role === 'interface' ? -2 : 1;
    const mat = new THREE.MeshStandardMaterial({
      color: st.color,
      roughness: role === 'part' ? 0.42 : 0.58,
      metalness: role === 'part' ? 0.22 : 0.04,
      transparent,
      opacity: st.opacity,
      depthWrite: !transparent,
      side: THREE.DoubleSide,
      wireframe: this.wireframe,
      polygonOffset: true,
      polygonOffsetFactor: polyOff,
      polygonOffsetUnits: polyOff,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = role === 'envelope' ? 2 : (isFocused ? 3 : 1);
    group.add(mesh);

    if (meshData.e && meshData.e.length >= 6) {
      const eGeo = new THREE.BufferGeometry();
      eGeo.setAttribute('position', new THREE.Float32BufferAttribute(meshData.e, 3));
      const eMat = new THREE.LineBasicMaterial({
        color: st.edge,
        transparent: st.edgeOp < 0.99,
        opacity: st.edgeOp,
      });
      const lines = new THREE.LineSegments(eGeo, eMat);
      lines.renderOrder = mesh.renderOrder + 1;
      group.add(lines);
    }

    this.root.add(group);
  }

  fitCamera(box) {
    const THREE = this.THREE;
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z, 10);

    const gridSize = Math.ceil(maxDim * 2.2 / 20) * 20;
    const grid = new THREE.GridHelper(gridSize, 16, 0xd4dae2, 0xe6eaf0);
    grid.rotation.x = Math.PI / 2;
    grid.position.set(center.x, center.y, box.min.z - 0.5);
    this.grid = grid;
    this.scene.add(grid);

    const dist = maxDim * 1.92;
    this.defaultCam.target.copy(center);
    this.defaultCam.pos.set(
      center.x + dist * 0.72,
      center.y - dist * 0.78,
      center.z + dist * 0.52,
    );
    this.camera.position.copy(this.defaultCam.pos);
    this.controls.target.copy(this.defaultCam.target);
    this.camera.near = Math.max(0.2, dist / 500);
    this.camera.far = Math.max(5000, dist * 20);
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }

  resetCameraSmooth() {
    this.glideTarget = {
      pos: this.defaultCam.pos.clone(),
      target: this.defaultCam.target.clone(),
    };
  }

  setAutoRotate(flag) {
    this.controls.autoRotate = flag;
  }

  setWireframe(flag) {
    this.wireframe = flag;
    this.root.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        obj.material.wireframe = flag;
      }
    });
  }

  dispose() {
    this._alive = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    window.removeEventListener('resize', this._onResize);
    this.clear();
    this.controls.dispose();
    this.renderer.dispose();
  }
}

/* =========================================================================
   4. FILE ICONS & PARSERS
   ========================================================================= */
function escapeHtml(s) {
  return s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
}

function fileIconSvg(kind) {
  if (kind === 'step') {
    return '<svg class="tree-icon is-3d" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M8 1.8 13.8 5v6L8 14.2 2.2 11V5z"/><path d="M8 8 13.8 5M8 8 2.2 5M8 8v6.2"/></svg>';
  }
  if (kind === 'drawing') {
    return '<svg class="tree-icon is-3d" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="2" y="2.5" width="12" height="11" rx="1.5"/><circle cx="6.2" cy="7.2" r="2"/><path d="M10.5 6v4M9 8h3"/></svg>';
  }
  if (kind === 'csv') {
    return '<svg class="tree-icon" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M2 6h12M6.5 6v7.5"/></svg>';
  }
  if (kind === 'log') {
    return '<svg class="tree-icon" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M3 5l3 3-3 3M8 11h5"/></svg>';
  }
  if (kind === 'python' || kind === 'json') {
    return '<svg class="tree-icon" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M5.5 4.5 2.5 8l3 3.5M10.5 4.5l3 3.5-3 3.5"/></svg>';
  }
  return '<svg class="tree-icon" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M3.5 2h6.5L13 5v9H3.5z"/><path d="M5.5 7.5h5M5.5 10.5h3.5"/></svg>';
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') {
        inQuotes = false;
      } else {
        cell += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (c !== '\r') {
      cell += c;
    }
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

function renderCsvInfo(text) {
  const rows = parseCsv(text);
  if (!rows.length) return { html: '<pre class="term-pre"></pre>', rows: 0, cols: 0 };
  const header = rows[0];
  const body = rows.slice(1);
  const keepIdx = header.map((_, i) => i).filter((i) => body.some((r) => (r[i] || '').trim() !== ''));
  const ths = keepIdx.map((i) => `<th>${escapeHtml(header[i])}</th>`).join('');
  const trs = body.map((r) => {
    const tds = keepIdx.map((i) => {
      const v = r[i] || '';
      const cls = v.length > 42 ? ' class="wrap-cell"' : '';
      return `<td${cls}>${escapeHtml(v)}</td>`;
    }).join('');
    return `<tr>${tds}</tr>`;
  }).join('');
  return {
    html: `<div class="term-table-wrap stage-enter"><table class="term-csv"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></div>`,
    rows: body.length,
    cols: keepIdx.length,
  };
}

function renderMarkdownHtml(text) {
  const lines = text.split('\n');
  let html = '';
  let inUl = false;
  let inOl = false;
  let inTable = false;
  let tableRows = [];

  const flushLists = () => {
    if (inUl) { html += '</ul>'; inUl = false; }
    if (inOl) { html += '</ol>'; inOl = false; }
  };
  const flushTable = () => {
    if (!inTable) return;
    const clean = tableRows.filter((r) => !/^\|[\s:|-]+\|$/.test(r.trim()));
    if (clean.length) {
      const cells = (r) => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((x) => escapeHtml(x.trim()));
      const h = cells(clean[0]);
      const b = clean.slice(1).map(cells);
      html += `<table class="term-csv" style="margin:10px 0 14px"><thead><tr>${h.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${b.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    }
    tableRows = [];
    inTable = false;
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
      flushLists();
      inTable = true;
      tableRows.push(line);
      continue;
    }
    flushTable();
    if (!line.trim()) {
      flushLists();
      continue;
    }
    if (line.startsWith('### ')) { flushLists(); html += `<h3>${escapeHtml(line.slice(4))}</h3>`; continue; }
    if (line.startsWith('## '))  { flushLists(); html += `<h2>${escapeHtml(line.slice(3))}</h2>`; continue; }
    if (line.startsWith('# '))   { flushLists(); html += `<h1>${escapeHtml(line.slice(2))}</h1>`; continue; }
    if (/^[-*]\s+/.test(line)) {
      if (inOl) { html += '</ol>'; inOl = false; }
      if (!inUl) { html += '<ul>'; inUl = true; }
      html += `<li>${escapeHtml(line.replace(/^[-*]\s+/, ''))}</li>`;
      continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      if (inUl) { html += '</ul>'; inUl = false; }
      if (!inOl) { html += '<ol>'; inOl = true; }
      html += `<li>${escapeHtml(line.replace(/^\d+\.\s+/, ''))}</li>`;
      continue;
    }
    flushLists();
    html += `<p>${escapeHtml(line)}</p>`;
  }
  flushLists();
  flushTable();
  return `<div class="term-doc stage-enter">${html}</div>`;
}

function renderLogHtml(text) {
  const colored = text.split('\n').map((line) => {
    let e = escapeHtml(line);
    if (line.startsWith('$ ')) return `<span class="log-head">${e}</span>`;
    if (line.startsWith('Geometric') || line.startsWith('Visible load') || line.startsWith('Bolted joint')) {
      return `<span class="log-dim">${e}</span>`;
    }
    e = e.replace(/\bPASS\b/g, '<span class="log-pass">PASS</span>');
    e = e.replace(/\bFAIL\b/g, '<span class="log-fail">FAIL</span>');
    return e;
  }).join('\n');
  return `<pre class="term-pre term-log stage-enter">${colored}</pre>`;
}

/* =========================================================================
   5. INTERACTIVE MACOS SANDBOX EXPLORER
   ========================================================================= */
async function initSandboxExplorer() {
  const tabsEl = document.getElementById('task-tabs');
  const shellEl = document.getElementById('sandbox-shell');
  const summaryEl = document.getElementById('task-summary');
  const macTitleEl = document.getElementById('mac-title');
  const promptEl = document.getElementById('sandbox-prompt');
  const cmdBadgeEl = document.getElementById('cmd-badge');
  const barActionsEl = document.getElementById('sandbox-bar-actions');
  const treeEl = document.getElementById('file-tree');
  const subInfoEl = document.getElementById('viewer-subbar-info');
  const controlsEl = document.getElementById('viewer-controls');
  const stageEl = document.getElementById('viewer-stage');

  if (!tabsEl || !stageEl) return;

  let tasks = [];
  try {
    const res = await fetch('static/data/tasks.json');
    const data = await res.json();
    tasks = data.tasks || [];
  } catch (err) {
    stageEl.innerHTML = `<div class="term-doc"><p>Could not load task dataset (${escapeHtml(String(err))}).</p></div>`;
    return;
  }

  let currentTask = tasks[0];
  let currentFile = null;
  let assemblyMode = true;
  let wireframeMode = false;
  let showingRef3D = false;
  let activeViewport = null;

  function teardownStage(isCanvas = false) {
    stageEl._renderToken = null;
    if (activeViewport) {
      activeViewport.dispose();
      activeViewport = null;
    }
    stageEl.classList.toggle('is-canvas', isCanvas);
    stageEl.scrollTop = 0;
    stageEl.scrollLeft = 0;
    stageEl.innerHTML = '';
    controlsEl.innerHTML = '';
  }

  function extTag(file) {
    if (file.kind === 'step') return '<span class="tree-ext is-3d">3D</span>';
    if (file.kind === 'drawing') return '<span class="tree-ext is-img">2D</span>';
    if (file.kind === 'csv') return '<span class="tree-ext">CSV</span>';
    if (file.kind === 'json') return '<span class="tree-ext">JSON</span>';
    if (file.kind === 'python') return '<span class="tree-ext">PY</span>';
    if (file.kind === 'log') return '<span class="tree-ext">LOG</span>';
    return '<span class="tree-ext">MD</span>';
  }

  function renderTabs() {
    tabsEl.innerHTML = tasks.map((t) => {
      const trackCls = t.track === 'Design' ? 'is-design' : 'is-recon';
      const activeCls = t.id === currentTask.id ? ' active' : '';
      return `
      <button type="button" class="task-tab ${trackCls}${activeCls}" data-id="${t.id}">
        <span class="task-tab-title">${escapeHtml(t.title)}</span>
        <span class="task-tab-meta"><i class="tab-dot" aria-hidden="true"></i>${escapeHtml(t.track)} &middot; ${escapeHtml(t.subset)}</span>
      </button>
    `;
    }).join('');
    tabsEl.querySelectorAll('.task-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = tasks.find((x) => x.id === btn.dataset.id);
        if (next && next.id !== currentTask.id) {
          selectTask(next);
        }
      });
    });
  }

  function renderTree() {
    const rootFiles = [];
    const dirs = new Map();
    for (const f of currentTask.files) {
      const idx = f.path.indexOf('/');
      if (idx === -1) {
        rootFiles.push(f);
      } else {
        const dir = f.path.slice(0, idx);
        if (!dirs.has(dir)) dirs.set(dir, []);
        dirs.get(dir).push(f);
      }
    }

    let html = `<div class="tree-dir">./</div>`;
    for (const f of rootFiles) {
      const active = !showingRef3D && currentFile && currentFile.path === f.path;
      html += `<button type="button" class="tree-item${active ? ' active' : ''}" data-path="${escapeHtml(f.path)}">
        <span class="tree-left">${fileIconSvg(f.kind)}<span class="tree-name">${escapeHtml(f.path)}</span></span>${extTag(f)}
      </button>`;
    }
    for (const [dir, list] of dirs.entries()) {
      html += `<div class="tree-dir">${escapeHtml(dir)}/</div>`;
      for (const f of list) {
        const active = !showingRef3D && currentFile && currentFile.path === f.path;
        const base = f.path.slice(dir.length + 1);
        html += `<button type="button" class="tree-item nested${active ? ' active' : ''}" data-path="${escapeHtml(f.path)}">
          <span class="tree-left">${fileIconSvg(f.kind)}<span class="tree-name">${escapeHtml(base)}</span></span>${extTag(f)}
        </button>`;
      }
    }
    treeEl.innerHTML = html;
    treeEl.querySelectorAll('.tree-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const f = currentTask.files.find((x) => x.path === btn.dataset.path);
        if (f) {
          showingRef3D = false;
          selectFile(f);
        }
      });
    });
  }

  function updatePrompt(cmd) {
    if (macTitleEl) {
      macTitleEl.textContent = `${currentTask.promptDir} (${currentTask.track})`;
    }
    if (cmdBadgeEl) {
      cmdBadgeEl.textContent = currentTask.track === 'Design' ? 'CAD + FEM sandbox' : 'CAD sandbox';
    }
    promptEl.innerHTML = `<span class="prompt-prefix">agent@sandbox:${escapeHtml(currentTask.promptDir)}$</span> <span class="prompt-cmd">${escapeHtml(cmd)}</span><span class="cursor-blink" aria-hidden="true"></span>`;
    barActionsEl.innerHTML = '';
    if (currentTask.referenceMesh) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `term-btn${showingRef3D ? ' active' : ''}`;
      b.textContent = showingRef3D ? 'Back to Drawings' : 'Preview Target 3D';
      b.addEventListener('click', () => {
        if (showingRef3D) {
          showingRef3D = false;
          selectFile(currentFile || currentTask.files[0]);
        } else {
          showingRef3D = true;
          renderTree();
          showReference3D();
        }
      });
      barActionsEl.appendChild(b);
    }
  }

  async function render3DView(targetFile, isWithheldRef = false) {
    teardownStage(true);
    const wrap = document.createElement('div');
    wrap.className = 'canvas-3d-wrap stage-enter';
    stageEl.appendChild(wrap);

    const hasAssembly = !isWithheldRef && currentTask.assemblyFiles && currentTask.assemblyFiles.length > 1;
    const targetMeta = isWithheldRef ? currentTask.referenceMesh : targetFile.mesh;
    const dims = targetMeta.dims;
    subInfoEl.textContent = `${targetMeta.label} (${dims[0]} x ${dims[1]} x ${dims[2]} mm)`;

    if (hasAssembly) {
      const btnAsm = document.createElement('button');
      btnAsm.type = 'button';
      btnAsm.className = `term-btn${assemblyMode ? ' active' : ''}`;
      btnAsm.textContent = 'Assembly';
      btnAsm.addEventListener('click', () => {
        assemblyMode = !assemblyMode;
        render3DView(targetFile, false);
      });
      controlsEl.appendChild(btnAsm);
    }

    const btnSpin = document.createElement('button');
    btnSpin.type = 'button';
    btnSpin.className = 'term-btn active';
    btnSpin.textContent = 'Turntable';
    controlsEl.appendChild(btnSpin);

    const btnWire = document.createElement('button');
    btnWire.type = 'button';
    btnWire.className = `term-btn${wireframeMode ? ' active' : ''}`;
    btnWire.textContent = 'Wireframe';
    btnWire.addEventListener('click', () => {
      wireframeMode = !wireframeMode;
      btnWire.classList.toggle('active', wireframeMode);
      if (activeViewport) activeViewport.setWireframe(wireframeMode);
    });
    controlsEl.appendChild(btnWire);

    const btnReset = document.createElement('button');
    btnReset.type = 'button';
    btnReset.className = 'term-btn';
    btnReset.textContent = 'Reset View';
    btnReset.addEventListener('click', () => {
      if (activeViewport) activeViewport.resetCameraSmooth();
    });
    controlsEl.appendChild(btnReset);

    const loadingNote = document.createElement('div');
    loadingNote.className = 'viewer-hud';
    loadingNote.textContent = 'Loading 3D CAD viewer...';
    wrap.appendChild(loadingNote);

    const filesToLoad = (hasAssembly && assemblyMode)
      ? currentTask.assemblyFiles.map((p) => currentTask.files.find((x) => x.path === p)).filter(Boolean)
      : [isWithheldRef ? { path: 'reference_target', role: 'part', mesh: currentTask.referenceMesh } : targetFile];

    const renderToken = Symbol('render3d');
    stageEl._renderToken = renderToken;

    try {
      const [{ THREE, OrbitControls }, loaded] = await Promise.all([
        loadThreeDeps(),
        Promise.all(filesToLoad.map(async (f) => ({
          file: f,
          data: await fetchMesh(f.mesh.url),
        }))),
      ]);
      if (stageEl._renderToken !== renderToken) return;
      loadingNote.remove();

      const vp = new CADViewport(THREE, OrbitControls, wrap, () => {
        btnSpin.classList.remove('active');
      });
      vp.wireframe = wireframeMode;
      activeViewport = vp;
      if (!vp.controls.autoRotate) btnSpin.classList.remove('active');

      btnSpin.addEventListener('click', () => {
        const next = !vp.controls.autoRotate;
        vp.setAutoRotate(next);
        btnSpin.classList.toggle('active', next);
      });

      const box = new THREE.Box3();
      const rolesPresent = new Set();
      for (const { file, data } of loaded) {
        const isFocused = isWithheldRef || !assemblyMode || file.path === targetFile.path;
        vp.addPart(data, file.role || 'part', isFocused);
        rolesPresent.add(file.role || 'part');
        const b = data.bbox;
        box.expandByPoint(new THREE.Vector3(b[0], b[1], b[2]));
        box.expandByPoint(new THREE.Vector3(b[3], b[4], b[5]));
      }
      vp.fitCamera(box);

      const legendMap = {
        part: ['#8f9dad', 'Solid part'],
        envelope: ['#1f5694', 'Design envelope'],
        keepout: ['#c5221f', 'Keep-out'],
        interface: ['#188038', 'Mounting face'],
      };
      const hud = document.createElement('div');
      hud.className = 'viewer-hud';
      hud.innerHTML = Array.from(rolesPresent).map((r) => {
        const [col, txt] = legendMap[r] || ['#8f9dad', r];
        return `<span><i class="hud-swatch" style="background:${col}"></i>${txt}</span>`;
      }).join('');
      wrap.appendChild(hud);

      const hint = document.createElement('div');
      hint.className = 'viewer-hint';
      hint.textContent = 'Drag: rotate  |  Scroll: zoom  |  Right-drag: pan';
      wrap.appendChild(hint);
    } catch (err) {
      wrap.innerHTML = `<div class="term-doc"><p>Unable to load 3D geometry (${escapeHtml(String(err))}).</p></div>`;
    }
  }

  function showReference3D() {
    updatePrompt('preview --withheld-target-3d');
    render3DView(null, true);
  }

  function renderDrawingView(file) {
    teardownStage(true);
    subInfoEl.textContent = file.label || file.path;

    const stage = document.createElement('div');
    stage.className = 'drawing-stage stage-enter';
    const img = document.createElement('img');
    img.src = file.src;
    img.alt = file.label || file.path;
    stage.appendChild(img);
    stageEl.appendChild(stage);

    let scale = 1;
    let tx = 0;
    let ty = 0;
    let fitScale = 1;

    function apply() {
      img.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
    }

    function fit() {
      const sw = stage.clientWidth || 640;
      const sh = stage.clientHeight || 460;
      const iw = img.naturalWidth || 1600;
      const ih = img.naturalHeight || 1000;
      fitScale = Math.min((sw - 24) / iw, (sh - 24) / ih);
      scale = fitScale;
      tx = (sw - iw * scale) / 2;
      ty = (sh - ih * scale) / 2;
      apply();
    }

    function zoomAt(factor, cx, cy) {
      const next = Math.max(fitScale * 0.85, Math.min(fitScale * 5.0, scale * factor));
      const ratio = next / scale;
      tx = cx - (cx - tx) * ratio;
      ty = cy - (cy - ty) * ratio;
      scale = next;
      apply();
    }

    img.addEventListener('load', fit);
    if (img.complete && img.naturalWidth) fit();

    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = stage.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.18 : 1 / 1.18, e.clientX - rect.left, e.clientY - rect.top);
    }, { passive: false });

    let dragging = false;
    let sx = 0;
    let sy = 0;
    stage.addEventListener('pointerdown', (e) => {
      dragging = true;
      sx = e.clientX - tx;
      sy = e.clientY - ty;
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      tx = e.clientX - sx;
      ty = e.clientY - sy;
      apply();
    });
    stage.addEventListener('pointerup', () => { dragging = false; });
    stage.addEventListener('pointercancel', () => { dragging = false; });

    const mkBtn = (label, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'term-btn';
      b.textContent = label;
      b.addEventListener('click', fn);
      controlsEl.appendChild(b);
    };
    mkBtn('Zoom +', () => zoomAt(1.3, stage.clientWidth / 2, stage.clientHeight / 2));
    mkBtn('Zoom -', () => zoomAt(1 / 1.3, stage.clientWidth / 2, stage.clientHeight / 2));
    mkBtn('Fit', fit);

    const hint = document.createElement('div');
    hint.className = 'viewer-hint';
    hint.textContent = 'Scroll: zoom  |  Drag: pan';
    stage.appendChild(hint);
  }

  function selectFile(file) {
    currentFile = file;
    renderTree();

    const cmd = file.kind === 'step'
      ? `view3d ${file.path}`
      : file.kind === 'drawing'
        ? `open ${file.path}`
        : `cat ${file.path}`;
    updatePrompt(cmd);

    if (file.kind === 'step') {
      render3DView(file, false);
      return;
    }
    if (file.kind === 'drawing') {
      renderDrawingView(file);
      return;
    }

    teardownStage(false);

    if (file.previewMeshFile) {
      const meshFile = currentTask.files.find((x) => x.path === file.previewMeshFile);
      if (meshFile) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'term-btn active';
        b.textContent = 'Inspect 3D Revision A';
        b.addEventListener('click', () => selectFile(meshFile));
        controlsEl.appendChild(b);
      }
    }

    if (file.kind === 'csv') {
      const parsed = renderCsvInfo(file.content);
      subInfoEl.textContent = `${file.path} (${parsed.rows} rows, ${parsed.cols} columns, scrollable)`;
      stageEl.innerHTML = parsed.html;
    } else if (file.kind === 'markdown') {
      const nLines = file.content.split('\n').length;
      subInfoEl.textContent = `${file.path} (${nLines} lines, scrollable)`;
      stageEl.innerHTML = renderMarkdownHtml(file.content);
    } else if (file.kind === 'log') {
      const nLines = file.content.split('\n').length;
      subInfoEl.textContent = `${file.path} (${nLines} lines)`;
      stageEl.innerHTML = renderLogHtml(file.content);
    } else {
      const nLines = file.content.split('\n').length;
      subInfoEl.textContent = `${file.path} (${nLines} lines, scrollable)`;
      stageEl.innerHTML = `<pre class="term-pre stage-enter">${escapeHtml(file.content)}</pre>`;
    }
  }

  function selectTask(task) {
    currentTask = task;
    if (shellEl) {
      shellEl.classList.toggle('mode-design', task.track === 'Design');
      shellEl.classList.toggle('mode-recon', task.track !== 'Design');
    }
    showingRef3D = false;
    assemblyMode = true;
    wireframeMode = false;
    renderTabs();
    summaryEl.textContent = task.summary;
    const initial = task.files.find((f) => f.path === task.defaultFile) || task.files[0];
    selectFile(initial);
  }

  selectTask(tasks[0]);
}

/* =========================================================================
   6. BIBTEX COPY
   ========================================================================= */
function initBibCopy() {
  const btn = document.getElementById('copy-bib');
  const pre = document.getElementById('bib-code');
  if (!btn || !pre) return;
  btn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(pre.textContent.trim());
      btn.textContent = 'Copied';
      setTimeout(() => { btn.textContent = 'Copy'; }, 1600);
    } catch {
      btn.textContent = 'Copy failed';
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initDynamics();
  initLeaderboard();
  initSandboxExplorer();
  initBibCopy();
});
