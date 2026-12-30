const STORAGE_KEY = 'shotlist-scenes';
const NUMBERING_KEY = 'production-numbering';

let scenes = loadScenes();
let productionNumbering = localStorage.getItem(NUMBERING_KEY) === 'true';

const sceneListEl = document.getElementById('scene-list');
const emptyStateEl = document.getElementById('empty-state');
const sceneTemplate = document.getElementById('scene-template');
const shotTemplate = document.getElementById('shot-template');
const totalRuntimeEl = document.getElementById('total-runtime');
const numberingToggle = document.getElementById('production-numbering');

// ---------- Storage ----------

function loadScenes() {
  const hash = window.location.hash;
  if (hash.startsWith('#data=')) {
    try {
      const json = decodeURIComponent(escape(atob(hash.slice(6))));
      const data = JSON.parse(json);
      if (Array.isArray(data)) return data.map(migrateScene);
    } catch { /* fall through */ }
  }
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    return data.map(migrateScene);
  } catch {
    return [];
  }
}

function saveScenes() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(scenes));
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// Migrate old single-sketch shots to layered format
function migrateShot(shot) {
  if (!shot.layers) {
    const layer = {
      id: uid(),
      name: 'Layer 1',
      data: shot.sketch || null,
      visible: true,
      opacity: 1,
    };
    shot = {
      ...shot,
      layers: [layer],
      activeLayerId: layer.id,
      sketch: undefined,
    };
  }
  if (!shot.figures) shot.figures = [];
  return shot;
}

function migrateScene(scene) {
  return { ...scene, shots: (scene.shots || []).map(migrateShot) };
}

function createShot(data = {}) {
  const layer = {
    id: uid(),
    name: 'Layer 1',
    data: null,
    visible: true,
    opacity: 1,
  };
  return {
    id: uid(),
    number: data.number || '',
    size: data.size || '',
    description: data.description || '',
    movement: data.movement || '',
    lens: data.lens || '',
    duration: data.duration || 0,
    layers: [layer],
    activeLayerId: layer.id,
    frame: data.frame || null,
    aspect: data.aspect || '16:9',
    figures: data.figures || [],
  };
}

function createScene(data = {}) {
  return {
    id: uid(),
    number: data.number || '',
    description: data.description || '',
    location: data.location || '',
    time: data.time || '',
    shots: (data.shots || []).map(s => createShot(s)),
  };
}

// ---------- Production numbering ----------

function renumberScene(scene) {
  if (!productionNumbering) return;
  const sceneNum = scene.number || '?';
  scene.shots.forEach((shot, i) => {
    shot.number = sceneNum + String.fromCharCode(65 + (i % 26));
  });
}

function renumberAll() {
  scenes.forEach(renumberScene);
  saveScenes();
  render();
}

numberingToggle.checked = productionNumbering;
numberingToggle.addEventListener('change', () => {
  productionNumbering = numberingToggle.checked;
  localStorage.setItem(NUMBERING_KEY, productionNumbering);
  renumberAll();
});

// ---------- Duration ----------

