/**
 * ColdBend Pro - 3D WebGL Pipe Visualization, Animation & STL/PNG Export Engine
 * Shares globals (state, dom, runCalculations, buildBinarySTLFromTriangles) with app.js.
 */
/* ==========================================================================
   3D WebGL Pipe Visualization (Mathematically Continuous C1 Curve)
   ========================================================================== */

let scene3D, camera3D, renderer3D, controls3D, gridHelper3D, lightRig3D, raycaster3D;
let pipeCenter3D = null; // pipe midpoint, applied to orbit target on tab switch only
// Single home framing for the 3D view (opening view; resets re-fit distance)
const CAM_HOME_POS = [0, 7, 18];
let pipeMesh3D = null;
let pipeInnerMesh3D = null;
let pipeCaps3D = [];
let mandrelMesh3D = null;
let seamLine3D = null;
let girthWeldMesh3D = null;
let pullMarkers3D = [];
let pullHitTargets3D = [];
let bendCurve3D = null; // { curve, len } of the last built 3D pipe
let machineGroup3D = null;
let treeBendGroup3D = null;
let secretKeyBuffer = '';
let animLowDetail = false;
const bendAnim = { active: false, playing: false, step: 0, total: 0, done: 0, timer: null };
const ANIM_PRESS_MS = 380;
const ANIM_GAP_MS = 220;
// Long pull lists play faster so a full run stays watchable (~12 s max)
function animStepInterval(total) {
  return Math.min(ANIM_PRESS_MS + ANIM_GAP_MS, Math.max(150, Math.round(12000 / Math.max(1, total))));
}
let is3DInitialized = false;
let is3DContextLost = false;
let resizeObserver3D = null;

// Helper for cross-browser canvas rounded rectangles (shared by 3D sprites & Easter Egg bubbles)
function drawCanvasRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}

function disposeObject3D(root) {
  if (!root) return;
  if (scene3D) scene3D.remove(root);
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  const collect = (obj) => {
    if (obj.geometry) geometries.add(obj.geometry);
    const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
    mats.forEach((mt) => {
      if (!mt) return;
      materials.add(mt);
      if (mt.map) textures.add(mt.map);
    });
  };
  if (typeof root.traverse === 'function') root.traverse(collect);
  else collect(root);
  textures.forEach((t) => { if (t && typeof t.dispose === 'function') t.dispose(); });
  materials.forEach((m) => { if (m && typeof m.dispose === 'function') m.dispose(); });
  geometries.forEach((g) => { if (g && typeof g.dispose === 'function') g.dispose(); });
}

function update3DGrid(isLight) {
  if (!scene3D) return;
  if (gridHelper3D) {
    disposeObject3D(gridHelper3D);
    gridHelper3D = null;
  }
  const c1 = isLight ? 0x94a3b8 : 0x1e293b;
  const c2 = isLight ? 0xcbd5e1 : 0x111827;
  // Grid follows the pipe length so long joints stay on a reference floor
  const gridSize = Math.ceil((state.length + 8) / 2) * 2;
  gridHelper3D = new THREE.GridHelper(gridSize, gridSize, c1, c2);
  gridHelper3D.position.y = -2.5;
  scene3D.add(gridHelper3D);
}

// Theme-reactive 3D light rig: keeps the pipe readable on both dark and
// light backgrounds (static lights washed out in light theme, looked flat in dark).
function tune3DLights(isLight) {
  if (!scene3D || !lightRig3D) return;
  const { ambient, key, rim, hemi } = lightRig3D;
  if (isLight) {
    scene3D.background = new THREE.Color(0xf1f5f9);
    ambient.intensity = 0.55;
    ambient.color.set(0xffffff);
    key.intensity = 1.15;
    key.color.set(0xfff7ed);
    rim.intensity = 0.35;
    rim.color.set(0xbae6fd);
    hemi.intensity = 0.45;
    hemi.color.set(0xffffff);
    hemi.groundColor.set(0x94a3b8);
    if (renderer3D) renderer3D.toneMappingExposure = 1.0;
  } else {
    scene3D.background = new THREE.Color(0x090d16);
    ambient.intensity = 0.75;
    ambient.color.set(0xdbeafe);
    key.intensity = 1.0;
    key.color.set(0x7dd3fc);
    rim.intensity = 0.55;
    rim.color.set(0xfbbf24);
    hemi.intensity = 0.5;
    hemi.color.set(0x8ab4ff);
    hemi.groundColor.set(0x0b0f19);
    if (renderer3D) renderer3D.toneMappingExposure = 1.12;
  }
}

let currentCameraPreset = 'iso';

function updateCameraPresetUI(presetName) {
  currentCameraPreset = presetName;
  const map = {
    iso: dom.btnCamIso,
    top: dom.btnCamTop,
    side: dom.btnCamSide,
    front: dom.btnCamFront
  };
  Object.keys(map).forEach((k) => {
    const btn = map[k];
    if (btn) {
      if (k === presetName) btn.classList.add('active');
      else btn.classList.remove('active');
    }
  });
}

function set3DCameraPreset(presetName) {
  if (!camera3D || !controls3D) return;
  const w = (dom.container3D && dom.container3D.clientWidth) || 800;
  const h = (dom.container3D && dom.container3D.clientHeight) || 480;
  const tanV = Math.tan((camera3D.fov * Math.PI) / 360);
  const dist = Math.max(10, (state.length / 2 + 2.5) / (tanV * (w / h)));
  const c = pipeCenter3D || { x: 0, y: 0, z: 0 };

  camera3D.up.set(0, 1, 0);

  if (presetName === 'top') {
    // Üstten (Plan Görünümü): Kuşbakışı Z aşağı, X sağa
    camera3D.up.set(0, 0, -1);
    controls3D.target.set(c.x, c.y, c.z);
    camera3D.position.set(c.x, c.y + dist * 1.15, c.z);
  } else if (presetName === 'side') {
    // Yandan (Profil / Kavis Görünümü): Y yukarı, X sağa
    controls3D.target.set(c.x, c.y, c.z);
    camera3D.position.set(c.x, c.y, c.z + dist * 1.15);
  } else if (presetName === 'front') {
    // Önden (Boru Ağzı / Kesit Görünümü): Boru ön ağzına doğru bakış
    const frontPt = bendCurve3D && bendCurve3D.curve ? bendCurve3D.curve.getPointAt(0) : { x: -state.length / 2, y: 0, z: 0 };
    controls3D.target.set(frontPt.x, frontPt.y, frontPt.z);
    const closeDist = Math.max(3.2, (state.od / 1000) * 4.8);
    camera3D.position.set(frontPt.x - closeDist, frontPt.y + closeDist * 0.22, frontPt.z);
  } else {
    // İzometrik (Varsayılan 3D)
    controls3D.target.set(c.x, c.y, c.z);
    const dir = new THREE.Vector3(1, 0.45, 1).normalize();
    camera3D.position.copy(controls3D.target).addScaledVector(dir, dist);
  }

  controls3D.update();
  camera3D.updateProjectionMatrix();
  updateCameraPresetUI(presetName);
}

// Fit the camera distance to the pipe length along the current view
// direction (orientation is preserved; only framing is corrected).
function frameCameraToPipe() {
  if (!camera3D || !controls3D) return;
  const w = (dom.container3D && dom.container3D.clientWidth) || 800;
  const h = (dom.container3D && dom.container3D.clientHeight) || 480;
  const tanV = Math.tan((camera3D.fov * Math.PI) / 360);
  const dist = Math.max(10, (state.length / 2 + 2.5) / (tanV * (w / h)));
  const c = pipeCenter3D || { x: 0, y: 0, z: 0 };
  controls3D.target.set(c.x, c.y, c.z);
  const dir = new THREE.Vector3().subVectors(camera3D.position, controls3D.target);
  if (dir.lengthSq() < 1e-6) dir.set(0, 0.4, 1);
  dir.normalize();
  camera3D.position.copy(controls3D.target).addScaledVector(dir, dist);
  controls3D.update();
}


function init3DScene() {
  if (is3DInitialized) return;
  
  const container = dom.container3D;
  const width = container.clientWidth || 800;
  const height = container.clientHeight || 480;
  
  if (typeof THREE === 'undefined') {
    dom.loading3D.innerHTML = '<span>Three.js kütüphanesi yüklenemedi.</span>';
    return;
  }
  
  const isLight = document.body.classList.contains('light-theme');
  scene3D = new THREE.Scene();
  scene3D.background = new THREE.Color(isLight ? 0xf8fafc : 0x090d16);
  
  // Camera setup
  camera3D = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
  camera3D.position.set(...CAM_HOME_POS);
  
  // Renderer setup (may throw when WebGL is unavailable)
  try {
    renderer3D = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch (err) {
    dom.loading3D.innerHTML = '<span>WebGL başlatılamadı — 3D görünüm kullanılamıyor.</span>';
    return;
  }
  renderer3D.setSize(width, height);
  renderer3D.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer3D.shadowMap.enabled = false;
  renderer3D.toneMapping = THREE.ACESFilmicToneMapping;
  renderer3D.domElement.style.display = 'block';
  container.appendChild(renderer3D.domElement);
  // The wrapper already carries role="img" + label; hide the raw canvas
  renderer3D.domElement.setAttribute('aria-hidden', 'true');

  // Canvas Pointer Picking for 3D Pull-Station Rings (Raycaster + Orbit Drag Guard)
  raycaster3D = typeof THREE.Raycaster !== 'undefined' ? new THREE.Raycaster() : null;
  let ptrDown3D = null;
  renderer3D.domElement.addEventListener('pointerdown', (e) => {
    if (e.button === 0) {
      ptrDown3D = { x: e.clientX, y: e.clientY };
    }
    if (typeof hideStationTooltip === 'function') hideStationTooltip();
  });
  renderer3D.domElement.addEventListener('pointermove', (e) => {
    if (e.buttons !== 0) {
      if (typeof hideStationTooltip === 'function') hideStationTooltip();
      renderer3D.domElement.style.cursor = '';
      return;
    }
    const step = pickPullStep3DAtClientPos(e.clientX, e.clientY);
    if (step !== null) {
      renderer3D.domElement.style.cursor = 'pointer';
      if (typeof showStationTooltip === 'function') showStationTooltip(e.clientX, e.clientY, step);
    } else {
      renderer3D.domElement.style.cursor = '';
      if (typeof hideStationTooltip === 'function') hideStationTooltip();
    }
  });
  renderer3D.domElement.addEventListener('pointerleave', () => {
    renderer3D.domElement.style.cursor = '';
    if (typeof hideStationTooltip === 'function') hideStationTooltip();
  });
  renderer3D.domElement.addEventListener('pointerup', (e) => {
    if (e.button !== 0 || !ptrDown3D) return;
    const dist = Math.hypot(e.clientX - ptrDown3D.x, e.clientY - ptrDown3D.y);
    ptrDown3D = null;
    if (dist >= 6) return;
    const step = pickPullStep3DAtClientPos(e.clientX, e.clientY);
    if (step !== null && typeof selectPull === 'function') {
      if (typeof hideStationTooltip === 'function') hideStationTooltip();
      selectPull(selectedPullIndex === step ? null : step);
    }
  });

  // WebGL Context Loss / Restore Recovery
  renderer3D.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    is3DContextLost = true;
    if (dom.loading3D) {
      dom.loading3D.style.display = 'flex';
      dom.loading3D.textContent = 'WebGL grafik bağlamı geçici olarak kesildi — yeniden yükleniyor…';
    }
  });
  renderer3D.domElement.addEventListener('webglcontextrestored', () => {
    is3DContextLost = false;
    if (dom.loading3D) dom.loading3D.style.display = 'none';
    onWindowResize3D();
    if (dom.view3D && dom.view3D.classList.contains('active')) {
      update3DPipe(runCalculations());
    }
  });
  
  // OrbitControls
  if (typeof THREE.OrbitControls !== 'undefined') {
    controls3D = new THREE.OrbitControls(camera3D, renderer3D.domElement);
    controls3D.enableDamping = true;
    controls3D.dampingFactor = 0.05;
    controls3D.maxDistance = 50;
    controls3D.minDistance = 3;
    controls3D.target.set(0, 0, 0);
    controls3D.autoRotate = false;
    controls3D.autoRotateSpeed = 2.0;

    // Only allow wheel zoom in 3D canvas when Ctrl or Cmd is held (or pinch-zoom);
    // otherwise allow the mouse roller to scroll the page naturally without trapping the user
    renderer3D.domElement.addEventListener('wheel', (e) => {
      controls3D.enableZoom = Boolean(e.ctrlKey || e.metaKey);
    }, { capture: true, passive: true });
  }
  
  // Lighting (theme-reactive rig; tuned per theme by tune3DLights)
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
  scene3D.add(ambientLight);

  const dirLight1 = new THREE.DirectionalLight(0x38bdf8, 0.9);
  dirLight1.position.set(10, 20, 15);
  scene3D.add(dirLight1);

  const dirLight2 = new THREE.DirectionalLight(0xffffff, 0.4);
  dirLight2.position.set(-15, -10, -10);
  scene3D.add(dirLight2);

  const hemiLight = new THREE.HemisphereLight(0x8ab4ff, 0x0b0f19, 0.5);
  hemiLight.position.set(0, 12, 0);
  scene3D.add(hemiLight);

  lightRig3D = { ambient: ambientLight, key: dirLight1, rim: dirLight2, hemi: hemiLight };
  tune3DLights(isLight);
  
  // Floor Reference Grid
  update3DGrid(isLight);
  
  dom.loading3D.style.display = 'none';
  is3DInitialized = true;
  
  // Animation Loop (skips GPU work while the 3D tab is hidden or context lost)
  function animate() {
    requestAnimationFrame(animate);
    if (is3DContextLost || document.hidden || !dom.view3D.classList.contains('active')) return;
    tick3DAmbientEffects((typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001);
    if (controls3D) controls3D.update();
    renderer3D.render(scene3D, camera3D);
  }
  animate();
  
  // Resize Handlers (window + container ResizeObserver)
  window.addEventListener('resize', onWindowResize3D);
  if (typeof ResizeObserver !== 'undefined' && !resizeObserver3D) {
    resizeObserver3D = new ResizeObserver(() => onWindowResize3D());
    resizeObserver3D.observe(container);
  }
}

function onWindowResize3D() {
  if (!is3DInitialized || !renderer3D || is3DContextLost) return;
  const container = dom.container3D;
  if (!container || container.clientWidth <= 0 || container.clientHeight <= 0) return;
  const width = container.clientWidth;
  const height = container.clientHeight;
  camera3D.aspect = width / height;
  camera3D.updateProjectionMatrix();
  renderer3D.setSize(width, height);
}

