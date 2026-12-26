import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { applyShadingToGroup } from './cad/meshModifier.js';
import { buildEdgeSelectionOverlayGroup } from './cad/edgeOverlay3D.js';
import { pickSelectableEdgeFromRay } from './cad/selectableEdges.js';
import { buildMeasureOverlayGroup, performMeasureRaycast } from './cad/measureOverlay3D.js';
import { PointerTapTracker } from './cad/viewportGesture.js';

function detectSoftwareWebGL() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createContactShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 126);
    grad.addColorStop(0, 'rgba(15, 23, 42, 0.34)');
    grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.14)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const THEME_PALETTE = {
  dark: { bg: 0x0e1525, exposure: 1.08, shadowOpacity: 0.55 },
  light: { bg: 0xbfc9d6, exposure: 0.94, shadowOpacity: 0.45 }
};

export function createCadViewport(container, callbacks) {
  const isSoftwareGl = detectSoftwareWebGL();
  const width = Math.max(300, container.clientWidth);
  const height = Math.max(260, container.clientHeight);

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance'
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  let currentTheme = callbacks.getTheme();
  const pal = THEME_PALETTE[currentTheme];
  renderer.toneMappingExposure = pal.exposure;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(pal.bg);
  scene.fog = new THREE.FogExp2(pal.bg, currentTheme === 'light' ? 0.0018 : 0.0022);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(36, width / height, 0.5, 1000);
  camera.position.set(22, 24, 62);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.08;
  controls.minDistance = 18;
  controls.maxDistance = 260;
  controls.target.set(0, 0, 0);

  const hemi = new THREE.HemisphereLight(0xf1f5f9, 0x64748b, currentTheme === 'light' ? 0.72 : 0.85);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff4e0, currentTheme === 'light' ? 1.85 : 2.2);
  keyLight.position.set(35, 55, 42);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 10;
  keyLight.shadow.camera.far = 160;
  const d = 40;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xdbeafe, 1.1);
  rimLight.position.set(-45, 22, -38);
  scene.add(rimLight);

  // Stronger grid contrast in light mode so depth & part silhouette read effortlessly
  const lightGrid = new THREE.GridHelper(180, 36, 0x6f829c, 0x9aa8bc);
  lightGrid.position.y = -20;
  lightGrid.visible = currentTheme === 'light';
  scene.add(lightGrid);

  const darkGrid = new THREE.GridHelper(180, 36, 0x334155, 0x1b2436);
  darkGrid.position.y = -20;
  darkGrid.visible = currentTheme === 'dark';
  scene.add(darkGrid);

  const shadowTex = createContactShadowTexture();
  const shadowGeo = new THREE.PlaneGeometry(76, 36);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: pal.shadowOpacity
  });
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.position.y = -19.95;
  scene.add(shadowDisc);

  let activeAssembly = null;
  let activeDispose = null;
  let measureOverlayGroup = null;
  let measureOverlayDispose = null;
  let edgeOverlayGroup = null;
  let edgeOverlayDispose = null;
  let lastPartId = null;
  let lastBendAngle = null;
  let hasAutoFramed = false;

  let animFrameId = 0;
  let camAnimStart = 0;
  let camAnimDur = 0;
  const camFromPos = new THREE.Vector3();
  const camToPos = new THREE.Vector3();
  const camFromTarget = new THREE.Vector3();
  const camToTarget = new THREE.Vector3();
  let needsRender = true;
  let needsGizmoRedraw = true;
  const _lastCamPos = new THREE.Vector3();
  const _lastCamQuat = new THREE.Quaternion();
  function markDirty(gizmoAlso = true) {
    needsRender = true;
    if (gizmoAlso) needsGizmoRedraw = true;
  }

  controls.addEventListener('change', () => markDirty(true));

  function getBoundingFitDistance() {
    if (activeAssembly) {
      const box = new THREE.Box3().setFromObject(activeAssembly);
      const sphere = new THREE.Sphere();
      box.getBoundingSphere(sphere);
      const vFov = (camera.fov * Math.PI) / 180;
      const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
      const limFov = Math.min(vFov, hFov);
      return {
        center: sphere.center,
        dist: Math.max(40, Math.min(230, (sphere.radius / Math.sin(limFov / 2)) * 1.42))
      };
    }
    const summary = callbacks.getSummary();
    const span = Math.max(24, summary.boundingLengthMm, summary.boundingRadiusMm * 2.1);
    return { center: new THREE.Vector3(0, 0, 0), dist: Math.max(48, Math.min(230, span * 2.1)) };
  }

  function frameCameraToDirection(dirArr, instant = false) {
    const { center, dist } = getBoundingFitDistance();
    const dir = new THREE.Vector3(dirArr[0], dirArr[1], dirArr[2]).normalize();
    const targetPos = center.clone().add(dir.multiplyScalar(dist));

    if (instant || isSoftwareGl) {
      camera.position.copy(targetPos);
      controls.target.copy(center);
      controls.update();
      camAnimDur = 0;
      return;
    }

    camFromPos.copy(camera.position);
    camToPos.copy(targetPos);
    camFromTarget.copy(controls.target);
    camToTarget.copy(center);
    camAnimStart = performance.now();
    camAnimDur = 300;
    markDirty(true);
  }

  function applyTheme(theme) {
    currentTheme = theme;
    const p = THEME_PALETTE[theme] || THEME_PALETTE.dark;
    scene.background.setHex(p.bg);
    scene.fog.color.setHex(p.bg);
    scene.fog.density = theme === 'light' ? 0.0018 : 0.0022;
    renderer.toneMappingExposure = p.exposure;
    hemi.intensity = theme === 'light' ? 0.72 : 0.85;
    keyLight.intensity = theme === 'light' ? 1.85 : 2.2;
    lightGrid.visible = theme === 'light';
    darkGrid.visible = theme === 'dark';
    shadowMat.opacity = p.shadowOpacity;
    rebuildEdgeOverlay();
    markDirty(true);
  }

  function rebuildEdgeOverlay() {
    if (edgeOverlayGroup) {
      scene.remove(edgeOverlayGroup);
      edgeOverlayDispose?.();
      edgeOverlayGroup = null;
      edgeOverlayDispose = null;
    }
    const edgeState = callbacks.getEdgeState();
    // Respect "Hide Selected Edges" toggle (when not actively picking edges)
    if (edgeState.hideSelectedEdges && !edgeState.edgePickActive) {
      return;
    }
    const summary = callbacks.getSummary();
    const spanMm = Math.max(24, summary.boundingLengthMm, summary.boundingRadiusMm * 2);
    const res = buildEdgeSelectionOverlayGroup({
      edges: edgeState.selectableEdges,
      selectedEdgeIds: edgeState.selectedEdgeIds,
      hoveredEdgeId: edgeState.hoveredEdgeId,
      edgePickActive: edgeState.edgePickActive,
      spanMm,
      theme: currentTheme
    });
    edgeOverlayGroup = res.group;
    edgeOverlayDispose = res.dispose;
    scene.add(edgeOverlayGroup);
    markDirty(false);
  }

  function rebuildMeasureOverlay() {
    if (measureOverlayGroup) {
      scene.remove(measureOverlayGroup);
      measureOverlayDispose?.();
      measureOverlayGroup = null;
      measureOverlayDispose = null;
    }
    const mState = callbacks.getMeasureState();
    if (!mState.active && mState.picks.length === 0) return;
    const summary = callbacks.getSummary();
    const spanMm = Math.max(24, summary.boundingLengthMm, summary.boundingRadiusMm * 2);
    const res = buildMeasureOverlayGroup(mState.picks, mState.hoverPick, mState.analysis, spanMm);
    measureOverlayGroup = res.group;
    measureOverlayDispose = res.dispose;
    scene.add(measureOverlayGroup);
    markDirty(false);
  }

  function reapplyShading(opts = {}) {
    if (!activeAssembly) return;
    applyShadingToGroup(activeAssembly, callbacks.getShadingOptions(), opts);
    markDirty(false);
  }

  function rebuildModel(opts = {}) {
    const fast = Boolean(opts.fast);
    if (activeAssembly) {
      scene.remove(activeAssembly);
      activeDispose?.();
      activeAssembly = null;
      activeDispose = null;
    }

    const built = callbacks.buildActive3D(isSoftwareGl, { fast });
    activeAssembly = built.group;
    activeDispose = built.dispose;
    applyShadingToGroup(activeAssembly, callbacks.getShadingOptions(), { fast });
    scene.add(activeAssembly);

    const box = new THREE.Box3().setFromObject(activeAssembly);
    const groundY = Math.min(-18, box.min.y - 3.5);
    lightGrid.position.y = groundY;
    darkGrid.position.y = groundY;
    shadowDisc.position.y = groundY + 0.05;

    const partId = callbacks.getActivePartId();
    const curTitle = callbacks.getSummary().partTitle;
    const angleMatch = curTitle.match(/\((\d+)°/);
    const curAngle = angleMatch ? angleMatch[1] : null;
    if (!hasAutoFramed || lastPartId !== partId || lastBendAngle !== curAngle) {
      const presets = callbacks.getCameraPresets();
      if (presets.length > 0) {
        frameCameraToDirection(presets[0].direction, !hasAutoFramed);
      }
      hasAutoFramed = true;
      lastPartId = partId;
      lastBendAngle = curAngle;
    }

    callbacks.onMeshGroupReady?.(activeAssembly);
    if (!fast) {
      rebuildEdgeOverlay();
      rebuildMeasureOverlay();
      if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true;
    }
    markDirty(true);
  }

  /* ------------------------------------------------------------------------
     Blender-Style Interactive 3D Viewport Orientation Gizmo
     (X Red, Y Green, Z Blue — filled +axis with labels, ringed -axis dots)
     ------------------------------------------------------------------------ */
  const gizmoCanvas = callbacks.gizmoCanvas || null;
  const gizmoTooltip = callbacks.gizmoTooltip || null;
  const gizmoCtx = gizmoCanvas ? gizmoCanvas.getContext('2d') : null;
  const GIZMO_AXES = [
    { key: '+x', label: 'X', tipLabel: '+X', dir: new THREE.Vector3(1, 0, 0), color: '#f4435d', negFill: '#5a2530', positive: true },
    { key: '+y', label: 'Y', tipLabel: '+Y', dir: new THREE.Vector3(0, 1, 0), color: '#8bc34a', negFill: '#3b4e24', positive: true },
    { key: '+z', label: 'Z', tipLabel: '+Z', dir: new THREE.Vector3(0, 0, 1), color: '#2d8cff', negFill: '#203f66', positive: true },
    { key: '-x', label: '-X', tipLabel: '-X', dir: new THREE.Vector3(-1, 0, 0), color: '#f4435d', negFill: 'rgba(130, 38, 52, 0.62)', positive: false },
    { key: '-y', label: '-Y', tipLabel: '-Y', dir: new THREE.Vector3(0, -1, 0), color: '#8bc34a', negFill: 'rgba(72, 108, 36, 0.62)', positive: false },
    { key: '-z', label: '-Z', tipLabel: '-Z', dir: new THREE.Vector3(0, 0, -1), color: '#2d8cff', negFill: 'rgba(34, 78, 138, 0.62)', positive: false }
  ];
  let gizmoHoveredKey = null;
  let gizmoHoverInside = false;
  let gizmoDragging = false;
  let gizmoMoved = false;
  let gizmoLastX = 0;
  let gizmoLastY = 0;
  let gizmoProjected = [];
  const _invQuat = new THREE.Quaternion();
  const _tmpVec = new THREE.Vector3();

  function updateGizmoTooltip() {
    if (!gizmoTooltip) return;
    if (gizmoDragging || !gizmoHoverInside) {
      gizmoTooltip.classList.add('is-hidden');
      return;
    }
    const axis = gizmoHoveredKey ? GIZMO_AXES.find((a) => a.key === gizmoHoveredKey) : null;
    if (axis) {
      gizmoTooltip.innerHTML = `<div>Click: Align to <strong>${axis.tipLabel}</strong> view</div><div>Drag: Orbit the view</div>`;
    } else {
      gizmoTooltip.innerHTML = `<div>Click axis: Align view</div><div>Drag: Orbit the view</div>`;
    }
    gizmoTooltip.classList.remove('is-hidden');
  }

  function renderGizmo() {
    if (!gizmoCtx || !gizmoCanvas) return;
    const w = gizmoCanvas.width;
    const h = gizmoCanvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const arm = w * 0.34;
    const posR = w * 0.108;
    const negR = w * 0.088;

    gizmoCtx.clearRect(0, 0, w, h);

    // Translucent circular backdrop ring whenever cursor enters gizmo area (Blender style)
    if (gizmoHoverInside || gizmoHoveredKey || gizmoDragging) {
      gizmoCtx.beginPath();
      gizmoCtx.arc(cx, cy, w * 0.46, 0, Math.PI * 2);
      gizmoCtx.fillStyle = currentTheme === 'light' ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.12)';
      gizmoCtx.fill();
    }

    _invQuat.copy(camera.quaternion).invert();
    gizmoProjected = GIZMO_AXES.map((a) => {
      _tmpVec.copy(a.dir).applyQuaternion(_invQuat);
      return {
        axis: a,
        sx: cx + _tmpVec.x * arm,
        sy: cy - _tmpVec.y * arm,
        depth: _tmpVec.z,
        radius: a.positive ? posR : negR
      };
    }).sort((a, b) => a.depth - b.depth);

    // Draw stems for positive axes first (depth ordered)
    for (const p of gizmoProjected) {
      if (!p.axis.positive) continue;
      gizmoCtx.beginPath();
      gizmoCtx.moveTo(cx, cy);
      gizmoCtx.lineTo(p.sx, p.sy);
      gizmoCtx.strokeStyle = p.axis.color;
      gizmoCtx.lineWidth = w * 0.026;
      gizmoCtx.lineCap = 'round';
      gizmoCtx.stroke();
    }

    // Center dot
    gizmoCtx.beginPath();
    gizmoCtx.arc(cx, cy, w * 0.018, 0, Math.PI * 2);
    gizmoCtx.fillStyle = currentTheme === 'light' ? '#334155' : '#94a3b8';
    gizmoCtx.fill();

    // Draw axis circles sorted back to front
    for (const p of gizmoProjected) {
      const hovered = p.axis.key === gizmoHoveredKey;
      const r = hovered ? p.radius * 1.14 : p.radius;

      gizmoCtx.beginPath();
      gizmoCtx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
      if (p.axis.positive) {
        gizmoCtx.fillStyle = p.axis.color;
        gizmoCtx.globalAlpha = p.depth < -0.15 && !hovered ? 0.8 : 1;
        gizmoCtx.fill();
        gizmoCtx.globalAlpha = 1;
        gizmoCtx.fillStyle = '#0f172a';
        gizmoCtx.font = `700 ${Math.round(r * 1.25)}px Inter, "Segoe UI", sans-serif`;
        gizmoCtx.textAlign = 'center';
        gizmoCtx.textBaseline = 'middle';
        gizmoCtx.fillText(p.axis.label, p.sx, p.sy + 0.5);
      } else {
        gizmoCtx.fillStyle = p.axis.negFill;
        gizmoCtx.fill();
        gizmoCtx.strokeStyle = p.axis.color;
        gizmoCtx.lineWidth = hovered ? w * 0.024 : w * 0.016;
        gizmoCtx.stroke();
        if (hovered) {
          gizmoCtx.fillStyle = '#ffffff';
          gizmoCtx.font = `700 ${Math.round(r * 1.05)}px Inter, "Segoe UI", sans-serif`;
          gizmoCtx.textAlign = 'center';
          gizmoCtx.textBaseline = 'middle';
          gizmoCtx.fillText(p.axis.label, p.sx, p.sy + 0.5);
        }
      }
    }
  }

  function isInsideGizmoRing(ev) {
    if (!gizmoCanvas) return false;
    const rect = gizmoCanvas.getBoundingClientRect();
    const scaleX = gizmoCanvas.width / rect.width;
    const scaleY = gizmoCanvas.height / rect.height;
    const x = (ev.clientX - rect.left) * scaleX;
    const y = (ev.clientY - rect.top) * scaleY;
    return Math.hypot(x - gizmoCanvas.width * 0.5, y - gizmoCanvas.height * 0.5) <= gizmoCanvas.width * 0.46;
  }

  function hitTestGizmo(ev) {
    if (!gizmoCanvas) return null;
    const rect = gizmoCanvas.getBoundingClientRect();
    const scaleX = gizmoCanvas.width / rect.width;
    const scaleY = gizmoCanvas.height / rect.height;
    const x = (ev.clientX - rect.left) * scaleX;
    const y = (ev.clientY - rect.top) * scaleY;
    for (let i = gizmoProjected.length - 1; i >= 0; i--) {
      const p = gizmoProjected[i];
      if (Math.hypot(x - p.sx, y - p.sy) <= p.radius * 1.25) return p.axis;
    }
    return null;
  }

  function onGizmoDown(ev) {
    if (!gizmoCanvas) return;
    gizmoDragging = true;
    gizmoHoverInside = true;
    gizmoMoved = false;
    gizmoLastX = ev.clientX;
    gizmoLastY = ev.clientY;
    gizmoCanvas.setPointerCapture?.(ev.pointerId);
    needsGizmoRedraw = true;
    updateGizmoTooltip();
  }

  function onGizmoMove(ev) {
    if (!gizmoCanvas) return;
    if (gizmoDragging) {
      const dx = ev.clientX - gizmoLastX;
      const dy = ev.clientY - gizmoLastY;
      if (Math.abs(dx) + Math.abs(dy) > 1.5) gizmoMoved = true;
      gizmoLastX = ev.clientX;
      gizmoLastY = ev.clientY;

      const offset = camera.position.clone().sub(controls.target);
      const sph = new THREE.Spherical().setFromVector3(offset);
      sph.theta -= dx * 0.012;
      sph.phi = Math.max(0.05, Math.min(Math.PI - 0.05, sph.phi - dy * 0.012));
      offset.setFromSpherical(sph);
      camera.position.copy(controls.target).add(offset);
      camera.lookAt(controls.target);
      controls.update();
      markDirty(true);
      return;
    }
    const inside = isInsideGizmoRing(ev);
    const hit = hitTestGizmo(ev);
    const nextInside = inside || Boolean(hit);
    const nextKey = hit ? hit.key : null;
    if (nextInside !== gizmoHoverInside || nextKey !== gizmoHoveredKey) {
      gizmoHoverInside = nextInside;
      gizmoHoveredKey = nextKey;
      needsGizmoRedraw = true;
      updateGizmoTooltip();
    }
    gizmoCanvas.style.cursor = hit ? 'pointer' : (inside ? 'grab' : 'default');
  }

  function onGizmoUp(ev) {
    if (!gizmoCanvas) return;
    gizmoDragging = false;
    gizmoCanvas.releasePointerCapture?.(ev.pointerId);
    if (!gizmoMoved) {
      const hit = hitTestGizmo(ev);
      if (hit) {
        const v = hit.dir.clone();
        // Slight offset on pure top/bottom views so OrbitControls up vector never locks
        if (Math.abs(v.y) > 0.99) v.z = 0.001;
        frameCameraToDirection([v.x, v.y, v.z], false);
      }
    }
    gizmoHoverInside = isInsideGizmoRing(ev);
    gizmoHoveredKey = hitTestGizmo(ev)?.key ?? null;
    needsGizmoRedraw = true;
    updateGizmoTooltip();
  }

  function onGizmoLeave() {
    if (!gizmoDragging) {
      gizmoHoveredKey = null;
      gizmoHoverInside = false;
      needsGizmoRedraw = true;
      updateGizmoTooltip();
    }
  }

  if (gizmoCanvas) {
    gizmoCanvas.addEventListener('pointerdown', onGizmoDown);
    gizmoCanvas.addEventListener('pointermove', onGizmoMove);
    gizmoCanvas.addEventListener('pointerup', onGizmoUp);
    gizmoCanvas.addEventListener('pointerleave', onGizmoLeave);
    gizmoCanvas.addEventListener('pointercancel', onGizmoUp);
  }

  // Pointer interaction (tap vs orbit) on main 3D canvas
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const tapTracker = new PointerTapTracker(6);

  function updateRayFromEvent(ev) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
  }

  function getEdgePickFromRay() {
    const edgeState = callbacks.getEdgeState();
    const summary = callbacks.getSummary();
    const maxDist = Math.max(1.2, Math.min(3.5, Math.max(summary.boundingLengthMm, 30) * 0.045));
    let meshHitPoint = null;
    if (activeAssembly) {
      const hits = raycaster.intersectObjects(activeAssembly.children, false);
      if (hits.length > 0) {
        const p = hits[0].point;
        meshHitPoint = [p.x, p.y, p.z];
      }
    }
    const o = raycaster.ray.origin;
    const dir = raycaster.ray.direction;
    return pickSelectableEdgeFromRay(
      [o.x, o.y, o.z],
      [dir.x, dir.y, dir.z],
      edgeState.selectableEdges,
      maxDist,
      meshHitPoint,
      1.8
    );
  }

  function onPointerDown(ev) { tapTracker.onPointerDown(ev.pointerId, ev.clientX, ev.clientY, ev.button); }
  function onPointerMove(ev) {
    if (tapTracker.onPointerMove(ev.pointerId, ev.clientX, ev.clientY)) return;
    const mState = callbacks.getMeasureState();
    const eState = callbacks.getEdgeState();

    if (mState.active) {
      updateRayFromEvent(ev);
      const hit = performMeasureRaycast(raycaster, activeAssembly, true);
      callbacks.onMeasureHover(hit);
      renderer.domElement.style.cursor = hit ? 'crosshair' : 'grab';
      return;
    }
    if (eState.edgePickActive) {
      updateRayFromEvent(ev);
      const picked = getEdgePickFromRay();
      const nextId = picked ? picked.edge.id : null;
      if (nextId !== eState.hoveredEdgeId) callbacks.onEdgeHover(nextId);
      renderer.domElement.style.cursor = picked ? 'pointer' : 'grab';
      return;
    }
    renderer.domElement.style.cursor = 'grab';
  }
  function onPointerUp(ev) {
    if (!tapTracker.onPointerUp(ev.pointerId, ev.clientX, ev.clientY, ev.button)) return;
    const mState = callbacks.getMeasureState();
    const eState = callbacks.getEdgeState();
    if (mState.active) {
      updateRayFromEvent(ev);
      const hit = performMeasureRaycast(raycaster, activeAssembly, true);
      if (hit) callbacks.onMeasurePick(hit);
      return;
    }
    if (eState.edgePickActive) {
      updateRayFromEvent(ev);
      const picked = getEdgePickFromRay();
      if (picked) callbacks.onEdgeToggle(picked.edge.id);
    }
  }
  function onPointerCancel(ev) { tapTracker.onPointerCancel(ev.pointerId); }
  function onContextLost(ev) { ev.preventDefault(); callbacks.onContextLost(true); }
  function onContextRestored() { callbacks.onContextLost(false); }

  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerup', onPointerUp);
  renderer.domElement.addEventListener('pointercancel', onPointerCancel);
  renderer.domElement.addEventListener('webglcontextlost', onContextLost);
  renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

  const syncSize = () => {
    const w = Math.max(160, container.clientWidth);
    const h = Math.max(160, container.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    markDirty(true);
  };
  const resizeObserver = new ResizeObserver(syncSize);
  resizeObserver.observe(container);
  window.addEventListener('orientationchange', () => {
    setTimeout(syncSize, 100);
    setTimeout(syncSize, 320);
  });
  window.visualViewport?.addEventListener('resize', syncSize);

  function animate(now) {
    animFrameId = requestAnimationFrame(animate);
    let animating = false;
    if (camAnimDur > 0) {
      const t = Math.min(1, (now - camAnimStart) / camAnimDur);
      const ease = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(camFromPos, camToPos, ease);
      controls.target.lerpVectors(camFromTarget, camToTarget, ease);
      if (t >= 1) camAnimDur = 0;
      animating = true;
      markDirty(true);
    }
    const dampingMoved = controls.update();
    if (
      dampingMoved ||
      !_lastCamPos.equals(camera.position) ||
      !_lastCamQuat.equals(camera.quaternion)
    ) {
      _lastCamPos.copy(camera.position);
      _lastCamQuat.copy(camera.quaternion);
      needsRender = true;
      needsGizmoRedraw = true;
    }
    if (needsRender || animating) {
      renderer.render(scene, camera);
      needsRender = false;
    }
    if (needsGizmoRedraw) {
      renderGizmo();
      needsGizmoRedraw = false;
    }
  }
  animFrameId = requestAnimationFrame(animate);

  return {
    rebuildModel,
    reapplyShading,
    rebuildEdgeOverlay,
    rebuildMeasureOverlay,
    applyTheme,
    setCameraPreset: (presetId) => {
      const p = callbacks.getCameraPresets().find((x) => x.id === presetId);
      if (p) frameCameraToDirection(p.direction, false);
    },
    resetCamera: () => {
      syncSize();
      const presets = callbacks.getCameraPresets();
      if (presets.length > 0) frameCameraToDirection(presets[0].direction, false);
    },
    syncSize,
    getActiveGroup: () => activeAssembly,
    dispose: () => {
      cancelAnimationFrame(animFrameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerCancel);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      if (gizmoCanvas) {
        gizmoCanvas.removeEventListener('pointerdown', onGizmoDown);
        gizmoCanvas.removeEventListener('pointermove', onGizmoMove);
        gizmoCanvas.removeEventListener('pointerup', onGizmoUp);
        gizmoCanvas.removeEventListener('pointerleave', onGizmoLeave);
        gizmoCanvas.removeEventListener('pointercancel', onGizmoUp);
      }
      activeDispose?.();
      edgeOverlayDispose?.();
      measureOverlayDispose?.();
      envTex.dispose();
      shadowTex.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      controls.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
}