function formatDuration(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = Math.round(totalSeconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function sceneDuration(scene) {
  return scene.shots.reduce((sum, s) => sum + (Number(s.duration) || 0), 0);
}

function updateRuntimeDisplays() {
  let grandTotal = 0;
  document.querySelectorAll('.scene-card').forEach(cardEl => {
    const scene = scenes.find(s => s.id === cardEl.dataset.id);
    if (!scene) return;
    const dur = sceneDuration(scene);
    grandTotal += dur;
    cardEl.querySelector('.scene-duration').textContent = formatDuration(dur);
  });
  totalRuntimeEl.textContent = formatDuration(grandTotal);
}

// ---------- Aspect ratios ----------

const CANVAS_W = 640;
const CANVAS_H = 480;

const ASPECTS = {
  '16:9':    { w: 640, h: 360 },
  '2.39:1':  { w: 640, h: 268 },
  '4:3':     { w: 640, h: 480 },
  '1:1':     { w: 480, h: 480 },
  '1.43:1':  { w: 640, h: 448 },  // IMAX 70mm film
  '1.90:1':  { w: 640, h: 337 },  // IMAX digital
};

function defaultFrame(aspect) {
  const a = ASPECTS[aspect] || ASPECTS['16:9'];
  return {
    x: Math.round((CANVAS_W - a.w) / 2),
    y: Math.round((CANVAS_H - a.h) / 2),
    w: a.w,
    h: a.h,
  };
}

// ---------- View toggle & pages ----------

let currentView = 'list';
let pageGrid = '2x3';
let pageAspect = '16:9';

const pagesViewEl = document.getElementById('pages-view');
const pagesContainerEl = document.getElementById('pages-container');
const pageCountEl = document.getElementById('page-count');

document.getElementById('btn-view-list').addEventListener('click', () => switchView('list'));
document.getElementById('btn-view-pages').addEventListener('click', () => switchView('pages'));

document.getElementById('page-grid').addEventListener('change', e => {
  pageGrid = e.target.value;
  renderPages();
});

document.getElementById('page-aspect').addEventListener('change', e => {
  pageAspect = e.target.value;
  renderPages();
});

function switchView(view) {
  currentView = view;
  document.body.classList.remove('view-list', 'view-pages');
  document.body.classList.add(`view-${view}`);
  document.getElementById('btn-view-list').classList.toggle('active', view === 'list');
  document.getElementById('btn-view-pages').classList.toggle('active', view === 'pages');
  sceneListEl.style.display = view === 'list' ? '' : 'none';
  emptyStateEl.style.display = (view === 'list' && scenes.length === 0) ? 'block' : 'none';
  pagesViewEl.style.display = view === 'pages' ? 'block' : 'none';
  if (view === 'pages') renderPages();
}

function flattenShots() {
  const result = [];
  scenes.forEach(scene => {
    scene.shots.forEach(shot => {
      result.push({ scene, shot });
    });
  });
  return result;
}

function renderPages() {
  pagesContainerEl.innerHTML = '';
  const all = flattenShots();

  if (!all.length) {
    pagesContainerEl.innerHTML = '<p style="color:var(--text-muted);text-align:center;padding:2rem">No shots to lay out yet.</p>';
    pageCountEl.textContent = '';
    return;
  }

  const [cols, rows] = pageGrid.split('x').map(Number);
  const perPage = cols * rows;
  const pageCount = Math.ceil(all.length / perPage);
  pageCountEl.textContent = `${pageCount} page${pageCount > 1 ? 's' : ''} · ${all.length} shot${all.length > 1 ? 's' : ''}`;

  const aspect = ASPECTS[pageAspect] || ASPECTS['16:9'];
  const frameW = 200;
  const frameH = Math.round(frameW * aspect.h / aspect.w);

  for (let p = 0; p < pageCount; p++) {
    const sheet = document.createElement('div');
    sheet.className = 'page-sheet';

    const grid = document.createElement('div');
    grid.className = `page-grid cols-${cols}`;

    for (let i = 0; i < perPage; i++) {
      const idx = p * perPage + i;
      const cell = document.createElement('div');
      cell.className = 'page-cell';

      if (idx < all.length) {
        const { shot } = all[idx];

        const frame = document.createElement('div');
        frame.className = 'page-frame';
        frame.style.aspectRatio = `${aspect.w} / ${aspect.h}`;

        const thumbCanvas = document.createElement('canvas');
        thumbCanvas.width = 240;
        thumbCanvas.height = Math.round(240 * aspect.h / aspect.w);
        frame.appendChild(thumbCanvas);
        renderPageThumbnail(thumbCanvas, shot, pageAspect);

        const caption = document.createElement('div');
        caption.className = 'page-caption';
        const num = document.createElement('span');
        num.className = 'shot-num';
        num.textContent = shot.number || ` Shot ${idx + 1}`;
        const desc = document.createElement('span');
        desc.className = 'shot-desc';
        desc.textContent = shot.description || '';
        caption.appendChild(num);
        caption.appendChild(desc);

        cell.appendChild(frame);
        cell.appendChild(caption);
      } else {
        const frame = document.createElement('div');
        frame.className = 'page-frame';
        frame.style.aspectRatio = `${aspect.w} / ${aspect.h}`;
        const ph = document.createElement('div');
        ph.className = 'frame-placeholder';
        ph.textContent = '—';
        frame.appendChild(ph);
        cell.appendChild(frame);
      }

      grid.appendChild(cell);
    }

    const pageNum = document.createElement('div');
    pageNum.className = 'page-number';
    pageNum.textContent = `Page ${p + 1} of ${pageCount}`;

    sheet.appendChild(grid);
    sheet.appendChild(pageNum);
    pagesContainerEl.appendChild(sheet);
  }
}

function renderPageThumbnail(canvas, shot, aspect) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const frame = shot.frame || defaultFrame(shot.aspect);
  (shot.layers || []).forEach(layer => {
    if (!layer.visible || !layer.data) return;
    const img = new Image();
    img.onload = () => {
      ctx.globalAlpha = layer.opacity;
      ctx.drawImage(img, frame.x, frame.y, frame.w, frame.h, 0, 0, canvas.width, canvas.height);
      ctx.globalAlpha = 1;
    };
    img.src = layer.data;
  });
}

// ---------- Rendering ----------

function render() {
  sceneListEl.innerHTML = '';
  emptyStateEl.style.display = (currentView === 'list' && scenes.length === 0) ? 'block' : 'none';

  scenes.forEach(scene => {
    const card = sceneTemplate.content.cloneNode(true);
    const cardEl = card.querySelector('.scene-card');
    cardEl.dataset.id = scene.id;

    card.querySelector('.scene-number').value = scene.number;
    card.querySelector('.scene-description').value = scene.description;
    card.querySelector('.scene-location').value = scene.location;
    card.querySelector('.scene-time').value = scene.time;

    bindSceneEvents(cardEl, scene);
    initSceneDrag(cardEl, scene);

    const shotsList = card.querySelector('.shots-list');
    scene.shots.forEach(shot => shotsList.appendChild(renderShot(shot, scene)));

    sceneListEl.appendChild(card);
  });

  updateRuntimeDisplays();
  if (currentView === 'pages') renderPages();
}

function renderShot(shot, scene) {
  const row = shotTemplate.content.cloneNode(true);
  const rowEl = row.querySelector('.shot-row');
  rowEl.dataset.id = shot.id;

  row.querySelector('.shot-number').value = shot.number || '';
  row.querySelector('.shot-size').value = shot.size || '';
  row.querySelector('.shot-description').value = shot.description || '';
  row.querySelector('.shot-movement').value = shot.movement || '';
  row.querySelector('.shot-lens').value = shot.lens || '';
  row.querySelector('.shot-duration').value = shot.duration || '';

  if (productionNumbering) {
    row.querySelector('.shot-number').readOnly = true;
  }

  bindShotEvents(rowEl, shot, scene);
  initShotDrag(rowEl, shot, scene);
  renderThumbnail(row.querySelector('.shot-thumb'), shot);

  row.querySelector('.shot-thumb-btn').addEventListener('click', () => openSketchEditor(shot, scene));

  return row;
}

function renderThumbnail(canvas, shot) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Composite all visible layers
  const frame = shot.frame || defaultFrame(shot.aspect);
  (shot.layers || []).forEach(layer => {
    if (!layer.visible || !layer.data) return;
    const img = new Image();
    img.onload = () => {
      ctx.globalAlpha = layer.opacity;
      ctx.drawImage(img, frame.x, frame.y, frame.w, frame.h, 0, 0, canvas.width, canvas.height);
      ctx.globalAlpha = 1;
    };
    img.src = layer.data;
  });
}

function bindSceneEvents(cardEl, scene) {
  ['number', 'description', 'location', 'time'].forEach(field => {
    cardEl.querySelector(`.scene-${field}`).addEventListener('input', e => {
      scene[field] = e.target.value;
      if (field === 'number' && productionNumbering) renumberScene(scene);
      saveScenes();
      if (field === 'number' && productionNumbering) render();
    });
  });

  cardEl.querySelector('.scene-delete').addEventListener('click', () => {
    if (confirm(`Delete scene ${scene.number || '(unnumbered)'} and all its shots?`)) {
      scenes = scenes.filter(s => s.id !== scene.id);
      saveScenes();
      render();
    }
  });

  cardEl.querySelector('.btn-add-shot').addEventListener('click', () => {
    scene.shots.push(createShot());
    renumberScene(scene);
    saveScenes();
    render();
  });
}

function bindShotEvents(rowEl, shot, scene) {
  ['number', 'size', 'description', 'movement', 'lens'].forEach(field => {
    rowEl.querySelector(`.shot-${field}`).addEventListener('input', e => {
      shot[field] = e.target.value;
      saveScenes();
    });
  });

  rowEl.querySelector('.shot-duration').addEventListener('input', e => {
    shot.duration = Number(e.target.value) || 0;
    saveScenes();
    updateRuntimeDisplays();
  });

  rowEl.querySelector('.shot-delete').addEventListener('click', () => {
    scene.shots = scene.shots.filter(s => s.id !== shot.id);
    renumberScene(scene);
    saveScenes();
    render();
  });
}

