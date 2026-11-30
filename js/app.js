import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { ARTWORKS, ARTWORK_MAP } from '../data/artworks.js';
import {
  ROOMS,
  STAIRCASE,
  FLOOR_HEIGHT,
  PLAYER_EYE_HEIGHT,
  MUSEUM_INTRO
} from '../data/museum.js';
import { buildMuseumScene } from './scene.js';

const ORDERED_ARTWORKS = [...ARTWORKS].sort((a, b) => a.order - b.order);

// ============================================================================
// THREE.JS SETUP
// ============================================================================
const canvas = document.getElementById('museum-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.xr.enabled = true;

// Only mount the Enter VR button on WebXR-capable devices (e.g. Meta Quest 2)
if (navigator.xr && navigator.xr.isSessionSupported) {
  navigator.xr.isSessionSupported('immersive-vr').then((supported) => {
    if (supported) {
      const vrBtn = VRButton.createButton(renderer);
      vrBtn.style.bottom = '82px';
      document.body.appendChild(vrBtn);
    }
  }).catch(() => {});
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf7f7f5);
scene.fog = new THREE.Fog(0xf7f7f5, 34, 96);

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 180);
camera.rotation.order = 'YXZ';

// Camera rig separates player locomotion/floor height from WebXR headset tracking
const cameraRig = new THREE.Group();
cameraRig.add(camera);
scene.add(cameraRig);

// Ensure vendored Inter font is loaded before painting 3D wall placards & plaques
await document.fonts.ready;

const maxAniso = renderer.capabilities.getMaxAnisotropy();
const {
  colliders,
  interactables,
  walkables,
  occluders,
  artworkViews,
  artworkMeshes,
  toggleGardenDoors,
  openHatch,
  pullLever,
  setTimeOfDay,
  updateExterior
} = buildMuseumScene(scene, maxAniso);

let room46Unlocked = false;
const elSecretToast = document.getElementById('secret-toast');
let toastTimer = null;

function showSecretToast(msg, duration = 4200) {
  elSecretToast.textContent = msg;
  elSecretToast.classList.remove('hidden');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    elSecretToast.classList.add('hidden');
  }, duration);
  if (renderer.xr.isPresenting) {
    showVRToast(msg, duration);
  }
}

// Synthesized Web Audio mechanical clunk / stone rumble (zero external audio files!)
let audioCtx = null;
function playMechanismSound(kind = 'lever') {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    if (kind === 'rumble') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(72, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 1.1);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 1.25);
    } else if (kind === 'coin') {
      // Crisp bright metallic coin clink!
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1480, now);
      osc.frequency.setValueAtTime(1980, now + 0.055);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.30);
    } else if (kind === 'hatch') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.14);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
    } else {
      // Heavy iron lever clunk
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.22);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    }
  } catch {
    // Ignore if browser blocks audio
  }
}

// Crisp 2D-Cafe click-to-walk floor reticle (Matterport / Street View style)
const reticleGroup = new THREE.Group();
const reticleOuter = new THREE.Mesh(
  new THREE.RingGeometry(0.24, 0.32, 32),
  new THREE.MeshBasicMaterial({ color: 0x0e0e0e, side: THREE.DoubleSide, depthWrite: false })
);
reticleOuter.rotation.x = -Math.PI / 2;
const reticleFill = new THREE.Mesh(
  new THREE.CircleGeometry(0.24, 32),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false })
);
reticleFill.rotation.x = -Math.PI / 2;
const reticleDot = new THREE.Mesh(
  new THREE.CircleGeometry(0.06, 20),
  new THREE.MeshBasicMaterial({ color: 0x0e0e0e, side: THREE.DoubleSide, depthWrite: false })
);
reticleDot.rotation.x = -Math.PI / 2;
reticleDot.position.y = 0.004;
reticleGroup.add(reticleFill, reticleOuter, reticleDot);
reticleGroup.visible = false;
scene.add(reticleGroup);

// ============================================================================
// PLAYER & CAMERA STATE
// ============================================================================
const player = {
  pos: new THREE.Vector3(0, PLAYER_EYE_HEIGHT, 8.8),
  yaw: 0,       // 0 looks North (-Z)
  pitch: -0.02,
  floor: 0,
  sitting: false,
  sittingBench: null,
  standReturnPos: new THREE.Vector3()
};

// Smooth glide animation (used for bench sitting, chronological tour, map teleport)
let glide = null; // { startPos, endPos, startYaw, endYaw, startPitch, endPitch, t, duration, onComplete }

let currentTourIndex = -1; // -1 until player starts chronological tour or visits a piece
let currentRoomId = 'atrium';

// Input state
const keys = new Set();
const isTouchDevice = window.matchMedia('(pointer: coarse)').matches;
let lookMode = isTouchDevice ? 'drag' : 'fps'; // Desktop defaults to FPS click-to-look; touch uses drag
let isDragging = false;
let dragMoved = 0;
let lastPointer = { x: 0, y: 0 };
let isPointerLocked = false;
let resumeFpsAfterModal = false;

const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();

// ============================================================================
// DOM ELEMENTS
// ============================================================================
const elRoomBadge = document.getElementById('room-badge');
const elFloorTag = document.getElementById('floor-tag');
const elHoverHint = document.getElementById('hover-hint');
const elStandBtn = document.getElementById('btn-stand');
const elTransitionVeil = document.getElementById('transition-veil');
let transitionTimer = null;

// Active 3D wall video state (plays THREE.VideoTexture once inside the framed painting, lingers 2.2s, then restores still art!)
let activeWallVideo = null; // { artworkId, videoEl, videoTex, endTimer }

function stopWallVideo() {
  if (!activeWallVideo) return;
  const { artworkId, videoEl, videoTex, endTimer } = activeWallVideo;
  if (endTimer) clearTimeout(endTimer);
  const rec = artworkMeshes[artworkId];
  if (rec) {
    rec.canvasMesh.material.map = rec.stillTex;
    rec.canvasMesh.material.needsUpdate = true;
    rec.canvasMesh.scale.set(1, rec.baseScaleY, 1);
  }
  videoEl.pause();
  videoEl.removeAttribute('src');
  videoEl.load();
  videoTex.dispose();
  activeWallVideo = null;
}