function toggle3DFullscreen() {
  const elem = dom.container3D;
  if (!elem) return;
  if (!document.fullscreenElement && !document.webkitFullscreenElement) {
    if (elem.requestFullscreen) {
      elem.requestFullscreen();
    } else if (elem.webkitRequestFullscreen) {
      elem.webkitRequestFullscreen();
    }
  } else {
    if (document.exitFullscreen) {
      document.exitFullscreen();
    } else if (document.webkitExitFullscreen) {
      document.webkitExitFullscreen();
    }
  }
}

function handleFullscreenChange() {
  const isFull = !!(document.fullscreenElement || document.webkitFullscreenElement);
  if (dom.btn3dFullscreen) {
    dom.btn3dFullscreen.textContent = isFull ? '✕ Küçült' : '⛶ Tam Ekran';
    dom.btn3dFullscreen.setAttribute('aria-pressed', String(isFull));
  }
  setTimeout(onWindowResize3D, 60);
}

document.addEventListener('fullscreenchange', handleFullscreenChange);
document.addEventListener('webkitfullscreenchange', handleFullscreenChange);

function export3DSnapshot() {
  if (!is3DInitialized || !renderer3D || !scene3D || !camera3D) return;
  renderer3D.render(scene3D, camera3D);
  const srcCanvas = renderer3D.domElement;
  const safePipeNo = (state.pipeNo || 'Boru').toString().replace(/[^a-zA-Z0-9_\-]/g, '_');
  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `ColdBend_3D_${safePipeNo}_${dateStr}.png`;

  try {
    const calc = runCalculations();
    const bannerH = Math.max(76, Math.round(srcCanvas.height * 0.11));
    const outCanvas = document.createElement('canvas');
    outCanvas.width = srcCanvas.width;
    outCanvas.height = srcCanvas.height + bannerH;
    const ctx = outCanvas.getContext('2d');
    if (ctx) {
      const isLight = document.body.classList.contains('light-theme');
      ctx.drawImage(srcCanvas, 0, 0);
      ctx.fillStyle = isLight ? '#f8fafc' : '#0b0f19';
      ctx.fillRect(0, srcCanvas.height, outCanvas.width, bannerH);
      ctx.strokeStyle = calc.overallPass ? '#10b981' : '#ef4444';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, srcCanvas.height);
      ctx.lineTo(outCanvas.width, srcCanvas.height);
      ctx.stroke();

      const pad = Math.max(16, Math.round(outCanvas.width * 0.018));
      const fTitle = Math.max(13, Math.round(bannerH * 0.23));
      const fSub = Math.max(11, Math.round(bannerH * 0.19));
      const badgeW = Math.max(140, Math.round(outCanvas.width * 0.14));
      const badgeH = Math.round(bannerH * 0.56);
      const bx = outCanvas.width - badgeW - pad;
      const by = srcCanvas.height + Math.round((bannerH - badgeH) / 2);
      const textMaxW = Math.max(120, bx - pad * 2);

      ctx.fillStyle = isLight ? '#0f172a' : '#f8fafc';
      ctx.font = `700 ${fTitle}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(
        `${state.projectName || 'ColdBend Pro'} • ${state.chainageKP || '-'} • Boru: ${state.pipeNo || '-'} (${state.npsLabel} / ${state.od}×${state.t_nom} mm)`,
        pad,
        srcCanvas.height + Math.round(bannerH * 0.42),
        textMaxW
      );

      ctx.fillStyle = isLight ? '#334155' : '#94a3b8';
      ctx.font = `600 ${fSub}px monospace`;
      ctx.fillText(
        `Hedef: ${state.targetAngle.toFixed(2)}° | Makine: ${calc.machineAngleDeg.toFixed(2)}° | R: ${calc.r_bend_m.toFixed(2)} m (${state.radiusMultiplier}D) | ${calc.numPulls} Paso | ${calc.stdCriteria.badgeName}`,
        pad,
        srcCanvas.height + Math.round(bannerH * 0.78),
        textMaxW
      );

      const badgeTextMaxW = Math.max(40, badgeW - 12);
      ctx.fillStyle = calc.overallPass ? '#10b981' : '#ef4444';
      ctx.fillRect(bx, by, badgeW, badgeH);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = `800 ${fTitle}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(calc.overallPass ? 'KABUL' : 'RET', bx + badgeW / 2, by + Math.round(badgeH * 0.48), badgeTextMaxW);
      ctx.font = `600 ${Math.max(10, fSub - 2)}px monospace`;
      ctx.fillText(`v${APP_VERSION} • ${dateStr}`, bx + badgeW / 2, by + Math.round(badgeH * 0.82), badgeTextMaxW);

      outCanvas.toBlob((blob) => { if (blob) triggerDownload(blob, filename); }, 'image/png');
      return;
    }
  } catch (err) {
    /* fallback to raw WebGL canvas */
  }

  srcCanvas.toBlob((blob) => {
    if (blob) triggerDownload(blob, filename);
  }, 'image/png');
}

function extractTrianglesFromObject3D(obj, scale = 1000) {
  const triangles = [];
  if (!obj || typeof THREE === 'undefined') return triangles;
  obj.updateMatrixWorld(true);
  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  const vc = new THREE.Vector3();

  obj.traverse((child) => {
    if (!child.isMesh || !child.geometry) return;
    const geom = child.geometry;
    const pos = geom.attributes && geom.attributes.position;
    if (!pos) return;
    const mat = child.matrixWorld;
    const idx = geom.index;
    const flip = Boolean(child.userData && child.userData.stlFlipWinding) !== (mat.determinant() < 0);

    const pushTri = (ia, ib, ic) => {
      va.fromBufferAttribute(pos, ia).applyMatrix4(mat).multiplyScalar(scale);
      vb.fromBufferAttribute(pos, ib).applyMatrix4(mat).multiplyScalar(scale);
      vc.fromBufferAttribute(pos, ic).applyMatrix4(mat).multiplyScalar(scale);
      if (flip) {
        triangles.push([va.x, va.y, va.z, vc.x, vc.y, vc.z, vb.x, vb.y, vb.z]);
      } else {
        triangles.push([va.x, va.y, va.z, vb.x, vb.y, vb.z, vc.x, vc.y, vc.z]);
      }
    };

    if (idx) {
      for (let i = 0; i + 2 < idx.count; i += 3) {
        pushTri(idx.getX(i), idx.getX(i + 1), idx.getX(i + 2));
      }
    } else {
      for (let i = 0; i + 2 < pos.count; i += 3) {
        pushTri(i, i + 1, i + 2);
      }
    }
  });

  return triangles;
}

function export3DToSTL() {
  if (!is3DInitialized && dom.view3D && dom.view3D.classList.contains('active')) {
    init3DScene();
  }
  if (bendAnim.active) {
    stopBendAnimation(true, false);
  }
  if (is3DInitialized && !pipeMesh3D) {
    update3DPipe(runCalculations());
  }
  if (!is3DInitialized || !pipeMesh3D) {
    if (typeof showToast === 'function') {
      showToast('3D STL indirmek için önce "3D Görünüm" sekmesini açın.', 'warn');
    }
    return;
  }
  const targets = [pipeMesh3D, pipeInnerMesh3D, ...(pipeCaps3D || [])].filter(
    (m) => m && m.isMesh && !(m.userData && m.userData.excludeFromSTL)
  );
  const triangles = [];
  targets.forEach((m) => {
    triangles.push(...extractTrianglesFromObject3D(m, 1000));
  });
  if (triangles.length === 0) return;

  const safePipeNo = (state.pipeNo || 'Boru').toString().replace(/[^a-zA-Z0-9_\-]/g, '_');
  const dateStr = new Date().toISOString().slice(0, 10);
  const header = `ColdBend Pro v${APP_VERSION} | ${safePipeNo} | OD ${state.od}mm | ${state.targetAngle.toFixed(1)}deg`;
  const stlBytes = buildBinarySTLFromTriangles(triangles, header);
  const blob = new Blob([stlBytes], { type: 'application/octet-stream' });
  triggerDownload(blob, `ColdBend_3D_CAD_${safePipeNo}_${dateStr}.stl`);
}

function toggle3DAutoRotate() {
  if (!controls3D) return;
  controls3D.autoRotate = !controls3D.autoRotate;
  if (dom.btn3dAutoRotate) {
    dom.btn3dAutoRotate.setAttribute('aria-pressed', String(controls3D.autoRotate));
    dom.btn3dAutoRotate.classList.toggle('active', controls3D.autoRotate);
    dom.btn3dAutoRotate.textContent = controls3D.autoRotate ? '⏸ Döndürmeyi Durdur' : '🔄 360° Döndür';
  }
}

function pickPullStep3DAtClientPos(clientX, clientY) {
  if (!is3DInitialized || !renderer3D || !camera3D || !raycaster3D || !dom.view3D || !dom.view3D.classList.contains('active') || bendAnim.active) {
    return null;
  }
  const targets = pullHitTargets3D.length > 0 ? pullHitTargets3D : pullMarkers3D;
  if (!targets || targets.length === 0) return null;
  const rect = renderer3D.domElement.getBoundingClientRect();
  if (!rect || rect.width <= 0 || rect.height <= 0) return null;
  camera3D.updateMatrixWorld();
  targets.forEach((t) => t.updateMatrixWorld());
  const ndc = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1
  );
  raycaster3D.setFromCamera(ndc, camera3D);
  const hits = raycaster3D.intersectObjects(targets, false);
  const step = hits.length > 0 && hits[0].object && hits[0].object.userData ? hits[0].object.userData.pullStep : null;
  return Number.isInteger(step) ? step : null;
}

