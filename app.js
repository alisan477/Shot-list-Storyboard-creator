const STORAGE_KEY = 'shotlist-scenes';

let scenes = loadScenes();

const sceneListEl = document.getElementById('scene-list');
const emptyStateEl = document.getElementById('empty-state');
const sceneTemplate = document.getElementById('scene-template');
const shotTemplate = document.getElementById('shot-template');

function loadScenes() {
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
    shots: (data.shots || []).map(s => ({ id: uid(), ...s })),
  };
}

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

    const shotsList = card.querySelector('.shots-list');
    scene.shots.forEach(shot => shotsList.appendChild(renderShot(shot, scene)));

    sceneListEl.appendChild(card);
  });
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

  bindShotEvents(rowEl, shot, scene);
  return row;
}

function bindSceneEvents(cardEl, scene) {
  const fields = ['number', 'description', 'location', 'time'];
  fields.forEach(field => {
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
    const shot = { id: uid(), number: '', size: '', description: '', movement: '', lens: '' };
    scene.shots.push(shot);
    saveScenes();
    render();
  });
}

function bindShotEvents(rowEl, shot, scene) {
  const fields = ['number', 'size', 'description', 'movement', 'lens'];
  fields.forEach(field => {
    rowEl.querySelector(`.shot-${field}`).addEventListener('input', e => {
      shot[field] = e.target.value;
      saveScenes();
    });
  });

  rowEl.querySelector('.shot-delete').addEventListener('click', () => {
    scene.shots = scene.shots.filter(s => s.id !== shot.id);
    saveScenes();
    render();
  });
}

function exportCSV() {
  const rows = [['Scene', 'Description', 'Location', 'Time', 'Shot', 'Size', 'Action', 'Movement', 'Lens']];
  scenes.forEach(scene => {
    if (!scene.shots.length) {
      rows.push([scene.number, scene.description, scene.location, scene.time, '', '', '', '', '']);
    }
    scene.shots.forEach((shot, i) => {
      rows.push([
        i === 0 ? scene.number : '',
        i === 0 ? scene.description : '',
        i === 0 ? scene.location : '',
        i === 0 ? scene.time : '',
        shot.number, shot.size, shot.description, shot.movement, shot.lens,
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