function toggleWallVideo(artworkId) {
  if (activeWallVideo && activeWallVideo.artworkId === artworkId) {
    stopWallVideo();
    return;
  }
  stopWallVideo();

  const art = ARTWORK_MAP[artworkId];
  const rec = artworkMeshes[artworkId];
  if (!art || !art.timelapse || !rec) return;

  const videoEl = document.createElement('video');
  videoEl.src = art.timelapse;
  videoEl.loop = false;
  videoEl.muted = true;
  videoEl.playsInline = true;
  videoEl.crossOrigin = 'anonymous';

  const videoTex = new THREE.VideoTexture(videoEl);
  videoTex.colorSpace = THREE.SRGBColorSpace;
  videoTex.minFilter = THREE.LinearFilter;
  videoTex.magFilter = THREE.LinearFilter;

  videoEl.addEventListener('loadedmetadata', () => {
    if (!activeWallVideo || activeWallVideo.artworkId !== artworkId) return;
    if (videoEl.videoWidth && videoEl.videoHeight) {
      const vidAspect = videoEl.videoWidth / videoEl.videoHeight;
      const vidH = rec.artW / vidAspect;
      // Fit video cleanly inside the frame without ever overflowing vertically
      const maxH = rec.artH * rec.baseScaleY;
      if (vidH <= maxH) {
        rec.canvasMesh.scale.set(1, vidH / rec.artH, 1);
      } else {
        const shrink = maxH / vidH;
        rec.canvasMesh.scale.set(shrink, rec.baseScaleY, 1);
      }
    }
  });

  videoEl.addEventListener('ended', () => {
    if (!activeWallVideo || activeWallVideo.artworkId !== artworkId) return;
    // Linger on the completed last frame for 2.2 seconds, then restore the crisp still drawing
    activeWallVideo.endTimer = setTimeout(() => {
      if (activeWallVideo && activeWallVideo.artworkId === artworkId) {
        stopWallVideo();
      }
    }, 2200);
  });

  rec.canvasMesh.material.map = videoTex;
  rec.canvasMesh.material.needsUpdate = true;
  videoEl.play().catch(() => {});

  activeWallVideo = { artworkId, videoEl, videoTex, endTimer: null };
}

const elTourPrev = document.getElementById('tour-prev');
const elTourNext = document.getElementById('tour-next');
const elTourLabel = document.getElementById('tour-label');
const elTourCounter = document.getElementById('tour-counter');

const elFpsBtn = document.getElementById('btn-fps');
const elFpsCrosshair = document.getElementById('fps-crosshair');
const elSkyBtn = document.getElementById('btn-sky');
const elMapBtn = document.getElementById('btn-map');

function enterPointerLock() {
  if (canvas.requestPointerLock) {
    canvas.requestPointerLock();
  }
}

function exitPointerLock() {
  if (document.pointerLockElement && document.exitPointerLock) {
    document.exitPointerLock();
  }
}

function syncLookModeBtn() {
  elFpsBtn.textContent = lookMode === 'fps' ? 'Drag Look' : 'FPS Look';
}

function setLookMode(mode) {
  lookMode = mode;
  syncLookModeBtn();
  if (mode === 'drag') {
    resumeFpsAfterModal = false;
    exitPointerLock();
  } else {
    enterPointerLock();
  }
}

elFpsBtn.addEventListener('click', () => {
  setLookMode(lookMode === 'fps' ? 'drag' : 'fps');
});

document.addEventListener('pointerlockchange', () => {
  isPointerLocked = document.pointerLockElement === canvas;
  elFpsCrosshair.classList.toggle('hidden', !isPointerLocked);
  if (!isPointerLocked) {
    isDragging = false;
  }
});
syncLookModeBtn();
let skyMode = 'day';
elSkyBtn.addEventListener('click', () => {
  skyMode = skyMode === 'day' ? 'dusk' : 'day';
  setTimeOfDay(skyMode);
  elSkyBtn.textContent = skyMode === 'day' ? '☀ Day' : '☾ Dusk';
});
const elHelpBtn = document.getElementById('btn-help');
const elMapPanel = document.getElementById('map-panel');
const elMapCanvas = document.getElementById('map-canvas');
const elMapFloorBtns = document.querySelectorAll('.map-floor-btn');
const elMapClose = document.getElementById('map-close');

const elIndexPanel = document.getElementById('index-panel');
const elIndexList = document.getElementById('index-list');
const elIndexClose = document.getElementById('index-close');

const elModal = document.getElementById('inspect-modal');
const elModalContent = document.getElementById('modal-content');
const elModalClose = document.getElementById('modal-close');

let mapDisplayFloor = 0;

// ============================================================================
// HELPER MATH
// ============================================================================
function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lookAtAngles(fromPos, targetPos) {
  const dx = targetPos.x - fromPos.x;
  const dy = targetPos.y - fromPos.y;
  const dz = targetPos.z - fromPos.z;
  const horiz = Math.hypot(dx, dz);
  const yaw = Math.atan2(-dx, -dz);
  const pitch = THREE.MathUtils.clamp(Math.atan2(dy, horiz), -1.1, 1.1);
  return { yaw, pitch };
}

function startGlide(endPos, targetLookAt, duration = 0.75, onComplete = null) {
  let endYaw = player.yaw;
  let endPitch = player.pitch;
  if (targetLookAt) {
    const { yaw: targetYaw, pitch: targetPitch } = lookAtAngles(endPos, targetLookAt);
    const dYaw = normalizeAngle(targetYaw - player.yaw);
    endYaw = player.yaw + dYaw;
    endPitch = targetPitch;
  }
  glide = {
    startPos: player.pos.clone(),
    endPos: endPos.clone(),
    startYaw: player.yaw,
    endYaw,
    startPitch: player.pitch,
    endPitch,
    t: 0,
    duration,
    onComplete
  };
}

function transitionTo(endPos, targetLookAt, onArrive = null) {
  glide = null;
  if (transitionTimer) clearTimeout(transitionTimer);
  elTransitionVeil.classList.add('active');
  transitionTimer = setTimeout(() => {
    player.pos.copy(endPos);
    if (targetLookAt) {
      const { yaw, pitch } = lookAtAngles(endPos, targetLookAt);
      player.yaw = yaw;
      player.pitch = pitch;
    }
    if (onArrive) onArrive();
    requestAnimationFrame(() => {
      elTransitionVeil.classList.remove('active');
    });
    transitionTimer = null;
  }, 220);
}

function standUp() {
  if (!player.sitting) return;
  player.sitting = false;
  const bench = player.sittingBench;
  player.sittingBench = null;
  elStandBtn.classList.add('hidden');
  // Step slightly back/up from the bench
  const floorY = (bench ? bench.floor : player.floor) * FLOOR_HEIGHT;
  player.pos.y = floorY + PLAYER_EYE_HEIGHT;
}

// ============================================================================
// CHRONOLOGICAL TOUR
// ============================================================================
function updateTourHUD() {
  if (currentTourIndex < 0) {
    elTourCounter.textContent = `00 / ${ORDERED_ARTWORKS.length}`;
    elTourLabel.textContent = 'Start Chronological Tour';
    return;
  }
  const art = ORDERED_ARTWORKS[currentTourIndex];
  elTourCounter.textContent = `${String(art.order).padStart(2, '0')} / ${ORDERED_ARTWORKS.length}`;
  elTourLabel.textContent = art.subtitle ? `${art.title} — ${art.subtitle}` : `${art.title} · ${art.date}`;
}

function goToTourIndex(index) {
  const wrapped = ((index % ORDERED_ARTWORKS.length) + ORDERED_ARTWORKS.length) % ORDERED_ARTWORKS.length;
  currentTourIndex = wrapped;
  const art = ORDERED_ARTWORKS[wrapped];
  const view = artworkViews[art.id];
  if (!view) return;

  player.floor = view.floor;
  if (view.bench) {
    player.sitting = true;
    player.sittingBench = view.bench;
    elStandBtn.classList.remove('hidden');
  } else {
    player.sitting = false;
    player.sittingBench = null;
    elStandBtn.classList.add('hidden');
  }

  transitionTo(view.pos, view.lookAt, () => {
    updateRoomBadge(view.roomId);
  });
  updateTourHUD();
}

elTourPrev.addEventListener('click', () => {
  goToTourIndex(currentTourIndex <= 0 ? ORDERED_ARTWORKS.length - 1 : currentTourIndex - 1);
});