function update3DPipe(calc, angleOverrideDeg = null) {
  if (!is3DInitialized) {
    if (dom.view3D.classList.contains('active')) {
      init3DScene();
    } else {
      return;
    }
  }
  if (!is3DInitialized || !scene3D || typeof THREE === 'undefined') return;

  // Perf: skip rebuild while 3D tab is hidden.
  // Tab switch (tab3D handler) already calls update3DPipe after activating view3D.
  if (!dom.view3D.classList.contains('active')) return;
  
  // Free GPU buffers of the previous rebuild (slider drags rebuild often)
  disposeObject3D(pipeMesh3D);
  disposeObject3D(pipeInnerMesh3D);
  disposeObject3D(mandrelMesh3D);
  disposeObject3D(seamLine3D);
  disposeObject3D(girthWeldMesh3D);
  (pipeCaps3D || []).forEach(disposeObject3D);
  pipeCaps3D = [];
  (pullMarkers3D || []).forEach(disposeObject3D);
  pullMarkers3D = [];
  (pullHitTargets3D || []).forEach(disposeObject3D);
  pullHitTargets3D = [];
  pipeMesh3D = pipeInnerMesh3D = mandrelMesh3D = seamLine3D = girthWeldMesh3D = null;
  
  // Geometry parameters
  const totalLength = state.length;
  const t1 = state.tangent1;
  const t2 = state.tangent2;
  // Manual inputs reshape the model: bend zone starts at the pull start
  // (centered when Lt1 == Lt2); rear straight fills the realized length.
  const pbStart = calc.pullStartM;
  const r_bend = calc.r_bend_m;
  const thetaRad = ((angleOverrideDeg != null ? angleOverrideDeg : state.targetAngle) * Math.PI) / 180;
  const t2draw3D = Math.max(t2, state.length - pbStart - r_bend * thetaRad);

  // Pipe outer radius in 3D coordinate units (1m = 1 unit)
  const pipeRadius = (state.od / 1000) / 2;
  
  // Center the overall pipe symmetrically around origin (0, 0, 0)
  const startX = -totalLength / 2;
  
  // Mathematically Continuous C1 Curve Points
  const curvePoints = [];
  let arcStartIndex = 0;
  let arcEndIndex = 0;
  let x_pc = 0;
  let pt_last = null;
  const activeBendType = state.isTreeBendMode ? 'sidebend_right' : state.bendType;

  const isFeedThrough = bendAnim.active || state.isTreeBendMode;

  if (isFeedThrough) {
    // KINEMATIC REALISM: Stationary Bending Machine / Fixed Tree at (0,0,0) & Feed-Through Pipe
    // Pipe feeds from -X into machine die / tree contact at (0,0,0). Bent arc emerges into +X, +Z.
    const kStep = state.isTreeBendMode && !bendAnim.active
      ? calc.numPulls
      : Math.max(1, Math.min(calc.numPulls, bendAnim.step || 1));
    const s_k = pbStart + kStep * calc.pullStepPitch; // distance from front tip to active pull station
    const l_arc_k = kStep * calc.pullStepPitch;       // realized bent arc length so far
    const l_rear = Math.max(0, totalLength - s_k);    // unbent tail behind the die

    // Tangent direction vectors at arc exit
    let dirX = Math.cos(thetaRad);
    let dirY = 0;
    let dirZ = 0;
    if (activeBendType === 'overbend') {
      dirY = Math.sin(thetaRad);
    } else if (activeBendType === 'sagbend') {
      dirY = -Math.sin(thetaRad);
    } else if (activeBendType === 'sidebend_right') {
      dirZ = Math.sin(thetaRad);
    } else if (activeBendType === 'sidebend_left') {
      dirZ = -Math.sin(thetaRad);
    } else { // compound
      const rollRad = (state.compoundRollAngle || 45) * Math.PI / 180;
      const vSign = state.compoundVertDir === 'sagbend' ? -1 : 1;
      const hSign = state.compoundHoriDir === 'left' ? -1 : 1;
      dirY = Math.sin(thetaRad) * Math.sin(rollRad) * vSign;
      dirZ = Math.sin(thetaRad) * Math.cos(rollRad) * hSign;
    }

    // Arc tip coordinate (where front tangent attaches)
    const arcTipX = thetaRad > 1e-6 ? r_bend * Math.sin(thetaRad) : l_arc_k;
    const arcDefl = thetaRad > 1e-6 ? r_bend * (1 - Math.cos(thetaRad)) : 0;
    let arcTipY = 0, arcTipZ = 0;
    if (activeBendType === 'overbend') arcTipY = arcDefl;
    else if (activeBendType === 'sagbend') arcTipY = -arcDefl;
    else if (activeBendType === 'sidebend_right') arcTipZ = arcDefl;
    else if (activeBendType === 'sidebend_left') arcTipZ = -arcDefl;
    else {
      const rollRad = (state.compoundRollAngle || 45) * Math.PI / 180;
      const vSign = state.compoundVertDir === 'sagbend' ? -1 : 1;
      const hSign = state.compoundHoriDir === 'left' ? -1 : 1;
      arcTipY = arcDefl * Math.sin(rollRad) * vSign;
      arcTipZ = arcDefl * Math.cos(rollRad) * hSign;
    }

    // --- 1. FRONT TANGENT (from front tip s=0 to start of arc s=pbStart) ---
    const numStepsT1 = 16;
    for (let i = 0; i <= numStepsT1; i++) {
      const fraction = i / numStepsT1;
      const distFromArc = pbStart * (1 - fraction); // i=0 is front tip, i=numStepsT1 is arc attachment
      const x = arcTipX + distFromArc * dirX;
      const y = arcTipY + distFromArc * dirY;
      const z = arcTipZ + distFromArc * dirZ;
      curvePoints.push(new THREE.Vector3(x, y, z));
    }

    // --- 2. BENT CIRCULAR ARC (from arc attachment down to the die at 0,0,0) ---
    arcStartIndex = curvePoints.length - 1;
    const numStepsArc = 40;
    for (let i = 1; i <= numStepsArc; i++) {
      const fraction = i / numStepsArc;
      const phi = thetaRad * (1 - fraction); // fraction 0 is arcTip, fraction 1 is die (phi=0)
      const dx = thetaRad > 1e-6 ? r_bend * Math.sin(phi) : l_arc_k * (1 - fraction);
      const defl = thetaRad > 1e-6 ? r_bend * (1 - Math.cos(phi)) : 0;
      let curX = dx;
      let curY = 0;
      let curZ = 0;
      if (activeBendType === 'overbend') curY = defl;
      else if (activeBendType === 'sagbend') curY = -defl;
      else if (activeBendType === 'sidebend_right') curZ = defl;
      else if (activeBendType === 'sidebend_left') curZ = -defl;
      else {
        const rollRad = (state.compoundRollAngle || 45) * Math.PI / 180;
        const vSign = state.compoundVertDir === 'sagbend' ? -1 : 1;
        const hSign = state.compoundHoriDir === 'left' ? -1 : 1;
        curY = defl * Math.sin(rollRad) * vSign;
        curZ = defl * Math.cos(rollRad) * hSign;
      }
      curvePoints.push(new THREE.Vector3(curX, curY, curZ));
    }
    arcEndIndex = curvePoints.length - 1; // at (0, 0, 0) die
    pt_last = curvePoints[arcStartIndex];
    x_pc = 0;

    // --- 3. UNBENT REAR PIPE (straight line extending backwards along -X from die) ---
    const numStepsT2 = 20;
    for (let i = 1; i <= numStepsT2; i++) {
      const fraction = i / numStepsT2;
      const x = -l_rear * fraction; // extends from 0 to -l_rear
      curvePoints.push(new THREE.Vector3(x, 0, 0));
    }

  } else {
    // STANDARD / STATIC PIPE REPRESENTATION (Centered at startX = -totalLength / 2)
    // --- 1. FRONT TANGENT (Straight line along +X at Y=0, Z=0) ---
    const numStepsT1 = 16;
    for (let i = 0; i <= numStepsT1; i++) {
      const fraction = i / numStepsT1;
      const x = startX + pbStart * fraction;
      curvePoints.push(new THREE.Vector3(x, 0, 0));
    }
    
    // Point of Curvature (PC)
    x_pc = startX + pbStart;
    
    // --- 2. BENT CIRCULAR ARC (Smooth C1 tangency starting at PC) ---
    const numStepsArc = 40;
    arcStartIndex = curvePoints.length - 1;
    
    for (let i = 1; i <= numStepsArc; i++) {
      const fraction = i / numStepsArc;
      const phi = thetaRad * fraction;
      const dx = r_bend * Math.sin(phi);
      const defl = r_bend * (1 - Math.cos(phi));
      
      let curX = x_pc + dx;
      let curY = 0;
      let curZ = 0;
      
      if (activeBendType === 'overbend') {
        curY = defl; // Upward arch
      } else if (activeBendType === 'sagbend') {
        curY = -defl; // Downward dip
      } else if (activeBendType === 'sidebend_right') {
        curZ = defl; // Horizontal right
      } else if (activeBendType === 'sidebend_left') {
        curZ = -defl; // Horizontal left
      } else { // compound
        const rollRad = (state.compoundRollAngle || 45) * Math.PI / 180;
        const vSign = state.compoundVertDir === 'sagbend' ? -1 : 1;
        const hSign = state.compoundHoriDir === 'left' ? -1 : 1;
        curY = defl * Math.sin(rollRad) * vSign;
        curZ = defl * Math.cos(rollRad) * hSign;
      }
      curvePoints.push(new THREE.Vector3(curX, curY, curZ));
    }
    
    arcEndIndex = curvePoints.length - 1;
    pt_last = curvePoints[arcEndIndex];
    
    // --- 3. REAR TANGENT (Straight line continuing along tangent vector) ---
    const numStepsT2 = 16;
    let dirX = Math.cos(thetaRad);
    let dirY = 0;
    let dirZ = 0;
    if (activeBendType === 'overbend') {
      dirY = Math.sin(thetaRad);
    } else if (activeBendType === 'sagbend') {
      dirY = -Math.sin(thetaRad);
    } else if (activeBendType === 'sidebend_right') {
      dirZ = Math.sin(thetaRad);
    } else if (activeBendType === 'sidebend_left') {
      dirZ = -Math.sin(thetaRad);
    } else { // compound
      const rollRad = (state.compoundRollAngle || 45) * Math.PI / 180;
      const vSign = state.compoundVertDir === 'sagbend' ? -1 : 1;
      const hSign = state.compoundHoriDir === 'left' ? -1 : 1;
      dirY = Math.sin(thetaRad) * Math.sin(rollRad) * vSign;
      dirZ = Math.sin(thetaRad) * Math.cos(rollRad) * hSign;
    }
    
    for (let i = 1; i <= numStepsT2; i++) {
      const fraction = i / numStepsT2;
      const x = pt_last.x + t2draw3D * fraction * dirX;
      const y = pt_last.y + t2draw3D * fraction * dirY;
      const z = pt_last.z + t2draw3D * fraction * dirZ;
      curvePoints.push(new THREE.Vector3(x, y, z));
    }
  }
  
  // Build smooth 3D spline curve
  const pipeCurve = new THREE.CatmullRomCurve3(curvePoints);
  
  // Tube Geometry with vertex colors for stress visualization
  // (low detail while the bend animation rebuilds every step)
  const tubularSegments = animLowDetail ? 56 : 140;
  const radialSegments = animLowDetail ? 14 : 32;
  const pipeGeom = new THREE.TubeGeometry(pipeCurve, tubularSegments, pipeRadius, radialSegments, false);
  
  // Fiber stress gradient (intrados/extrados): sigma = E*y/R, epsilon = y/R.
  // q = signed fiber coordinate in [-1, +1] measured from the bend neutral
  // plane along the deflection direction (extrados +, intrados -). Tangents
  // stay neutral; the bend zone blends in with a smoothstep feather.
  // (Elastic fiber theory; in reality limited by yielding — pass/fail stays
  // with the thinning/ovality checks. Core formulas untouched.)
  const E_MOD = 207000; // MPa, steel
  const odM = state.od / 1000;
  const bendDir = (() => {
    if (activeBendType === 'overbend') return { x: 0, y: 1, z: 0 };
    if (activeBendType === 'sagbend') return { x: 0, y: -1, z: 0 };
    if (activeBendType === 'sidebend_right') return { x: 0, y: 0, z: 1 };
    if (activeBendType === 'sidebend_left') return { x: 0, y: 0, z: -1 };
    const rollRad = (state.compoundRollAngle || 45) * Math.PI / 180;
    const vSign = state.compoundVertDir === 'sagbend' ? -1 : 1;
    const hSign = state.compoundHoriDir === 'left' ? -1 : 1;
    return { x: 0, y: Math.sin(rollRad) * vSign, z: Math.cos(rollRad) * hSign };
  })();
  const arcPts = [];
  for (let k = arcStartIndex; k <= arcEndIndex; k++) {
    const p = curvePoints[k];
    arcPts.push(p.x, p.y, p.z);
  }
  const arcCount = arcPts.length / 3;
  const x_arc_min = Math.min(x_pc, pt_last.x);
  const x_arc_max = Math.max(x_pc, pt_last.x);
  const spanX = Math.max(x_arc_max - x_arc_min, 1e-9);
  const feather = Math.max(spanX * 0.06, 1e-9);
  const themeIsLight = document.body.classList.contains('light-theme');
  // Neutral steel base (theme-aware so tangents read on both backgrounds)
  const nR = themeIsLight ? 0.40 : 0.52;
  const nG = themeIsLight ? 0.47 : 0.59;
  const nB = themeIsLight ? 0.56 : 0.68;
  // Gradient poles: tension (extrados) red, compression (intrados) blue
  const tR = 0.93, tG = 0.26, tB = 0.26;
  const cR = 0.24, cG = 0.52, cB = 0.95;

  const count = pipeGeom.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const pos = pipeGeom.attributes.position;

  for (let i = 0; i < count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);

    // Bend-zone mask with feathered edges (0 on tangents, 1 inside arc)
    let m = 0;
    if (spanX > 1e-9 && vx >= x_arc_min && vx <= x_arc_max) {
      const edge = Math.min(vx - x_arc_min, x_arc_max - vx) / feather;
      const f = Math.min(1, edge);
      m = f * f * (3 - 2 * f);
    }

    let q = 0;
    if (m > 0 && arcCount > 0 && pipeRadius > 1e-12) {
      // Nearest arc centerline point -> radial fiber direction
      let best = Infinity, bx = 0, by = 0, bz = 0;
      for (let a = 0; a < arcCount; a++) {
        const dx = vx - arcPts[a * 3];
        const dy = vy - arcPts[a * 3 + 1];
        const dz = vz - arcPts[a * 3 + 2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < best) { best = d2; bx = dx; by = dy; bz = dz; }
      }
      q = - (bx * bendDir.x + by * bendDir.y + bz * bendDir.z) / pipeRadius;
      if (q > 1) q = 1;
      else if (q < -1) q = -1;
      q *= m;
    }

    const mag = Math.pow(Math.abs(q), 0.8);
    if (q >= 0) {
      colors[i * 3] = nR + (tR - nR) * mag;
      colors[i * 3 + 1] = nG + (tG - nG) * mag;
      colors[i * 3 + 2] = nB + (tB - nB) * mag;
    } else {
      colors[i * 3] = nR + (cR - nR) * mag;
      colors[i * 3 + 1] = nG + (cG - nG) * mag;
      colors[i * 3 + 2] = nB + (cB - nB) * mag;
    }
  }
  pipeGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  // Extreme fiber values for the 3D legend and 3D surface callouts (elastic theory)
  let epsMax = 0, sigMax = 0;
  if (r_bend > 1e-9 && odM > 0) {
    epsMax = (odM / 2) / r_bend; // strain at outer fiber
    sigMax = E_MOD * epsMax;     // MPa, elastic fiber stress
    const extTxt = `ε +${(epsMax * 100).toFixed(2)}% · σ ≈ +${sigMax.toFixed(0)} MPa`;
    const intTxt = `ε −${(epsMax * 100).toFixed(2)}% · σ ≈ −${sigMax.toFixed(0)} MPa`;
    if (dom.legend3DValueExt) dom.legend3DValueExt.textContent = spanX > 1e-9 ? extTxt : '—';
    if (dom.legend3DValueInt) dom.legend3DValueInt.textContent = spanX > 1e-9 ? intTxt : '—';
  } else {
    if (dom.legend3DValueExt) dom.legend3DValueExt.textContent = '—';
    if (dom.legend3DValueInt) dom.legend3DValueInt.textContent = '—';
  }

  const tNom = state.t_nom || 14.3;

  // Update wall thickness display in legend
  if (dom.legend3DValueWt) {
    const idVal = Math.max(0, state.od - 2 * tNom);
    const dtVal = tNom > 0 ? (state.od / tNom).toFixed(1) : '—';
    dom.legend3DValueWt.textContent = `t ${tNom.toFixed(1)} mm · ID ${idVal.toFixed(1)} mm (D/t: ${dtVal})`;
  }

  // When the internal mandrel is shown, fade the shell so the green
  // mandrel inside the opaque tube actually becomes visible.
  const mandrelShown = state.useMandrel && state.mandrelVisible3D;
  const coatType = state.coatingType || '3lpe';
  const coatMetal = coatType === 'bare' ? 0.72 : (coatType === 'fbe' ? 0.25 : 0.18);
  const coatRough = coatType === 'bare' ? 0.28 : (coatType === 'fbe' ? 0.50 : 0.56);
  const pipeMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    metalness: coatMetal,
    roughness: coatRough,
    wireframe: false,
    transparent: mandrelShown,
    opacity: mandrelShown ? 0.45 : 1.0
  });
  
  pipeMesh3D = new THREE.Mesh(pipeGeom, pipeMaterial);
  scene3D.add(pipeMesh3D);

  // --- Real Hollow Pipe Geometry: Inner Bore Tube & Annular Wall End Caps ---
  const wtM = tNom / 1000;
  const innerRadius = Math.max(0.001, pipeRadius - wtM);
  const pipeInnerGeom = new THREE.TubeGeometry(pipeCurve, tubularSegments, innerRadius, radialSegments, false);
  const pipeInnerMat = new THREE.MeshStandardMaterial({
    color: themeIsLight ? 0x1e293b : 0x0f172a,
    metalness: 0.65,
    roughness: 0.55,
    side: THREE.BackSide,
    transparent: mandrelShown,
    opacity: mandrelShown ? 0.30 : 1.0
  });
  pipeInnerMesh3D = new THREE.Mesh(pipeInnerGeom, pipeInnerMat);
  pipeInnerMesh3D.userData.stlFlipWinding = true;
  scene3D.add(pipeInnerMesh3D);

  // Annular Cut Faces at both pipe ends (front u=0 and rear u=1)
  const endFaceMat = new THREE.MeshStandardMaterial({
    color: themeIsLight ? 0x475569 : 0x334155,
    metalness: 0.8,
    roughness: 0.32,
    side: THREE.DoubleSide
  });

  const ptStart = pipeCurve.getPointAt(0);
  const tangStart = pipeCurve.getTangentAt(0).normalize();
  const ringGeomStart = new THREE.RingGeometry(innerRadius, pipeRadius, radialSegments);
  const qStart = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangStart);
  const capStart = new THREE.Mesh(ringGeomStart, endFaceMat);
  capStart.position.copy(ptStart);
  capStart.quaternion.copy(qStart);
  capStart.userData.stlFlipWinding = true;
  scene3D.add(capStart);
  pipeCaps3D.push(capStart);

  const ptEnd = pipeCurve.getPointAt(1);
  const tangEnd = pipeCurve.getTangentAt(1).normalize();
  const ringGeomEnd = new THREE.RingGeometry(innerRadius, pipeRadius, radialSegments);
  const qEnd = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangEnd);
  const capEnd = new THREE.Mesh(ringGeomEnd, endFaceMat);
  capEnd.position.copy(ptEnd);
  capEnd.quaternion.copy(qEnd);
  scene3D.add(capEnd);
  pipeCaps3D.push(capEnd);

  // Machined 30° Bright Steel Weld Bevel Rings at Front & Rear Ends (Visual only; excluded from STL)
  const bevelMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.92,
    roughness: 0.18
  });
  const bevelLen = Math.max(0.012, Math.min(0.04, wtM * 1.4));
  const bevelGeom = new THREE.CylinderGeometry(innerRadius, pipeRadius * 1.004, bevelLen, radialSegments, 1, true);
  bevelGeom.rotateX(Math.PI / 2);

  const bevStart = new THREE.Mesh(bevelGeom, bevelMat);
  bevStart.position.copy(ptStart).addScaledVector(tangStart, -bevelLen * 0.42);
  bevStart.quaternion.copy(qStart);
  bevStart.userData.excludeFromSTL = true;
  scene3D.add(bevStart);
  pipeCaps3D.push(bevStart);

  const bevEndGeom = new THREE.CylinderGeometry(pipeRadius * 1.004, innerRadius, bevelLen, radialSegments, 1, true);
  bevEndGeom.rotateX(Math.PI / 2);
  const bevEnd = new THREE.Mesh(bevEndGeom, bevelMat);
  bevEnd.position.copy(ptEnd).addScaledVector(tangEnd, bevelLen * 0.42);
  bevEnd.quaternion.copy(qEnd);
  bevEnd.userData.excludeFromSTL = true;
  scene3D.add(bevEnd);
  pipeCaps3D.push(bevEnd);

  // PC & PT 3D Reference Rings & Station Badges (Visual only; excluded from STL)
  const makeMiniStationBadge = (label, colorHex) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 72;
    const x = c.getContext('2d');
    x.fillStyle = themeIsLight ? 'rgba(248, 250, 252, 0.95)' : 'rgba(15, 23, 42, 0.92)';
    drawCanvasRoundRect(x, 4, 4, 248, 64, 12);
    x.fill();
    x.strokeStyle = colorHex;
    x.lineWidth = 4;
    x.stroke();
    x.fillStyle = themeIsLight ? '#0f172a' : '#f8fafc';
    x.font = 'bold 28px monospace';
    x.textAlign = 'center';
    x.fillText(label, 128, 46);
    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(0.95, 0.27, 1);
    return sp;
  };

  if (totalLength > 0.1 && pipeCurve) {
    const curveTotalLen = Math.max(1e-9, pipeCurve.getLength());
    const uPC = Math.max(0.005, Math.min(0.995, calc.pullStartM / curveTotalLen));
    const uPT = Math.max(0.005, Math.min(0.995, (calc.pullStartM + calc.l_bent_m) / curveTotalLen));
    const stationConfigs = [
      { u: uPC, label: `PC ${calc.pullStartM.toFixed(2)}m`, color: 0x10b981, hex: '#10b981' },
      { u: uPT, label: `PT ${calc.pullEndM.toFixed(2)}m`, color: 0x06b6d4, hex: '#06b6d4' }
    ];
    stationConfigs.forEach((sc) => {
      const sGeom = new THREE.TorusGeometry(pipeRadius * 1.045, Math.max(0.012, pipeRadius * 0.028), 8, animLowDetail ? 14 : 28);
      const sMat = new THREE.MeshBasicMaterial({ color: sc.color });
      const sRing = new THREE.Mesh(sGeom, sMat);
      const sPt = pipeCurve.getPointAt(sc.u);
      const sTan = pipeCurve.getTangentAt(sc.u).normalize();
      sRing.position.copy(sPt);
      sRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), sTan);
      sRing.userData.excludeFromSTL = true;
      scene3D.add(sRing);
      pipeCaps3D.push(sRing);

      if (state.showDimensions) {
        const sp = makeMiniStationBadge(sc.label, sc.hex);
        sp.position.copy(sPt).add(new THREE.Vector3(0, pipeRadius + 0.34, 0));
        scene3D.add(sp);
        pipeCaps3D.push(sp);
      }
    });
  }

  // 3D Wall Thickness Leader Dimension & Engineering Callout Sprite at Front Cut Face
  const upRef = new THREE.Vector3(0, 1, 0);
  let sideVec = new THREE.Vector3().crossVectors(tangStart, upRef).normalize();
  if (sideVec.lengthSq() < 0.001) sideVec.set(1, 0, 0);
  const normalRadial = new THREE.Vector3().crossVectors(sideVec, tangStart).normalize();

  if (state.showDimensions) {
    const ptInner = ptStart.clone().addScaledVector(normalRadial, innerRadius);
    const ptOuter = ptStart.clone().addScaledVector(normalRadial, pipeRadius);
    const ptCallout = ptStart.clone().addScaledVector(normalRadial, pipeRadius + 0.42).addScaledVector(sideVec, 0.18);

    const leaderPts = [
      ptInner.x, ptInner.y, ptInner.z,
      ptOuter.x, ptOuter.y, ptOuter.z,
      ptOuter.x, ptOuter.y, ptOuter.z,
      ptCallout.x, ptCallout.y, ptCallout.z
    ];
    const leaderGeom = new THREE.BufferGeometry();
    leaderGeom.setAttribute('position', new THREE.Float32BufferAttribute(leaderPts, 3));
    const leaderMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      linewidth: 2,
      transparent: true,
      opacity: 0.9
    });
    const leaderLine = new THREE.LineSegments(leaderGeom, leaderMat);
    scene3D.add(leaderLine);
    pipeCaps3D.push(leaderLine);

    // High-DPI 2D Canvas for crisp theme-aware callout badge sprite
    const badgeCanvas = document.createElement('canvas');
    badgeCanvas.width = 512;
    badgeCanvas.height = 160;
    const bCtx = badgeCanvas.getContext('2d');
    bCtx.fillStyle = themeIsLight ? 'rgba(248, 250, 252, 0.95)' : 'rgba(15, 23, 42, 0.92)';
    drawCanvasRoundRect(bCtx, 6, 6, 500, 148, 14);
    bCtx.fill();
    bCtx.strokeStyle = themeIsLight ? '#0284c7' : '#38bdf8';
    bCtx.lineWidth = 4;
    bCtx.stroke();
    bCtx.fillStyle = themeIsLight ? '#0284c7' : '#38bdf8';
    bCtx.font = 'bold 26px system-ui, -apple-system, sans-serif';
    bCtx.textAlign = 'center';
    bCtx.fillText(`BORU ET KALINLIĞI (t)`, 256, 42);
    bCtx.fillStyle = themeIsLight ? '#0f172a' : '#f8fafc';
    bCtx.font = 'bold 38px system-ui, -apple-system, sans-serif';
    bCtx.fillText(`t = ${tNom.toFixed(1)} mm`, 256, 88);
    const idMM = Math.max(0, state.od - 2 * tNom);
    bCtx.fillStyle = themeIsLight ? '#475569' : '#94a3b8';
    bCtx.font = '600 22px system-ui, -apple-system, sans-serif';
    bCtx.fillText(`İç Çap: ${idMM.toFixed(1)} mm · D/t: ${(state.od / tNom).toFixed(1)}`, 256, 126);

    const badgeTex = new THREE.CanvasTexture(badgeCanvas);
    const badgeMat = new THREE.SpriteMaterial({
      map: badgeTex,
      transparent: true,
      depthTest: false
    });
    const badgeSprite = new THREE.Sprite(badgeMat);
    badgeSprite.position.copy(ptCallout).addScaledVector(normalRadial, 0.22);
    badgeSprite.scale.set(1.5, 0.48, 1);
    scene3D.add(badgeSprite);
    pipeCaps3D.push(badgeSprite);
  }

  // --- 3D Pipe Surface Stress Callouts (Extrados Çekme & İntrados Basınç) ---
  if (state.showDimensions && r_bend > 1e-9 && odM > 0 && Math.abs(thetaRad) > 0.005 && arcCount > 2) {
    const uMid = (arcStartIndex + arcEndIndex) / (2 * Math.max(1, curvePoints.length - 1));
    const ptMidArc = pipeCurve.getPointAt(Math.max(0, Math.min(1, uMid)));
    const bDirVec = new THREE.Vector3(bendDir.x, bendDir.y, bendDir.z).normalize();

    // Helper for stress callout sprite
    const createStressBadge = (title, valText, subText, borderColor, bgColor, titleColor) => {
      const sCanvas = document.createElement('canvas');
      sCanvas.width = 460;
      sCanvas.height = 140;
      const sCtx = sCanvas.getContext('2d');
      sCtx.fillStyle = bgColor;
      drawCanvasRoundRect(sCtx, 6, 6, 448, 128, 14);
      sCtx.fill();
      sCtx.strokeStyle = borderColor;
      sCtx.lineWidth = 4;
      sCtx.stroke();
      sCtx.fillStyle = titleColor;
      sCtx.font = 'bold 22px system-ui, -apple-system, sans-serif';
      sCtx.textAlign = 'center';
      sCtx.fillText(title, 230, 36);
      sCtx.fillStyle = themeIsLight ? '#0f172a' : '#f8fafc';
      sCtx.font = 'bold 36px system-ui, -apple-system, sans-serif';
      sCtx.fillText(valText, 230, 80);
      sCtx.fillStyle = themeIsLight ? '#334155' : '#cbd5e1';
      sCtx.font = '600 20px system-ui, -apple-system, sans-serif';
      sCtx.fillText(subText, 230, 116);

      const sTex = new THREE.CanvasTexture(sCanvas);
      const sMat = new THREE.SpriteMaterial({ map: sTex, transparent: true, depthTest: false });
      const sprite = new THREE.Sprite(sMat);
      sprite.scale.set(1.4, 0.42, 1);
      return sprite;
    };

    // Helper for leader pin line and surface anchor sphere
    const createStressPin = (ptSurf, ptBadge, pinColor) => {
      const pGeom = new THREE.BufferGeometry();
      pGeom.setAttribute('position', new THREE.Float32BufferAttribute([
        ptSurf.x, ptSurf.y, ptSurf.z,
        ptBadge.x, ptBadge.y, ptBadge.z
      ], 3));
      const pMat = new THREE.LineBasicMaterial({ color: pinColor, linewidth: 2, transparent: true, opacity: 0.85 });
      const line = new THREE.Line(pGeom, pMat);
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(Math.max(0.015, pipeRadius * 0.04), 8, 8),
        new THREE.MeshBasicMaterial({ color: pinColor })
      );
      dot.position.copy(ptSurf);
      const pGroup = new THREE.Group();
      pGroup.add(line);
      pGroup.add(dot);
      return pGroup;
    };

    // A. Extrados (Çekme Lif Tepe Noktası - Dış Viraj, Çekme Lifleri)
    const ptExtSurf = ptMidArc.clone().addScaledVector(bDirVec, -pipeRadius);
    const ptExtBadge = ptExtSurf.clone().addScaledVector(bDirVec, -0.65);
    const extPinGroup = createStressPin(ptExtSurf, ptExtBadge, 0xef4444);
    scene3D.add(extPinGroup);
    pipeCaps3D.push(extPinGroup);

    const extSprite = createStressBadge(
      '🔴 EKSTRADOS (ÇEKME LİFİ)',
      `σ ≈ +${sigMax.toFixed(0)} MPa`,
      `Maks. Gerinim: ε +${(epsMax * 100).toFixed(2)}%`,
      '#ef4444',
      themeIsLight ? 'rgba(254, 242, 242, 0.96)' : 'rgba(26, 10, 10, 0.92)',
      themeIsLight ? '#b91c1c' : '#fca5a5'
    );
    extSprite.position.copy(ptExtBadge).addScaledVector(bDirVec, -0.22);
    scene3D.add(extSprite);
    pipeCaps3D.push(extSprite);

    // B. İntrados (Basınç Lif Tepe Noktası - İç Viraj, Basma Lifleri)
    const ptIntSurf = ptMidArc.clone().addScaledVector(bDirVec, pipeRadius);
    const ptIntBadge = ptIntSurf.clone().addScaledVector(bDirVec, 0.65);
    const intPinGroup = createStressPin(ptIntSurf, ptIntBadge, 0x3b82f6);
    scene3D.add(intPinGroup);
    pipeCaps3D.push(intPinGroup);

    const intSprite = createStressBadge(
      '🔵 İNTRADOS (BASINÇ LİFİ)',
      `σ ≈ −${sigMax.toFixed(0)} MPa`,
      `Maks. Basma: ε −${(epsMax * 100).toFixed(2)}%`,
      '#3b82f6',
      themeIsLight ? 'rgba(239, 246, 255, 0.96)' : 'rgba(10, 22, 40, 0.92)',
      themeIsLight ? '#1d4ed8' : '#93c5fd'
    );
    intSprite.position.copy(ptIntBadge).addScaledVector(bDirVec, 0.22);
    scene3D.add(intSprite);
    pipeCaps3D.push(intSprite);
  }
  
  // Internal Hydraulic Mandrel Mesh (Placed accurately inside the bent arc)
  if (mandrelShown) {
    const mandrelCurvePoints = [];
    for (let i = arcStartIndex; i <= arcEndIndex; i += 2) {
      mandrelCurvePoints.push(curvePoints[i]);
    }
    
    if (mandrelCurvePoints.length > 2) {
      const mandrelCurve = new THREE.CatmullRomCurve3(mandrelCurvePoints);
      const mandrelGeom = new THREE.TubeGeometry(mandrelCurve, animLowDetail ? 16 : 40, pipeRadius * 0.86, 16, false);
      const mandrelMat = new THREE.MeshStandardMaterial({
        color: 0x10b981,
        metalness: 0.9,
        roughness: 0.2,
        transparent: true,
        opacity: 0.88
      });
      mandrelMesh3D = new THREE.Mesh(mandrelGeom, mandrelMat);
      scene3D.add(mandrelMesh3D);
    }
  }
  
  // --- Dynamic 3D Weld Seam by Pipe Type (SAWH, SAWL, SMLS) & Clock Position ---
  const clockCheck = validateClockSafety(state.bendType, state.clockPos, state.seamAngle);
  const seamRadOffset = (clockCheck.angleDeg * Math.PI) / 180;
  
  if (state.seamVisible3D && state.seamType !== 'SMLS') {
    const seamPoints = [];
    const beadRadius = Math.max(0.012, pipeRadius * 0.032);
    const rSurface = pipeRadius + beadRadius * 0.45; // Raised weld reinforcement bead sitting on pipe surface
    
    if (state.seamType === 'SAWH') {
      // SAWH: Continuous Helical Spiral Weld Seam hugging the cylindrical pipe surface
      const helixAngleRad = 58 * Math.PI / 180;
      const pitch = Math.PI * (2 * pipeRadius) / Math.tan(helixAngleRad);
      const numTurns = Math.max(1, totalLength / pitch);
      // High sample density per turn eliminates any polygonal chord facets
      const ptsPerTurn = animLowDetail ? 16 : 36;
      const numSamples = Math.max(animLowDetail ? 100 : 260, Math.round(numTurns * ptsPerTurn));
      const frames = pipeCurve.computeFrenetFrames(numSamples, false);
      
      for (let i = 0; i <= numSamples; i++) {
        const u = i / numSamples;
        const pt = pipeCurve.getPointAt(u);
        const normal = frames.normals[i];
        const binormal = frames.binormals[i];
        
        const s = u * totalLength;
        const phi = (2 * Math.PI * s) / pitch + seamRadOffset;
        
        const surfaceOffset = new THREE.Vector3()
          .addScaledVector(normal, Math.cos(phi) * rSurface)
          .addScaledVector(binormal, Math.sin(phi) * rSurface);
          
        seamPoints.push(new THREE.Vector3().addVectors(pt, surfaceOffset));
      }
      
      const seamCurve = new THREE.CatmullRomCurve3(seamPoints);
      const tubularSegments = Math.max(animLowDetail ? 80 : 240, Math.round(numTurns * (animLowDetail ? 14 : 32)));
      const seamGeom = new THREE.TubeGeometry(seamCurve, tubularSegments, beadRadius, animLowDetail ? 6 : 8, false);
      const seamMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        metalness: 0.9,
        roughness: 0.25
      });
      seamLine3D = new THREE.Mesh(seamGeom, seamMat);
      scene3D.add(seamLine3D);
      
    } else if (state.seamType === 'SAWL') {
      // SAWL / HFW: Longitudinal Weld Seam along the specified clock angle
      const numSamples = animLowDetail ? 48 : 120;
      const frames = pipeCurve.computeFrenetFrames(numSamples, false);
      for (let i = 0; i <= numSamples; i++) {
        const u = i / numSamples;
        const pt = pipeCurve.getPointAt(u);
        const normal = frames.normals[i];
        const binormal = frames.binormals[i];
        
        const surfaceOffset = new THREE.Vector3()
          .addScaledVector(normal, Math.cos(seamRadOffset) * rSurface)
          .addScaledVector(binormal, Math.sin(seamRadOffset) * rSurface);
          
        seamPoints.push(new THREE.Vector3().addVectors(pt, surfaceOffset));
      }
      
      const seamCurve = new THREE.CatmullRomCurve3(seamPoints);
      const seamGeom = new THREE.TubeGeometry(seamCurve, animLowDetail ? 40 : 100, Math.max(0.016, pipeRadius * 0.038), 8, false);
      const seamMat = new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        metalness: 0.88,
        roughness: 0.2
      });
      seamLine3D = new THREE.Mesh(seamGeom, seamMat);
      scene3D.add(seamLine3D);
    }
  }
  
  // Update 3D seam button text based on seam type
  if (dom.btn3dToggleSeam) {
    if (state.seamType === 'SMLS') {
      dom.btn3dToggleSeam.textContent = 'Dikişsiz Boru (SMLS)';
    } else if (state.seamType === 'SAWH') {
      dom.btn3dToggleSeam.textContent = `Dikiş: SAWH (${clockCheck.lblClock}) ${state.seamVisible3D ? 'Açık' : 'Kapalı'}`;
    } else {
      dom.btn3dToggleSeam.textContent = `Dikiş: SAWL (${clockCheck.lblClock}) ${state.seamVisible3D ? 'Açık' : 'Kapalı'}`;
    }
    dom.btn3dToggleSeam.setAttribute('aria-pressed', String(state.seamVisible3D));
  }
  
  // --- Pull-station rings at exact table distances (same meters as tbodyPulls) ---
  // During an animation session only completed stations are shown and the
  // active pull is highlighted red.
  if (calc.numPulls > 0 && pipeRadius > 0) {
    const curveLen = Math.max(1e-9, pipeCurve.getLength());
    const ringGeom = new THREE.TorusGeometry(pipeRadius * 1.03, Math.max(0.012, pipeRadius * 0.03), 8, animLowDetail ? 12 : 24);
    const hitSlabLen = Math.max(0.08, Math.min(calc.pullStepPitch * 0.55, Math.max(0.16, pipeRadius * 0.34)));
    const hitRingGeom = new THREE.CylinderGeometry(pipeRadius * 1.18, pipeRadius * 1.18, hitSlabLen, 16);
    hitRingGeom.rotateX(Math.PI / 2);
    const hitRingMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const ringMatActive = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const zAxis = new THREE.Vector3(0, 0, 1);
    for (let i = 1; i <= calc.numPulls; i++) {
      if (bendAnim.active && i > bendAnim.step) continue;
      const isSelected = !bendAnim.active && selectedPullIndex === i;
      const isActivePull = (bendAnim.active && i === bendAnim.step) || isSelected;
      const u = Math.min(1, (calc.pullStartM + calc.pullStepPitch * i) / curveLen);
      const pt = pipeCurve.getPointAt(u);
      const quat = new THREE.Quaternion().setFromUnitVectors(zAxis, pipeCurve.getTangentAt(u).normalize());
      const ring = new THREE.Mesh(ringGeom, isActivePull ? ringMatActive : ringMat);
      if (isActivePull) ring.scale.setScalar(1.6);
      ring.position.copy(pt);
      ring.quaternion.copy(quat);
      ring.userData.pullStep = i;
      scene3D.add(ring);
      ring.updateMatrixWorld();
      pullMarkers3D.push(ring);

      if (!animLowDetail && !bendAnim.active) {
        const hitRing = new THREE.Mesh(hitRingGeom, hitRingMat);
        hitRing.position.copy(pt);
        hitRing.quaternion.copy(quat);
        hitRing.userData.pullStep = i;
        scene3D.add(hitRing);
        hitRing.updateMatrixWorld();
        pullHitTargets3D.push(hitRing);
      }
    }
    if (selectedPullIndex && !bendAnim.active && machineGroup3D) {
      placeBendingMachineAt(calc.pullStartM + calc.pullStepPitch * selectedPullIndex);
    }
  }

  // --- Circumferential Girth Weld 3D Ring ---
  if (state.girthWeldInBend && calc.isGwOnPipe) {
    const uWeld = Math.max(0.001, Math.min(0.999, state.girthWeldDist / totalLength));
    const gwGeom = new THREE.TorusGeometry(pipeRadius * 1.05, Math.max(0.022, pipeRadius * 0.05), 10, animLowDetail ? 16 : 36);
    const gwColor = calc.isGwInArc ? 0xef4444 : 0x06b6d4; // Red if in bend zone (%100 RT), Cyan if in tangent
    const gwMat = new THREE.MeshStandardMaterial({
      color: gwColor,
      roughness: 0.3,
      metalness: 0.85,
      emissive: gwColor,
      emissiveIntensity: 0.45
    });
    girthWeldMesh3D = new THREE.Mesh(gwGeom, gwMat);
    girthWeldMesh3D.position.copy(pipeCurve.getPointAt(uWeld));
    const zAxis = new THREE.Vector3(0, 0, 1);
    girthWeldMesh3D.quaternion.setFromUnitVectors(zAxis, pipeCurve.getTangentAt(uWeld).normalize());
    scene3D.add(girthWeldMesh3D);
  }

  bendCurve3D = { curve: pipeCurve, len: pipeCurve.getLength() };

  // Remember pipe center for tab-switch framing; never touch the user's
  // live orbit target here so sidebar edits don't yank the camera.
  const endPt = curvePoints[curvePoints.length - 1];
  pipeCenter3D = {
    x: (curvePoints[0].x + endPt.x) / 2,
    y: (curvePoints[0].y + endPt.y) / 2,
    z: (curvePoints[0].z + endPt.z) / 2
  };

  // Sync Easter Egg Scene (Tree, Worker & Excavators) if active
  if (state.isTreeBendMode) {
    if (!treeBendGroup3D) {
      treeBendGroup3D = buildTreeBendScene(pipeRadius, calc);
      scene3D.add(treeBendGroup3D);
    }
    updateTreeBendSceneAt(calc, bendAnim.active ? bendAnim.step : (selectedPullIndex || calc.numPulls));
  } else if (treeBendGroup3D) {
    removeTreeBendScene();
  }
}

