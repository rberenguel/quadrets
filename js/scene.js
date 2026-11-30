import * as THREE from 'three';
import { ARTWORK_MAP } from '../data/artworks.js';
import {
  ROOMS,
  STAIRCASE,
  FLOOR_HEIGHT,
  PLAYER_EYE_HEIGHT,
  SIT_EYE_HEIGHT
} from '../data/museum.js';
import {
  createToonGradientMap,
  createFloorTexture,
  createBenchTexture,
  loadPixelArtTexture,
  createPlacardTexture,
  createArtworkPlaqueTexture,
  createDoorSignTexture
} from './textures.js';

const INSET = 0.14; // Half-wall thickness inside each room boundary
const INK_COLOR = 0x0e0e0e;

const outlineBackMat = new THREE.MeshBasicMaterial({
  color: INK_COLOR,
  side: THREE.BackSide
});

/**
 * Adds a REAL 3D thick black-ink inverted-hull outline around any box mesh.
 * Unlike WebGL LineSegments (stuck at 1px), this gives bold 2D-Cafe Tokyo stroke thickness!
 */
function addThickOutline(mesh, pad = 0.032) {
  const p = mesh.geometry.parameters;
  if (!p) return null;
  const outGeo = new THREE.BoxGeometry(p.width + pad * 2, p.height + pad * 2, p.depth + pad * 2);
  const outMesh = new THREE.Mesh(outGeo, outlineBackMat);
  mesh.add(outMesh);
  return outMesh;
}

/**
 * Adds crisp hairline edges on top of geometry for secondary architectural lines.
 */
function addInkEdges(mesh, thresholdAngle = 20, color = INK_COLOR) {
  const edges = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
  const line = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color })
  );
  mesh.add(line);
  return line;
}

/**
 * Helper to compute world coordinates & inward normal for a room wall.
 */
function getWallFrame(room, wall) {
  const { xMin, xMax, zMin, zMax } = room.bounds;
  const cx = (xMin + xMax) / 2;
  const cz = (zMin + zMax) / 2;
  const widthX = xMax - xMin;
  const widthZ = zMax - zMin;

  switch (wall) {
    case 'N':
      return {
        length: widthX,
        origin: new THREE.Vector3(cx, 0, zMin + INSET),
        tangent: new THREE.Vector3(1, 0, 0),
        normal: new THREE.Vector3(0, 0, 1),
        rotY: 0
      };
    case 'S':
      return {
        length: widthX,
        origin: new THREE.Vector3(cx, 0, zMax - INSET),
        tangent: new THREE.Vector3(1, 0, 0),
        normal: new THREE.Vector3(0, 0, -1),
        rotY: Math.PI
      };
    case 'W':
      return {
        length: widthZ,
        origin: new THREE.Vector3(xMin + INSET, 0, cz),
        tangent: new THREE.Vector3(0, 0, 1),
        normal: new THREE.Vector3(1, 0, 0),
        rotY: Math.PI / 2
      };
    case 'E':
      return {
        length: widthZ,
        origin: new THREE.Vector3(xMax - INSET, 0, cz),
        tangent: new THREE.Vector3(0, 0, 1),
        normal: new THREE.Vector3(-1, 0, 0),
        rotY: -Math.PI / 2
      };
    default:
      throw new Error(`Unknown wall: ${wall}`);
  }
}