elTourNext.addEventListener('click', () => {
  goToTourIndex(currentTourIndex < 0 ? 0 : currentTourIndex + 1);
});

elTourLabel.parentElement.addEventListener('click', (e) => {
  if (e.target.closest('button') === elTourPrev || e.target.closest('button') === elTourNext) return;
  if (currentTourIndex < 0) {
    goToTourIndex(0);
  } else {
    openIndexPanel();
  }
});

// ============================================================================
// MODALS (ARTWORK INSPECT & PLACARD READER & HELP)
// ============================================================================
function openArtworkModal(artworkId) {
  const art = ARTWORK_MAP[artworkId];
  if (!art) return;
  const idx = ORDERED_ARTWORKS.findIndex(a => a.id === artworkId);
  if (idx >= 0) {
    currentTourIndex = idx;
    updateTourHUD();
  }

  const metaRows = [
    ['Date', art.date],
    ['Resolution', art.dimensions],
    ['Palette', `${art.colors} colors`],
    ['Medium', art.medium]
  ];
  if (art.timeSpent) metaRows.push(['Time Spent', art.timeSpent]);

  const hasTimelapse = Boolean(art.timelapse);

  const isSecret = Boolean(art.secret);
  const eyebrowText = isSecret
    ? 'ROOM 46 · SALON DES REFUSÉS'
    : `NO. ${String(art.order).padStart(2, '0')} OF ${ORDERED_ARTWORKS.length}`;

  elModalContent.innerHTML = `
    <div class="inspect-layout">
      <div class="inspect-media-col">
        ${hasTimelapse ? `
          <div class="inspect-tabs">
            <button class="inspect-tab active" data-mode="art">Artwork</button>
            <button class="inspect-tab" data-mode="video">▶ Making-of</button>
          </div>
        ` : ''}
        <div class="inspect-art-wrap" id="inspect-media-wrap">
          <img class="inspect-pixel-art" src="${art.file}" alt="${art.title}" />
        </div>
      </div>
      <div class="inspect-meta">
        <div class="inspect-eyebrow">${eyebrowText}</div>
        <h2>${art.title}</h2>
        ${art.subtitle ? `<div class="inspect-subtitle">${art.subtitle}</div>` : ''}
        <div class="inspect-rule"></div>
        <dl class="inspect-specs">
          ${metaRows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}
        </dl>
        ${art.notes ? `<p class="inspect-notes">${art.notes}</p>` : ''}
        ${!isSecret ? `
          <div class="inspect-actions">
            <button class="btn-outline" id="modal-prev">← Previous</button>
            <button class="btn-outline" id="modal-next">Next →</button>
          </div>
        ` : ''}
      </div>
    </div>
  `;

  if (isPointerLocked) {
    resumeFpsAfterModal = true;
    exitPointerLock();
  }
  elHoverHint.classList.add('hidden');
  elModal.classList.remove('hidden');

  if (hasTimelapse) {
    const mediaWrap = document.getElementById('inspect-media-wrap');
    const tabBtns = elModalContent.querySelectorAll('.inspect-tab');
    tabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        tabBtns.forEach(b => b.classList.toggle('active', b === btn));
        if (btn.dataset.mode === 'video') {
          mediaWrap.innerHTML = `<video class="inspect-video" src="${art.timelapse}" controls autoplay loop muted playsinline></video>`;
        } else {
          mediaWrap.innerHTML = `<img class="inspect-pixel-art" src="${art.file}" alt="${art.title}" />`;
        }
      });
    });
  }

  document.getElementById('modal-prev')?.addEventListener('click', () => {
    const prevIdx = (idx - 1 + ORDERED_ARTWORKS.length) % ORDERED_ARTWORKS.length;
    goToTourIndex(prevIdx);
    openArtworkModal(ORDERED_ARTWORKS[prevIdx].id);
  });
  document.getElementById('modal-next')?.addEventListener('click', () => {
    const nextIdx = (idx + 1) % ORDERED_ARTWORKS.length;
    goToTourIndex(nextIdx);
    openArtworkModal(ORDERED_ARTWORKS[nextIdx].id);
  });
}

function openPlacardModal(title, body, roomNumber) {
  elModalContent.innerHTML = `
    <div class="placard-modal">
      <div class="inspect-eyebrow">${roomNumber ? `GALLERY ${roomNumber}` : 'MUSEUM GUIDE'}</div>
      <h2>${title}</h2>
      <div class="inspect-rule"></div>
      <p class="placard-body">${body}</p>
    </div>
  `;
  if (isPointerLocked) {
    resumeFpsAfterModal = true;
    exitPointerLock();
  }
  elHoverHint.classList.add('hidden');
  elModal.classList.remove('hidden');

}

function openHelpModal() {
  elModalContent.innerHTML = `
    <div class="placard-modal">
      <div class="inspect-eyebrow">${MUSEUM_INTRO.subtitle}</div>
      <h2>${MUSEUM_INTRO.title}</h2>
      <div class="inspect-rule"></div>
      <p class="placard-body">${MUSEUM_INTRO.body}</p>
      <div class="help-grid">
        <div><strong>Look around (Desktop)</strong><span>Click canvas for FPS look · Esc for cursor</span></div>
        <div><strong>Drag Look / Mobile</strong><span>Click <strong>Drag Look</strong> (or F) for click-and-drag</span></div>
        <div><strong>Walk</strong><span>Click floor or stairs · W A S D · Scroll wheel</span></div>
        <div><strong>Interact</strong><span>Click paintings, placards, benches, or doors</span></div>
        <div><strong>Chronological tour</strong><span>Bottom bar or [ / ] keys</span></div>
        <div><strong>Floorplan map</strong><span>Press M or click Map</span></div>
      </div>
    </div>
  `;
  if (isPointerLocked) {
    resumeFpsAfterModal = true;
    exitPointerLock();
  }
  elHoverHint.classList.add('hidden');
  elModal.classList.remove('hidden');

}

function closeModal(fromClick = false) {
  const vid = elModalContent.querySelector('video');
  if (vid) vid.pause();
  elModal.classList.add('hidden');
  if (resumeFpsAfterModal) {
    resumeFpsAfterModal = false;
    if (fromClick) enterPointerLock();
  }
}

elModalClose.addEventListener('click', () => closeModal(true));
elModal.addEventListener('click', (e) => {
  if (e.target === elModal) closeModal(true);
});
elHelpBtn.addEventListener('click', openHelpModal);

// ============================================================================
// CHRONOLOGICAL INDEX DRAWER
// ============================================================================
function openIndexPanel() {
  elIndexList.innerHTML = ORDERED_ARTWORKS.map((art, i) => {
    const active = i === currentTourIndex ? ' active' : '';
    const view = artworkViews[art.id];
    const room = ROOMS.find(r => r.id === view?.roomId);
    return `
      <button class="index-item${active}" data-idx="${i}">
        <span class="index-num">${String(art.order).padStart(2, '0')}</span>
        <img class="index-thumb" src="${art.file}" alt="" />
        <span class="index-info">
          <strong>${art.title}</strong>
          <small>${art.date} · Room ${room ? room.number : ''}</small>
        </span>
      </button>
    `;
  }).join('');

  elIndexList.querySelectorAll('.index-item').forEach(btn => {
    btn.addEventListener('click', () => {
      goToTourIndex(parseInt(btn.dataset.idx, 10));
      elIndexPanel.classList.add('hidden');
    });
  });

  elIndexPanel.classList.remove('hidden');
}