/* ==========================================================================
   Bend Animation: stepwise 3D bending at pull stations with machine
   ========================================================================== */

// Stylized bending machine (portal press) built in local coords with the
// pipe running along local +Z. Dimensions scale with the pipe radius.
function buildBendingMachine(pr) {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.5 });
  const ramMat = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.5, roughness: 0.4 });
  const dieMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.7, roughness: 0.45 });
  const add = (geom, mat, x, y, z) => {
    const m = new THREE.Mesh(geom, mat);
    m.position.set(x, y, z);
    group.add(m);
    return m;
  };
  const W = pr * 2.4;
  const colH = pr * 7;
  const groundY = -2.5;

  // Sturdy ground skid frame (Zemin kızağı ve şasi yatağı)
  add(new THREE.BoxGeometry(W * 2.8, 0.4, 4.2), frameMat, 0, groundY + 0.2, 0);
  add(new THREE.BoxGeometry(0.35, 0.45, 4.8), dieMat, -W * 1.3, groundY + 0.22, 0);
  add(new THREE.BoxGeometry(0.35, 0.45, 4.8), dieMat, W * 1.3, groundY + 0.22, 0);

  // Vertical support columns down to ground
  const legH = Math.max(0.1, -pr - (groundY + 0.4));
  add(new THREE.BoxGeometry(pr * 1.0, legH, pr * 1.6), frameMat, -W, groundY + 0.4 + legH / 2, 0);
  add(new THREE.BoxGeometry(pr * 1.0, legH, pr * 1.6), frameMat, W, groundY + 0.4 + legH / 2, 0);

  // Upper portal press frame
  add(new THREE.BoxGeometry(pr * 1.0, colH, pr * 1.6), frameMat, -W, colH / 2 - pr, 0);
  add(new THREE.BoxGeometry(pr * 1.0, colH, pr * 1.6), frameMat, W, colH / 2 - pr, 0);
  add(new THREE.BoxGeometry(W * 2 + pr, pr * 1.2, pr * 1.8), frameMat, 0, colH - pr * 0.4, 0);

  // Hydraulic Ram cylinder & press shoe
  add(new THREE.CylinderGeometry(pr * 0.8, pr * 0.8, pr * 2.2, 20), ramMat, 0, colH - pr * 2.2, 0);
  const ram = add(new THREE.BoxGeometry(pr * 2.0, pr * 0.9, pr * 1.4), ramMat, 0, pr * 1.9, 0);
  add(new THREE.BoxGeometry(pr * 2.0, pr * 0.7, pr * 1.4), dieMat, 0, pr * 1.0, 0);

  // Bottom Stiffback & Bending Saddle Die
  add(new THREE.BoxGeometry(pr * 1.2, pr * 0.6, pr * 2.2), dieMat, -pr * 1.6, -pr * 0.2, 0);
  add(new THREE.BoxGeometry(pr * 1.2, pr * 0.6, pr * 2.2), dieMat, pr * 1.6, -pr * 0.2, 0);

  // Hydraulic Power Unit, Pressure Gauge & Hoses on the side
  add(new THREE.BoxGeometry(pr * 1.5, 1.1, 1.8), ramMat, -W - pr * 1.4, groundY + 0.95, 0);
  add(new THREE.CylinderGeometry(0.08, 0.08, 0.9, 8), dieMat, -W - pr * 1.4, groundY + 1.8, 0.4);
  const gaugeDial = add(new THREE.CylinderGeometry(pr * 0.24, pr * 0.24, 0.06, 12), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 }), -W - pr * 0.62, groundY + 1.25, 0.45);
  gaugeDial.rotation.z = Math.PI / 2;

  // Safety Hazard Stripes along upper portal crossbeam & Amber Beacon on Top
  for (let sIdx = -2; sIdx <= 2; sIdx++) {
    const stripeCol = sIdx % 2 === 0 ? 0xfacc15 : 0x0f172a;
    add(new THREE.BoxGeometry((W * 2) / 5.4, pr * 0.28, pr * 1.84), new THREE.MeshStandardMaterial({ color: stripeCol, roughness: 0.45 }), sIdx * ((W * 2) / 5.2), colH - pr * 0.4, 0);
  }
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.6,
    roughness: 0.2
  });
  add(new THREE.CylinderGeometry(pr * 0.16, pr * 0.2, pr * 0.28, 12), beaconMat, W * 0.72, colH + pr * 0.35, 0);
  const hoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-W - pr * 0.7, groundY + 1.45, 0),
    new THREE.Vector3(-W * 0.9, colH * 0.5, 0.65),
    new THREE.Vector3(-pr * 0.2, colH - pr * 1.4, 0.4)
  ]);
  const hoseMesh = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 16, Math.max(0.025, pr * 0.055), 8, false), dieMat);
  group.add(hoseMesh);

  group.userData.ram = ram;
  group.userData.ramBaseY = pr * 1.9;
  group.userData.pr = pr;
  group.userData.beaconMat = beaconMat;
  return group;
}