export function buildMuseumScene(scene, maxAnisotropy = 16) {
  const toonGrad = createToonGradientMap();
  const baseFloorTex = createFloorTexture();
  const benchTex = createBenchTexture();

  // Stark 2D-Cafe pure white + bold black ink materials
  const plainWhiteMat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    gradientMap: toonGrad
  });
  const ceilingMat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    gradientMap: toonGrad
  });
  const stairStepMat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    gradientMap: toonGrad
  });
  const inkMat = new THREE.MeshBasicMaterial({ color: INK_COLOR });
  const benchTopMat = new THREE.MeshBasicMaterial({ map: benchTex });

  const glassMat = new THREE.MeshBasicMaterial({
    color: 0xf4f7fa,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const sunPoolMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.3,
    depthWrite: false
  });

  // Output registries
  const colliders = [];     // { floor, minX, maxX, minZ, maxZ }
  const interactables = []; // Clickable paintings, benches, placards, wall play buttons
  const walkables = [];     // Click-to-walk floor & stair surfaces
  const artworkViews = {};  // artworkId -> { pos, lookAt, floor, roomId, bench }
  const artworkMeshes = {}; // artworkId -> { canvasMesh, stillTex, baseScaleY, artW, artH, playBtnMesh }
  const benches = [];

  // Bright stark lighting for clean 2D-Cafe white + hard cel contrast
  const ambient = new THREE.AmbientLight(0xffffff, 0.88);
  scene.add(ambient);

  const sun = new THREE.DirectionalLight(0xffffff, 0.42);
  sun.position.set(18, 28, 14);
  scene.add(sun);

  function addBox(w, h, d, x, y, z, mat, opts = {}) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    if (opts.thickOutline) {
      addThickOutline(mesh, opts.thickOutline === true ? 0.032 : opts.thickOutline);
      // Also draw front-facing interior crease edges (e.g. front corners of columns & plinths!)
      if (opts.edges !== false) {
        addInkEdges(mesh, 20, opts.edgeColor ?? INK_COLOR);
      }
    } else if (opts.edges !== false) {
      addInkEdges(mesh, 20, opts.edgeColor ?? INK_COLOR);
    }
    scene.add(mesh);
    if (opts.collideFloor !== undefined) {
      colliders.push({
        floor: opts.collideFloor,
        minX: x - w / 2,
        maxX: x + w / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2
      });
    }
    return mesh;
  }

  // Clean pure stark white gallery walls (all ink trim is crisp 3D geometry — never blurry!)
  function makeWallMat() {
    return plainWhiteMat;
  }

  // =========================================================================
  // BUILD EACH ROOM
  // =========================================================================
  for (const room of ROOMS) {
    const { xMin, xMax, zMin, zMax } = room.bounds;
    const floorY = room.floor * FLOOR_HEIGHT;
    const ceilH = room.ceilingHeight;
    const rw = xMax - xMin;
    const rd = zMax - zMin;
    const cx = (xMin + xMax) / 2;
    const cz = (zMin + zMax) / 2;

    // 1. Floor slab (walkable!)
    const roomFloorTex = baseFloorTex.clone();
    roomFloorTex.needsUpdate = true;
    roomFloorTex.repeat.set(rw / 2.2, rd / 2.2);
    const floorMat = new THREE.MeshBasicMaterial({ map: roomFloorTex });
    const floorSlab = new THREE.Mesh(
      new THREE.BoxGeometry(rw, 0.24, rd),
      floorMat
    );
    floorSlab.position.set(cx, floorY - 0.12, cz);
    floorSlab.userData = { type: 'floor', floor: room.floor, roomId: room.id };
    addInkEdges(floorSlab, 30, INK_COLOR);
    scene.add(floorSlab);
    walkables.push(floorSlab);

    // 2. Ceiling (Skylight in Atrium & Hero Sanctuary!)
    if (room.skylight) {
      const frameW = 1.1;
      addBox(rw, 0.25, frameW, cx, floorY + ceilH + 0.12, zMin + frameW / 2, ceilingMat);
      addBox(rw, 0.25, frameW, cx, floorY + ceilH + 0.12, zMax - frameW / 2, ceilingMat);
      addBox(frameW, 0.25, rd - frameW * 2, xMin + frameW / 2, floorY + ceilH + 0.12, cz, ceilingMat);
      addBox(frameW, 0.25, rd - frameW * 2, xMax - frameW / 2, floorY + ceilH + 0.12, cz, ceilingMat);

      for (let gx = xMin + 2.5; gx < xMax - 1.5; gx += 2.5) {
        addBox(0.16, 0.22, rd - frameW * 2, gx, floorY + ceilH + 0.06, cz, inkMat, { edges: false });
      }
      for (let gz = zMin + 2.4; gz < zMax - 1.5; gz += 2.4) {
        addBox(rw - frameW * 2, 0.22, 0.16, cx, floorY + ceilH + 0.06, gz, inkMat, { edges: false });
      }
      const skyGlass = new THREE.Mesh(
        new THREE.PlaneGeometry(rw - frameW * 2, rd - frameW * 2),
        glassMat
      );
      skyGlass.rotation.x = Math.PI / 2;
      skyGlass.position.set(cx, floorY + ceilH + 0.15, cz);
      scene.add(skyGlass);
    } else if (room.heroSanctuary) {
      // Monumental coffered ceiling with central skylight lantern strip!
      const sideD = 3.6;
      addBox(rw, 0.35, sideD, cx, floorY + ceilH + 0.17, zMin + sideD / 2, ceilingMat);
      addBox(rw, 0.35, sideD, cx, floorY + ceilH + 0.17, zMax - sideD / 2, ceilingMat);
      addBox(2.4, 0.35, rd - sideD * 2, xMin + 1.2, floorY + ceilH + 0.17, cz, ceilingMat);
      addBox(2.4, 0.35, rd - sideD * 2, xMax - 1.2, floorY + ceilH + 0.17, cz, ceilingMat);

      // Bold black architectural transverse ceiling ribs across the entire hero hall!
      for (let rx = xMin + 3.0; rx <= xMax - 2.5; rx += 3.0) {
        addBox(0.28, 0.36, rd, rx, floorY + ceilH - 0.1, cz, ceilingMat, { thickOutline: 0.035 });
      }
      // Central skylight ink mullions
      addBox(rw - 4.8, 0.16, 0.14, cx, floorY + ceilH + 0.05, cz - 1.6, inkMat, { edges: false });
      addBox(rw - 4.8, 0.16, 0.14, cx, floorY + ceilH + 0.05, cz + 1.6, inkMat, { edges: false });

      // Processional 2D-Cafe classical columns flanking the Nighthawks sanctuary!
      const colXs = [xMin + 4.4, xMin + 8.6];
      const colZs = [zMin + 2.8, zMax - 2.8];
      for (const px of colXs) {
        for (const pz of colZs) {
          buildHeroColumn(px, floorY, pz, ceilH, room.floor);
        }
      }
    } else {
      addBox(rw, 0.24, rd, cx, floorY + ceilH + 0.12, cz, ceilingMat);
      // Bold ink ceiling border beams inside every gallery room
      addBox(rw - 0.2, 0.08, 0.08, cx, floorY + ceilH - 0.04, zMin + INSET + 0.04, inkMat, { edges: false });
      addBox(rw - 0.2, 0.08, 0.08, cx, floorY + ceilH - 0.04, zMax - INSET - 0.04, inkMat, { edges: false });
      addBox(0.08, 0.08, rd - 0.2, xMin + INSET + 0.04, floorY + ceilH - 0.04, cz, inkMat, { edges: false });
      addBox(0.08, 0.08, rd - 0.2, xMax - INSET - 0.04, floorY + ceilH - 0.04, cz, inkMat, { edges: false });
    }

    // Bold black ink corner vertical pilasters at all 4 room corners (signature 2D Cafe look!)
    const corners = [
      [xMin + INSET + 0.03, zMin + INSET + 0.03],
      [xMax - INSET - 0.03, zMin + INSET + 0.03],
      [xMin + INSET + 0.03, zMax - INSET - 0.03],
      [xMax - INSET - 0.03, zMax - INSET - 0.03]
    ];
    for (const [kx, kz] of corners) {
      if (room.openSouthBalcony && kz > zMax - 0.5) continue;
      addBox(0.08, ceilH, 0.08, kx, floorY + ceilH / 2, kz, inkMat, { edges: false });
    }

    // 3. Walls (with doorway and window cutouts)
    const wallList = ['N', 'S', 'W', 'E'];
    for (const wName of wallList) {
      if (room.openSouthBalcony && wName === 'S') {
        buildBalconyRailing(room, floorY);
        continue;
      }

      const wf = getWallFrame(room, wName);
      const halfLen = wf.length / 2;
      const isNS = (wName === 'N' || wName === 'S');
      const wallTopH = (room.wallHeightOverrides && room.wallHeightOverrides[wName]) || ceilH;

      const openings = [];
      for (const d of (room.doors || [])) {
        if (d.wall === wName) {
          openings.push({
            kind: 'door',
            start: d.offset - d.width / 2,
            end: d.offset + d.width / 2,
            bottom: 0,
            top: d.height,
            data: d
          });
        }
      }
      for (const win of (room.windows || [])) {
        if (win.wall === wName) {
          openings.push({
            kind: 'window',
            start: win.offset - win.width / 2,
            end: win.offset + win.width / 2,
            bottom: win.sill,
            top: win.sill + win.height,
            data: win
          });
        }
      }
      for (const cut of (room.upperCutouts || [])) {
        if (cut.wall === wName) {
          openings.push({
            kind: 'cutout',
            start: cut.start,
            end: cut.end,
            bottom: cut.bottom,
            top: wallTopH,
            data: cut
          });
        }
      }
      openings.sort((a, b) => a.start - b.start);

      const wallCenterShift = -INSET / 2;

      const placeSegment = (tStart, tEnd, yBottom, yTop, collide, isFullWall = false) => {
        const segLen = tEnd - tStart;
        const segH = yTop - yBottom;
        if (segLen <= 0.02 || segH <= 0.02) return;
        const tMid = (tStart + tEnd) / 2;
        const p = wf.origin.clone()
          .addScaledVector(wf.tangent, tMid)
          .addScaledVector(wf.normal, wallCenterShift);
        const bw = isNS ? segLen : INSET;
        const bd = isNS ? INSET : segLen;
        const mat = makeWallMat();
        // Suppress fake internal seam hairlines on split wall segments (real corners have 3D black ink trim!)
        addBox(bw, segH, bd, p.x, floorY + yBottom + segH / 2, p.z, mat, {
          edges: false,
          collideFloor: collide ? room.floor : undefined
        });
        // Crisp 3D vector black baseboard along floor-touching wall segments (flush to wall)
        if (yBottom <= 0.02) {
          const basePos = wf.origin.clone()
            .addScaledVector(wf.tangent, tMid)
            .addScaledVector(wf.normal, 0.015);
          addBox(isNS ? segLen : 0.03, 0.08, isNS ? 0.03 : segLen, basePos.x, floorY + 0.04, basePos.z, inkMat, { edges: false });
        }
      };

      let cursor = -halfLen;
      for (const op of openings) {
        placeSegment(cursor, op.start, 0, wallTopH, true, true);
        placeSegment(op.start, op.end, op.top, wallTopH, false, false);
        if (op.bottom > 0.02) {
          placeSegment(op.start, op.end, 0, op.bottom, true, false);
        }

        const opMid = (op.start + op.end) / 2;
        const opW = op.end - op.start;
        const opH = op.top - op.bottom;
        const opCenter = wf.origin.clone()
          .addScaledVector(wf.tangent, opMid)
          .addScaledVector(wf.normal, wallCenterShift);

        if (op.kind === 'door') {
          // Perfectly flush mitered black ink doorframe (all 3 pieces aligned on wallCenterShift!)
          const frameThick = 0.10;
          const depthD = INSET + 0.06;
          const postL = wf.origin.clone()
            .addScaledVector(wf.tangent, op.start + frameThick / 2)
            .addScaledVector(wf.normal, wallCenterShift);
          const postR = wf.origin.clone()
            .addScaledVector(wf.tangent, op.end - frameThick / 2)
            .addScaledVector(wf.normal, wallCenterShift);
          addBox(isNS ? frameThick : depthD, opH, isNS ? depthD : frameThick, postL.x, floorY + opH / 2, postL.z, inkMat, { edges: false });
          addBox(isNS ? frameThick : depthD, opH, isNS ? depthD : frameThick, postR.x, floorY + opH / 2, postR.z, inkMat, { edges: false });
          addBox(isNS ? opW : depthD, frameThick, isNS ? depthD : opW, opCenter.x, floorY + op.top - frameThick / 2, opCenter.z, inkMat, { edges: false });

          if (op.data.label) {
            const signTex = createDoorSignTexture(op.data.label);
            const signMesh = new THREE.Mesh(
              new THREE.PlaneGeometry(1.65, 0.31),
              new THREE.MeshBasicMaterial({ map: signTex })
            );
            const signPos = wf.origin.clone()
              .addScaledVector(wf.tangent, opMid)
              .addScaledVector(wf.normal, 0.04);
            signMesh.position.set(signPos.x, floorY + op.top + 0.38, signPos.z);
            signMesh.rotation.y = wf.rotY;
            scene.add(signMesh);
          }
        } else if (op.kind === 'window') {
          const glass = new THREE.Mesh(new THREE.PlaneGeometry(opW, opH), glassMat);
          glass.position.set(opCenter.x, floorY + op.bottom + opH / 2, opCenter.z);
          glass.rotation.y = wf.rotY;
          scene.add(glass);

          // Perfectly flush mitered black ink window frame & mullions (no overhanging corners!)
          const mThick = 0.09;
          const depthW = INSET + 0.06;
          addBox(isNS ? opW : depthW, mThick, isNS ? depthW : opW, opCenter.x, floorY + op.bottom + mThick / 2, opCenter.z, inkMat, { edges: false });
          addBox(isNS ? opW : depthW, mThick, isNS ? depthW : opW, opCenter.x, floorY + op.top - mThick / 2, opCenter.z, inkMat, { edges: false });
          const wLeft = wf.origin.clone()
            .addScaledVector(wf.tangent, op.start + mThick / 2)
            .addScaledVector(wf.normal, wallCenterShift);
          const wRight = wf.origin.clone()
            .addScaledVector(wf.tangent, op.end - mThick / 2)
            .addScaledVector(wf.normal, wallCenterShift);
          addBox(isNS ? mThick : depthW, opH, isNS ? depthW : mThick, wLeft.x, floorY + op.bottom + opH / 2, wLeft.z, inkMat, { edges: false });
          addBox(isNS ? mThick : depthW, opH, isNS ? depthW : mThick, wRight.x, floorY + op.bottom + opH / 2, wRight.z, inkMat, { edges: false });
          // Center mullions (strictly inside frame)
          addBox(isNS ? 0.065 : 0.08, opH - mThick, isNS ? 0.08 : 0.065, opCenter.x, floorY + op.bottom + opH / 2, opCenter.z, inkMat, { edges: false });
          addBox(isNS ? opW - mThick : 0.08, 0.065, isNS ? 0.08 : opW - mThick, opCenter.x, floorY + op.bottom + opH * 0.62, opCenter.z, inkMat, { edges: false });

          const sunPool = new THREE.Mesh(new THREE.PlaneGeometry(opW * 0.9, 2.0), sunPoolMat);
          sunPool.rotation.x = -Math.PI / 2;
          sunPool.rotation.z = isNS ? 0 : Math.PI / 2;
          const poolPos = wf.origin.clone()
            .addScaledVector(wf.tangent, opMid)
            .addScaledVector(wf.normal, 1.35);
          sunPool.position.set(poolPos.x, floorY + 0.008, poolPos.z);
          scene.add(sunPool);
        }

        cursor = op.end;
      }
      placeSegment(cursor, halfLen, 0, wallTopH, true, true);
    }

    // 4. Entrance Placard
    if (room.placard) {
      const pl = room.placard;
      const wf = getWallFrame(room, pl.wall);
      const tex = createPlacardTexture(pl.title, pl.body, room.number);
      const pw = 1.28;
      const ph = 0.96;
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(pw, ph, 0.04),
        [
          inkMat, inkMat, inkMat, inkMat,
          new THREE.MeshBasicMaterial({ map: tex }),
          inkMat
        ]
      );
      addThickOutline(board, 0.025);
      const p = wf.origin.clone()
        .addScaledVector(wf.tangent, pl.offset)
        .addScaledVector(wf.normal, 0.04);
      board.position.set(p.x, floorY + 1.66, p.z);
      board.rotation.y = wf.rotY;
      board.userData = {
        type: 'placard',
        floor: room.floor,
        roomId: room.id,
        roomNumber: room.number,
        title: pl.title,
        body: pl.body
      };
      scene.add(board);
      interactables.push(board);
    }

    // 5. Benches (bold 2D-Cafe inverted-hull + hand-inked top!)
    for (const b of (room.benches || [])) {
      const benchGroup = new THREE.Group();
      const seatW = b.large ? 3.8 : 2.2;
      const seatD = b.large ? 0.85 : 0.7;
      const seatH = 0.48;

      const seat = new THREE.Mesh(
        new THREE.BoxGeometry(seatW, 0.11, seatD),
        [plainWhiteMat, plainWhiteMat, benchTopMat, plainWhiteMat, plainWhiteMat, plainWhiteMat]
      );
      seat.position.y = seatH;
      addThickOutline(seat, 0.032);
      benchGroup.add(seat);

      const legGeo = new THREE.BoxGeometry(0.14, seatH - 0.05, seatD - 0.12);
      const legL = new THREE.Mesh(legGeo, plainWhiteMat);
      legL.position.set(-seatW / 2 + 0.3, (seatH - 0.05) / 2, 0);
      addThickOutline(legL, 0.032);
      const legR = new THREE.Mesh(legGeo, plainWhiteMat);
      legR.position.set(seatW / 2 - 0.3, (seatH - 0.05) / 2, 0);
      addThickOutline(legR, 0.032);
      benchGroup.add(legL, legR);

      benchGroup.position.set(b.x, floorY, b.z);
      if (b.facing === 'E' || b.facing === 'W') {
        benchGroup.rotation.y = Math.PI / 2;
      }

      const lookDir = new THREE.Vector3(
        b.facing === 'E' ? 1 : b.facing === 'W' ? -1 : 0,
        0,
        b.facing === 'S' ? 1 : b.facing === 'N' ? -1 : 0
      );
      const sitPos = new THREE.Vector3(b.x, floorY + SIT_EYE_HEIGHT, b.z);
      const lookAt = new THREE.Vector3(b.x, floorY + (b.large ? 2.85 : 2.0), b.z).addScaledVector(lookDir, 4.5);

      const benchData = {
        type: 'bench',
        roomId: room.id,
        floor: room.floor,
        sitPos,
        lookAt,
        targetArtworkId: b.targetArtworkId
      };
      seat.userData = benchData;
      legL.userData = benchData;
      legR.userData = benchData;
      interactables.push(seat, legL, legR);
      benches.push(benchData);

      const halfX = (b.facing === 'E' || b.facing === 'W') ? seatD / 2 : seatW / 2;
      const halfZ = (b.facing === 'E' || b.facing === 'W') ? seatW / 2 : seatD / 2;
      colliders.push({
        floor: room.floor,
        minX: b.x - halfX,
        maxX: b.x + halfX,
        minZ: b.z - halfZ,
        maxZ: b.z + halfZ
      });

      scene.add(benchGroup);
    }

    // 6. Artworks & Plaques (with pre-upscaled wobble-free square pixels!)
    for (const slot of (room.artworks || [])) {
      const art = ARTWORK_MAP[slot.artworkId];
      if (!art) continue;

      const wf = getWallFrame(room, slot.wall);
      const [pxW, pxH] = parsePixelDims(art.dimensions);
      const aspect = pxW / pxH;
      const artW = art.displayWidth;
      const artH = artW / aspect;
      const isHero = art.id === 'nighthawks';
      const matchingBench = benches.find(b => b.targetArtworkId === art.id);

      const isMini = art.frameStyle === 'miniature';
      const isMuseum = art.frameStyle === 'museum';
      const matPad = isMini ? 0.24 : isMuseum ? 0.12 : 0.0;
      const frameBorder = isHero ? 0.14 : isMini ? 0.055 : 0.075;
      const frameDepth = isHero ? 0.14 : 0.075;

      const outerW = artW + (matPad + frameBorder) * 2;
      const outerH = artH + (matPad + frameBorder) * 2;

      // Any artwork with a viewing bench sits low enough to view dead-straight while seated!
      const centerY = matchingBench
        ? floorY + Math.max(SIT_EYE_HEIGHT + 0.12, outerH / 2 + 0.32)
        : floorY + 2.35;

      const artPos = wf.origin.clone()
        .addScaledVector(wf.tangent, slot.offset)
        .addScaledVector(wf.normal, 0.06);

      const group = new THREE.Group();
      group.position.set(artPos.x, centerY, artPos.z);
      group.rotation.y = wf.rotY;

      const outerFrame = new THREE.Mesh(
        new THREE.BoxGeometry(outerW, outerH, frameDepth),
        inkMat
      );
      group.add(outerFrame);

      let matBoard = null;
      if (matPad > 0) {
        matBoard = new THREE.Mesh(
          new THREE.PlaneGeometry(artW + matPad * 2, artH + matPad * 2),
          new THREE.MeshBasicMaterial({ color: 0xffffff })
        );
        matBoard.position.z = frameDepth / 2 + 0.004;
        group.add(matBoard);
      }

      const canvasMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(artW, artH),
        new THREE.MeshBasicMaterial({ map: null })
      );
      canvasMesh.position.z = frameDepth / 2 + 0.01;
      group.add(canvasMesh);

      const artRecord = {
        canvasMesh,
        stillTex: null,
        baseScaleY: 1,
        artW,
        artH,
        playBtnMesh: null
      };
      artworkMeshes[art.id] = artRecord;

      const tex = loadPixelArtTexture(art.file, maxAnisotropy, (loaded, srcW, srcH) => {
        const trueAspect = srcW / srcH;
        const trueH = artW / trueAspect;
        if (Math.abs(trueH - artH) > 0.01) {
          artRecord.baseScaleY = trueH / artH;
          canvasMesh.scale.y = artRecord.baseScaleY;
          const trueOuterH = trueH + (matPad + frameBorder) * 2;
          outerFrame.scale.y = trueOuterH / outerH;
          if (matBoard) {
            matBoard.scale.y = (trueH + matPad * 2) / (artH + matPad * 2);
          }
          if (matchingBench) {
            const newCenterY = floorY + Math.max(SIT_EYE_HEIGHT + 0.12, trueOuterH / 2 + 0.34);
            group.position.y = newCenterY;
          }
        }
      });
      artRecord.stillTex = tex;
      canvasMesh.material.map = tex;

      // Compute ideal viewing spot for chronological tour (dead-straight horizon when seated on a bench!)
      const viewDist = Math.max(2.35, artW * 1.15);
      const defaultViewPos = wf.origin.clone()
        .addScaledVector(wf.tangent, slot.offset)
        .addScaledVector(wf.normal, viewDist);
      defaultViewPos.y = floorY + PLAYER_EYE_HEIGHT;

      const seatedLookY = Math.min(centerY, floorY + SIT_EYE_HEIGHT + 0.28);
      const targetLookAt = new THREE.Vector3(
        artPos.x,
        matchingBench ? seatedLookY : centerY,
        artPos.z
      );

      artworkViews[art.id] = {
        pos: matchingBench ? matchingBench.sitPos.clone() : defaultViewPos,
        lookAt: targetLookAt,
        floor: room.floor,
        roomId: room.id,
        bench: matchingBench || null
      };

      const artUserData = {
        type: 'artwork',
        floor: room.floor,
        artworkId: art.id,
        roomId: room.id
      };
      canvasMesh.userData = artUserData;
      outerFrame.userData = artUserData;
      interactables.push(canvasMesh, outerFrame);

      scene.add(group);

      // Companion detail plaque mounted neatly to the right
      const plaqueW = isHero ? 0.64 : 0.48;
      const plaqueH = isHero ? 0.42 : 0.31;
      const plaqueTex = createArtworkPlaqueTexture(art);
      const plaque = new THREE.Mesh(
        new THREE.BoxGeometry(plaqueW, plaqueH, 0.025),
        [
          inkMat, inkMat, inkMat, inkMat,
          new THREE.MeshBasicMaterial({ map: plaqueTex }),
          inkMat
        ]
      );
      const localRight = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), wf.rotY);
      const plaquePos = artPos.clone()
        .addScaledVector(localRight, outerW / 2 + plaqueW / 2 + (isHero ? 0.72 : 0.2))
        .addScaledVector(wf.normal, -0.02);
      plaque.position.set(plaquePos.x, floorY + 1.54, plaquePos.z);
      plaque.rotation.y = wf.rotY;
      plaque.userData = artUserData;
      scene.add(plaque);
      interactables.push(plaque);

      // Sleek clickable 3D "▶ PLAY ON WALL" button below the plaque for pieces with a timelapse!
      if (art.timelapse) {
        const btnTex = createDoorSignTexture('▶ PLAY ON WALL');
        const btnW = plaqueW;
        const btnH = 0.095;
        const playBtn = new THREE.Mesh(
          new THREE.BoxGeometry(btnW, btnH, 0.025),
          [
            inkMat, inkMat, inkMat, inkMat,
            new THREE.MeshBasicMaterial({ map: btnTex }),
            inkMat
          ]
        );
        playBtn.position.set(plaquePos.x, floorY + 1.54 - plaqueH / 2 - btnH / 2 - 0.045, plaquePos.z);
        playBtn.rotation.y = wf.rotY;
        playBtn.userData = {
          type: 'wall-video',
          floor: room.floor,
          artworkId: art.id,
          roomId: room.id
        };
        artRecord.playBtnMesh = playBtn;
        scene.add(playBtn);
        interactables.push(playBtn);
      }
    }
  }

  // =========================================================================
  // HERO SANCTUARY CLASSICAL 2D-CAFE COLUMNS
  // =========================================================================
  function buildHeroColumn(x, floorY, z, ceilH, floor) {
    // Plinth base
    addBox(0.96, 0.45, 0.96, x, floorY + 0.225, z, plainWhiteMat, {
      thickOutline: 0.035,
      collideFloor: floor
    });
    // Shaft
    addBox(0.66, ceilH - 0.9, 0.66, x, floorY + ceilH / 2, z, plainWhiteMat, {
      thickOutline: 0.035
    });
    // Capital
    addBox(1.02, 0.45, 1.02, x, floorY + ceilH - 0.225, z, plainWhiteMat, {
      thickOutline: 0.035
    });
  }

  // =========================================================================
  // UPPER MEZZANINE BALCONY RAILING
  // =========================================================================
  function buildBalconyRailing(room, floorY) {
    const zRail = room.bounds.zMax - 0.08;
    const railH = 1.08;
    const segments = [
      { min: room.bounds.xMin, max: room.stairGapX.min },
      { min: room.stairGapX.max, max: room.bounds.xMax }
    ];
    for (const seg of segments) {
      const len = seg.max - seg.min;
      if (len <= 0.05) continue;
      const mx = (seg.min + seg.max) / 2;
      addBox(len, 0.18, 0.18, mx, floorY + 0.09, zRail, plainWhiteMat, { thickOutline: 0.03, collideFloor: room.floor });
      addBox(len, 0.09, 0.10, mx, floorY + railH, zRail, inkMat, { edges: false, collideFloor: room.floor });
      const g = new THREE.Mesh(new THREE.PlaneGeometry(len, railH - 0.18), glassMat);
      g.position.set(mx, floorY + 0.18 + (railH - 0.18) / 2, zRail);
      scene.add(g);
      for (let px = seg.min + 0.1; px <= seg.max - 0.05; px += 1.1) {
        addBox(0.07, railH, 0.07, px, floorY + railH / 2, zRail, inkMat, { edges: false });
      }
    }
  }

  // =========================================================================
  // GRAND STAIRCASE (Bold 2D-Cafe outlined steps + walkable!)
  // =========================================================================
  {
    const { xMin, xMax, zBottom, zTop, yBottom, yTop, steps } = STAIRCASE;
    const sw = xMax - xMin;
    const sx = (xMin + xMax) / 2;
    const totalRun = zBottom - zTop;
    const totalRise = yTop - yBottom;
    const stepDepth = totalRun / steps;
    const stepRise = totalRise / steps;

    for (let i = 0; i < steps; i++) {
      const topY = yBottom + (i + 1) * stepRise;
      const zCenter = zBottom - (i + 0.5) * stepDepth;
      const blockH = Math.min(topY - yBottom, stepRise * 2.2);
      const yCenter = topY - blockH / 2;
      // Clean cel-shaded step with crisp edges (no overlapping BackSide hulls poking between steps!)
      const step = addBox(sw, blockH, stepDepth, sx, yCenter, zCenter, stairStepMat, {
        edges: true
      });
      // Bold 3D black nosing strip along the front edge of each tread
      addBox(sw, 0.032, 0.032, sx, topY - 0.016, zCenter + stepDepth / 2, inkMat, { edges: false });
      step.userData = { type: 'stair', stepIndex: i };
      walkables.push(step);
    }

    const slopeLen = Math.hypot(totalRun, totalRise);
    const slopeAngle = Math.atan2(totalRise, totalRun);
    const midZ = (zBottom + zTop) / 2;
    const railH = 1.04;
    const midY = (yBottom + yTop) / 2 + railH;

    // Sleek architectural side stringers framing both sides of the staircase cleanly
    const stringerMidY = (yBottom + yTop) / 2 - 0.06;
    for (const sxSide of [xMin - 0.04, xMax + 0.04]) {
      const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, slopeLen + 0.2), plainWhiteMat);
      stringer.position.set(sxSide, stringerMidY, midZ);
      stringer.rotation.x = slopeAngle;
      addInkEdges(stringer, 20, INK_COLOR);
      scene.add(stringer);
    }

    for (const rx of [xMin + 0.05, xMax - 0.05]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, slopeLen + 0.08), inkMat);
      rail.position.set(rx, midY, midZ);
      rail.rotation.x = slopeAngle;
      scene.add(rail);

      for (let p = 0; p <= 5; p++) {
        const t = p / 5;
        const pz = zBottom - t * totalRun;
        const py = yBottom + t * totalRise;
        // Terminate each post cleanly inside the sloped rail center (no poking above!)
        addBox(0.075, railH, 0.075, rx, py + railH / 2, pz, inkMat, { edges: false });
      }
    }

    colliders.push({
      floor: 0,
      minX: xMin - 0.08,
      maxX: xMin + 0.08,
      minZ: zTop,
      maxZ: zBottom - 0.8
    });
  }

  // =========================================================================
  // COLORFUL CEL-SHADED BOTANICAL COURTYARD & DAY/DUSK SKY
  // =========================================================================
  const exterior = buildBotanicalExterior(scene, toonGrad, sun, ambient, sunPoolMat);

  return {
    colliders,
    interactables,
    walkables,
    artworkViews,
    artworkMeshes,
    benches,
    setTimeOfDay: exterior.setTimeOfDay,
    updateExterior: exterior.update
  };
}