elIndexClose.addEventListener('click', () => elIndexPanel.classList.add('hidden'));

// ============================================================================
// INTERACTIVE 2D FLOORPLAN MINI-MAP
// ============================================================================
function renderFloorplan() {
  const ctx = elMapCanvas.getContext('2d');
  const W = elMapCanvas.width;
  const H = elMapCanvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#fafaf8';
  ctx.fillRect(0, 0, W, H);

  // World bounds: x in [-16, 25], z in [-20, 12.5]
  const minX = -16, maxX = 25;
  const minZ = -20, maxZ = 12.5;
  const pad = 24;
  const scale = Math.min((W - pad * 2) / (maxX - minX), (H - pad * 2) / (maxZ - minZ));
  const ox = (W - (maxX - minX) * scale) / 2;
  const oz = (H - (maxZ - minZ) * scale) / 2;

  const toCanvas = (x, z) => [ox + (x - minX) * scale, oz + (z - minZ) * scale];

  const floorRooms = ROOMS.filter(r => r.floor === mapDisplayFloor && (!r.secret || room46Unlocked));
  for (const r of floorRooms) {
    const [x1, y1] = toCanvas(r.bounds.xMin, r.bounds.zMin);
    const [x2, y2] = toCanvas(r.bounds.xMax, r.bounds.zMax);
    const isCurrent = r.id === currentRoomId;

    ctx.fillStyle = isCurrent
      ? '#181818'
      : (r.secret ? '#e9d8b8' : '#ffffff');
    ctx.fillRect(x1, y1, x2 - x1, y2 - y1);

    ctx.strokeStyle = r.secret ? '#8a6936' : '#181818';
    ctx.lineWidth = 2;
    ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);

    // Room label (auto-wrap to fit box width)
    ctx.fillStyle = isCurrent ? '#ffffff' : '#181818';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const boxW = Math.max(24, (x2 - x1) - 10);

    ctx.font = '400 9.5px "Inter", sans-serif';
    const words = r.name.split(' ');
    const lines = [];
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > boxW && line) {
        lines.push(line);
        line = w;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);

    const totalH = 14 + lines.length * 11;
    let cy = my - totalH / 2 + 6;
    ctx.font = '700 12px "Inter", sans-serif';
    ctx.fillText(r.number, mx, cy);
    cy += 13;
    ctx.font = '400 9.5px "Inter", sans-serif';
    for (const l of lines) {
      ctx.fillText(l, mx, cy);
      cy += 11;
    }
  }

  // Draw staircase indicator on both floors
  {
    const [sx1, sy1] = toCanvas(STAIRCASE.xMin, STAIRCASE.zTop);
    const [sx2, sy2] = toCanvas(STAIRCASE.xMax, STAIRCASE.zBottom);
    ctx.fillStyle = '#e5e4df';
    ctx.fillRect(sx1, sy1, sx2 - sx1, sy2 - sy1);
    ctx.strokeStyle = '#181818';
    ctx.lineWidth = 1;
    ctx.strokeRect(sx1, sy1, sx2 - sx1, sy2 - sy1);
    for (let i = 1; i < 6; i++) {
      const ly = sy1 + (sy2 - sy1) * (i / 6);
      ctx.beginPath();
      ctx.moveTo(sx1, ly);
      ctx.lineTo(sx2, ly);
      ctx.stroke();
    }
  }

  // Draw player marker if on this floor
  if (player.floor === mapDisplayFloor) {
    const [px, py] = toCanvas(player.pos.x, player.pos.z);
    // Viewing direction cone
    const dirX = -Math.sin(player.yaw);
    const dirZ = -Math.cos(player.yaw);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + dirX * 18, py + dirZ * 18);
    ctx.strokeStyle = '#c83e2b';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#c83e2b';
    ctx.fill();
  }
}

elMapCanvas.addEventListener('click', (e) => {
  const rect = elMapCanvas.getBoundingClientRect();
  const cx = (e.clientX - rect.left) * (elMapCanvas.width / rect.width);
  const cy = (e.clientY - rect.top) * (elMapCanvas.height / rect.height);

  const minX = -16, maxX = 25;
  const minZ = -20, maxZ = 12.5;
  const pad = 24;
  const scale = Math.min((elMapCanvas.width - pad * 2) / (maxX - minX), (elMapCanvas.height - pad * 2) / (maxZ - minZ));
  const ox = (elMapCanvas.width - (maxX - minX) * scale) / 2;
  const oz = (elMapCanvas.height - (maxZ - minZ) * scale) / 2;

  const wx = (cx - ox) / scale + minX;
  const wz = (cy - oz) / scale + minZ;

  const clickedRoom = ROOMS.find(r =>
    r.floor === mapDisplayFloor &&
    (!r.secret || room46Unlocked) &&
    wx >= r.bounds.xMin && wx <= r.bounds.xMax &&
    wz >= r.bounds.zMin && wz <= r.bounds.zMax
  );
  if (clickedRoom) {
    standUp();
    player.floor = clickedRoom.floor;
    const dest = new THREE.Vector3(
      (clickedRoom.bounds.xMin + clickedRoom.bounds.xMax) / 2,
      clickedRoom.floor * FLOOR_HEIGHT + PLAYER_EYE_HEIGHT,
      (clickedRoom.bounds.zMin + clickedRoom.bounds.zMax) / 2
    );
    // Look toward the room's first artwork if it has one
    let target = dest.clone().add(new THREE.Vector3(0, 0, -2));
    if (clickedRoom.artworks && clickedRoom.artworks.length > 0) {
      const firstView = artworkViews[clickedRoom.artworks[0].artworkId];
      if (firstView) target = firstView.lookAt;
    }
    transitionTo(dest, target, () => updateRoomBadge(clickedRoom.id));
    elMapPanel.classList.add('hidden');
  }
});

function toggleMap() {
  elMapPanel.classList.toggle('hidden');
  if (!elMapPanel.classList.contains('hidden')) {
    mapDisplayFloor = player.floor;
    syncMapFloorTabs();
    renderFloorplan();
  }
}

function syncMapFloorTabs() {
  elMapFloorBtns.forEach(b => {
    b.classList.toggle('active', parseInt(b.dataset.floor, 10) === mapDisplayFloor);
  });
}

elMapBtn.addEventListener('click', toggleMap);
elMapClose.addEventListener('click', () => elMapPanel.classList.add('hidden'));
elMapFloorBtns.forEach(b => {
  b.addEventListener('click', () => {
    mapDisplayFloor = parseInt(b.dataset.floor, 10);
    syncMapFloorTabs();
    renderFloorplan();
  });
});

elStandBtn.addEventListener('click', standUp);

// ============================================================================
// KEYBOARD & POINTER INPUT
// ============================================================================
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeModal();
    elMapPanel.classList.add('hidden');
    elIndexPanel.classList.add('hidden');
    return;
  }
  if (!elModal.classList.contains('hidden')) return;

  const k = e.key.toLowerCase();
  if (k === 'f') {
    setLookMode(lookMode === 'fps' ? 'drag' : 'fps');
    return;
  }
  if (k === 'm') {
    exitPointerLock();
    toggleMap();
    return;
  }
  if (e.key === '[') {
    elTourPrev.click();
    return;
  }
  if (e.key === ']') {
    elTourNext.click();
    return;
  }
  keys.add(k);
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.key.toLowerCase());
});