function tick3DAmbientEffects(tSec) {
  if (machineGroup3D && machineGroup3D.userData && machineGroup3D.userData.beaconMat) {
    machineGroup3D.userData.beaconMat.emissiveIntensity = 0.3 + 0.9 * (0.5 + 0.5 * Math.sin(tSec * 6.0));
  }
  if (treeBendGroup3D && treeBendGroup3D.userData) {
    const ud = treeBendGroup3D.userData;
    if (ud.canopyGroup) {
      ud.canopyGroup.rotation.z = Math.sin(tSec * 1.6) * 0.025;
      ud.canopyGroup.rotation.x = Math.cos(tSec * 1.2) * 0.015;
    }
    if (ud.recLedMat) {
      ud.recLedMat.opacity = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(tSec * 5.2));
    }
    if (Array.isArray(ud.excBeacons)) {
      ud.excBeacons.forEach((bMat, idx) => {
        bMat.emissiveIntensity = 0.25 + 0.95 * (0.5 + 0.5 * Math.sin(tSec * 6.4 + idx * 1.5));
      });
    }
    if (Array.isArray(ud.exhaustPuffs)) {
      ud.exhaustPuffs.forEach((puff) => {
        const phase = (tSec * 0.65 + puff.userData.phase) % 1;
        puff.position.y = puff.userData.baseY + phase * 1.35;
        puff.position.x = puff.userData.baseX - phase * 0.35;
        const sc = 0.7 + phase * 1.6;
        puff.scale.setScalar(sc);
        puff.material.opacity = Math.max(0, 0.38 * (1 - phase));
      });
    }
  }
}

function removeBendingMachine() {
  if (!machineGroup3D) return;
  disposeObject3D(machineGroup3D);
  machineGroup3D = null;
}

function removeTreeBendScene() {
  if (!treeBendGroup3D) return;
  disposeObject3D(treeBendGroup3D);
  treeBendGroup3D = null;
}