function createSkyTexture(topColor, midColor, horizonColor) {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, topColor);
  grad.addColorStop(0.42, midColor);
  grad.addColorStop(0.56, horizonColor);
  grad.addColorStop(1.0, horizonColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildBotanicalExterior(scene, toonGrad, sunLight, ambientLight, sunPoolMat) {
  // 1. Sky Dome (Day vs Dusk gradient)
  const daySkyTex = createSkyTexture('#3b86d6', '#8cc6f2', '#e9f4fb');
  const duskSkyTex = createSkyTexture('#1a224a', '#594270', '#eb8d65');

  const skyMat = new THREE.MeshBasicMaterial({ map: daySkyTex, side: THREE.BackSide, fog: false });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(125, 24, 16), skyMat);
  scene.add(skyDome);

  // 2. Lush Cel-Shaded Lawn
  const grassMat = new THREE.MeshToonMaterial({ color: 0x6ba854, gradientMap: toonGrad });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), grassMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.28;
  scene.add(ground);

  // 3. Warm Sandstone / Terracotta Garden Paths
  const pathMat = new THREE.MeshToonMaterial({ color: 0xe6cfa8, gradientMap: toonGrad });
  const paths = [
    [6, -22, 46, 3.2],
    [6, 13.8, 42, 3.2],
    [27, -4, 3.2, 38],
    [-20, -4, 3.2, 34]
  ];
  for (const [px, pz, pw, pd] of paths) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.08, pd), pathMat);
    p.position.set(px, -0.24, pz);
    addThickOutline(p, 0.04);
    scene.add(p);
  }

  // 4. Cel-Shaded Reflecting Ponds (visible from Nighthawks & Cat Room windows!)
  const waterMat = new THREE.MeshBasicMaterial({ color: 0x4ca9bf });
  const stoneMat = new THREE.MeshToonMaterial({ color: 0xf4f2ec, gradientMap: toonGrad });
  const ponds = [
    { x: 15, z: -26.5, w: 14, d: 5.5 }, // Outside Nighthawks North windows
    { x: 10, z: 16.5, w: 9, d: 4.5 },   // Outside Cat Room South window
    { x: 19, z: 3.5, w: 7, d: 6.5 }     // Courtyard garden outside Nighthawks South windows
  ];
  for (const pond of ponds) {
    const basin = new THREE.Mesh(new THREE.BoxGeometry(pond.w + 0.7, 0.36, pond.d + 0.7), stoneMat);
    basin.position.set(pond.x, -0.1, pond.z);
    addThickOutline(basin, 0.04);
    scene.add(basin);

    const water = new THREE.Mesh(new THREE.PlaneGeometry(pond.w, pond.d), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(pond.x, 0.1, pond.z);
    scene.add(water);
  }

  // Helper for inverted-hull thick black ink outline on ANY smooth organic geometry (spheres, cylinders, cones)
  function addOrganicOutline(mesh, scale = 1.045) {
    const out = new THREE.Mesh(mesh.geometry, outlineBackMat);
    out.scale.setScalar(scale);
    mesh.add(out);
    return out;
  }

  // 5. Organic Ghibli / Cel-Shaded Trees (tapered trunks + billowing foliage puffs & Mediterranean cypresses!)
  const trunkMat = new THREE.MeshToonMaterial({ color: 0x7c5338, gradientMap: toonGrad });
  const leafPalette = [
    new THREE.MeshToonMaterial({ color: 0x3f8f48, gradientMap: toonGrad }),
    new THREE.MeshToonMaterial({ color: 0x56a64c, gradientMap: toonGrad }),
    new THREE.MeshToonMaterial({ color: 0x2f7540, gradientMap: toonGrad }),
    new THREE.MeshToonMaterial({ color: 0x6db354, gradientMap: toonGrad })
  ];
  const cypressMat = new THREE.MeshToonMaterial({ color: 0x2a663b, gradientMap: toonGrad });
  const blossomMat = new THREE.MeshToonMaterial({ color: 0xf4a0b0, gradientMap: toonGrad });
  const blossomLightMat = new THREE.MeshToonMaterial({ color: 0xfac2cd, gradientMap: toonGrad });

  const puffGeo = new THREE.IcosahedronGeometry(1, 2);

  function addTree(x, z, scale = 1.0, style = 'broadleaf') {
    const g = new THREE.Group();

    if (style === 'cypress') {
      // Tall slender Mediterranean cypress (classic museum garden silhouette!)
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * scale, 0.24 * scale, 1.4 * scale, 10), trunkMat);
      trunk.position.y = 0.42 * scale;
      addOrganicOutline(trunk, 1.08);
      g.add(trunk);

      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.95 * scale, 5.4 * scale, 12), cypressMat);
      spire.position.y = 3.6 * scale;
      addOrganicOutline(spire, 1.045);
      g.add(spire);

      const basePuff = new THREE.Mesh(puffGeo, cypressMat);
      basePuff.scale.set(0.92 * scale, 1.15 * scale, 0.92 * scale);
      basePuff.position.y = 1.65 * scale;
      addOrganicOutline(basePuff, 1.045);
      g.add(basePuff);
    } else {
      // Graceful broadleaf / cherry blossom tree with tapered trunk, branch, and billowing cloud-like foliage
      const trunkH = 3.1 * scale;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.32 * scale, trunkH, 10), trunkMat);
      trunk.position.y = trunkH / 2 - 0.28;
      addOrganicOutline(trunk, 1.08);
      g.add(trunk);

      const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * scale, 0.16 * scale, 1.5 * scale, 8), trunkMat);
      branch.position.set(0.45 * scale, trunkH - 0.55 * scale, 0);
      branch.rotation.z = -0.58;
      addOrganicOutline(branch, 1.09);
      g.add(branch);

      const isBlossom = style === 'blossom';
      const matMain = isBlossom ? blossomMat : leafPalette[Math.abs(Math.round(x + z)) % leafPalette.length];
      const matTop = isBlossom ? blossomLightMat : leafPalette[Math.abs(Math.round(x * 2 + z)) % leafPalette.length];

      const puffs = [
        [0, trunkH + 0.85 * scale, 0, 1.65, 1.35, 1.65, matMain],
        [-1.05 * scale, trunkH + 0.45 * scale, 0.35 * scale, 1.15, 1.0, 1.15, matMain],
        [1.1 * scale, trunkH + 0.55 * scale, -0.25 * scale, 1.2, 1.05, 1.2, matMain],
        [0.15 * scale, trunkH + 0.5 * scale, -0.95 * scale, 1.1, 0.95, 1.1, matMain],
        [-0.2 * scale, trunkH + 1.85 * scale, 0.1 * scale, 1.15, 1.0, 1.15, matTop]
      ];
      for (const [px, py, pz, sx, sy, sz, mat] of puffs) {
        const p = new THREE.Mesh(puffGeo, mat);
        p.position.set(px, py, pz);
        p.scale.set(sx * scale, sy * scale, sz * scale);
        addOrganicOutline(p, 1.04);
        g.add(p);
      }
    }

    g.position.set(x, 0, z);
    g.rotation.y = (x * 0.7 + z * 1.1) % (Math.PI * 2);
    scene.add(g);
  }

  // Trees framed nicely outside EVERY window (all strictly outside building footprints!)
  const trees = [
    // Outside Nighthawks North windows (z < -18)
    [8, -28, 1.35, 'broadleaf'], [15, -32, 1.45, 'blossom'], [23, -27, 1.35, 'cypress'], [29, -22, 1.25, 'broadleaf'],
    // Outside Nighthawks South windows & Courtyard (x > 13, z > -4)
    [26, 2, 1.3, 'blossom'], [29, -10, 1.4, 'cypress'], [17, 10, 1.25, 'broadleaf'], [24, 12, 1.3, 'cypress'],
    // Outside Cat Room & Atrium South windows (z > 8)
    [1, 14, 1.25, 'cypress'], [-6, 15, 1.3, 'blossom'], [14, 19, 1.35, 'broadleaf'], [6, 21, 1.25, 'broadleaf'],
    // Outside West windows (Rooms I, III, V, VI — x < -14)
    [-19, 3, 1.25, 'blossom'], [-22, -4, 1.4, 'broadleaf'], [-19, -12, 1.3, 'cypress'], [-23, -19, 1.4, 'broadleaf'],
    // North-West / Museum Vibes horizon
    [-11, -22, 1.3, 'cypress'], [-2, -23, 1.35, 'blossom'], [3, -27, 1.25, 'broadleaf']
  ];
  for (const [tx, tz, sc, style] of trees) {
    addTree(tx, tz, sc, style);
  }

  // 6. Rounded Organic Shrubs & Blossom Bushes along paths
  const hedgeMat = new THREE.MeshToonMaterial({ color: 0x357a3e, gradientMap: toonGrad });
  const flowerColors = [0xf2c94c, 0xe85d4a, 0xf2994a, 0xa87be8];
  const bushRows = [
    [10, -20.2, 3, true], [19, -20.2, 3, true],
    [16.5, 0.2, 3, true], [9.5, 11.8, 3, true],
    [-17.2, -1.5, 3, false], [-17.2, -10.5, 3, false]
  ];
  for (let i = 0; i < bushRows.length; i++) {
    const [bx, bz, count, horiz] = bushRows[i];
    const fMat = new THREE.MeshBasicMaterial({ color: flowerColors[i % flowerColors.length] });
    for (let k = -1; k <= count - 2; k++) {
      const px = bx + (horiz ? k * 1.55 : 0);
      const pz = bz + (horiz ? 0 : k * 1.55);
      const bush = new THREE.Mesh(puffGeo, hedgeMat);
      bush.scale.set(0.95, 0.65, 0.95);
      bush.position.set(px, 0.25, pz);
      addOrganicOutline(bush, 1.055);
      scene.add(bush);

      const bloom = new THREE.Mesh(puffGeo, fMat);
      bloom.scale.set(0.22, 0.18, 0.22);
      bloom.position.set(px + 0.18, 0.72, pz - 0.12);
      addOrganicOutline(bloom, 1.1);
      scene.add(bloom);
    }
  }

  // 7. Distant Warm Terracotta Garden Wall / Pavilion Silhouettes
  const pavilionMat = new THREE.MeshToonMaterial({ color: 0xf4ead8, gradientMap: toonGrad });
  const roofMat = new THREE.MeshToonMaterial({ color: 0xc96446, gradientMap: toonGrad });
  const pavilions = [
    { x: 16, z: -40, w: 22, h: 6, d: 4 },
    { x: -34, z: -6, w: 4, h: 6.5, d: 24 },
    { x: 38, z: -8, w: 4, h: 7, d: 24 },
    { x: 4, z: 32, w: 24, h: 6, d: 4 }
  ];
  for (const pv of pavilions) {
    const body = new THREE.Mesh(new THREE.BoxGeometry(pv.w, pv.h, pv.d), pavilionMat);
    body.position.set(pv.x, pv.h / 2 - 0.28, pv.z);
    addThickOutline(body, 0.08);
    scene.add(body);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(pv.w + 0.8, 0.9, pv.d + 0.8), roofMat);
    roof.position.set(pv.x, pv.h + 0.15, pv.z);
    addThickOutline(roof, 0.08);
    scene.add(roof);
  }

  // 8. Soft Billowing Cel-Shaded Clouds (organic sphere clusters, not cubes!)
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const cloudMeshes = [];
  const cloudDefs = [
    [-16, 26, -32, 1.2],
    [18, 29, -34, 1.45],
    [32, 23, 6, 1.1],
    [-26, 24, 10, 1.2],
    [2, 32, -6, 1.35],
    [24, 27, -14, 1.15]
  ];
  for (const [cx, cy, cz, sc] of cloudDefs) {
    const cg = new THREE.Group();
    const parts = [
      [0, 0, 0, 3.8, 1.8, 2.4],
      [-2.8, -0.35, 0.3, 2.5, 1.35, 1.9],
      [2.9, -0.3, -0.2, 2.7, 1.4, 2.0],
      [0.6, 0.95, 0.1, 2.2, 1.3, 1.7]
    ];
    for (const [px, py, pz, sx, sy, sz] of parts) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      puff.position.set(px * sc, py * sc, pz * sc);
      puff.scale.set(sx * sc, sy * sc, sz * sc);
      addOrganicOutline(puff, 1.035);
      cg.add(puff);
    }
    cg.position.set(cx, cy, cz);
    scene.add(cg);
    cloudMeshes.push(cg);
  }

  function setTimeOfDay(mode) {
    const isDusk = mode === 'dusk';
    skyMat.map = isDusk ? duskSkyTex : daySkyTex;
    skyMat.needsUpdate = true;

    scene.fog.color.setHex(isDusk ? 0xd99273 : 0xdff0fb);
    cloudMat.color.setHex(isDusk ? 0xffd0b0 : 0xffffff);
    waterMat.color.setHex(isDusk ? 0x3b5978 : 0x4ca9bf);

    ambientLight.color.setHex(isDusk ? 0xfff0e2 : 0xffffff);
    ambientLight.intensity = isDusk ? 0.78 : 0.88;
    sunLight.color.setHex(isDusk ? 0xffb37a : 0xffffff);
    sunLight.intensity = isDusk ? 0.52 : 0.42;

    sunPoolMat.color.setHex(isDusk ? 0xffc694 : 0xffffff);
    sunPoolMat.opacity = isDusk ? 0.28 : 0.30;
  }

  function update(dt) {
    for (const c of cloudMeshes) {
      c.position.x += dt * 0.45;
      if (c.position.x > 65) c.position.x = -65;
    }
  }

  setTimeOfDay('day');
  return { setTimeOfDay, update };
}

function parsePixelDims(dimStr) {
  const m = String(dimStr).match(/(\d+)\s*[×x]\s*(\d+)/);
  if (!m) return [100, 100];
  return [parseInt(m[1], 10), parseInt(m[2], 10)];
}