// ---------- Drag and drop ----------

let dragSceneId = null;
let dragShot = null;

function initSceneDrag(cardEl, scene) {
  cardEl.addEventListener('dragstart', e => {
    if (e.target.closest('input, select, button, canvas')) { e.preventDefault(); return; }
    dragSceneId = scene.id;
    cardEl.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
  });
  cardEl.addEventListener('dragend', () => {
    cardEl.classList.remove('dragging');
    document.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
  });
  cardEl.addEventListener('dragover', e => {
    e.preventDefault();
    if (dragSceneId && dragSceneId !== scene.id) cardEl.classList.add('drag-over');
  });
  cardEl.addEventListener('dragleave', () => cardEl.classList.remove('drag-over'));
  cardEl.addEventListener('drop', e => {
    e.preventDefault();
    cardEl.classList.remove('drag-over');
    if (!dragSceneId || dragSceneId === scene.id) return;
    const fromIdx = scenes.findIndex(s => s.id === dragSceneId);
    const toIdx = scenes.findIndex(s => s.id === scene.id);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = scenes.splice(fromIdx, 1);
    scenes.splice(toIdx, 0, moved);
    dragSceneId = null;
    saveScenes();
    render();
  });
}

function initShotDrag(rowEl, shot, scene) {
  rowEl.addEventListener('dragstart', e => {
    if (e.target.closest('input, select, button, canvas')) { e.preventDefault(); return; }
    dragShot = { sceneId: scene.id, shotId: shot.id };
    rowEl.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.stopPropagation();
  });
  rowEl.addEventListener('dragend', () => {
    rowEl.classList.remove('dragging');
    document.querySelectorAll('.shot-row.drag-over').forEach(el => el.classList.remove('drag-over'));
  });
  rowEl.addEventListener('dragover', e => {
    e.preventDefault();
    e.stopPropagation();
    if (dragShot) rowEl.classList.add('drag-over');
  });
  rowEl.addEventListener('dragleave', () => rowEl.classList.remove('drag-over'));
  rowEl.addEventListener('drop', e => {
    e.preventDefault();
    e.stopPropagation();
    rowEl.classList.remove('drag-over');
    if (!dragShot) return;
    const fromScene = scenes.find(s => s.id === dragShot.sceneId);
    const toScene = scenes.find(s => s.id === scene.id);
    if (!fromScene || !toScene) return;
    const fromIdx = fromScene.shots.findIndex(s => s.id === dragShot.shotId);
    if (fromIdx < 0) return;
    const [moved] = fromScene.shots.splice(fromIdx, 1);
    const toIdx = toScene.shots.findIndex(s => s.id === shot.id);
    toScene.shots.splice(toIdx < 0 ? toScene.shots.length : toIdx, 0, moved);
    dragShot = null;
    renumberScene(fromScene);
    if (fromScene !== toScene) renumberScene(toScene);
    saveScenes();
    render();
  });
}

// ---------- Sketch editor with layers ----------

const modal = document.getElementById('sketch-modal');
const canvas = document.getElementById('sketch-canvas');
const ctx = canvas.getContext('2d');
const frameOverlay = document.getElementById('frame-overlay');
const aspectSelect = document.getElementById('aspect-select');
const brushSizeInput = document.getElementById('brush-size');
const brushSizeVal = document.getElementById('brush-size-val');
const sketchTitle = document.getElementById('sketch-title');
const stampsPalette = document.getElementById('stamps-palette');
const textInputOverlay = document.getElementById('text-input-overlay');
const textInput = document.getElementById('text-input');
const layersListEl = document.getElementById('layers-list');

let currentShot = null;
let currentScene = null;
let currentTool = 'brush';
let currentColor = '#1a1a1a';
let currentStamp = null;
let isDrawing = false;
let startPoint = null;
const undoStack = [];
let textPosition = null;

// Offscreen canvas per layer, keyed by layer id
const layerCanvases = new Map();

function getLayerCanvas(layerId) {
  if (!layerCanvases.has(layerId)) {
    const c = document.createElement('canvas');
    c.width = CANVAS_W;
    c.height = CANVAS_H;
    layerCanvases.set(layerId, c);
  }
  return layerCanvases.get(layerId);
}

function getActiveLayer() {
  if (!currentShot) return null;
  return currentShot.layers.find(l => l.id === currentShot.activeLayerId) || currentShot.layers[0];
}

function compositeLayers() {
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!currentShot) return;

  currentShot.layers.forEach(layer => {
    if (!layer.visible) return;
    const layerCanvas = getLayerCanvas(layer.id);
    ctx.globalAlpha = layer.opacity;
    ctx.drawImage(layerCanvas, 0, 0);
    ctx.globalAlpha = 1;
  });

  // Figures render on top of all layers
  if (currentShot.figures) {
    currentShot.figures.forEach(fig => drawFigure(ctx, fig));
  }
}

function loadLayerData() {
  layerCanvases.clear();
  if (!currentShot) return;

  currentShot.layers.forEach(layer => {
    const c = getLayerCanvas(layer.id);
    const lctx = c.getContext('2d');
    lctx.clearRect(0, 0, c.width, c.height);
    if (layer.data) {
      const img = new Image();
      img.onload = () => {
        lctx.drawImage(img, 0, 0);
        compositeLayers();
      };
      img.src = layer.data;
    }
  });
  compositeLayers();
}

function renderLayersPanel() {
  layersListEl.innerHTML = '';
  if (!currentShot) return;

  // Render top layer first (visual order)
  [...currentShot.layers].reverse().forEach(layer => {
    const row = document.createElement('div');
    row.className = 'layer-row' + (layer.id === currentShot.activeLayerId ? ' active' : '');
    row.dataset.id = layer.id;

    const vis = document.createElement('input');
    vis.type = 'checkbox';
    vis.className = 'layer-visible';
    vis.checked = layer.visible;
    vis.title = 'Toggle visibility';
    vis.addEventListener('change', () => {
      layer.visible = vis.checked;
      compositeLayers();
    });

    const name = document.createElement('span');
    name.className = 'layer-name';
    name.textContent = layer.name;

    const opacity = document.createElement('input');
    opacity.type = 'range';
    opacity.className = 'layer-opacity';
    opacity.min = '0';
    opacity.max = '100';
    opacity.value = Math.round(layer.opacity * 100);
    opacity.title = 'Opacity';
    opacity.addEventListener('input', () => {
      layer.opacity = Number(opacity.value) / 100;
      compositeLayers();
    });

    const del = document.createElement('button');
    del.className = 'layer-delete';
    del.textContent = '✕';
    del.title = 'Delete layer';
    del.addEventListener('click', e => {
      e.stopPropagation();
      if (currentShot.layers.length <= 1) {
        alert('Cannot delete the last layer.');
        return;
      }
      currentShot.layers = currentShot.layers.filter(l => l.id !== layer.id);
      layerCanvases.delete(layer.id);
      if (currentShot.activeLayerId === layer.id) {
        currentShot.activeLayerId = currentShot.layers[0].id;
      }
      renderLayersPanel();
      compositeLayers();
    });

    row.appendChild(vis);
    row.appendChild(name);
    row.appendChild(opacity);
    row.appendChild(del);

    row.addEventListener('click', () => {
      currentShot.activeLayerId = layer.id;
      renderLayersPanel();
    });

    layersListEl.appendChild(row);
  });
}