/* ==========================================================================
   Easter Egg: Old-School Tree Bend 3D Scene (Fixed Tree, Worker & Excavators)
   ========================================================================== */

function buildTreeBendScene(pr, calc) {
  const group = new THREE.Group();
  group.name = 'treeBendEasterEggGroup';

  // Materials
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x4a2e18, roughness: 0.95, metalness: 0.05 });
  const leafMatDark = new THREE.MeshStandardMaterial({ color: 0x1b4332, roughness: 0.8, metalness: 0.1 });
  const leafMatMid = new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.8, metalness: 0.1 });
  const leafMatLight = new THREE.MeshStandardMaterial({ color: 0x40916c, roughness: 0.75, metalness: 0.1 });
  const yellowExcavatorMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, metalness: 0.4 });
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x1e242d, roughness: 0.65, metalness: 0.75 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.1, metalness: 0.95 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.1, metalness: 0.9, transparent: true, opacity: 0.75 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.8 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5, metalness: 0.1 });
  const vestLimeMat = new THREE.MeshStandardMaterial({ color: 0x84cc16, roughness: 0.5, metalness: 0.1 });
  const vestBlueMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.6, metalness: 0.1 });
  const reflectiveStripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.8, emissive: 0xf8fafc, emissiveIntensity: 0.4 });
  const hardHatMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.4 });
  const hardHatWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.3 });
  const hardHatOrangeMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.3, metalness: 0.4 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.8 });
  const bootsMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.9 });
  const phoneBodyMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.8 });
  const phoneScreenMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, emissive: 0x38bdf8, emissiveIntensity: 0.8 });
  const recLedMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 1 });
  const clipboardMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 });
  const turfMat = new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.98 });
  const dirtMat = new THREE.MeshStandardMaterial({ color: 0x573b24, roughness: 0.95 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85, metalness: 0.1 });
  const thermosMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.45 });

  // Speech bubble helper (cached CanvasTexture update so step scrubs don't leak textures)
  function createSpeechBubble(initL1, initL2, borderHex) {
    const c = document.createElement('canvas');
    c.width = 420;
    c.height = 112;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false }));
    sp.scale.set(1.75, 0.47, 1);
    sp.userData = { canvas: c, lastKey: '' };
    updateSpeechBubble(sp, initL1, initL2, borderHex);
    return sp;
  }

  function updateSpeechBubble(sp, l1, l2, borderHex) {
    if (!sp || !sp.userData || !sp.userData.canvas) return;
    const key = `${l1}|${l2}|${borderHex}`;
    if (sp.userData.lastKey === key) return;
    sp.userData.lastKey = key;
    const c = sp.userData.canvas;
    const x = c.getContext('2d');
    x.clearRect(0, 0, c.width, c.height);
    x.fillStyle = 'rgba(255, 255, 255, 0.95)';
    drawCanvasRoundRect(x, 6, 6, 408, 96, 16);
    x.fill();
    x.strokeStyle = borderHex;
    x.lineWidth = 4;
    x.stroke();
    x.fillStyle = '#0f172a';
    x.font = 'bold 22px system-ui, -apple-system, sans-serif';
    x.textAlign = 'center';
    x.fillText(l1, 210, 42, 384);
    x.fillStyle = '#475569';
    x.font = '600 18px system-ui, -apple-system, sans-serif';
    x.fillText(l2, 210, 76, 384);
    if (sp.material && sp.material.map) sp.material.map.needsUpdate = true;
  }

  // 1. ANCHORED STURDY TREE, TURF PATCH & CLASSIC TIRE BUMPER
  const treeGroup = new THREE.Group();
  const treeR = Math.max(0.85, pr * 2.4); // substantially thicker trunk than pipe diameter
  const trunkH = Math.max(7.5, pr * 12);
  const groundY = -2.5; // Exactly at 3D ground grid level

  // Turf / Dirt Patch under tree and crew
  const turfDisc = new THREE.Mesh(new THREE.CylinderGeometry(treeR * 4.5, treeR * 4.8, 0.05, 24), turfMat);
  turfDisc.position.set(0, groundY + 0.025, 0);
  treeGroup.add(turfDisc);
  const dirtDisc = new THREE.Mesh(new THREE.CylinderGeometry(treeR * 2.1, treeR * 2.3, 0.07, 18), dirtMat);
  dirtDisc.position.set(0, groundY + 0.035, 0);
  treeGroup.add(dirtDisc);

  // Trunk
  const trunkGeom = new THREE.CylinderGeometry(treeR * 0.85, treeR * 1.25, trunkH, 16);
  const trunk = new THREE.Mesh(trunkGeom, barkMat);
  trunk.position.y = trunkH / 2 + groundY;
  treeGroup.add(trunk);

  // Side Branches
  for (const [bY, bRotY, bTilt] of [[trunkH * 0.58, 0.6, 0.55], [trunkH * 0.68, -1.8, 0.6], [trunkH * 0.74, 2.5, 0.5]]) {
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(treeR * 0.2, treeR * 0.34, trunkH * 0.36, 8), barkMat);
    branch.position.set(Math.cos(bRotY) * treeR * 0.9, groundY + bY, Math.sin(bRotY) * treeR * 0.9);
    branch.rotation.order = 'YXZ';
    branch.rotation.y = -bRotY;
    branch.rotation.z = -bTilt;
    treeGroup.add(branch);
  }

  // Root flares at the base anchored into the ground
  for (let r = 0; r < 5; r++) {
    const rot = (r / 5) * Math.PI * 2;
    const rootGeom = new THREE.ConeGeometry(treeR * 0.35, treeR * 1.5, 8);
    const root = new THREE.Mesh(rootGeom, barkMat);
    root.rotation.x = Math.PI * 0.45;
    root.rotation.y = rot;
    root.position.set(Math.cos(rot) * treeR * 0.95, groundY + treeR * 0.25, Math.sin(rot) * treeR * 0.95);
    treeGroup.add(root);
  }

  // Canopy foliage spheres grouped for gentle ambient wind sway
  const canopyGroup = new THREE.Group();
  canopyGroup.position.set(0, trunkH * 0.8 + groundY, 0);
  const addCanopySphere = (rad, x, relY, z, mat) => {
    const geom = new THREE.SphereGeometry(rad, 12, 10);
    const sph = new THREE.Mesh(geom, mat);
    sph.position.set(x, relY, z);
    canopyGroup.add(sph);
  };
  addCanopySphere(treeR * 2.6, 0, trunkH * 0.05, 0, leafMatDark);
  addCanopySphere(treeR * 2.2, treeR * 0.9, trunkH * 0.15, treeR * 0.6, leafMatMid);
  addCanopySphere(treeR * 2.1, -treeR * 0.8, trunkH * 0.12, -treeR * 0.6, leafMatLight);
  addCanopySphere(treeR * 1.9, 0, trunkH * 0.35, 0, leafMatMid);
  treeGroup.add(canopyGroup);

  group.add(treeGroup);

  // Classic Truck Tire Bumper wedged between tree trunk and pipe intrados
  const tireBumper = new THREE.Mesh(new THREE.TorusGeometry(Math.max(0.28, pr * 0.65), Math.max(0.11, pr * 0.22), 10, 20), tireMat);
  tireBumper.position.set(0, 0, -pr - 0.18);
  group.add(tireBumper);

  // Wooden Field Warning Sign & Mini Tea Corner near crew
  const siteSignGroup = new THREE.Group();
  const postMat = clipboardMat;
  const postL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.45, 0.08), postMat);
  postL.position.set(-0.55, 0.72, 0);
  const postR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.45, 0.08), postMat);
  postR.position.set(0.55, 0.72, 0);
  siteSignGroup.add(postL, postR);
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 192;
  const scCtx = signCanvas.getContext('2d');
  scCtx.fillStyle = '#facc15';
  scCtx.fillRect(0, 0, 512, 192);
  scCtx.strokeStyle = '#0f172a';
  scCtx.lineWidth = 10;
  scCtx.strokeRect(8, 8, 496, 176);
  scCtx.fillStyle = '#0f172a';
  scCtx.font = 'bold 34px system-ui, sans-serif';
  scCtx.textAlign = 'center';
  scCtx.fillText('⚠ ALAYLI BÜKÜM SAHASI', 256, 72);
  scCtx.fillStyle = '#b91c1c';
  scCtx.font = 'bold 26px monospace';
  scCtx.fillText('ASME DIŞI • GÖZ KARARI QC', 256, 128);
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 0.56, 0.05),
    new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(signCanvas), roughness: 0.7 })
  );
  signBoard.position.set(0, 1.25, 0.03);
  siteSignGroup.add(signBoard);

  // Mini thermos & tea cup on wooden crate beside sign
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.36), postMat);
  crate.position.set(1.05, 0.17, 0.1);
  const thermos = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.28, 10), thermosMat);
  thermos.position.set(1.0, 0.48, 0.1);
  const teaGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.025, 0.09, 8), glassMat);
  teaGlass.position.set(1.15, 0.385, 0.14);
  siteSignGroup.add(crate, thermos, teaGlass);
  group.add(siteSignGroup);

  // 2. FIELD CREW (Şantiye Ekibi - 68" / 1.72m Boy, 2/3 Gövde Oranı)
  // Shared Human Geometries
  const bootGeom = new THREE.BoxGeometry(0.10, 0.08, 0.22);
  const legGeom = new THREE.CylinderGeometry(0.06, 0.065, 0.76, 8);
  const torsoGeom = new THREE.BoxGeometry(0.25, 0.52, 0.16);
  const stripeHGeom = new THREE.BoxGeometry(0.256, 0.05, 0.166);
  const stripeVGeom = new THREE.BoxGeometry(0.04, 0.24, 0.166);
  const neckGeom = new THREE.CylinderGeometry(0.045, 0.05, 0.06, 8);
  const headGeom = new THREE.SphereGeometry(0.10, 10, 8);
  const hatDomeGeom = new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const hatBrimGeom = new THREE.CylinderGeometry(0.15, 0.15, 0.018, 12);
  const armGeom = new THREE.CylinderGeometry(0.04, 0.04, 0.52, 8);

  function createBaseHuman(vestMaterial, hatMaterial, pantsMaterial = pantsMat) {
    const hGroup = new THREE.Group();

    // Boots
    const leftBoot = new THREE.Mesh(bootGeom, bootsMat);
    leftBoot.position.set(-0.09, 0.04, 0.03);
    hGroup.add(leftBoot);
    const rightBoot = new THREE.Mesh(bootGeom, bootsMat);
    rightBoot.position.set(0.09, 0.04, 0.03);
    hGroup.add(rightBoot);

    // Legs
    const leftLeg = new THREE.Mesh(legGeom, pantsMaterial);
    leftLeg.position.set(-0.09, 0.46, 0);
    hGroup.add(leftLeg);
    const rightLeg = new THREE.Mesh(legGeom, pantsMaterial);
    rightLeg.position.set(0.09, 0.46, 0);
    hGroup.add(rightLeg);

    // Torso & Reflective Safety Vest
    const torso = new THREE.Mesh(torsoGeom, vestMaterial);
    torso.position.set(0, 1.10, 0);
    hGroup.add(torso);

    const stripeH = new THREE.Mesh(stripeHGeom, reflectiveStripeMat);
    stripeH.position.set(0, 1.05, 0);
    hGroup.add(stripeH);
    const stripeV1 = new THREE.Mesh(stripeVGeom, reflectiveStripeMat);
    stripeV1.position.set(-0.07, 1.22, 0);
    hGroup.add(stripeV1);
    const stripeV2 = new THREE.Mesh(stripeVGeom, reflectiveStripeMat);
    stripeV2.position.set(0.07, 1.22, 0);
    hGroup.add(stripeV2);

    // Head & Hard Hat
    const neck = new THREE.Mesh(neckGeom, skinMat);
    neck.position.set(0, 1.39, 0);
    hGroup.add(neck);
    const head = new THREE.Mesh(headGeom, skinMat);
    head.position.set(0, 1.48, 0);
    hGroup.add(head);

    const hatDome = new THREE.Mesh(hatDomeGeom, hatMaterial);
    hatDome.position.set(0, 1.52, 0);
    hGroup.add(hatDome);
    const hatBrim = new THREE.Mesh(hatBrimGeom, hatMaterial);
    hatBrim.position.set(0, 1.50, 0.02);
    hGroup.add(hatBrim);

    return hGroup;
  }

  // A. Şantiye Şefi (Foreman - Başparmak Havada / Thumbs-up)
  const workerGroup = createBaseHuman(vestMat, hardHatMat);
  const leftArm = new THREE.Mesh(armGeom, vestMat);
  leftArm.position.set(-0.16, 1.08, 0);
  leftArm.rotation.z = 0.12;
  workerGroup.add(leftArm);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.16, 1.30, 0);
  const rightArmMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.48, 8), vestMat);
  rightArmMesh.position.set(0, -0.22, 0);
  rightArmPivot.add(rightArmMesh);
  const fistMesh = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), skinMat);
  fistMesh.position.set(0, -0.48, 0);
  rightArmPivot.add(fistMesh);
  const thumbMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.09, 6), skinMat);
  thumbMesh.position.set(0.03, -0.44, 0.03);
  thumbMesh.rotation.z = -0.5;
  thumbMesh.rotation.x = -0.4;
  rightArmPivot.add(thumbMesh);
  workerGroup.add(rightArmPivot);
  workerGroup.position.set(0, groundY, 0);
  const workerSpeech = createSpeechBubble('Az daha çek usta!', 'Göz kararı hizalıyoruz...', '#f97316');
  workerSpeech.position.set(0, 2.05, 0);
  workerGroup.add(workerSpeech);
  group.add(workerGroup);

  // B. Şantiye Kontrolörü / Mühendis (Inspector - Akıllı Telefonla Video Kaydı Alan)
  const inspectorGroup = createBaseHuman(vestLimeMat, hardHatWhiteMat);
  const inspSpeech = createSpeechBubble('REC ● Kayıttayım abi!', 'Video açısı net', '#84cc16');
  inspSpeech.position.set(0, 2.05, 0);
  inspectorGroup.add(inspSpeech);
  const inspLeftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.038, 0.42, 8), vestLimeMat);
  inspLeftArm.position.set(-0.14, 1.25, 0.14);
  inspLeftArm.rotation.set(Math.PI * 0.38, 0, -Math.PI * 0.22);
  inspectorGroup.add(inspLeftArm);
  const inspRightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.038, 0.42, 8), vestLimeMat);
  inspRightArm.position.set(0.14, 1.25, 0.14);
  inspRightArm.rotation.set(Math.PI * 0.38, 0, Math.PI * 0.22);
  inspectorGroup.add(inspRightArm);

  // Akıllı Telefon Modeli (Yatay video kaydı duruşu, parlayan ekran & kırmızı REC ışığı)
  const phoneHolder = new THREE.Group();
  phoneHolder.position.set(0, 1.38, 0.30);
  const phoneBody = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.075, 0.012), phoneBodyMat);
  phoneHolder.add(phoneBody);
  const phoneScreen = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.065, 0.003), phoneScreenMat);
  phoneScreen.position.set(0, 0, -0.006);
  phoneHolder.add(phoneScreen);
  const phoneLens = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.008, 8), darkSteelMat);
  phoneLens.rotation.x = Math.PI / 2;
  phoneLens.position.set(-0.04, 0.015, 0.007);
  phoneHolder.add(phoneLens);
  const recLed = new THREE.Mesh(new THREE.SphereGeometry(0.005, 6, 6), recLedMat);
  recLed.position.set(0.045, 0.018, 0.007);
  phoneHolder.add(recLed);
  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), skinMat);
  handL.position.set(-0.075, 0, 0);
  phoneHolder.add(handL);
  const handR = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), skinMat);
  handR.position.set(0.075, 0, 0);
  phoneHolder.add(handR);
  inspectorGroup.add(phoneHolder);
  inspectorGroup.position.set(0, groundY, 0);
  group.add(inspectorGroup);

  // C. Saha İşçisi 1 (Giriş & Kaynak Dikişi Gözlemcisi)
  const workerTailGroup = createBaseHuman(vestBlueMat, hardHatMat);
  const tailArmL = new THREE.Mesh(armGeom, vestBlueMat);
  tailArmL.position.set(-0.16, 1.08, 0);
  tailArmL.rotation.z = 0.15;
  workerTailGroup.add(tailArmL);
  const tailArmR = new THREE.Mesh(armGeom, vestBlueMat);
  tailArmR.position.set(0.16, 1.08, 0);
  tailArmR.rotation.z = -0.15;
  workerTailGroup.add(tailArmR);
  workerTailGroup.position.set(0, groundY, 0);
  group.add(workerTailGroup);

  // D. Saha İşçisi 2 (Ağaç Temas & Deformasyon Kontrolcüsü - Elinde Kontrol Panosu)
  const workerTreeGroup = createBaseHuman(vestMat, hardHatOrangeMat);
  const treeArmL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.038, 0.42, 8), vestMat);
  treeArmL.position.set(-0.14, 1.18, 0.12);
  treeArmL.rotation.set(Math.PI * 0.32, 0, -Math.PI * 0.15);
  workerTreeGroup.add(treeArmL);
  const treeArmR = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.038, 0.42, 8), vestMat);
  treeArmR.position.set(0.14, 1.18, 0.12);
  treeArmR.rotation.set(Math.PI * 0.32, 0, Math.PI * 0.15);
  workerTreeGroup.add(treeArmR);
  const clipboardGroup = new THREE.Group();
  clipboardGroup.position.set(0, 1.15, 0.25);
  clipboardGroup.rotation.set(Math.PI * 0.25, 0, 0);
  const boardMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.01), clipboardMat);
  clipboardGroup.add(boardMesh);
  const sheetMesh = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.19, 0.003), paperMat);
  sheetMesh.position.set(0, -0.01, 0.006);
  clipboardGroup.add(sheetMesh);
  workerTreeGroup.add(clipboardGroup);
  workerTreeGroup.position.set(0, groundY, 0);
  group.add(workerTreeGroup);

  // E. Saha İşçisi 3 (Çekici Ekskavatör İşaretçisi / Rigger)
  const workerSignalGroup = createBaseHuman(vestMat, hardHatMat);
  const signalArmLPivot = new THREE.Group();
  signalArmLPivot.position.set(-0.16, 1.30, 0);
  const sArmL = new THREE.Mesh(armGeom, vestMat);
  sArmL.position.set(0, 0.24, 0);
  signalArmLPivot.add(sArmL);
  signalArmLPivot.rotation.z = Math.PI * 0.40;
  workerSignalGroup.add(signalArmLPivot);

  const signalArmRPivot = new THREE.Group();
  signalArmRPivot.position.set(0.16, 1.30, 0);
  const sArmR = new THREE.Mesh(armGeom, vestMat);
  sArmR.position.set(0, 0.24, 0);
  signalArmRPivot.add(sArmR);
  signalArmRPivot.rotation.z = -Math.PI * 0.40;
  workerSignalGroup.add(signalArmRPivot);
  workerSignalGroup.position.set(0, groundY, 0);
  group.add(workerSignalGroup);

  // 3. EXCAVATORS (CAT 330 Sınıfı Boru Hattı Ekskavatörü & Sıfır Sapmalı Boru Kıskacı)
  const R_reach = 5.2; // Kol uzanma mesafesi (merkezden boru kıskacı eksenine)
  const H_reach = 2.5; // Palet tabanından boru merkezine (Y=0) dikey yükseklik

  const excBeacons = [];
  const exhaustPuffs = [];
  const smokeMatBase = new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.3 });

  function createExcavator() {
    const exc = new THREE.Group();

    // A. Undercarriage (Paletler ve Şasi)
    const trackGeom = new THREE.BoxGeometry(4.8, 0.85, 0.62);
    const leftTrack = new THREE.Mesh(trackGeom, darkSteelMat);
    leftTrack.position.set(0, 0.42, -1.15);
    exc.add(leftTrack);

    const rightTrack = new THREE.Mesh(trackGeom, darkSteelMat);
    rightTrack.position.set(0, 0.42, 1.15);
    exc.add(rightTrack);

    // Track sprockets & idlers
    const sprocGeom = new THREE.CylinderGeometry(0.38, 0.38, 0.64, 12);
    sprocGeom.rotateX(Math.PI / 2);
    const sp1 = new THREE.Mesh(sprocGeom, darkSteelMat);
    sp1.position.set(-2.2, 0.42, -1.15);
    exc.add(sp1);
    const sp2 = new THREE.Mesh(sprocGeom, darkSteelMat);
    sp2.position.set(2.2, 0.42, -1.15);
    exc.add(sp2);
    const sp3 = new THREE.Mesh(sprocGeom, darkSteelMat);
    sp3.position.set(-2.2, 0.42, 1.15);
    exc.add(sp3);
    const sp4 = new THREE.Mesh(sprocGeom, darkSteelMat);
    sp4.position.set(2.2, 0.42, 1.15);
    exc.add(sp4);

    // Carbody & slewing ring
    const carbody = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.45, 1.8), darkSteelMat);
    carbody.position.set(0, 0.55, 0);
    exc.add(carbody);

    const slewingRing = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.2, 16), darkSteelMat);
    slewingRing.position.set(0, 0.85, 0);
    exc.add(slewingRing);

    // B. Upperstructure (Gövde, Kabin, Karşı Ağırlık)
    const upper = new THREE.Group();
    upper.position.set(0, 0.95, 0);

    const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.15, 2.3), yellowExcavatorMat);
    body.position.set(-0.25, 0.6, 0);
    upper.add(body);

    const counterweight = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.12, 2.28), darkSteelMat);
    counterweight.position.set(-1.8, 0.6, 0);
    upper.add(counterweight);

    const chevron = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 2.1), reflectiveStripeMat);
    chevron.position.set(-2.23, 0.55, 0);
    upper.add(chevron);

    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.8, 8), darkSteelMat);
    exhaust.position.set(-1.1, 1.5, -0.65);
    upper.add(exhaust);

    // Cab roof amber warning beacon + rising exhaust smoke puffs
    const excBeaconMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.8,
      roughness: 0.2
    });
    excBeacons.push(excBeaconMat);
    const excBeacon = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.18, 10), excBeaconMat);
    excBeacon.position.set(0.45, 1.45, 0.65);
    upper.add(excBeacon);

    for (let pIdx = 0; pIdx < 3; pIdx++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 6), smokeMatBase.clone());
      puff.position.set(-1.1, 1.98, -0.65);
      puff.userData = { baseX: -1.1, baseY: 1.98, phase: pIdx / 3 };
      upper.add(puff);
      exhaustPuffs.push(puff);
    }

    // Operator Cab
    const cab = new THREE.Group();
    cab.position.set(0.45, 0.65, 0.65);
    const cabBody = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.35, 0.92), yellowExcavatorMat);
    cab.add(cabBody);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.95, 0.93), glassMat);
    windshield.position.set(0.3, 0.15, 0);
    cab.add(windshield);
    const sideWindow = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.94), glassMat);
    sideWindow.position.set(-0.15, 0.2, 0);
    cab.add(sideWindow);
    upper.add(cab);

    // C. Heavy Monoblock Boom & Chrome Hydraulic Lift Cylinders
    const boomPivot = new THREE.Group();
    boomPivot.position.set(0.9, 0.7, -0.2);

    // Dual chrome lift cylinders
    const cyl1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.8, 10), darkSteelMat);
    cyl1.position.set(-0.2, 0.5, -0.32);
    cyl1.rotation.z = -Math.PI * 0.28;
    boomPivot.add(cyl1);
    const rod1 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.3, 10), chromeMat);
    rod1.position.set(0.4, 1.1, -0.32);
    rod1.rotation.z = -Math.PI * 0.28;
    boomPivot.add(rod1);

    const cyl2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.8, 10), darkSteelMat);
    cyl2.position.set(-0.2, 0.5, 0.32);
    cyl2.rotation.z = -Math.PI * 0.28;
    boomPivot.add(cyl2);
    const rod2 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.3, 10), chromeMat);
    rod2.position.set(0.4, 1.1, 0.32);
    rod2.rotation.z = -Math.PI * 0.28;
    boomPivot.add(rod2);

    const boomBase = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.45, 0.4), yellowExcavatorMat);
    boomBase.position.set(1.0, 1.1, 0);
    boomBase.rotation.z = Math.PI * 0.26;
    boomPivot.add(boomBase);

    const boomElbow = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.4, 0.36), yellowExcavatorMat);
    boomElbow.position.set(2.4, 1.75, 0);
    boomElbow.rotation.z = -Math.PI * 0.12;
    boomPivot.add(boomElbow);

    upper.add(boomPivot);

    // Stick / Arm
    const stick = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.35, 0.3), yellowExcavatorMat);
    stick.position.set(4.4, 2.05 - 0.95, -0.2);
    stick.rotation.z = -Math.PI * 0.38;
    upper.add(stick);

    const stickCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1.6, 8), darkSteelMat);
    stickCyl.position.set(2.8, 2.55 - 0.95, -0.2);
    stickCyl.rotation.z = -Math.PI * 0.18;
    upper.add(stickCyl);
    const stickRod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 8), chromeMat);
    stickRod.position.set(3.6, 2.35 - 0.95, -0.2);
    stickRod.rotation.z = -Math.PI * 0.18;
    upper.add(stickRod);

    // D. Specialized Pipeline Clamp Tool (Sıfır Sapmalı Boru Tutucu)
    // Centered exactly at local (R_reach = 5.2, H_reach = 2.5, 0)
    const clampGroup = new THREE.Group();
    clampGroup.position.set(R_reach, H_reach - 0.95, 0);

    const rotator = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 12), darkSteelMat);
    rotator.position.set(0, 0.25, 0);
    clampGroup.add(rotator);

    const collarGeom = new THREE.TorusGeometry(pr + 0.035, 0.045, 10, 24);
    collarGeom.rotateY(Math.PI / 2);
    const clampCollar = new THREE.Mesh(collarGeom, darkSteelMat);
    clampGroup.add(clampCollar);

    const jaw1 = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.08, 0.12), darkSteelMat);
    jaw1.position.set(0, pr + 0.05, -pr * 0.7);
    clampGroup.add(jaw1);
    const jaw2 = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.08, 0.12), darkSteelMat);
    jaw2.position.set(0, pr + 0.05, pr * 0.7);
    clampGroup.add(jaw2);

    upper.add(clampGroup);
    exc.add(upper);

    exc.userData = {
      R_reach,
      H_reach,
      upper,
      clampGroup
    };

    return exc;
  }

  const excavatorLeft = createExcavator();
  const excavatorRight = createExcavator();
  group.add(excavatorLeft);
  group.add(excavatorRight);

  group.userData = {
    treeGroup,
    trunk,
    canopyGroup,
    tireBumper,
    siteSignGroup,
    treeR,
    groundY,
    workerGroup,
    workerSpeech,
    rightArmPivot,
    inspectorGroup,
    inspSpeech,
    recLedMat,
    workerTailGroup,
    workerTreeGroup,
    workerSignalGroup,
    signalArmLPivot,
    signalArmRPivot,
    excavatorLeft,
    excavatorRight,
    excBeacons,
    exhaustPuffs,
    updateSpeechBubble,
    R_reach,
    pr
  };

  return group;
}

