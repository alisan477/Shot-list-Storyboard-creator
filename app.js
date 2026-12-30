const STORAGE_KEY = 'shotlist-scenes';

let scenes = loadScenes();

const sceneListEl = document.getElementById('scene-list');
const emptyStateEl = document.getElementById('empty-state');
const sceneTemplate = document.getElementById('scene-template');
const shotTemplate = document.getElementById('shot-template');
const totalRuntimeEl = document.getElementById('total-runtime');

// ---------- Storage ----------

function loadScenes() {
  const hash = window.location.hash;
  if (hash.startsWith('#data=')) {
    try {
      const json = decodeURIComponent(escape(atob(hash.slice(6))));
      const data = JSON.parse(json);
      if (Array.isArray(data)) return data;
    } catch { /* fall through */ }
  }
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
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

function createShot(data = {}) {
  return {
    id: uid(),
    number: data.number || '',
    size: data.size || '',
    description: data.description || '',
    movement: data.movement || '',
    lens: data.lens || '',
    duration: data.duration || 0,
    sketch: data.sketch || null,
    frame: data.frame || null,
    aspect: data.aspect || '16:9',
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
  '16:9':  { w: 640, h: 360 },
  '2.39:1': { w: 640, h: 268 },
  '4:3':    { w: 640, h: 480 },
  '1:1':    { w: 480, h: 480 },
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

// ---------- Rendering ----------

function render() {
  sceneListEl.innerHTML = '';
  emptyStateEl.style.display = scenes.length ? 'none' : 'block';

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
  if (!shot.sketch) return;

  const img = new Image();
  img.onload = () => {
    const frame = shot.frame || defaultFrame(shot.aspect);
    ctx.drawImage(
      img,
      frame.x, frame.y, frame.w, frame.h,  // source rect
      0, 0, canvas.width, canvas.height     // dest rect
    );
  };
  img.src = shot.sketch;
}

function bindSceneEvents(cardEl, scene) {
  ['number', 'description', 'location', 'time'].forEach(field => {
    cardEl.querySelector(`.scene-${field}`).addEventListener('input', e => {
      scene[field] = e.target.value;
      saveScenes();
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
    saveScenes();
    render();
  });
}

// ---------- Sketch editor ----------

const modal = document.getElementById('sketch-modal');
const canvas = document.getElementById('sketch-canvas');
const ctx = canvas.getContext('2d');
const frameOverlay = document.getElementById('frame-overlay');
const aspectSelect = document.getElementById('aspect-select');
const brushSizeInput = document.getElementById('brush-size');
const brushSizeVal = document.getElementById('brush-size-val');
const sketchTitle = document.getElementById('sketch-title');

let currentShot = null;
let currentScene = null;
let currentTool = 'brush';
let currentColor = '#1a1a2e';
let isDrawing = false;
let startPoint = null;
let snapshot = null;
const undoStack = [];

function openSketchEditor(shot, scene) {
  currentShot = shot;
  currentScene = scene;
  undoStack.length = 0;

  const label = shot.number ? `Shot ${shot.number}` : 'Untitled shot';
  sketchTitle.textContent = `Sketch Editor — ${label}`;

  // Load existing sketch or start fresh
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (shot.sketch) {
    const img = new Image();
    img.onload = () => ctx.drawImage(img, 0, 0);
    img.src = shot.sketch;
  }

  // Set aspect and frame
  aspectSelect.value = shot.aspect || '16:9';
  const frame = shot.frame || defaultFrame(shot.aspect);
  updateFrameOverlay(frame);

  modal.style.display = 'flex';
}

function closeSketchEditor() {
  modal.style.display = 'none';
  currentShot = null;
  currentScene = null;
}

function updateFrameOverlay(frame) {
  const wrap = canvas.parentElement;
  const scaleX = wrap.clientWidth / CANVAS_W;
  const scaleY = wrap.clientHeight / CANVAS_H;
  frameOverlay.style.left = (frame.x * scaleX) + 'px';
  frameOverlay.style.top = (frame.y * scaleY) + 'px';
  frameOverlay.style.width = (frame.w * scaleX) + 'px';
  frameOverlay.style.height = (frame.h * scaleY) + 'px';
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
  undoStack.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
  if (undoStack.length > 20) undoStack.shift();
}

function undo() {
  const prev = undoStack.pop();
  if (prev) ctx.putImageData(prev, 0, 0);
}

function setupDrawing() {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  function applyStyle() {
    ctx.strokeStyle = currentTool === 'eraser' ? '#ffffff' : currentColor;
    ctx.lineWidth = currentTool === 'eraser' ? Number(brushSizeInput.value) * 3 : Number(brushSizeInput.value);
    ctx.fillStyle = ctx.strokeStyle;
  }

  function start(e) {
    e.preventDefault();
    isDrawing = true;
    saveUndoSnapshot();
    startPoint = getCanvasPoint(e);
    applyStyle();
    ctx.beginPath();
    ctx.moveTo(startPoint.x, startPoint.y);
  }

  function move(e) {
    if (!isDrawing) return;
    e.preventDefault();
    const p = getCanvasPoint(e);
    applyStyle();

    if (currentTool === 'brush' || currentTool === 'eraser') {
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    } else {
      // Preview shapes: restore snapshot, draw shape
      ctx.putImageData(undoStack[undoStack.length - 1], 0, 0);
      drawShape(startPoint, p);
    }
  }

  function end(e) {
    if (!isDrawing) return;
    isDrawing = false;
    const p = getCanvasPoint(e);
    if (currentTool !== 'brush' && currentTool !== 'eraser') {
      ctx.putImageData(undoStack[undoStack.length - 1], 0, 0);
      drawShape(startPoint, p);
    }
  }

  function drawShape(from, to) {
    ctx.beginPath();
    switch (currentTool) {
      case 'line':
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
        break;
      case 'arrow': {
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
        const angle = Math.atan2(to.y - from.y, to.x - from.x);
        const headLength = 15;
        ctx.beginPath();
        ctx.moveTo(to.x, to.y);
        ctx.lineTo(to.x - headLength * Math.cos(angle - Math.PI / 6), to.y - headLength * Math.sin(angle - Math.PI / 6));
        ctx.moveTo(to.x, to.y);
        ctx.lineTo(to.x - headLength * Math.cos(angle + Math.PI / 6), to.y - headLength * Math.sin(angle + Math.PI / 6));
        ctx.stroke();
        break;
      }
      case 'rect':
        ctx.strokeRect(from.x, from.y, to.x - from.x, to.y - from.y);
        break;
      case 'ellipse': {
        const cx = (from.x + to.x) / 2;
        const cy = (from.y + to.y) / 2;
        const rx = Math.abs(to.x - from.x) / 2;
        const ry = Math.abs(to.y - from.y) / 2;
        ctx.ellipse(cx, cy, rx, ry, 0, 0, 2 * Math.PI);
        ctx.stroke();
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

// Toolbar events
document.querySelectorAll('.tool-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentTool = btn.dataset.tool;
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
  saveUndoSnapshot();
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
});

aspectSelect.addEventListener('change', () => {
  const frame = defaultFrame(aspectSelect.value);
  updateFrameOverlay(frame);
});

document.getElementById('sketch-close').addEventListener('click', closeSketchEditor);
document.getElementById('sketch-cancel').addEventListener('click', closeSketchEditor);

document.getElementById('sketch-save').addEventListener('click', () => {
  if (!currentShot) return;
  currentShot.sketch = canvas.toDataURL('image/png');
  currentShot.aspect = aspectSelect.value;

  const scaleX = CANVAS_W / canvas.parentElement.clientWidth;
  const scaleY = CANVAS_H / canvas.parentElement.clientHeight;
  currentShot.frame = {
    x: Math.round(frameOverlay.offsetLeft * scaleX),
    y: Math.round(frameOverlay.offsetTop * scaleY),
    w: Math.round(frameOverlay.offsetWidth * scaleX),
    h: Math.round(frameOverlay.offsetHeight * scaleY),
  };

  saveScenes();
  render();
  closeSketchEditor();
});

// Frame overlay dragging (move + resize via corner handles)
let frameDrag = null;

frameOverlay.addEventListener('mousedown', e => {
  e.stopPropagation();
  const handle = e.target.classList.contains('frame-handle');
  frameDrag = {
    mode: handle ? 'resize' : 'move',
    handleClass: handle ? e.target.className : null,
    startX: e.clientX,
    startY: e.clientY,
    origLeft: frameOverlay.offsetLeft,
    origTop: frameOverlay.offsetTop,
    origW: frameOverlay.offsetWidth,
    origH: frameOverlay.offsetHeight,
  };
});

document.addEventListener('mousemove', e => {
  if (!frameDrag) return;
  const dx = e.clientX - frameDrag.startX;
  const dy = e.clientY - frameDrag.startY;
  const wrap = canvas.parentElement;

  if (frameDrag.mode === 'move') {
    frameOverlay.style.left = (frameDrag.origLeft + dx) + 'px';
    frameOverlay.style.top = (frameDrag.origTop + dy) + 'px';
  } else {
    let { origLeft: l, origTop: t, origW: w, origH: h } = frameDrag;
    const hc = frameDrag.handleClass;
    if (hc.includes('tr') || hc.includes('br')) w = Math.max(40, w + dx);
    if (hc.includes('bl') || hc.includes('br')) h = Math.max(40, h + dy);
    if (hc.includes('tl') || hc.includes('bl')) { l = l + dx; w = Math.max(40, w - dx); }
    if (hc.includes('tl') || hc.includes('tr')) { t = t + dy; h = Math.max(40, h - dy); }
    frameOverlay.style.left = l + 'px';
    frameOverlay.style.top = t + 'px';
    frameOverlay.style.width = w + 'px';
    frameOverlay.style.height = h + 'px';
  }
});

document.addEventListener('mouseup', () => { frameDrag = null; });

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
render();