function openSketchEditor(shot, scene) {
  currentShot = shot;
  currentScene = scene;
  undoStack.length = 0;
  currentStamp = null;

  const label = shot.number ? `Shot ${shot.number}` : 'Untitled shot';
  sketchTitle.textContent = `Sketch Editor — ${label}`;

  if (!shot.activeLayerId && shot.layers.length) {
    shot.activeLayerId = shot.layers[0].id;
  }

  aspectSelect.value = shot.aspect || '16:9';
  const frame = shot.frame || defaultFrame(shot.aspect || '16:9');

  stampsPalette.style.display = 'none';
  textInputOverlay.style.display = 'none';

  loadLayerData();
  renderLayersPanel();

  modal.style.display = 'flex';
  updateFrameOverlay(frame);
}

function closeSketchEditor() {
  modal.style.display = 'none';
  currentShot = null;
  currentScene = null;
  currentStamp = null;
  layerCanvases.clear();
}

function updateFrameOverlay(frame) {
  // Use percentage-based positioning so the overlay scales with the canvas
  // regardless of actual pixel dimensions or layout timing
  frameOverlay.style.left = (frame.x / CANVAS_W * 100) + '%';
  frameOverlay.style.top = (frame.y / CANVAS_H * 100) + '%';
  frameOverlay.style.width = (frame.w / CANVAS_W * 100) + '%';
  frameOverlay.style.height = (frame.h / CANVAS_H * 100) + '%';
}

function getCanvasPoint(e) {
  const rect = canvas.getBoundingClientRect();
  const clientX = e.touches ? e.touches[0].clientX : e.clientX;
  const clientY = e.touches ? e.touches[0].clientY : e.clientY;
  return {
    x: (clientX - rect.left) * (canvas.width / rect.width),
    y: (clientY - rect.top) * (canvas.height / rect.height),
  };
}

function saveUndoSnapshot() {
  const active = getActiveLayer();
  if (!active) return;
  const lc = getLayerCanvas(active.id);
  undoStack.push(lc.getContext('2d').getImageData(0, 0, lc.width, lc.height));
  if (undoStack.length > 20) undoStack.shift();
}

function undo() {
  const prev = undoStack.pop();
  if (!prev) return;
  const active = getActiveLayer();
  if (!active) return;
  getLayerCanvas(active.id).getContext('2d').putImageData(prev, 0, 0);
  compositeLayers();
}

// ---------- Stamp drawing ----------

function drawStamp(name, x, y, color, targetCtx) {
  const c = targetCtx;
  c.save();
  c.strokeStyle = color;
  c.fillStyle = color;
  c.lineWidth = 2;
  c.lineCap = 'round';
  c.lineJoin = 'round';

  switch (name) {
    case 'person-standing':
      c.beginPath(); c.arc(x, y - 20, 5, 0, 2 * Math.PI); c.fill();
      c.beginPath();
      c.moveTo(x, y - 15); c.lineTo(x, y);
      c.moveTo(x, y - 12); c.lineTo(x - 8, y - 5);
      c.moveTo(x, y - 12); c.lineTo(x + 8, y - 5);
      c.moveTo(x, y); c.lineTo(x - 6, y + 15);
      c.moveTo(x, y); c.lineTo(x + 6, y + 15);
      c.stroke();
      break;
    case 'person-walking':
      c.beginPath(); c.arc(x, y - 20, 5, 0, 2 * Math.PI); c.fill();
      c.beginPath();
      c.moveTo(x, y - 15); c.lineTo(x, y - 2);
      c.moveTo(x, y - 12); c.lineTo(x - 7, y - 4);
      c.moveTo(x, y - 12); c.lineTo(x + 8, y - 6);
      c.moveTo(x, y - 2); c.lineTo(x - 8, y + 12);
      c.moveTo(x, y - 2); c.lineTo(x + 6, y + 14);
      c.stroke();
      break;
    case 'camera':
      c.strokeRect(x - 12, y - 10, 18, 12);
      c.beginPath();
      c.moveTo(x + 6, y - 6); c.lineTo(x + 16, y - 10);
      c.lineTo(x + 16, y + 2); c.lineTo(x + 6, y - 2);
      c.moveTo(x - 8, y + 2); c.lineTo(x - 8, y + 16);
      c.moveTo(x, y + 2); c.lineTo(x, y + 16);
      c.moveTo(x - 12, y + 16); c.lineTo(x - 4, y + 16);
      c.moveTo(x - 4, y + 16); c.lineTo(x + 4, y + 16);
      c.stroke();
      break;
    case 'light':
      c.beginPath();
      c.moveTo(x - 6, y - 16); c.lineTo(x + 6, y - 16);
      c.lineTo(x + 3, y - 6); c.lineTo(x - 3, y - 6);
      c.closePath(); c.fill();
      c.beginPath();
      c.moveTo(x, y - 6); c.lineTo(x, y + 12);
      c.moveTo(x - 6, y + 16); c.lineTo(x + 6, y + 16);
      c.moveTo(x, y + 12); c.lineTo(x - 4, y + 16);
      c.moveTo(x, y + 12); c.lineTo(x + 4, y + 16);
      c.stroke();
      break;
    case 'arrow-camera':
      c.beginPath();
      c.moveTo(x - 15, y); c.lineTo(x + 10, y);
      c.moveTo(x + 4, y - 6); c.lineTo(x + 12, y);
      c.lineTo(x + 4, y + 6);
      c.stroke();
      break;
    case 'table':
      c.fillRect(x - 15, y - 5, 30, 5);
      c.beginPath();
      c.moveTo(x - 12, y); c.lineTo(x - 12, y + 14);
      c.moveTo(x + 12, y); c.lineTo(x + 12, y + 14);
      c.stroke();
      break;
    case 'chair':
      c.fillRect(x - 8, y - 14, 16, 10);
      c.beginPath();
      c.moveTo(x - 8, y - 4); c.lineTo(x - 8, y + 12);
      c.moveTo(x + 8, y - 4); c.lineTo(x + 8, y + 12);
      c.moveTo(x - 8, y + 4); c.lineTo(x + 8, y + 4);
      c.stroke();
      break;
    case 'door':
      c.strokeRect(x - 8, y - 18, 16, 32);
      c.beginPath(); c.arc(x + 4, y, 1.5, 0, 2 * Math.PI); c.fill();
      break;
  }
  c.restore();
}