canvas.addEventListener('pointerdown', (e) => {
  if (lookMode === 'fps') {
    if (!isPointerLocked) {
      // Default desktop behavior: clicking the canvas enters FPS look immediately!
      enterPointerLock();
      return;
    }
    // In FPS mode, clicking interacts with whatever is under the center crosshair!
    handleSceneClick(window.innerWidth / 2, window.innerHeight / 2);
    return;
  }
  isDragging = true;
  dragMoved = 0;
  lastPointer.x = e.clientX;
  lastPointer.y = e.clientY;
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener('pointermove', (e) => {
  if (isPointerLocked) {
    glide = null;
    const sensitivity = 0.0022;
    player.yaw -= e.movementX * sensitivity;
    player.pitch = THREE.MathUtils.clamp(player.pitch - e.movementY * sensitivity, -1.15, 1.15);
    updateHover(window.innerWidth / 2, window.innerHeight / 2);
    return;
  }
  if (lookMode === 'fps') {
    canvas.style.cursor = 'pointer';
    elHoverHint.textContent = 'Click to look around (Esc for cursor)';
    elHoverHint.classList.remove('hidden');
    reticleGroup.visible = false;
    return;
  }
  if (isDragging) {
    const dx = e.clientX - lastPointer.x;
    const dy = e.clientY - lastPointer.y;
    dragMoved += Math.hypot(dx, dy);
    lastPointer.x = e.clientX;
    lastPointer.y = e.clientY;

    if (dragMoved > 3) {
      glide = null; // manual look cancels glide
      const sensitivity = 0.0032;
      player.yaw += dx * sensitivity;
      player.pitch = THREE.MathUtils.clamp(player.pitch + dy * sensitivity, -1.15, 1.15);
    }
  } else {
    updateHover(e.clientX, e.clientY);
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (isPointerLocked) return;
  if (isDragging && dragMoved < 7) {
    handleSceneClick(e.clientX, e.clientY);
  }
  isDragging = false;
});

function raycastAt(clientX, clientY, targets = interactables, maxDist = 14, sameFloorOnly = false) {
  const rect = canvas.getBoundingClientRect();
  pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNDC, camera);

  // Measure distance to the nearest solid wall/building occluder along this ray
  const wallHits = raycaster.intersectObjects(occluders, false);
  const wallDist = wallHits.length > 0 ? wallHits[0].distance : Infinity;

  const hits = raycaster.intersectObjects(targets, false);
  for (const h of hits) {
    if (h.distance >= maxDist) break;
    // Block clicks/hovers through solid walls (small epsilon so mounted plaques/levers on a wall still register)
    if (h.distance > wallDist + 0.08) return null;
    if (sameFloorOnly && h.object.userData.floor !== undefined && h.object.userData.floor !== player.floor) {
      continue;
    }
    return h;
  }
  return null;
}

function updateHover(clientX, clientY) {
  if (!elModal.classList.contains('hidden')) {
    elHoverHint.classList.add('hidden');
    reticleGroup.visible = false;
    return;
  }
  const hit = raycastAt(clientX, clientY, interactables, 14, true);
  const floorHit = raycastAt(clientX, clientY, walkables, 26, false);

  // Only prioritize an interactable if it is actually in front of any floor surface!
  if (hit && (!floorHit || hit.distance < floorHit.distance + 0.05)) {
    reticleGroup.visible = false;
    const ud = hit.object.userData;
    canvas.style.cursor = 'pointer';
    if (ud.type === 'bench') {
      elHoverHint.textContent = 'Click to sit on bench';
    } else if (ud.type === 'garden-door') {
      elHoverHint.textContent = 'Click to open / close Garden doors';
    } else if (ud.type === 'hatch') {
      elHoverHint.textContent = 'Inspect loose panel';
    } else if (ud.type === 'coins') {
      elHoverHint.textContent = 'Pick up coins';
    } else if (ud.type === 'lever') {
      elHoverHint.textContent = 'Pull lever';
    } else if (ud.type === 'wall-video') {
      const playing = activeWallVideo && activeWallVideo.artworkId === ud.artworkId;
      elHoverHint.textContent = playing ? 'Stop making-of on wall' : 'Play making-of on wall';
    } else if (ud.type === 'artwork') {
      const art = ARTWORK_MAP[ud.artworkId];
      elHoverHint.textContent = `Inspect · ${art ? art.title : ''}`;
    } else if (ud.type === 'placard') {
      elHoverHint.textContent = `Read · ${ud.title}`;
    }
    elHoverHint.classList.remove('hidden');
    return;
  }

  // Check walkable floor / stairs for Matterport-style click-to-walk reticle
  if (floorHit && floorHit.face && floorHit.face.normal.y > 0.7) {
    const ud = floorHit.object.userData;
    reticleGroup.visible = true;
    reticleGroup.position.set(floorHit.point.x, floorHit.point.y + 0.025, floorHit.point.z);
    canvas.style.cursor = 'pointer';
    if (ud.type === 'stair') {
      elHoverHint.textContent = player.floor === 0 ? 'Click stairs to go upstairs' : 'Click stairs to go downstairs';
      elHoverHint.classList.remove('hidden');
    } else {
      elHoverHint.classList.add('hidden');
    }
    return;
  }

  reticleGroup.visible = false;
  canvas.style.cursor = 'grab';
  elHoverHint.classList.add('hidden');
}

function handleSceneClick(clientX, clientY) {
  const hit = raycastAt(clientX, clientY, interactables, 14, true);
  const floorHit = raycastAt(clientX, clientY, walkables, 26, false);

  if (hit && (!floorHit || hit.distance < floorHit.distance + 0.05)) {
    const ud = hit.object.userData;
    if (ud.type === 'bench') {
      player.floor = ud.floor;
      player.sitting = true;
      player.sittingBench = ud;
      elStandBtn.classList.remove('hidden');
      const targetView = artworkViews[ud.targetArtworkId];
      const lookTarget = targetView ? targetView.lookAt : ud.lookAt;
      startGlide(ud.sitPos, lookTarget, 0.65);
    } else if (ud.type === 'garden-door') {
      toggleGardenDoors();
      playMechanismSound('hatch');
    } else if (ud.type === 'hatch') {
      if (openHatch(ud.leverId)) {
        playMechanismSound('hatch');
        showSecretToast('A concealed panel slides open…', 2600);
      }
    } else if (ud.type === 'coins') {
      if (ud.group && ud.group.visible) {
        ud.group.visible = false;
        const idx = interactables.indexOf(hit.object);
        if (idx >= 0) interactables.splice(idx, 1);
        playMechanismSound('coin');
        showSecretToast('Pretty useless without a shop room.', 3800);
      }
    } else if (ud.type === 'lever') {
      const res = pullLever(ud.leverId);
      if (res.changed) {
        playMechanismSound('lever');
        if (res.unlocked) {
          room46Unlocked = true;
          setTimeout(() => playMechanismSound('rumble'), 220);
          showSecretToast('A heavy wall rumbles…', 5000);
        } else {
          showSecretToast(`A distant mechanism clicks inside the museum… (${res.pulledCount} / ${res.total})`, 4000);
        }
      }
    } else if (ud.type === 'wall-video') {
      toggleWallVideo(ud.artworkId);
    } else if (ud.type === 'artwork') {
      openArtworkModal(ud.artworkId);
    } else if (ud.type === 'placard') {
      openPlacardModal(ud.title, ud.body, ud.roomNumber);
    }
    return;
  }

  // Click-to-walk on floor or stairs!
  if (floorHit && floorHit.face && floorHit.face.normal.y > 0.7) {
    const ud = floorHit.object.userData;
    standUp();
    if (ud.type === 'stair') {
      // Smoothly climb to the opposite floor landing!
      const goUp = player.floor === 0;
      const sx = (STAIRCASE.xMin + STAIRCASE.xMax) / 2;
      const dest = goUp
        ? new THREE.Vector3(sx, FLOOR_HEIGHT + PLAYER_EYE_HEIGHT, STAIRCASE.zTop - 1.2)
        : new THREE.Vector3(sx, PLAYER_EYE_HEIGHT, STAIRCASE.zBottom + 1.2);
      player.floor = goUp ? 1 : 0;
      const lookDir = goUp ? new THREE.Vector3(sx, FLOOR_HEIGHT + PLAYER_EYE_HEIGHT, STAIRCASE.zTop - 5) : new THREE.Vector3(0, PLAYER_EYE_HEIGHT, 4.5);
      startGlide(dest, lookDir, 0.9, () => updateRoomBadge());
      return;
    }

    const dest = new THREE.Vector3(
      floorHit.point.x,
      ud.floor * FLOOR_HEIGHT + PLAYER_EYE_HEIGHT,
      floorHit.point.z
    );
    resolveCollisions(dest, ud.floor);
    player.floor = ud.floor;
    const dist = Math.hypot(dest.x - player.pos.x, dest.z - player.pos.z);
    const dur = THREE.MathUtils.clamp(dist / 6.5, 0.28, 0.95);
    startGlide(dest, null, dur, () => updateRoomBadge());
  }
}

// Scroll wheel forward/backward step navigation (hands-free mouse exploration!)
let wheelVelocity = 0;
canvas.addEventListener('wheel', (e) => {
  if (!elModal.classList.contains('hidden')) return;
  e.preventDefault();
  glide = null;
  if (player.sitting) standUp();
  const delta = THREE.MathUtils.clamp(-e.deltaY * 0.008, -1.6, 1.6);
  wheelVelocity = THREE.MathUtils.clamp(wheelVelocity + delta, -2.5, 2.5);
}, { passive: false });

// (Touch D-pad removed — tap floor to walk & drag to look works natively on touch devices)

// ============================================================================
// COLLISION & STAIRCASE PHYSICS
// ============================================================================
function resolveCollisions(pos, floor) {
  const radius = 0.36;
  for (const c of colliders) {
    if (c.disabled || c.floor !== floor) continue;
    const closestX = THREE.MathUtils.clamp(pos.x, c.minX, c.maxX);
    const closestZ = THREE.MathUtils.clamp(pos.z, c.minZ, c.maxZ);
    const dx = pos.x - closestX;
    const dz = pos.z - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < radius * radius) {
      const dist = Math.sqrt(distSq);
      if (dist > 0.0001) {
        const push = radius - dist;
        pos.x += (dx / dist) * push;
        pos.z += (dz / dist) * push;
      } else {
        // Inside AABB fallback: push out along smallest overlap axis
        const penL = Math.abs(pos.x - c.minX);
        const penR = Math.abs(c.maxX - pos.x);
        const penT = Math.abs(pos.z - c.minZ);
        const penB = Math.abs(c.maxZ - pos.z);
        const minPen = Math.min(penL, penR, penT, penB);
        if (minPen === penL) pos.x = c.minX - radius;
        else if (minPen === penR) pos.x = c.maxX + radius;
        else if (minPen === penT) pos.z = c.minZ - radius;
        else pos.z = c.maxZ + radius;
      }
    }
  }
}

function updateRoomBadge(forceRoomId = null) {
  let found = forceRoomId ? ROOMS.find(r => r.id === forceRoomId) : null;
  if (!found) {
    found = ROOMS.find(r =>
      r.floor === player.floor &&
      (!r.secret || room46Unlocked) &&
      player.pos.x >= r.bounds.xMin && player.pos.x <= r.bounds.xMax &&
      player.pos.z >= r.bounds.zMin && player.pos.z <= r.bounds.zMax
    );
  }
  if (!found && player.floor === 0) {
    currentRoomId = 'garden';
    elFloorTag.textContent = 'GROUNDS';
    elRoomBadge.textContent = 'Botanical Garden';
    return;
  }
  if (found && found.id !== currentRoomId) {
    currentRoomId = found.id;
  }
  const active = ROOMS.find(r => r.id === currentRoomId) || ROOMS[0];
  elFloorTag.textContent = active.floor === 0 ? 'GROUND FLOOR' : 'UPPER FLOOR';
  elRoomBadge.textContent = active.number === '0' || active.number === 'U'
    ? active.name
    : `Room ${active.number} · ${active.name}`;
}

// ============================================================================
// WEBXR / META QUEST 2 CONTROLLERS (Full Interaction, 3D Info Card & Smooth Turn)
// ============================================================================
const xrTempMatrix = new THREE.Matrix4();
const xrRaycaster = new THREE.Raycaster();

// 3D Floating VR Info Card (for reading painting notes & room placards inside VR!)
const vrCardCanvas = document.createElement('canvas');
vrCardCanvas.width = 1024;
vrCardCanvas.height = 680;
const vrCardTex = new THREE.CanvasTexture(vrCardCanvas);
vrCardTex.colorSpace = THREE.SRGBColorSpace;
const vrInfoCard = new THREE.Mesh(
  new THREE.PlaneGeometry(1.32, 0.88),
  new THREE.MeshBasicMaterial({ map: vrCardTex, side: THREE.DoubleSide })
);
vrInfoCard.visible = false;
vrInfoCard.userData = { type: 'vr-card' };
scene.add(vrInfoCard);

// 3D Floating VR Toast Banner (attached softly to camera so Quest users see secret messages!)
const vrToastCanvas = document.createElement('canvas');
vrToastCanvas.width = 1024;
vrToastCanvas.height = 140;
const vrToastTex = new THREE.CanvasTexture(vrToastCanvas);
vrToastTex.colorSpace = THREE.SRGBColorSpace;
const vrToastMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(1.1, 0.15),
  new THREE.MeshBasicMaterial({ map: vrToastTex, transparent: true, depthTest: false })
);
vrToastMesh.renderOrder = 999;
vrToastMesh.position.set(0, -0.34, -1.55);
vrToastMesh.visible = false;
camera.add(vrToastMesh);
let vrToastTimer = null;

