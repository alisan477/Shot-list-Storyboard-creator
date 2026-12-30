const STORAGE_KEY = 'shotlist-scenes';

let scenes = loadScenes();

const sceneListEl = document.getElementById('scene-list');
const emptyStateEl = document.getElementById('empty-state');
const sceneTemplate = document.getElementById('scene-template');
const shotTemplate = document.getElementById('shot-template');
const totalRuntimeEl = document.getElementById('total-runtime');

// ---------- Storage ----------

function loadScenes() {
  // Check URL hash first (shared link)
  const hash = window.location.hash;
  if (hash.startsWith('#data=')) {
    try {
      const json = decodeURIComponent(escape(atob(hash.slice(6))));
      const data = JSON.parse(json);
      if (Array.isArray(data)) return data;
    } catch { /* fall through to localStorage */ }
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

function createScene(data = {}) {
  return {
    id: uid(),
    number: data.number || '',
    description: data.description || '',
    location: data.location || '',
    time: data.time || '',
    shots: (data.shots || []).map(s => ({
      id: uid(),
      number: s.number || '',
      size: s.size || '',
      description: s.description || '',
      movement: s.movement || '',
      lens: s.lens || '',
      duration: s.duration || 0,
      sketch: s.sketch || null,
    })),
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

// ---------- Sketch pad ----------

function initSketch(canvas, shot) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#1a1a2e';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';

  if (shot.sketch) {
    const img = new Image();
    img.onload = () => ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.src = shot.sketch;
  }

  let drawing = false;

  function pos(e) {
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: (clientX - rect.left) * (canvas.width / rect.width),
      y: (clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  function start(e) {
    e.preventDefault();
    drawing = true;
    const p = pos(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  }

  function move(e) {
    if (!drawing) return;
    e.preventDefault();
    const p = pos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }

  function end() {
    if (!drawing) return;
    drawing = false;
    shot.sketch = canvas.toDataURL('image/png');
    saveScenes();
  }

  canvas.addEventListener('mousedown', start);
  canvas.addEventListener('mousemove', move);
  canvas.addEventListener('mouseup', end);
  canvas.addEventListener('mouseleave', end);
  canvas.addEventListener('touchstart', start, { passive: false });
  canvas.addEventListener('touchmove', move, { passive: false });
  canvas.addEventListener('touchend', end);

  canvas.parentElement.querySelector('.sketch-clear').addEventListener('click', () => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    shot.sketch = null;
    saveScenes();
  });
}

// ---------- Drag and drop ----------

let dragSceneId = null;
let dragShot = null; // { sceneId, shotId }

function initSceneDrag(cardEl, scene) {
  cardEl.addEventListener('dragstart', e => {
    if (e.target.closest('input, select, canvas, button')) {
      e.preventDefault();
      return;
    }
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
    if (e.target.closest('input, select, canvas, button')) {
      e.preventDefault();
      return;
    }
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
  initSketch(row.querySelector('.shot-sketch'), shot);

  return row;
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
    scene.shots.push(createScene({ shots: [{}] }).shots[0]);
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
  }).catch(() => {
    prompt('Copy this link:', url);
  });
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

render();