// ---------- Posable figures ----------

const FIGURE_POSES = {
  standing:  { torso: 0,  shoulderL: 15, elbowL: 5,   shoulderR: 15, elbowR: -5,  hipL: -3,  kneeL: 0,   hipR: 3,   kneeR: 0 },
  walking:   { torso: 5,  shoulderL: 30, elbowL: 20,  shoulderR: 30, elbowR: -20, hipL: 25,  kneeL: -10, hipR: -20, kneeR: 15 },
  sitting:   { torso: 0,  shoulderL: 20, elbowL: -60, shoulderR: 20, elbowR: 60,  hipL: 90,  kneeL: 90,  hipR: 90,  kneeR: 90 },
  aiming:    { torso: 0,  shoulderL: -90, elbowL: 0,  shoulderR: 90, elbowR: 0,   hipL: -5,  kneeL: 0,   hipR: 5,   kneeR: 0 },
  running:   { torso: 15, shoulderL: 50, elbowL: 70,  shoulderR: 40, elbowR: -60, hipL: 45,  kneeL: -40, hipR: -35, kneeR: 50 },
  crouching: { torso: 25, shoulderL: 35, elbowL: 40,  shoulderR: 35, elbowR: -40, hipL: 70,  kneeL: 100, hipR: 70, kneeR: 100 },
};

function computeFigurePoints(fig) {
  const s = fig.scale;
  const p = fig.pose;
  const pts = {};

  pts.hip = { x: fig.x, y: fig.y };

  const torsoRad = (270 + p.torso) * Math.PI / 180;
  const torsoLen = 40 * s;
  pts.neck = {
    x: pts.hip.x + Math.cos(torsoRad) * torsoLen,
    y: pts.hip.y + Math.sin(torsoRad) * torsoLen,
  };
  pts.head = {
    x: pts.neck.x + Math.cos(torsoRad) * 14 * s,
    y: pts.neck.y + Math.sin(torsoRad) * 14 * s,
  };
  pts.headRadius = 7 * s;

  const perpRad = torsoRad + Math.PI / 2;
  const sd = 9 * s;
  pts.shoulderL = { x: pts.neck.x - Math.cos(perpRad) * sd, y: pts.neck.y - Math.sin(perpRad) * sd };
  pts.shoulderR = { x: pts.neck.x + Math.cos(perpRad) * sd, y: pts.neck.y + Math.sin(perpRad) * sd };

  const ua = 16 * s, la = 16 * s;
  const downRad = torsoRad + Math.PI;

  const upperArmRadL = downRad + p.shoulderL * Math.PI / 180;
  pts.elbowL = { x: pts.shoulderL.x + Math.cos(upperArmRadL) * ua, y: pts.shoulderL.y + Math.sin(upperArmRadL) * ua };
  const lowerArmRadL = upperArmRadL + p.elbowL * Math.PI / 180;
  pts.handL = { x: pts.elbowL.x + Math.cos(lowerArmRadL) * la, y: pts.elbowL.y + Math.sin(lowerArmRadL) * la };

  const upperArmRadR = downRad - p.shoulderR * Math.PI / 180;
  pts.elbowR = { x: pts.shoulderR.x + Math.cos(upperArmRadR) * ua, y: pts.shoulderR.y + Math.sin(upperArmRadR) * ua };
  const lowerArmRadR = upperArmRadR + p.elbowR * Math.PI / 180;
  pts.handR = { x: pts.elbowR.x + Math.cos(lowerArmRadR) * la, y: pts.elbowR.y + Math.sin(lowerArmRadR) * la };

  const ul = 18 * s, ll = 18 * s;
  const hipDist = 4 * s;
  pts.hipL = { x: pts.hip.x - hipDist, y: pts.hip.y };
  pts.hipR = { x: pts.hip.x + hipDist, y: pts.hip.y };

  const upperLegRadL = Math.PI / 2 - p.hipL * Math.PI / 180;
  pts.kneeL = { x: pts.hipL.x + Math.cos(upperLegRadL) * ul, y: pts.hipL.y + Math.sin(upperLegRadL) * ul };
  const lowerLegRadL = upperLegRadL + p.kneeL * Math.PI / 180;
  pts.footL = { x: pts.kneeL.x + Math.cos(lowerLegRadL) * ll, y: pts.kneeL.y + Math.sin(lowerLegRadL) * ll };

  const upperLegRadR = Math.PI / 2 - p.hipR * Math.PI / 180;
  pts.kneeR = { x: pts.hipR.x + Math.cos(upperLegRadR) * ul, y: pts.hipR.y + Math.sin(upperLegRadR) * ul };
  const lowerLegRadR = upperLegRadR + p.kneeR * Math.PI / 180;
  pts.footR = { x: pts.kneeR.x + Math.cos(lowerLegRadR) * ll, y: pts.kneeR.y + Math.sin(lowerLegRadR) * ll };

  if (fig.flip) {
    const cx = fig.x;
    Object.keys(pts).forEach(k => {
      if (pts[k] && typeof pts[k].x === 'number') {
        pts[k].x = cx - (pts[k].x - cx);
      }
    });
  }

  return pts;
}

function getFigureBounds(pts) {
  const all = Object.values(pts).filter(v => v && typeof v.x === 'number');
  const xs = all.map(v => v.x);
  const ys = all.map(v => v.y);
  const pad = 15;
  return {
    minX: Math.min(...xs) - pad,
    maxX: Math.max(...xs) + pad,
    minY: Math.min(...ys) - pad,
    maxY: Math.max(...ys) + pad,
  };
}