function showVRToast(msg, duration = 4200) {
  const ctx = vrToastCanvas.getContext('2d');
  ctx.clearRect(0, 0, 1024, 140);
  ctx.fillStyle = '#26211b';
  ctx.fillRect(8, 8, 1008, 124);
  ctx.strokeStyle = '#b08d57';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 1008, 124);
  ctx.fillStyle = '#f3dfb8';
  ctx.font = '700 34px "Inter", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(msg, 512, 72);
  vrToastTex.needsUpdate = true;
  vrToastMesh.visible = true;
  if (vrToastTimer) clearTimeout(vrToastTimer);
  vrToastTimer = setTimeout(() => { vrToastMesh.visible = false; }, duration);
}

function showVRInfoCard(eyebrow, title, subtitle, metaLines, bodyText) {
  const ctx = vrCardCanvas.getContext('2d');
  const W = vrCardCanvas.width;
  const H = vrCardCanvas.height;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, W - 28, H - 28);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#666666';
  ctx.font = '700 24px "Inter", sans-serif';
  ctx.fillText(eyebrow.toUpperCase(), 56, 78);

  ctx.fillStyle = '#111111';
  ctx.font = '700 48px "Inter", sans-serif';
  ctx.fillText(title, 56, 138);

  let y = 164;
  if (subtitle) {
    ctx.fillStyle = '#555555';
    ctx.font = 'italic 400 28px "Inter", sans-serif';
    ctx.fillText(subtitle, 56, 178);
    y = 198;
  }
  ctx.fillStyle = '#141414';
  ctx.fillRect(56, y, 100, 5);
  y += 42;

  ctx.fillStyle = '#2a2a2a';
  ctx.font = '600 24px "Inter", sans-serif';
  for (const ml of metaLines) {
    ctx.fillText(ml, 56, y);
    y += 34;
  }
  if (metaLines.length > 0) y += 12;

  const cleanBody = String(bodyText || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/?em>/gi, '');
  ctx.fillStyle = '#1e1e1e';
  ctx.font = '400 28px "Inter", sans-serif';
  for (const para of cleanBody.split('\n')) {
    const words = para.trim().split(/\s+/);
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > W - 112 && line) {
        ctx.fillText(line, 56, y);
        y += 38;
        line = w;
      } else {
        line = test;
      }
    }
    if (line) {
      ctx.fillText(line, 56, y);
      y += 44;
    }
  }

  ctx.fillStyle = '#777777';
  ctx.font = '600 22px "Inter", sans-serif';
  ctx.fillText('Point and pull trigger to close', 56, H - 44);
  vrCardTex.needsUpdate = true;

  // Place card 1.65m comfortably in front of the player's current headset gaze
  const camPos = new THREE.Vector3();
  const camDir = new THREE.Vector3();
  camera.getWorldPosition(camPos);
  camera.getWorldDirection(camDir);
  camDir.y = 0;
  if (camDir.lengthSq() < 0.001) camDir.set(0, 0, -1);
  camDir.normalize();
  vrInfoCard.position.copy(camPos).addScaledVector(camDir, 1.65);
  vrInfoCard.position.y = camPos.y - 0.05;
  vrInfoCard.lookAt(camPos.x, vrInfoCard.position.y, camPos.z);
  vrInfoCard.visible = true;
}

