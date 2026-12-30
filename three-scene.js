import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

let scene, camera, renderer, controls;
let gridHelper;
let roomGroup, propsGroup;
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
  scene.background = new THREE.Color(0x1a1a1a);

  const w = wrap.clientWidth || 800;
  const h = wrap.clientHeight || 500;

  camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 1000);
  camera.position.set(4, 3, 6);

  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(w, h);
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 1, 0);
  controls.update();

  // Lights — soft hemisphere + shadow-casting key + fill
  const hemi = new THREE.HemisphereLight(0xfff4e0, 0x404060, 0.6);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 0.6);
  key.position.set(5, 10, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -10;
  key.shadow.camera.right = 10;
  key.shadow.camera.top = 10;
  key.shadow.camera.bottom = -10;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xaaccff, 0.2);
  fill.position.set(-5, 3, -3);
  scene.add(fill);

  // Ground — receives shadows
  const groundGeo = new THREE.PlaneGeometry(20, 20);
  const groundMat = new THREE.MeshLambertMaterial({ color: 0x2a2a2a });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Grid
  gridHelper = new THREE.GridHelper(20, 20, 0xffd700, 0x444444);
  scene.add(gridHelper);

  // Room environment (walls)
  roomGroup = new THREE.Group();
  const wallMat = new THREE.MeshLambertMaterial({ color: 0x333344, side: THREE.DoubleSide });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(20, 6), wallMat);
  backWall.position.set(0, 3, -5);
  backWall.receiveShadow = true;
  roomGroup.add(backWall);
  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(10, 6), wallMat);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-5, 3, 0);
  leftWall.receiveShadow = true;
  roomGroup.add(leftWall);
  scene.add(roomGroup);

  // Props — simple table and chair
  propsGroup = new THREE.Group();
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x8b6914 });

  // Table
  const table = new THREE.Group();
  const topGeo = new THREE.BoxGeometry(1.2, 0.08, 0.8);
  const top = new THREE.Mesh(topGeo, woodMat);
  top.position.y = 0.75;
  top.castShadow = true;
  table.add(top);
  const legGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.75, 6);
  [[-0.5, -0.3], [0.5, -0.3], [-0.5, 0.3], [0.5, 0.3]].forEach(([x, z]) => {
    const leg = new THREE.Mesh(legGeo, woodMat);
    leg.position.set(x, 0.375, z);
    leg.castShadow = true;
    table.add(leg);
  });
  table.position.set(-1.5, 0, -1);
  propsGroup.add(table);

  // Chair
  const chair = new THREE.Group();
  const seatGeo = new THREE.BoxGeometry(0.5, 0.06, 0.5);
  const seat = new THREE.Mesh(seatGeo, woodMat);
  seat.position.y = 0.45;
  seat.castShadow = true;
  chair.add(seat);
  const backGeo = new THREE.BoxGeometry(0.5, 0.5, 0.06);
  const back = new THREE.Mesh(backGeo, woodMat);
  back.position.set(0, 0.7, -0.22);
  back.castShadow = true;
  chair.add(back);
  const chairLegGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.45, 6);
  [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]].forEach(([x, z]) => {
    const leg = new THREE.Mesh(chairLegGeo, woodMat);
    leg.position.set(x, 0.225, z);
    leg.castShadow = true;
    chair.add(leg);
  });
  chair.position.set(-0.5, 0, -1);
  propsGroup.add(chair);

  scene.add(propsGroup);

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
  const jointMat = new THREE.MeshLambertMaterial({ color: 0xc09060 });

  // Torso — tapered capsule
  const torsoGeo = new THREE.CapsuleGeometry(0.2, 0.45, 8, 16);
  const torso = new THREE.Mesh(torsoGeo, skinMat);
  torso.position.y = 1.1;
  group.add(torso);

  // Head — sphere with slight scale for a more human shape
  const headGeo = new THREE.SphereGeometry(0.14, 24, 24);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.y = 1.58;
  head.scale.set(0.9, 1.1, 0.95);
  group.add(head);

  // Neck
  const neckGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.1, 8);
  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.position.y = 1.43;
  group.add(neck);

  // Pelvis
  const pelvisGeo = new THREE.SphereGeometry(0.17, 16, 16);
  const pelvis = new THREE.Mesh(pelvisGeo, jointMat);
  pelvis.position.y = 0.82;
  pelvis.scale.set(1.1, 0.7, 0.9);
  group.add(pelvis);

  // Joint sphere helper
  function jointSphere(radius) {
    const geo = new THREE.SphereGeometry(radius, 12, 12);
    return new THREE.Mesh(geo, jointMat);
  }

  // Arms (upper + lower with elbow joint, grouped for posing)
  function makeArm(side) {
    const armGroup = new THREE.Group();
    armGroup.position.set(side * 0.28, 1.32, 0);

    // Shoulder joint
    const shoulder = jointSphere(0.08);
    armGroup.add(shoulder);

    const upperGeo = new THREE.CapsuleGeometry(0.055, 0.28, 4, 8);
    const upper = new THREE.Mesh(upperGeo, skinMat);
    upper.position.y = -0.19;
    armGroup.add(upper);

    const lowerGroup = new THREE.Group();
    lowerGroup.position.y = -0.38;

    // Elbow joint
    const elbow = jointSphere(0.06);
    lowerGroup.add(elbow);

    const lowerGeo = new THREE.CapsuleGeometry(0.045, 0.28, 4, 8);
    const lower = new THREE.Mesh(lowerGeo, skinMat);
    lower.position.y = -0.19;
    lowerGroup.add(lower);

    // Hand
    const handGeo = new THREE.SphereGeometry(0.06, 8, 8);
    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.y = -0.38;
    hand.scale.set(0.8, 1.2, 0.6);
    lowerGroup.add(hand);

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
    legGroup.position.set(side * 0.13, 0.82, 0);

    // Hip joint
    const hip = jointSphere(0.09);
    legGroup.add(hip);

    const upperGeo = new THREE.CapsuleGeometry(0.075, 0.32, 4, 8);
    const upper = new THREE.Mesh(upperGeo, skinMat);
    upper.position.y = -0.22;
    legGroup.add(upper);

    const lowerGroup = new THREE.Group();
    lowerGroup.position.y = -0.44;

    // Knee joint
    const knee = jointSphere(0.07);
    lowerGroup.add(knee);

    const lowerGeo = new THREE.CapsuleGeometry(0.06, 0.32, 4, 8);
    const lower = new THREE.Mesh(lowerGeo, skinMat);
    lower.position.y = -0.22;
    lowerGroup.add(lower);

    // Foot
    const footGeo = new THREE.BoxGeometry(0.1, 0.06, 0.22);
    const foot = new THREE.Mesh(footGeo, jointMat);
    foot.position.set(0, -0.42, 0.06);
    lowerGroup.add(foot);

    legGroup.add(lowerGroup);
    legGroup.userData.lower = lowerGroup;
    return legGroup;
  }

  const legL = makeLeg(1);
  const legR = makeLeg(-1);
  group.add(legL);
  group.add(legR);

  group.userData = { armL, armR, legL, legR, head, torso };
  group.traverse(obj => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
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

function toggleRoom(show) {
  if (roomGroup) roomGroup.visible = show;
}

function toggleProps(show) {
  if (propsGroup) propsGroup.visible = show;
}

// ---------- Global API ----------

window.Three3D = {
  init: initThree,
  addFigure,
  applyPose,
  applyCamera,
  capture: capture3D,
  toggleGrid,
  toggleRoom,
  toggleProps,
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