function drawFigure(c, fig) {
  const pts = computeFigurePoints(fig);
  c.save();
  c.strokeStyle = fig.color;
  c.fillStyle = fig.color;
  c.lineWidth = 2.5 * fig.scale;
  c.lineCap = 'round';
  c.lineJoin = 'round';

  // Head
  c.beginPath();
  c.arc(pts.head.x, pts.head.y, pts.headRadius, 0, 2 * Math.PI);
  c.fill();

  // Torso
  c.beginPath();
  c.moveTo(pts.hip.x, pts.hip.y);
  c.lineTo(pts.neck.x, pts.neck.y);
  c.stroke();

  // Arms
  c.beginPath();
  c.moveTo(pts.shoulderL.x, pts.shoulderL.y); c.lineTo(pts.elbowL.x, pts.elbowL.y); c.lineTo(pts.handL.x, pts.handL.y);
  c.moveTo(pts.shoulderR.x, pts.shoulderR.y); c.lineTo(pts.elbowR.x, pts.elbowR.y); c.lineTo(pts.handR.x, pts.handR.y);
  c.stroke();

  // Legs
  c.beginPath();
  c.moveTo(pts.hipL.x, pts.hipL.y); c.lineTo(pts.kneeL.x, pts.kneeL.y); c.lineTo(pts.footL.x, pts.footL.y);
  c.moveTo(pts.hipR.x, pts.hipR.y); c.lineTo(pts.kneeR.x, pts.kneeR.y); c.lineTo(pts.footR.x, pts.footR.y);
  c.stroke();

  c.restore();
}

function renderFiguresOnComposite() {
  if (!currentShot || !currentShot.figures) return;
  currentShot.figures.forEach(fig => drawFigure(ctx, fig));
}

// ---------- Figure editor state ----------

let currentFigure = null;
let currentFigurePose = 'standing';
const figureEditorEl = document.getElementById('figure-editor');

function openFigureEditor(fig) {
  currentFigure = fig;
  figureEditorEl.style.display = 'flex';
  // Sync sliders
  document.querySelectorAll('.joint-sliders input').forEach(slider => {
    slider.value = fig.pose[slider.dataset.joint] ?? 0;
  });
  document.getElementById('figure-flip').checked = fig.flip;
}

function closeFigureEditor() {
  figureEditorEl.style.display = 'none';
  currentFigure = null;
}

function refreshFigureEditor() {
  if (!currentFigure) return;
  compositeLayers();
  renderFiguresOnComposite();
}

// Figure preset buttons in stamps palette
document.querySelectorAll('.figure-preset').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.figure-preset').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentTool = 'figure';
    currentStamp = null;
    currentFigurePose = btn.dataset.pose;
    document.querySelectorAll('.tool-btn[data-tool]').forEach(b => b.classList.remove('active'));
    stampsPalette.style.display = 'none';
  });
});

// Pose editor sliders
document.querySelectorAll('.joint-sliders input').forEach(slider => {
  slider.addEventListener('input', () => {
    if (!currentFigure) return;
    currentFigure.pose[slider.dataset.joint] = Number(slider.value);
    refreshFigureEditor();
  });
});

// Preset buttons in pose editor
document.querySelectorAll('.figure-preset-row .btn').forEach(btn => {
  btn.addEventListener('click', () => {
    if (!currentFigure) return;
    currentFigure.pose = { ...FIGURE_POSES[btn.dataset.preset] };
    document.querySelectorAll('.joint-sliders input').forEach(slider => {
      slider.value = currentFigure.pose[slider.dataset.joint] ?? 0;
    });
    refreshFigureEditor();
  });
});

document.getElementById('figure-flip').addEventListener('change', e => {
  if (!currentFigure) return;
  currentFigure.flip = e.target.checked;
  refreshFigureEditor();
});

document.getElementById('figure-delete').addEventListener('click', () => {
  if (!currentFigure || !currentShot) return;
  currentShot.figures = currentShot.figures.filter(f => f.id !== currentFigure.id);
  closeFigureEditor();
  compositeLayers();
  renderFiguresOnComposite();
});

document.getElementById('figure-editor-close').addEventListener('click', closeFigureEditor);

// ---------- Drawing ----------

function setupDrawing() {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  function getDrawCtx() {
    const active = getActiveLayer();
    if (!active) return null;
    return getLayerCanvas(active.id).getContext('2d');
  }

  function applyStyle(c) {
    c.strokeStyle = currentTool === 'eraser' ? '#ffffff' : currentColor;
    c.lineWidth = currentTool === 'eraser' ? Number(brushSizeInput.value) * 3 : Number(brushSizeInput.value);
    c.fillStyle = c.strokeStyle;
    c.lineCap = 'round';
    c.lineJoin = 'round';
  }

  function start(e) {
    e.preventDefault();
    const drawCtx = getDrawCtx();
    if (!drawCtx) return;

    const p = getCanvasPoint(e);

    // Figure tool: place a new figure
    if (currentTool === 'figure') {
      const fig = {
        id: uid(),
        x: p.x,
        y: p.y,
        scale: 1,
        flip: false,
        color: currentColor,
        pose: { ...FIGURE_POSES[currentFigurePose] },
      };
      if (!currentShot.figures) currentShot.figures = [];
      currentShot.figures.push(fig);
      compositeLayers();
      renderFiguresOnComposite();
      openFigureEditor(fig);
      // Switch back to brush
      currentTool = 'brush';
      document.querySelectorAll('.tool-btn[data-tool]').forEach(b => b.classList.remove('active'));
      document.querySelector('.tool-btn[data-tool="brush"]').classList.add('active');
      return;
    }

    // Check if clicking on an existing figure (for selection)
    if (currentShot.figures && currentShot.figures.length) {
      for (const fig of currentShot.figures) {
        const pts = computeFigurePoints(fig);
        const bounds = getFigureBounds(pts);
        if (p.x >= bounds.minX && p.x <= bounds.maxX && p.y >= bounds.minY && p.y <= bounds.maxY) {
          openFigureEditor(fig);
          return;
        }
      }
    }

    if (currentTool === 'text') {
      textPosition = p;
      textInputOverlay.style.display = 'block';
      textInputOverlay.style.left = (p.x / CANVAS_W * 100) + '%';
      textInputOverlay.style.top = (p.y / CANVAS_H * 100) + '%';
      textInput.value = '';
      textInput.focus();
      return;
    }

    if (currentTool === 'stamp' && currentStamp) {
      saveUndoSnapshot();
      const p = getCanvasPoint(e);
      drawStamp(currentStamp, p.x, p.y, currentColor, drawCtx);
      compositeLayers();
      return;
    }

    isDrawing = true;
    saveUndoSnapshot();
    startPoint = getCanvasPoint(e);
    applyStyle(drawCtx);
    drawCtx.beginPath();
    drawCtx.moveTo(startPoint.x, startPoint.y);
  }

  function move(e) {
    if (!isDrawing) return;
    e.preventDefault();
    const drawCtx = getDrawCtx();
    if (!drawCtx) return;
    const p = getCanvasPoint(e);
    applyStyle(drawCtx);

    if (currentTool === 'brush' || currentTool === 'eraser') {
      drawCtx.lineTo(p.x, p.y);
      drawCtx.stroke();
      compositeLayers();
    } else {
      const active = getActiveLayer();
      const lc = getLayerCanvas(active.id);
      drawCtx.putImageData(undoStack[undoStack.length - 1], 0, 0);
      drawShape(drawCtx, startPoint, p);
      compositeLayers();
    }
  }

  function end(e) {
    if (!isDrawing) return;
    isDrawing = false;
    const drawCtx = getDrawCtx();
    if (!drawCtx) return;
    const p = getCanvasPoint(e);
    if (currentTool !== 'brush' && currentTool !== 'eraser') {
      drawCtx.putImageData(undoStack[undoStack.length - 1], 0, 0);
      drawShape(drawCtx, startPoint, p);
      compositeLayers();
    }
  }

  function drawShape(c, from, to) {
    c.beginPath();
    switch (currentTool) {
      case 'line':
        c.moveTo(from.x, from.y);
        c.lineTo(to.x, to.y);
        c.stroke();
        break;
      case 'arrow': {
        c.moveTo(from.x, from.y);
        c.lineTo(to.x, to.y);
        c.stroke();
        const angle = Math.atan2(to.y - from.y, to.x - from.x);
        const headLength = 15;
        c.beginPath();
        c.moveTo(to.x, to.y);
        c.lineTo(to.x - headLength * Math.cos(angle - Math.PI / 6), to.y - headLength * Math.sin(angle - Math.PI / 6));
        c.moveTo(to.x, to.y);
        c.lineTo(to.x - headLength * Math.cos(angle + Math.PI / 6), to.y - headLength * Math.sin(angle + Math.PI / 6));
        c.stroke();
        break;
      }
      case 'rect':
        c.strokeRect(from.x, from.y, to.x - from.x, to.y - from.y);
        break;
      case 'ellipse': {
        const cx = (from.x + to.x) / 2;
        const cy = (from.y + to.y) / 2;
        const rx = Math.abs(to.x - from.x) / 2;
        const ry = Math.abs(to.y - from.y) / 2;
        c.ellipse(cx, cy, rx, ry, 0, 0, 2 * Math.PI);
        c.stroke();
        break;
      }
    }
  }

  canvas.addEventListener('mousedown', start);
  canvas.addEventListener('mousemove', move);
  canvas.addEventListener('mouseup', end);
  canvas.addEventListener('mouseleave', end);
  canvas.addEventListener('touchstart', start, { passive: false });
  canvas.addEventListener('touchmove', move, { passive: false });
  canvas.addEventListener('touchend', end);
}