function xrRaycast(ctrl, targets, maxDist = 14, sameFloorOnly = false) {
  xrTempMatrix.identity().extractRotation(ctrl.matrixWorld);
  xrRaycaster.ray.origin.setFromMatrixPosition(ctrl.matrixWorld);
  xrRaycaster.ray.direction.set(0, 0, -1).applyMatrix4(xrTempMatrix);

  const wallHits = xrRaycaster.intersectObjects(occluders, false);
  const wallDist = wallHits.length > 0 ? wallHits[0].distance : Infinity;

  const hits = xrRaycaster.intersectObjects(targets, false);
  for (const h of hits) {
    if (h.distance >= maxDist) break;
    if (h.distance > wallDist + 0.08) return null;
    if (sameFloorOnly && h.object.userData.floor !== undefined && h.object.userData.floor !== player.floor) {
      continue;
    }
    return h;
  }
  return null;
}

const xrControllers = [0, 1].map((idx) => {
  const ctrl = renderer.xr.getController(idx);
  const laserGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, -10)
  ]);
  const laserMat = new THREE.LineBasicMaterial({ color: 0x141414 });
  const laser = new THREE.Line(laserGeo, laserMat);
  laser.visible = false;
  ctrl.add(laser);
  ctrl.userData.laser = laser;
  ctrl.userData.laserMat = laserMat;

  ctrl.addEventListener('selectstart', () => {
    // Dismiss floating 3D VR info card if currently open
    if (vrInfoCard.visible) {
      vrInfoCard.visible = false;
      return;
    }

    // 1. Check ALL interactive objects in VR (benches, paintings, wall videos, placards, doors, hatches, levers, coins!)
    const hit = xrRaycast(ctrl, interactables, 14, true);
    const floorHit = xrRaycast(ctrl, walkables, 22, false);

    if (hit && (!floorHit || hit.distance < floorHit.distance + 0.05)) {
      const ud = hit.object.userData;
      if (ud.type === 'bench') {
        player.floor = ud.floor;
        player.sitting = true;
        player.sittingBench = ud;
        player.pos.copy(ud.sitPos);
        const targetView = artworkViews[ud.targetArtworkId];
        const lookTarget = targetView ? targetView.lookAt : ud.lookAt;
        const { yaw } = lookAtAngles(ud.sitPos, lookTarget);
        player.yaw = yaw;
        updateRoomBadge(ud.roomId);
      } else if (ud.type === 'wall-video') {
        toggleWallVideo(ud.artworkId);
      } else if (ud.type === 'garden-door') {
        toggleGardenDoors();
        playMechanismSound('hatch');
      } else if (ud.type === 'hatch') {
        if (openHatch(ud.leverId)) {
          playMechanismSound('hatch');
          showSecretToast('A concealed panel slides open…', 2600);
        }
      } else if (ud.type === 'coins') {
        if (ud.group && ud.group.visible) {
          ud.group.visible = false;
          const cIdx = interactables.indexOf(hit.object);
          if (cIdx >= 0) interactables.splice(cIdx, 1);
          playMechanismSound('coin');
          showSecretToast('Pretty useless without a shop room.', 3800);
        }
      } else if (ud.type === 'lever') {
        const res = pullLever(ud.leverId);
        if (res.changed) {
          playMechanismSound('lever');
          if (res.unlocked) {
            room46Unlocked = true;
            setTimeout(() => playMechanismSound('rumble'), 220);
            showSecretToast('A heavy wall rumbles…', 5000);
          } else {
            showSecretToast(`A distant mechanism clicks inside the museum… (${res.pulledCount} / ${res.total})`, 4000);
          }
        }
      } else if (ud.type === 'artwork') {
        const art = ARTWORK_MAP[ud.artworkId];
        if (art) {
          const eyebrow = art.secret
            ? 'Room 46 · Salon des Refusés'
            : `No. ${String(art.order).padStart(2, '0')} of ${ORDERED_ARTWORKS.length} · ${art.date}`;
          const meta = [
            `${art.dimensions}  ·  ${art.colors} colors${art.timeSpent ? `  ·  ${art.timeSpent}` : ''}`,
            art.medium
          ];
          showVRInfoCard(eyebrow, art.title, art.subtitle || '', meta, art.notes || '');
        }
      } else if (ud.type === 'placard') {
        showVRInfoCard(ud.roomNumber ? `Gallery ${ud.roomNumber}` : 'Gallery Notes', ud.title, '', [], ud.body);
      }
      return;
    }

    // 2. Check walkable floor or staircase teleport in VR
    if (floorHit && floorHit.face?.normal.y > 0.7) {
      const ud = floorHit.object.userData;
      standUp();
      if (ud.type === 'stair') {
        const goUp = player.floor === 0;
        const sx = (STAIRCASE.xMin + STAIRCASE.xMax) / 2;
        player.floor = goUp ? 1 : 0;
        player.pos.set(
          sx,
          player.floor * FLOOR_HEIGHT + PLAYER_EYE_HEIGHT,
          goUp ? STAIRCASE.zTop - 1.2 : STAIRCASE.zBottom + 1.2
        );
      } else {
        player.floor = ud.floor;
        player.pos.set(floorHit.point.x, ud.floor * FLOOR_HEIGHT + PLAYER_EYE_HEIGHT, floorHit.point.z);
        resolveCollisions(player.pos, ud.floor);
      }
      updateRoomBadge();
    }
  });

  // Squeeze grip steps forward in the chronological tour in VR!
  ctrl.addEventListener('squeezestart', () => {
    vrInfoCard.visible = false;
    goToTourIndex(currentTourIndex < 0 ? 0 : currentTourIndex + 1);
  });

  cameraRig.add(ctrl);
  return ctrl;
});