function updateTreeBendSceneAt(calc, stepIndex) {
  if (!treeBendGroup3D || !treeBendGroup3D.userData) return;
  const ud = treeBendGroup3D.userData;
  const pr = ud.pr;

  // Sturdy tree stands anchored at (0, 0, treeZ) touching pipe intrados via truck tire bumper
  const treeX = 0;
  const treeZ = -(ud.treeR + pr + 0.24);
  const progress = Math.min(1, Math.max(0, (stepIndex || 0) / Math.max(1, calc.numPulls || 1)));
  ud.treeGroup.position.set(treeX, 0, treeZ);
  ud.treeGroup.rotation.x = -progress * 0.045; // Subtle elastic flex of trunk under pipe load
  if (ud.tireBumper) {
    ud.tireBumper.position.set(0, 0, -pr - 0.14);
  }
  if (ud.siteSignGroup) {
    ud.siteSignGroup.position.set(-3.2, ud.groundY, treeZ - ud.treeR - 0.4);
    ud.siteSignGroup.rotation.y = 0.28;
  }

  // 1. Field foreman stands safely behind the anchored tree trunk (in -Z)
  // Absolutely zero clipping with the pipe at any deflection angle
  const workerZ = treeZ - ud.treeR - 1.2;
  const workerX = 1.2;
  ud.workerGroup.position.set(workerX, ud.groundY, workerZ);
  ud.workerGroup.rotation.y = -Math.PI * 0.22;

  // 2. Site Inspector (Şantiye Kontrolörü) recording video with phone
  // Stands with wide unobstructed vantage point aiming smartphone directly at the tree-pipe bend zone
  if (ud.inspectorGroup) {
    const inspX = 3.2;
    const inspZ = treeZ - ud.treeR - 1.4;
    ud.inspectorGroup.position.set(inspX, ud.groundY, inspZ);
    ud.inspectorGroup.rotation.y = Math.atan2(-inspX, -( -pr - inspZ));
  }

  // 3. Worker 2 (Ağaç / Temas Gözlemcisi) inspecting clearance on the opposite flank of the tree
  if (ud.workerTreeGroup) {
    const treeObsX = -1.8;
    const treeObsZ = treeZ - ud.treeR - 0.8;
    ud.workerTreeGroup.position.set(treeObsX, ud.groundY, treeObsZ);
    ud.workerTreeGroup.rotation.y = Math.atan2(0 - treeObsX, -pr - treeObsZ);
  }

  // 4. Excavators and dynamic workers (Tail worker & Signaler worker)
  if (bendCurve3D && bendCurve3D.curve) {
    const ptStart = bendCurve3D.curve.getPointAt(0); // Front tip of pipe (emerging bent pipe)
    const ptEnd = bendCurve3D.curve.getPointAt(1);   // Rear tip of pipe (unbent tail)
    const tangStart = bendCurve3D.curve.getTangentAt(0).normalize();
    const R_reach = ud.R_reach || 5.2;

    // Right excavator holding pipe front (bending and pulling into +X, +Z):
    const excFrontX = ptStart.x + R_reach * tangStart.x;
    const excFrontZ = ptStart.z + R_reach * tangStart.z;
    ud.excavatorRight.position.set(excFrontX, ud.groundY, excFrontZ);
    ud.excavatorRight.rotation.y = Math.atan2(-tangStart.z, -tangStart.x);

    // Left excavator holding pipe rear (feeding and supporting straight tail at -X):
    ud.excavatorLeft.position.set(ptEnd.x - R_reach, ud.groundY, ptEnd.z);
    ud.excavatorLeft.rotation.y = 0;

    // Worker 1 (Tail / Infeed Seam Observer): stands near straight pipe tail
    if (ud.workerTailGroup) {
      const tailX = Math.min(-3.6, ptEnd.x + 2.4);
      ud.workerTailGroup.position.set(tailX, ud.groundY, -1.8);
      ud.workerTailGroup.rotation.y = Math.PI * 0.45;
    }

    // Worker 3 (Front Rigging Signaler): stands at safe lateral offset guiding front excavator operator
    if (ud.workerSignalGroup) {
      const sigX = ptStart.x - 2.6 * tangStart.z;
      const sigZ = ptStart.z + 2.6 * tangStart.x;
      ud.workerSignalGroup.position.set(sigX, ud.groundY, sigZ);
      ud.workerSignalGroup.rotation.y = Math.atan2(excFrontX - sigX, excFrontZ - sigZ);
    }
  }

  // Thumbs up and crew reaction logic when bend is completed!
  const isComplete = (stepIndex >= calc.numPulls);
  if (isComplete) {
    // Raise arm and give prominent THUMBS UP! 👍
    ud.rightArmPivot.rotation.x = -Math.PI * 0.52;
    ud.rightArmPivot.rotation.y = 0.25;
    ud.rightArmPivot.rotation.z = -0.15;
    if (ud.signalArmLPivot && ud.signalArmRPivot) {
      ud.signalArmLPivot.rotation.z = Math.PI * 0.18;
      ud.signalArmRPivot.rotation.z = -Math.PI * 0.18;
    }
    if (dom.badgeEasterEggThumbsUp) {
      dom.badgeEasterEggThumbsUp.style.display = 'inline-block';
      dom.badgeEasterEggThumbsUp.textContent = '👷 Şantiye Ekibi: Tamamdır Usta! 👍 📱 Kayıt Alındı';
    }
    if (ud.updateSpeechBubble && ud.workerSpeech && ud.inspSpeech) {
      ud.updateSpeechBubble(ud.workerSpeech, 'Tamamdır usta! 👍', 'Göz kararı 10 numara oldu!', '#10b981');
      ud.updateSpeechBubble(ud.inspSpeech, 'Kayıt tamamlandı 📱', 'Videoyu şantiye grubuna attım', '#10b981');
    }
  } else {
    // Directing arm gestures during bending
    const wave = Math.sin((stepIndex || 1) * 1.8) * 0.35;
    ud.rightArmPivot.rotation.x = -0.45 + wave;
    ud.rightArmPivot.rotation.y = 0.4;
    ud.rightArmPivot.rotation.z = -0.2;
    if (ud.signalArmLPivot && ud.signalArmRPivot) {
      const sigWave = Math.sin((stepIndex || 1) * 2.4) * 0.22;
      ud.signalArmLPivot.rotation.z = Math.PI * 0.40 + sigWave;
      ud.signalArmRPivot.rotation.z = -Math.PI * 0.40 - sigWave;
    }
    if (ud.updateSpeechBubble && ud.workerSpeech && ud.inspSpeech) {
      const rem = Math.max(0, (calc.numPulls || 1) - (stepIndex || 0));
      ud.updateSpeechBubble(ud.workerSpeech, rem <= 2 ? 'Az kaldı, yavaş çek!' : 'Asıl bakalım usta!', `Kalan tahmini paso: ${rem}`, '#f97316');
      ud.updateSpeechBubble(ud.inspSpeech, 'REC ● Kayıttayım abi!', 'Ağaç sağlam esniyor...', '#84cc16');
    }
    if (dom.badgeEasterEggThumbsUp) {
      dom.badgeEasterEggThumbsUp.style.display = 'none';
    }
  }
}