// Text input
function commitText() {
  const text = textInput.value.trim();
  if (text && textPosition) {
    const active = getActiveLayer();
    if (active) {
      saveUndoSnapshot();
      const drawCtx = getLayerCanvas(active.id).getContext('2d');
      drawCtx.fillStyle = currentColor;
      drawCtx.font = '16px sans-serif';
      drawCtx.textBaseline = 'top';
      drawCtx.fillText(text, textPosition.x, textPosition.y);
      compositeLayers();
    }
  }
  textInputOverlay.style.display = 'none';
  textPosition = null;
}

textInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); commitText(); }
  if (e.key === 'Escape') { textInputOverlay.style.display = 'none'; textPosition = null; }
});
textInput.addEventListener('blur', commitText);

// ---------- Toolbar events ----------

document.querySelectorAll('.tool-btn[data-tool]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tool-btn[data-tool]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentTool = btn.dataset.tool;
    currentStamp = null;
    stampsPalette.style.display = 'none';
    document.querySelectorAll('.stamp-btn').forEach(b => b.classList.remove('active'));
  });
});

document.getElementById('stamps-btn').addEventListener('click', () => {
  stampsPalette.style.display = stampsPalette.style.display === 'none' ? 'flex' : 'none';
});

document.getElementById('stamps-close').addEventListener('click', () => {
  stampsPalette.style.display = 'none';
});

document.querySelectorAll('.stamp-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.stamp-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentStamp = btn.dataset.stamp;
    currentTool = 'stamp';
    document.querySelectorAll('.tool-btn[data-tool]').forEach(b => b.classList.remove('active'));
    stampsPalette.style.display = 'none';
  });
});

document.querySelectorAll('.color-swatch').forEach(sw => {
  sw.addEventListener('click', () => {
    document.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('active'));
    sw.classList.add('active');
    currentColor = sw.dataset.color;
  });
});

brushSizeInput.addEventListener('input', () => {
  brushSizeVal.textContent = brushSizeInput.value;
});

document.getElementById('sketch-undo').addEventListener('click', undo);

document.getElementById('sketch-clear').addEventListener('click', () => {
  const active = getActiveLayer();
  if (!active) return;
  saveUndoSnapshot();
  const drawCtx = getLayerCanvas(active.id).getContext('2d');
  drawCtx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  compositeLayers();
});

document.getElementById('add-layer').addEventListener('click', () => {
  if (!currentShot) return;
  const layer = {
    id: uid(),
    name: `Layer ${currentShot.layers.length + 1}`,
    data: null,
    visible: true,
    opacity: 1,
  };
  currentShot.layers.push(layer);
  currentShot.activeLayerId = layer.id;
  renderLayersPanel();
  compositeLayers();
});

aspectSelect.addEventListener('change', () => {
  const frame = defaultFrame(aspectSelect.value);
  updateFrameOverlay(frame);
});

document.getElementById('sketch-close').addEventListener('click', closeSketchEditor);
document.getElementById('sketch-cancel').addEventListener('click', closeSketchEditor);

document.getElementById('sketch-save').addEventListener('click', () => {
  if (!currentShot) return;

  // Bake figures onto the bottom layer before export
  if (currentShot.figures && currentShot.figures.length) {
    const bottomLayer = currentShot.layers[0];
    const bc = getLayerCanvas(bottomLayer.id).getContext('2d');
    currentShot.figures.forEach(fig => drawFigure(bc, fig));
    currentShot.figures = [];
  }

  // Export each layer's offscreen canvas as data URL
  currentShot.layers.forEach(layer => {
    const lc = getLayerCanvas(layer.id);
    const hasContent = lc.getContext('2d').getImageData(0, 0, lc.width, lc.height).data.some(v => v !== 0);
    layer.data = hasContent ? lc.toDataURL('image/png') : null;
  });

  currentShot.aspect = aspectSelect.value;

  // Read frame position from percentage-based styles
  currentShot.frame = {
    x: Math.round(parseFloat(frameOverlay.style.left) / 100 * CANVAS_W),
    y: Math.round(parseFloat(frameOverlay.style.top) / 100 * CANVAS_H),
    w: Math.round(parseFloat(frameOverlay.style.width) / 100 * CANVAS_W),
    h: Math.round(parseFloat(frameOverlay.style.height) / 100 * CANVAS_H),
  };

  saveScenes();
  render();
  closeSketchEditor();
});