renderer.xr.addEventListener('sessionstart', () => {
  xrControllers.forEach(c => { c.userData.laser.visible = true; });
  camera.position.set(0, 0, 0);
  camera.rotation.set(0, 0, 0);
});

renderer.xr.addEventListener('sessionend', () => {
  xrControllers.forEach(c => { c.userData.laser.visible = false; });
  vrInfoCard.visible = false;
  vrToastMesh.visible = false;
  cameraRig.position.set(0, 0, 0);
  cameraRig.rotation.set(0, 0, 0);
});

// ============================================================================
// MAIN LOOP
// ============================================================================
const clock = new THREE.Clock();

function renderFrame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const inVR = renderer.xr.isPresenting;
  updateExterior(dt);

  // VR smooth locomotion & laser highlight (left stick = walk, right stick = smooth continuous turn!)
  if (inVR) {
    for (const c of xrControllers) {
      const iHit = xrRaycast(c, interactables, 14, true);
      c.userData.laserMat.color.setHex(iHit ? 0xd6b478 : 0x141414);
    }
    const session = renderer.xr.getSession();
    if (session) {
      for (const src of session.inputSources) {
        const gp = src.gamepad;
        if (!gp || gp.axes.length < 4) continue;
        const axX = gp.axes[2];
        const axY = gp.axes[3];
        if (src.handedness === 'left' && (Math.abs(axX) > 0.18 || Math.abs(axY) > 0.18)) {
          if (player.sitting) standUp();
          const headDir = new THREE.Vector3();
          camera.getWorldDirection(headDir);
          headDir.y = 0;
          headDir.normalize();
          const headRight = new THREE.Vector3(-headDir.z, 0, headDir.x);
          const speed = 3.2 * dt;
          player.pos.addScaledVector(headDir, -axY * speed);
          player.pos.addScaledVector(headRight, axX * speed);
          resolveCollisions(player.pos, player.floor);
          updateRoomBadge();
        } else if (src.handedness === 'right' && Math.abs(axX) > 0.15) {
          // Smooth continuous rotation (instead of snap-turning!)
          player.yaw -= axX * 1.9 * dt;
        }
      }
    }
  }

  if (glide) {
    glide.t += dt / glide.duration;
    const u = Math.min(glide.t, 1);
    const ease = u * u * (3 - 2 * u);
    player.pos.lerpVectors(glide.startPos, glide.endPos, ease);
    player.yaw = THREE.MathUtils.lerp(glide.startYaw, glide.endYaw, ease);
    player.pitch = THREE.MathUtils.lerp(glide.startPitch, glide.endPitch, ease);
    if (u >= 1) {
      const done = glide.onComplete;
      glide = null;
      if (done) done();
    }
  } else if (!inVR) {
    // Desktop / touch walking movement
    let forward = 0;
    let strafe = 0;
    if (keys.has('w') || keys.has('arrowup')) forward += 1;
    if (keys.has('s') || keys.has('arrowdown')) forward -= 1;
    if (keys.has('d') || keys.has('arrowright')) strafe += 1;
    if (keys.has('a') || keys.has('arrowleft')) strafe -= 1;

    if (keys.has('q')) player.yaw += 1.6 * dt;
    if (keys.has('e')) player.yaw -= 1.6 * dt;

    if (Math.abs(wheelVelocity) > 0.01) {
      forward += wheelVelocity;
      wheelVelocity *= Math.pow(0.06, dt);
    } else {
      wheelVelocity = 0;
    }

    if (forward !== 0 || strafe !== 0) {
      if (player.sitting) standUp();
      const speed = keys.has('shift') ? 6.0 : 3.8;
      const len = Math.hypot(forward, strafe);
      const scaleMove = len > 1 ? 1 / len : 1;
      const nf = forward * scaleMove;
      const ns = strafe * scaleMove;

      const sinY = Math.sin(player.yaw);
      const cosY = Math.cos(player.yaw);
      const vx = (-sinY * nf + cosY * ns) * speed * dt;
      const vz = (-cosY * nf - sinY * ns) * speed * dt;

      player.pos.x += vx;
      player.pos.z += vz;

      const onStairs =
        player.pos.x >= STAIRCASE.xMin + 0.1 &&
        player.pos.x <= STAIRCASE.xMax - 0.1 &&
        player.pos.z <= STAIRCASE.zBottom + 0.15 &&
        player.pos.z >= STAIRCASE.zTop - 0.15;

      if (onStairs) {
        const t = THREE.MathUtils.clamp(
          (STAIRCASE.zBottom - player.pos.z) / (STAIRCASE.zBottom - STAIRCASE.zTop),
          0,
          1
        );
        const stairY = THREE.MathUtils.lerp(STAIRCASE.yBottom, STAIRCASE.yTop, t);
        player.pos.y = stairY + PLAYER_EYE_HEIGHT;
        player.floor = t > 0.5 ? 1 : 0;
      } else {
        const targetEyeY = player.floor * FLOOR_HEIGHT + PLAYER_EYE_HEIGHT;
        player.pos.y = THREE.MathUtils.lerp(player.pos.y, targetEyeY, 0.25);
        resolveCollisions(player.pos, player.floor);
      }

      updateRoomBadge();
      if (!elMapPanel.classList.contains('hidden')) {
        renderFloorplan();
      }
    }
  }

  if (inVR) {
    // In WebXR, the headset supplies physical height above the floor slab
    const floorY = player.sitting
      ? player.pos.y - PLAYER_EYE_HEIGHT
      : player.floor * FLOOR_HEIGHT;
    cameraRig.position.set(player.pos.x, floorY, player.pos.z);
    cameraRig.rotation.y = player.yaw;
  } else {
    cameraRig.position.set(0, 0, 0);
    cameraRig.rotation.set(0, 0, 0);
    camera.position.copy(player.pos);
    camera.rotation.y = player.yaw;
    camera.rotation.x = player.pitch;
  }

  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

updateRoomBadge('atrium');
updateTourHUD();
renderer.setAnimationLoop(renderFrame);