function enterTreeBendMode() {
  state.isTreeBendMode = true;
  stopBendAnimation(false);
  removeBendingMachine();
  removeTreeBendScene();
  const calc = runCalculations();
  const pr = (state.od / 1000) / 2;
  treeBendGroup3D = buildTreeBendScene(pr, calc);
  if (scene3D) scene3D.add(treeBendGroup3D);
  update3DPipe(calc);
  if (camera3D && controls3D) {
    set3DCameraPreset('iso');
  }
  if (dom.btnExitTreeMode) dom.btnExitTreeMode.style.display = 'inline-block';
  if (dom.visInfoLabel) dom.visInfoLabel.textContent = '🌳 Gizli Mod: Şantiye Ağaç & Ekskavatör Bükümü (Çıkış: ESC)';
  if (dom.badgeEasterEggThumbsUp) {
    dom.badgeEasterEggThumbsUp.style.display = 'inline-block';
    dom.badgeEasterEggThumbsUp.textContent = '🚜 Ağaç Bükümü Modu Aktif! "▶ Bükümü Oynat"a basın';
  }
}

function exitTreeBendMode() {
  state.isTreeBendMode = false;
  stopBendAnimation(false);
  removeTreeBendScene();
  if (dom.btnExitTreeMode) dom.btnExitTreeMode.style.display = 'none';
  if (dom.badgeEasterEggThumbsUp) dom.badgeEasterEggThumbsUp.style.display = 'none';
  if (dom.visInfoLabel) dom.visInfoLabel.textContent = '3D WebGL Modeli • Canlı Güncelleme';
  ensureMachine();
  update3DPipe(runCalculations());
}

function placeBendingMachineAt(sMeters) {
  if (!machineGroup3D || !bendCurve3D || !bendCurve3D.curve) return;
  const u = Math.min(1, Math.max(0, sMeters / Math.max(1e-9, bendCurve3D.len)));
  machineGroup3D.position.copy(bendCurve3D.curve.getPointAt(u));
  machineGroup3D.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 0, 1),
    bendCurve3D.curve.getTangentAt(u).normalize()
  );
}

function setRamPressed(pressed) {
  if (!machineGroup3D || !machineGroup3D.userData.ram) return;
  machineGroup3D.userData.ram.position.y =
    machineGroup3D.userData.ramBaseY - (pressed ? machineGroup3D.userData.pr * 0.55 : 0);
}

let _animUiSig = '';
function syncAnimUI() {
  const calc = runCalculations();
  const total = calc.numPulls || 0;
  const currentStep = bendAnim.active ? bendAnim.step : (bendAnim.done > 0 ? total : 0);
  // Skip redundant DOM writes on every keystroke-driven updateUI
  const sig = `${bendAnim.playing ? 1 : 0}|${bendAnim.active ? 1 : 0}|${currentStep}|${total}|${bendAnim.done}`;
  if (sig === _animUiSig) return;
  _animUiSig = sig;
  if (dom.btn3dPlay) {
    dom.btn3dPlay.textContent = bendAnim.playing ? '⏸ Duraklat' : '▶ Bükümü Oynat';
    dom.btn3dPlay.setAttribute('aria-pressed', String(bendAnim.playing));
  }
  if (dom.slider3dStep) {
    dom.slider3dStep.max = String(total);
    dom.slider3dStep.value = String(currentStep);
    dom.slider3dStep.disabled = total <= 0;
  }
  if (dom.btn3dStepPrev) {
    dom.btn3dStepPrev.disabled = currentStep <= 0;
  }
  if (dom.btn3dStep) {
    dom.btn3dStep.disabled = total > 0 && currentStep >= total;
  }
  if (dom.animProgress) {
    if (bendAnim.done > 0) {
      dom.animProgress.textContent = `Tamamlandı • ${bendAnim.done}/${total}`;
    } else if (bendAnim.active) {
      const curAng = (state.targetAngle * (currentStep / Math.max(1, total))).toFixed(2);
      dom.animProgress.textContent = currentStep === 0
        ? `Düz Boru (0.00°)`
        : `Paso ${currentStep}/${total} (${curAng}°)`;
    } else {
      dom.animProgress.textContent = 'Hazır';
    }
  }
}

function ensureMachine() {
  if (!scene3D || typeof THREE === 'undefined') return;
  if (state.isTreeBendMode) {
    if (!treeBendGroup3D) {
      removeBendingMachine();
      const calc = runCalculations();
      treeBendGroup3D = buildTreeBendScene((state.od / 1000) / 2, calc);
      scene3D.add(treeBendGroup3D);
    }
    return;
  }
  if (treeBendGroup3D) {
    removeTreeBendScene();
  }
  if (!machineGroup3D) {
    machineGroup3D = buildBendingMachine((state.od / 1000) / 2);
    scene3D.add(machineGroup3D);
  }
}

// Render animation step k (0 to numPulls): bend grows to k net pulls with pipe
// feeding through stationary bending machine anchored at (0,0,0).
function renderAnimStep(k) {
  const calc = runCalculations();
  const clampedK = Math.max(0, Math.min(calc.numPulls, k));
  const ang = state.targetAngle * (clampedK / Math.max(1, calc.numPulls));
  animLowDetail = true;
  bendAnim.step = clampedK;
  bendAnim.total = calc.numPulls;
  try {
    update3DPipe(calc, ang);
  } finally {
    animLowDetail = false; // never leak low-detail mode into static views
  }
  if (state.isTreeBendMode) {
    updateTreeBendSceneAt(calc, clampedK);
  } else {
    setRamPressed(clampedK > 0);
    if (machineGroup3D) {
      machineGroup3D.position.set(0, 0, 0);
      machineGroup3D.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(1, 0, 0)
      );
    }
  }
  if (dom.tbodyPulls) {
    const rows = dom.tbodyPulls.querySelectorAll('tr');
    rows.forEach((tr) => {
      const step = Number(tr.dataset.step);
      if (clampedK > 0 && step === clampedK) {
        tr.classList.add('selected-pull-row');
        tr.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } else {
        tr.classList.remove('selected-pull-row');
      }
    });
  }
  syncAnimUI();
}

function animTick() {
  if (!bendAnim.playing) return;
  const calc = runCalculations();
  if (bendAnim.step >= calc.numPulls) {
    stopBendAnimation(true, true);
    return;
  }
  renderAnimStep(bendAnim.step + 1);
  const interval = animStepInterval(bendAnim.total);
  bendAnim.timer = setTimeout(() => {
    setRamPressed(false);
    if (!bendAnim.playing) return;
    bendAnim.timer = setTimeout(animTick, Math.round(interval * 0.37));
  }, Math.round(interval * 0.63));
}

function startBendAnimation() {
  if (!dom.view3D.classList.contains('active') || typeof THREE === 'undefined') return;
  const calc = runCalculations();
  bendAnim.total = calc.numPulls;
  if (bendAnim.step >= calc.numPulls) bendAnim.step = 0;
  ensureMachine();
  if (!state.isTreeBendMode && machineGroup3D) {
    machineGroup3D.position.set(0, 0, 0);
    machineGroup3D.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(1, 0, 0)
    );
  }
  if (!state.isTreeBendMode && !machineGroup3D) return;
  if (state.isTreeBendMode && !treeBendGroup3D) return;
  bendAnim.active = true;
  bendAnim.playing = true;
  syncAnimUI();
  animTick();
}

function stopBendAnimation(restoreStatic, keepFinal) {
  bendAnim.playing = false;
  if (bendAnim.timer) {
    clearTimeout(bendAnim.timer);
    bendAnim.timer = null;
  }
  const wasActive = bendAnim.active;
  bendAnim.active = false;
  bendAnim.step = 0;
  bendAnim.done = (keepFinal && bendAnim.total > 0) ? bendAnim.total : 0;
  animLowDetail = false;
  if (!state.isTreeBendMode) {
    removeBendingMachine();
  } else if (treeBendGroup3D && keepFinal) {
    const calc = runCalculations();
    updateTreeBendSceneAt(calc, calc.numPulls);
  }
  syncAnimUI();
  if (restoreStatic && wasActive && dom.view3D.classList.contains('active')) {
    update3DPipe(runCalculations());
  }
}

/* ==========================================================================
   Optional A4 Print Sheet 3D Snapshot Attachment
   ========================================================================== */

let attached3DPrintUrl = null;

function capture3DSnapshotDataURL() {
  if (!is3DInitialized || !renderer3D || !scene3D || !camera3D || is3DContextLost) return null;
  try {
    renderer3D.render(scene3D, camera3D);
    return renderer3D.domElement.toDataURL('image/png');
  } catch (err) {
    return null;
  }
}

function toggle3DPrintAttach() {
  if (attached3DPrintUrl) {
    attached3DPrintUrl = null;
    if (dom.btn3dPrintAttach) {
      dom.btn3dPrintAttach.textContent = '🖨️ Föye Ekle: Kapalı';
      dom.btn3dPrintAttach.setAttribute('aria-pressed', 'false');
      dom.btn3dPrintAttach.classList.remove('active');
    }
    if (typeof showToast === 'function') {
      showToast('3D görüntü A4 baskı föyünden kaldırıldı.', 'info');
    }
    return;
  }

  const url = capture3DSnapshotDataURL();
  if (!url) {
    if (typeof showToast === 'function') {
      showToast('3D görüntü yakalanamadı; lütfen 3D görünümün yüklendiğinden emin olun.', 'warn');
    }
    return;
  }
  attached3DPrintUrl = url;
  if (dom.btn3dPrintAttach) {
    dom.btn3dPrintAttach.textContent = '🖨️ Föye Eklendi ✓';
    dom.btn3dPrintAttach.setAttribute('aria-pressed', 'true');
    dom.btn3dPrintAttach.classList.add('active');
  }
  if (typeof showToast === 'function') {
    showToast('Güncel 3D görünüm A4 QC baskı föyüne eklendi.', 'pass');
  }
}