// Frame overlay dragging — works in canvas coordinates, displays as percentages
let frameDrag = null;

function getFrameFromOverlay() {
  return {
    x: parseFloat(frameOverlay.style.left) / 100 * CANVAS_W,
    y: parseFloat(frameOverlay.style.top) / 100 * CANVAS_H,
    w: parseFloat(frameOverlay.style.width) / 100 * CANVAS_W,
    h: parseFloat(frameOverlay.style.height) / 100 * CANVAS_H,
  };
}

frameOverlay.addEventListener('mousedown', e => {
  e.stopPropagation();
  const handle = e.target.classList.contains('frame-handle');
  frameDrag = {
    mode: handle ? 'resize' : 'move',
    handleClass: handle ? e.target.className : null,
    startX: e.clientX,
    startY: e.clientY,
    origFrame: getFrameFromOverlay(),
  };
});

document.addEventListener('mousemove', e => {
  if (!frameDrag) return;

  const rect = canvas.getBoundingClientRect();
  const dx = (e.clientX - frameDrag.startX) * (CANVAS_W / rect.width);
  const dy = (e.clientY - frameDrag.startY) * (CANVAS_H / rect.height);
  const f = { ...frameDrag.origFrame };

  if (frameDrag.mode === 'move') {
    f.x += dx;
    f.y += dy;
  } else {
    const hc = frameDrag.handleClass;
    if (hc.includes('tr') || hc.includes('br')) f.w = Math.max(40, f.w + dx);
    if (hc.includes('bl') || hc.includes('br')) f.h = Math.max(40, f.h + dy);
    if (hc.includes('tl') || hc.includes('bl')) { f.x += dx; f.w = Math.max(40, f.w - dx); }
    if (hc.includes('tl') || hc.includes('tr')) { f.y += dy; f.h = Math.max(40, f.h - dy); }
  }

  updateFrameOverlay(f);
});

document.addEventListener('mouseup', () => { frameDrag = null; });

// ---------- 3D Blocking ----------

const modal3d = document.getElementById('modal-3d');

document.getElementById('btn-3d').addEventListener('click', () => {
  if (!currentShot) return;
  modal3d.style.display = 'flex';
  // Init Three.js and add a default figure if none
  if (window.Three3D) {
    window.Three3D.init();
    if (window.Three3D.figureCount() === 0) {
      window.Three3D.addFigure();
      window.Three3D.applyCamera('medium');
    }
    setTimeout(() => window.dispatchEvent(new Event('resize')), 100);
  }
});

document.getElementById('modal-3d-close').addEventListener('click', () => {
  modal3d.style.display = 'none';
});

document.querySelectorAll('.cam-preset').forEach(btn => {
  btn.addEventListener('click', () => {
    if (window.Three3D) window.Three3D.applyCamera(btn.dataset.cam);
  });
});

document.querySelectorAll('.pose-preset').forEach(btn => {
  btn.addEventListener('click', () => {
    if (window.Three3D) window.Three3D.applyPose(btn.dataset.pose3d);
  });
});

document.getElementById('btn-add-figure3d').addEventListener('click', () => {
  if (window.Three3D) window.Three3D.addFigure();
});

document.getElementById('toggle-grid').addEventListener('change', e => {
  if (window.Three3D) window.Three3D.toggleGrid(e.target.checked);
});

document.getElementById('toggle-room').addEventListener('change', e => {
  if (window.Three3D) window.Three3D.toggleRoom(e.target.checked);
});

document.getElementById('toggle-props').addEventListener('change', e => {
  if (window.Three3D) window.Three3D.toggleProps(e.target.checked);
});

document.getElementById('btn-capture-3d').addEventListener('click', () => {
  if (!window.Three3D || !currentShot) return;
  const dataUrl = window.Three3D.capture();
  if (!dataUrl) return;

  const active = getActiveLayer();
  if (!active) return;
  saveUndoSnapshot();
  const drawCtx = getLayerCanvas(active.id).getContext('2d');
  const img = new Image();
  img.onload = () => {
    // Draw the 3D capture scaled to fit the canvas
    const scale = Math.min(CANVAS_W / img.width, CANVAS_H / img.height);
    const w = img.width * scale;
    const h = img.height * scale;
    drawCtx.drawImage(img, (CANVAS_W - w) / 2, (CANVAS_H - h) / 2, w, h);
    compositeLayers();
    modal3d.style.display = 'none';
  };
  img.src = dataUrl;
});

// ---------- Share ----------

document.getElementById('btn-share').addEventListener('click', () => {
  const json = JSON.stringify(scenes);
  const encoded = btoa(unescape(encodeURIComponent(json)));
  const url = window.location.origin + window.location.pathname + '#data=' + encoded;
  navigator.clipboard.writeText(url).then(() => {
    const btn = document.getElementById('btn-share');
    const original = btn.textContent;
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = original; }, 2000);
  }).catch(() => prompt('Copy this link:', url));
});

// ---------- CSV Export ----------

function exportCSV() {
  const rows = [['Scene', 'Description', 'Location', 'Time', 'Shot', 'Size', 'Action', 'Movement', 'Lens', 'Duration (s)']];
  scenes.forEach(scene => {
    if (!scene.shots.length) {
      rows.push([scene.number, scene.description, scene.location, scene.time, '', '', '', '', '', '']);
    }
    scene.shots.forEach((shot, i) => {
      rows.push([
        i === 0 ? scene.number : '',
        i === 0 ? scene.description : '',
        i === 0 ? scene.location : '',
        i === 0 ? scene.time : '',
        shot.number, shot.size, shot.description, shot.movement, shot.lens,
        shot.duration || '',
      ]);
    });
  });

  const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'shot-list.csv';
  a.click();
  URL.revokeObjectURL(url);
}

// ---------- Header buttons ----------

document.getElementById('btn-add-scene').addEventListener('click', () => {
  scenes.push(createScene());
  saveScenes();
  render();
});

document.getElementById('btn-export-csv').addEventListener('click', exportCSV);
document.getElementById('btn-print').addEventListener('click', () => window.print());

document.getElementById('btn-clear').addEventListener('click', () => {
  if (confirm('Delete all scenes and shots? This cannot be undone.')) {
    scenes = [];
    saveScenes();
    render();
  }
});

setupDrawing();
document.body.classList.add('view-list');
render();
