import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

let scene, camera, renderer, controls;
let gridHelper;
let figures = [];
let figureCounter = 0;
let initialized = false;

const CANVAS_W = 640;
const CANVAS_H = 480;

function initThree() {
  if (initialized) return;

  const canvas = document.getElementById('canvas-3d');
  const wrap = document.getElementById('canvas-3d-wrap');

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2a2a3e);

  const w = wrap.clientWidth || 800;
  const h = wrap.clientHeight || 500;

  camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 1000);
  camera.position.set(4, 3, 6);

  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(w, h);
  renderer.setPixelRatio(window.devicePixelRatio);

  controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 1, 0);
  controls.update();

  // Lights
  const ambient = new THREE.AmbientLight(0xffffff, 0.6);
  scene.add(ambient);
  const dir = new THREE.DirectionalLight(0xffffff, 0.8);
  dir.position.set(5, 10, 7);
  scene.add(dir);

  // Ground
  const groundGeo = new THREE.PlaneGeometry(20, 20);
  const groundMat = new THREE.MeshLambertMaterial({ color: 0x3a3a5e });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // Grid
  gridHelper = new THREE.GridHelper(20, 20, 0x555577, 0x444466);
  scene.add(gridHelper);

  // Handle resize
  window.addEventListener('resize', onResize);

  initialized = true;
  animate();
}

function onResize() {
  if (!renderer) return;
  const wrap = document.getElementById('canvas-3d-wrap');
  const w = wrap.clientWidth;
  const h = wrap.clientHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}

function animate() {
  requestAnimationFrame(animate);
  if (controls) controls.update();
  if (renderer && scene && camera) renderer.render(scene, camera);
}

// ---------- Mannequin ----------

function createMannequin() {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshLambertMaterial({ color: 0xd4a373 });
  const jointMat = new THREE.MeshLambertMaterial({ color: 0xb08954 });

  // Torso
  const torsoGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.6, 8);
  const torso = new THREE.Mesh(torsoGeo, skinMat);
  torso.position.y = 1.1;
  group.add(torso);

  // Head
  const headGeo = new THREE.SphereGeometry(0.15, 16, 16);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.y = 1.55;
  group.add(head);

  // Pelvis
  const pelvisGeo = new THREE.SphereGeometry(0.16, 8, 8);
  const pelvis = new THREE.Mesh(pelvisGeo, jointMat);
  pelvis.position.y = 0.8;
  group.add(pelvis);

  // Arms (upper + lower, grouped for posing)
  function makeArm(side) {
    const armGroup = new THREE.Group();
    armGroup.position.set(side * 0.25, 1.35, 0);

    const upperGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.35, 6);
    const upper = new THREE.Mesh(upperGeo, skinMat);
    upper.position.y = -0.175;
    armGroup.add(upper);

    const lowerGroup = new THREE.Group();
    lowerGroup.position.y = -0.35;
    const lowerGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.35, 6);
    const lower = new THREE.Mesh(lowerGeo, skinMat);
    lower.position.y = -0.175;
    lowerGroup.add(lower);
    armGroup.add(lowerGroup);

    armGroup.userData.lower = lowerGroup;
    return armGroup;
  }

  const armL = makeArm(1);
  const armR = makeArm(-1);
  group.add(armL);
  group.add(armR);

  // Legs
  function makeLeg(side) {
    const legGroup = new THREE.Group();
    legGroup.position.set(side * 0.12, 0.8, 0);

    const upperGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.4, 6);
    const upper = new THREE.Mesh(upperGeo, skinMat);
    upper.position.y = -0.2;
    legGroup.add(upper);

    const lowerGroup = new THREE.Group();
    lowerGroup.position.y = -0.4;
    const lowerGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.4, 6);
    const lower = new THREE.Mesh(lowerGeo, skinMat);
    lower.position.y = -0.2;
    lowerGroup.add(lower);
    legGroup.add(lowerGroup);

    legGroup.userData.lower = lowerGroup;
    return legGroup;
  }

  const legL = makeLeg(1);
  const legR = makeLeg(-1);
  group.add(legL);
  group.add(legR);

  group.userData = { armL, armR, legL, legR, head, torso };
  return group;
}

function addFigure() {
  if (!initialized) initThree();
  const fig = createMannequin();
  fig.position.x = (figureCounter % 3 - 1) * 1.2;
  fig.position.z = Math.floor(figureCounter / 3) * 1.2 - 0.6;
  scene.add(fig);
  figures.push(fig);
  figureCounter++;
  return figures.length;
}

// ---------- Poses ----------

const POSES_3D = {
  standing: { armLx: 0, armRx: 0, armLz: 0.1, armRz: -0.1, legLx: 0, legRx: 0 },
  walking:  { armLx: 0.5, armRx: -0.5, armLz: 0.1, armRz: -0.1, legLx: -0.4, legRx: 0.4 },
  sitting:  { armLx: 0.3, armRx: 0.3, armLz: 0.1, armRz: -0.1, legLx: -1.5, legRx: -1.5 },
  aiming:   { armLx: -1.5, armRx: -1.5, armLz: 0, armRz: 0, legLx: 0, legRx: 0 },
};

function applyPose(poseName) {
  const pose = POSES_3D[poseName] || POSES_3D.standing;
  figures.forEach(fig => {
    const u = fig.userData;
    u.armL.rotation.x = pose.armLx;
    u.armR.rotation.x = pose.armRx;
    u.armL.rotation.z = pose.armLz;
    u.armR.rotation.z = pose.armRz;
    u.legL.rotation.x = pose.legLx;
    u.legR.rotation.x = pose.legRx;
    if (poseName === 'sitting') {
      u.legL.userData.lower.rotation.x = 1.5;
      u.legR.userData.lower.rotation.x = 1.5;
      fig.position.y = -0.4;
    } else {
      u.legL.userData.lower.rotation.x = 0;
      u.legR.userData.lower.rotation.x = 0;
      fig.position.y = 0;
    }
  });
}

// ---------- Camera presets ----------

const CAM_PRESETS = {
  wide:    { pos: [6, 4, 8],  target: [0, 1, 0] },
  medium:  { pos: [3, 2, 4],  target: [0, 1.2, 0] },
  closeup: { pos: [1.5, 1.6, 2], target: [0, 1.4, 0] },
  top:     { pos: [0, 8, 0.1], target: [0, 0, 0] },
  low:     { pos: [3, 0.3, 4], target: [0, 1.5, 0] },
};

function applyCamera(presetName) {
  const p = CAM_PRESETS[presetName] || CAM_PRESETS.medium;
  camera.position.set(...p.pos);
  controls.target.set(...p.target);
  controls.update();
}

// ---------- Capture ----------

function capture3D() {
  if (!renderer || !scene || !camera) return null;
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL('image/png');
}

// ---------- Grid toggle ----------

function toggleGrid(show) {
  if (gridHelper) gridHelper.visible = show;
}

// ---------- Global API ----------

window.Three3D = {
  init: initThree,
  addFigure,
  applyPose,
  applyCamera,
  capture: capture3D,
  toggleGrid,
  figureCount: () => figures.length,
  clear: () => {
    figures.forEach(f => scene.remove(f));
    figures = [];
    figureCounter = 0;
  },
};

// Auto-init when modal opens
const modal3d = document.getElementById('modal-3d');
if (modal3d) {
  const observer = new MutationObserver(() => {
    if (modal3d.style.display === 'flex' && !initialized) {
      setTimeout(initThree, 50);
    }
  });
  observer.observe(modal3d, { attributes: true, attributeFilter: ['style'] });
}
