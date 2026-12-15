import * as THREE from 'three';
import {
  BODY_JOIN_FRET,
  DOUBLE_INLAY_FRETS,
  FRET20_HALF_WIDTH,
  FRETBOARD_LENGTH,
  INLAY_FRETS,
  NUM_FRETS,
  NUM_STRINGS,
  NUT_HALF_WIDTH,
  STRING_GAUGES,
  bridgeX,
  fretCellCenterX,
  fretX,
  fretboardHalfWidthAtX,
  stringZ,
} from '@/shared';
import {
  createBookmatchedSpruceTexture,
  createBronzeWoundBump,
  createMahoganyTexture,
  createPearlTexture,
  createRosetteTexture,
  createRosewoodTexture,
  createTortoiseshellTexture,
} from './woodTextures';

export interface StringMeshState {
  stringIndex: number;
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  basePositions: Float32Array;
  radius: number;
  activeFret: number;
  amplitude: number;
  phase: number;
  freqHz: number;
  bendOffset: number;
  liveBendOffset: number;
  vibratoAmount: number;
  bendPhase: number;
  energy: number;
}

export interface GuitarRig {
  rootGroup: THREE.Group;
  hitMeshes: THREE.Mesh[];
  strings: StringMeshState[];
  dispose: () => void;
}

const FRETBOARD_HEIGHT = 0.036;
const STRING_ELEVATION = 0.034;

/** Subtle 16" acoustic fretboard crown along Z */
export function fretboardSurfaceY(z: number): number {
  return FRETBOARD_HEIGHT * 0.5 - z * z * 0.07;
}

function createFretNumberTexture(num: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);
  ctx.font = '600 32px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(224, 210, 190, 0.72)';
  ctx.fillText(String(num), 32, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildTaperedFretboardGeometry(
  xStart: number,
  xEnd: number,
  thickness: number,
): THREE.BufferGeometry {
  const halfNut = fretboardHalfWidthAtX(xStart);
  const halfEnd = fretboardHalfWidthAtX(xEnd);
  const segX = 24;
  const segZ = 8;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let ix = 0; ix <= segX; ix++) {
    const tx = ix / segX;
    const x = xStart + tx * (xEnd - xStart);
    const hw = halfNut + tx * (halfEnd - halfNut);
    for (let iz = 0; iz <= segZ; iz++) {
      const tz = iz / segZ;
      const z = (tz * 2 - 1) * hw;
      const y = fretboardSurfaceY(z);
      positions.push(x, y, z);
      uvs.push(tx, tz);
    }
  }

  const rowStride = segZ + 1;
  for (let ix = 0; ix < segX; ix++) {
    for (let iz = 0; iz < segZ; iz++) {
      const a = ix * rowStride + iz;
      const b = a + 1;
      const c = a + rowStride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const baseOffset = positions.length / 3;
  const yBot = -thickness * 0.5;
  const corners = [
    [xStart, yBot, -halfNut],
    [xStart, yBot, halfNut],
    [xEnd, yBot, -halfEnd],
    [xEnd, yBot, halfEnd],
    [xStart, fretboardSurfaceY(-halfNut), -halfNut],
    [xStart, fretboardSurfaceY(halfNut), halfNut],
    [xEnd, fretboardSurfaceY(-halfEnd), -halfEnd],
    [xEnd, fretboardSurfaceY(halfEnd), halfEnd],
  ];
  for (const [cx, cy, cz] of corners) {
    positions.push(cx, cy, cz);
    uvs.push((cx - xStart) / (xEnd - xStart), cz > 0 ? 1 : 0);
  }
  const b0 = baseOffset;
  indices.push(b0 + 0, b0 + 2, b0 + 1, b0 + 1, b0 + 2, b0 + 3);
  indices.push(b0 + 0, b0 + 4, b0 + 2, b0 + 2, b0 + 4, b0 + 6);
  indices.push(b0 + 1, b0 + 3, b0 + 5, b0 + 3, b0 + 7, b0 + 5);
  indices.push(b0 + 0, b0 + 1, b0 + 4, b0 + 1, b0 + 5, b0 + 4);
  indices.push(b0 + 2, b0 + 6, b0 + 3, b0 + 3, b0 + 6, b0 + 7);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Custom C-profile mahogany neck back strictly below the fretboard (y <= -FRETBOARD_HEIGHT * 0.5)
 * and terminating cleanly at the body joint (Fret 14) with a smooth acoustic heel flare.
 */
function buildNeckBackGeometry(xStart: number, xEnd: number): THREE.BufferGeometry {
  const segX = 28;
  const segZ = 18;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let ix = 0; ix <= segX; ix++) {
    const tx = ix / segX;
    const x = xStart + tx * (xEnd - xStart);
    const hw = fretboardHalfWidthAtX(x) * 0.99;
    const heelT = Math.max(0, (tx - 0.84) / 0.16);
    const depth = 0.155 + tx * 0.055 + heelT * heelT * 0.24;

    for (let iz = 0; iz <= segZ; iz++) {
      const tz = iz / segZ;
      const theta = tz * Math.PI;
      const z = -Math.cos(theta) * hw;
      const y = -FRETBOARD_HEIGHT * 0.5 - Math.sin(theta) * depth;
      positions.push(x, y, z);
      uvs.push(tx * 2, tz);
    }
  }

  const stride = segZ + 1;
  for (let ix = 0; ix < segX; ix++) {
    for (let iz = 0; iz < segZ; iz++) {
      const a = ix * stride + iz;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, c, d, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Normalizes top-face UVs on an extruded horizontal geometry to [0..1, 0..1]
 * while keeping side walls proportional so textures never tile or stretch.
 */
function normalizeTopFaceUVs(
  geo: THREE.BufferGeometry,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): void {
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  const spanX = Math.max(0.001, maxX - minX);
  const spanZ = Math.max(0.001, maxZ - minZ);

  for (let i = 0; i < pos.count; i++) {
    const ny = norm.getY(i);
    if (ny > 0.5) {
      const u = (pos.getX(i) - minX) / spanX;
      const v = (pos.getZ(i) - minZ) / spanZ;
      uv.setXY(i, u, v);
    } else {
      uv.setXY(i, (pos.getX(i) - minX) * 0.4, (pos.getY(i) + 1.1) * 0.4);
    }
  }
  uv.needsUpdate = true;
}

export function buildAcousticGuitarRig(): GuitarRig {
  const rootGroup = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const rosewoodTex = track(createRosewoodTexture());
  const spruceTex = track(createBookmatchedSpruceTexture());
  const tortoiseshellTex = track(createTortoiseshellTexture());
  const rosetteTex = track(createRosetteTexture());
  const mahoganyTex = track(createMahoganyTexture());
  const pearlTex = track(createPearlTexture());
  const bronzeBump = track(createBronzeWoundBump());

  const rosewoodMat = track(
    new THREE.MeshStandardMaterial({
      map: rosewoodTex,
      roughness: 0.4,
      metalness: 0.04,
    }),
  );
  const mahoganyMat = track(
    new THREE.MeshStandardMaterial({
      map: mahoganyTex,
      roughness: 0.36,
      metalness: 0.05,
    }),
  );
  const spruceMat = track(
    new THREE.MeshStandardMaterial({
      map: spruceTex,
      roughness: 0.24,
      metalness: 0.04,
    }),
  );
  const bindingMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xefe5d1,
      roughness: 0.3,
      metalness: 0.02,
    }),
  );
  const fretWireMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd8dce0,
      metalness: 0.9,
      roughness: 0.22,
    }),
  );
  const pearlMat = track(
    new THREE.MeshStandardMaterial({
      map: pearlTex,
      roughness: 0.18,
      metalness: 0.15,
    }),
  );
  const chromeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd4d8dc,
      metalness: 0.92,
      roughness: 0.18,
    }),
  );

  const nutX = fretX(0);
  const endX = fretX(NUM_FRETS) + 0.085;
  const joinX = fretX(BODY_JOIN_FRET);
  const saddleX = bridgeX();

  // 1. Rosewood Fretboard
  const fbGeo = track(buildTaperedFretboardGeometry(nutX, endX, FRETBOARD_HEIGHT));
  const fbMesh = new THREE.Mesh(fbGeo, rosewoodMat);
  fbMesh.receiveShadow = true;
  fbMesh.castShadow = true;
  rootGroup.add(fbMesh);

  // 2. Ivory binding along +Z and -Z edges
  const bindingLen = endX - nutX;
  const bindingAngle = Math.atan2(
    FRET20_HALF_WIDTH - NUT_HALF_WIDTH,
    FRETBOARD_LENGTH,
  );
  for (const sign of [-1, 1] as const) {
    const bGeo = track(new THREE.BoxGeometry(bindingLen, FRETBOARD_HEIGHT * 0.92, 0.012));
    const bMesh = new THREE.Mesh(bGeo, bindingMat);
    const midX = (nutX + endX) / 2;
    const midZ = sign * (fretboardHalfWidthAtX(midX) + 0.004);
    bMesh.position.set(midX, 0.001, midZ);
    bMesh.rotation.y = -sign * bindingAngle;
    rootGroup.add(bMesh);
  }

  // 3. Bone Nut
  const nutGeo = track(new THREE.BoxGeometry(0.036, 0.036, NUT_HALF_WIDTH * 2 + 0.014));
  const nutMesh = new THREE.Mesh(nutGeo, bindingMat);
  nutMesh.position.set(nutX - 0.016, FRETBOARD_HEIGHT * 0.35, 0);
  nutMesh.castShadow = true;
  rootGroup.add(nutMesh);

  // 4. 20 Nickel-Silver Frets
  for (let f = 1; f <= NUM_FRETS; f++) {
    const x = fretX(f);
    const hw = fretboardHalfWidthAtX(x) + 0.004;
    const fGeo = track(new THREE.CylinderGeometry(0.0085, 0.0085, hw * 2, 10));
    const fMesh = new THREE.Mesh(fGeo, fretWireMat);
    fMesh.rotation.x = Math.PI / 2;
    fMesh.position.set(x, FRETBOARD_HEIGHT * 0.5 + 0.002, 0);
    fMesh.castShadow = true;
    rootGroup.add(fMesh);
  }

  // 5. Mother-of-pearl Top Inlays, Crisp White Side Dots (+Z edge), & Subtle Fret Numbers
  const topInlayGeo = track(new THREE.CylinderGeometry(0.025, 0.025, 0.004, 20));
  const sideDotGeo = track(new THREE.CylinderGeometry(0.0085, 0.0085, 0.006, 14));
  const numPlaneGeo = track(new THREE.PlaneGeometry(0.09, 0.09));

  for (const f of INLAY_FRETS) {
    const cx = fretCellCenterX(f);
    const isDouble = DOUBLE_INLAY_FRETS.includes(f);
    const topZOffsets = isDouble ? [-0.075, 0.075] : [0];
    for (const tz of topZOffsets) {
      const dot = new THREE.Mesh(topInlayGeo, pearlMat);
      dot.position.set(cx, fretboardSurfaceY(tz) + 0.0008, tz);
      rootGroup.add(dot);
    }

    const sideXOffsets = isDouble ? [cx - 0.028, cx + 0.028] : [cx];
    for (const sx of sideXOffsets) {
      const sideDot = new THREE.Mesh(sideDotGeo, bindingMat);
      sideDot.rotation.x = Math.PI / 2;
      const edgeZ = fretboardHalfWidthAtX(sx) + 0.01;
      sideDot.position.set(sx, 0.004, edgeZ);
      rootGroup.add(sideDot);
    }

    const numTex = track(createFretNumberTexture(f));
    const numMat = track(
      new THREE.MeshBasicMaterial({ map: numTex, transparent: true, depthWrite: false }),
    );
    const numMesh = new THREE.Mesh(numPlaneGeo, numMat);
    numMesh.rotation.x = -Math.PI / 2;
    numMesh.position.set(cx, 0.015, fretboardHalfWidthAtX(cx) + 0.085);
    rootGroup.add(numMesh);
  }

  // 6. Mahogany Neck Back (strictly below fretboard, terminating cleanly at Fret 14)
  const neckBackGeo = track(buildNeckBackGeometry(nutX - 0.02, joinX));
  const neckBack = new THREE.Mesh(neckBackGeo, mahoganyMat);
  neckBack.castShadow = true;
  neckBack.receiveShadow = true;
  rootGroup.add(neckBack);

  // 7. Sculpted Tapered Acoustic Headstock + 3+3 Chrome Tuning Pegs
  const headstockGroup = new THREE.Group();
  headstockGroup.position.set(nutX - 0.03, -0.01, 0);
  headstockGroup.rotation.z = 0.2;

  const headShape = new THREE.Shape();
  headShape.moveTo(0.0, 0.21);
  headShape.bezierCurveTo(-0.18, 0.22, -0.52, 0.255, -0.96, 0.265);
  headShape.bezierCurveTo(-1.02, 0.14, -1.04, 0.05, -1.04, 0.0);
  headShape.bezierCurveTo(-1.04, -0.05, -1.02, -0.14, -0.96, -0.265);
  headShape.bezierCurveTo(-0.52, -0.255, -0.18, -0.22, 0.0, -0.21);
  headShape.closePath();

  const headGeo = track(
    new THREE.ExtrudeGeometry(headShape, {
      depth: 0.072,
      curveSegments: 24,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.006,
      bevelSegments: 2,
    }),
  );
  headGeo.rotateX(Math.PI / 2);
  const headMesh = new THREE.Mesh(headGeo, mahoganyMat);
  headMesh.position.set(0, 0.012, 0);
  headMesh.castShadow = true;
  headstockGroup.add(headMesh);

  const headVeneerGeo = track(new THREE.ShapeGeometry(headShape, 24));
  const headVeneer = new THREE.Mesh(headVeneerGeo, rosewoodMat);
  headVeneer.rotation.x = -Math.PI / 2;
  headVeneer.position.set(0, 0.022, 0);
  headstockGroup.add(headVeneer);

  const postGeo = track(new THREE.CylinderGeometry(0.015, 0.015, 0.06, 12));
  const pegShaftGeo = track(new THREE.CylinderGeometry(0.009, 0.009, 0.095, 10));
  const buttonGeo = track(new THREE.BoxGeometry(0.065, 0.024, 0.055));

  for (let i = 0; i < 3; i++) {
    const px = -0.22 - i * 0.25;
    for (const sign of [-1, 1] as const) {
      const pz = sign * (0.135 + i * 0.012);
      const post = new THREE.Mesh(postGeo, chromeMat);
      post.position.set(px, 0.048, pz);
      headstockGroup.add(post);

      const shaft = new THREE.Mesh(pegShaftGeo, chromeMat);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.set(px, -0.018, sign * (0.255 + i * 0.014));
      headstockGroup.add(shaft);

      const btn = new THREE.Mesh(buttonGeo, chromeMat);
      btn.position.set(px, -0.018, sign * (0.312 + i * 0.014));
      headstockGroup.add(btn);
    }
  }
  rootGroup.add(headstockGroup);

  // 8. Grand Auditorium / OM Hourglass Acoustic Body (real-world 1 unit = 100mm proportions)
  const bodyLength = 5.08;
  const lowerBoutHalf = 2.02;
  const soundholeX = joinX + 1.46;
  const soundholeRadius = 0.5;

  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(joinX, 0.3);
  // Neck join -> Upper bout peak (105mm from join, 296mm wide)
  bodyShape.bezierCurveTo(joinX + 0.14, 1.05, joinX + 0.55, 1.48, joinX + 1.05, 1.48);
  // Upper bout -> Waist trough (202mm from join, 232mm wide)
  bodyShape.bezierCurveTo(joinX + 1.48, 1.48, joinX + 1.68, 1.16, joinX + 2.02, 1.16);
  // Waist -> Lower bout peak (355mm from join, 404mm wide)
  bodyShape.bezierCurveTo(joinX + 2.48, 1.16, joinX + 2.9, 2.02, joinX + 3.55, 2.02);
  // Lower bout -> Rounded tail (508mm total length, vertical C1 tangent at x = joinX + 5.08)
  bodyShape.bezierCurveTo(
    joinX + 4.48,
    2.02,
    joinX + bodyLength,
    1.28,
    joinX + bodyLength,
    0.0,
  );
  // Mirror lower half symmetrically
  bodyShape.bezierCurveTo(
    joinX + bodyLength,
    -1.28,
    joinX + 4.48,
    -2.02,
    joinX + 3.55,
    -2.02,
  );
  bodyShape.bezierCurveTo(joinX + 2.9, -2.02, joinX + 2.48, -1.16, joinX + 2.02, -1.16);
  bodyShape.bezierCurveTo(joinX + 1.68, -1.16, joinX + 1.48, -1.48, joinX + 1.05, -1.48);
  bodyShape.bezierCurveTo(joinX + 0.55, -1.48, joinX + 0.14, -1.05, joinX, -0.3);
  bodyShape.closePath();

  const soundholePath = new THREE.Path();
  soundholePath.absarc(soundholeX, 0, soundholeRadius, 0, Math.PI * 2, true);
  bodyShape.holes.push(soundholePath);

  const bodyGeo = track(
    new THREE.ExtrudeGeometry(bodyShape, {
      depth: 1.04,
      curveSegments: 64,
      bevelEnabled: true,
      bevelThickness: 0.024,
      bevelSize: 0.018,
      bevelSegments: 5,
    }),
  );
  bodyGeo.rotateX(Math.PI / 2);
  bodyGeo.computeVertexNormals();
  normalizeTopFaceUVs(
    bodyGeo,
    joinX,
    joinX + bodyLength,
    -lowerBoutHalf,
    lowerBoutHalf,
  );

  const bodyMesh = new THREE.Mesh(bodyGeo, [spruceMat, mahoganyMat]);
  bodyMesh.position.set(0, -0.033, 0);
  bodyMesh.receiveShadow = true;
  bodyMesh.castShadow = true;
  rootGroup.add(bodyMesh);

  // Cream/Ivory Perimeter Body Binding along top edge
  const rimPoints = bodyShape.getSpacedPoints(180);
  const rimCurve = new THREE.CatmullRomCurve3(
    rimPoints.map((pt) => new THREE.Vector3(pt.x, -0.011, pt.y)),
    true,
  );
  const rimGeo = track(new THREE.TubeGeometry(rimCurve, 180, 0.017, 8, true));
  const rimMesh = new THREE.Mesh(rimGeo, bindingMat);
  rootGroup.add(rimMesh);

  // Dark Hollow Soundhole Cavity Backing
  const cavityGeo = track(new THREE.CylinderGeometry(0.9, 0.9, 0.06, 40));
  const cavityMat = track(
    new THREE.MeshStandardMaterial({ color: 0x0d0705, roughness: 0.96 }),
  );
  const cavityMesh = new THREE.Mesh(cavityGeo, cavityMat);
  cavityMesh.position.set(soundholeX, -0.52, 0);
  rootGroup.add(cavityMesh);

  // Multi-Ring Acoustic Rosette (centered around 100mm soundhole)
  const rosetteGeo = track(new THREE.PlaneGeometry(1.24, 1.24));
  const rosetteMat = track(
    new THREE.MeshBasicMaterial({
      map: rosetteTex,
      transparent: true,
      depthWrite: false,
    }),
  );
  const rosetteMesh = new THREE.Mesh(rosetteGeo, rosetteMat);
  rosetteMesh.rotation.x = -Math.PI / 2;
  rosetteMesh.position.set(soundholeX, -0.007, 0);
  rootGroup.add(rosetteMesh);

  // Classic Teardrop Tortoiseshell Pickguard hugging the rosette on the -Z treble side
  const pgShape = new THREE.Shape();
  const rPg = 0.618;
  const aStart = -Math.PI * 0.62;
  const aEnd = -Math.PI * 0.05;
  pgShape.absarc(soundholeX, 0, rPg, aStart, aEnd, false);
  pgShape.bezierCurveTo(
    soundholeX + 0.8,
    -0.28,
    soundholeX + 0.72,
    -0.88,
    soundholeX + 0.2,
    -1.08,
  );
  pgShape.bezierCurveTo(
    soundholeX - 0.25,
    -1.22,
    soundholeX - 0.6,
    -0.88,
    soundholeX + Math.cos(aStart) * rPg,
    Math.sin(aStart) * rPg,
  );
  pgShape.closePath();

  const pgGeo = track(new THREE.ShapeGeometry(pgShape, 48));
  pgGeo.rotateX(Math.PI / 2);
  pgGeo.computeBoundingBox();
  if (pgGeo.boundingBox) {
    const bb = pgGeo.boundingBox;
    const pos = pgGeo.attributes.position;
    const uv = pgGeo.attributes.uv;
    const sx = Math.max(0.001, bb.max.x - bb.min.x);
    const sz = Math.max(0.001, bb.max.z - bb.min.z);
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) - bb.min.x) / sx, (pos.getZ(i) - bb.min.z) / sz);
    }
    uv.needsUpdate = true;
  }

  const pgMat = track(
    new THREE.MeshStandardMaterial({
      map: tortoiseshellTex,
      roughness: 0.14,
      metalness: 0.05,
      side: THREE.DoubleSide,
    }),
  );
  const pgMesh = new THREE.Mesh(pgGeo, pgMat);
  pgMesh.position.set(0, -0.006, 0);
  rootGroup.add(pgMesh);

  // Contoured Martin-style Rosewood Belly Bridge + Compensated Bone Saddle + 6 Bridge Pins
  const bridgeShape = new THREE.Shape();
  bridgeShape.moveTo(saddleX - 0.13, -0.78);
  bridgeShape.lineTo(saddleX + 0.07, -0.78);
  bridgeShape.bezierCurveTo(
    saddleX + 0.13,
    -0.65,
    saddleX + 0.24,
    -0.36,
    saddleX + 0.24,
    0.0,
  );
  bridgeShape.bezierCurveTo(
    saddleX + 0.24,
    0.36,
    saddleX + 0.13,
    0.65,
    saddleX + 0.07,
    0.78,
  );
  bridgeShape.lineTo(saddleX - 0.13, 0.78);
  bridgeShape.closePath();

  const bridgeGeo = track(
    new THREE.ExtrudeGeometry(bridgeShape, {
      depth: 0.036,
      curveSegments: 32,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 3,
    }),
  );
  bridgeGeo.rotateX(Math.PI / 2);
  const bridgeMesh = new THREE.Mesh(bridgeGeo, rosewoodMat);
  bridgeMesh.position.set(0, 0.022, 0);
  bridgeMesh.castShadow = true;
  bridgeMesh.receiveShadow = true;
  rootGroup.add(bridgeMesh);

  const saddleGeo = track(new THREE.BoxGeometry(0.022, 0.028, 0.56));
  const saddleMesh = new THREE.Mesh(saddleGeo, bindingMat);
  saddleMesh.position.set(saddleX, 0.032, 0);
  saddleMesh.rotation.y = 0.035;
  rootGroup.add(saddleMesh);

  const pinGeo = track(new THREE.CylinderGeometry(0.015, 0.012, 0.02, 14));
  const pinDotGeo = track(new THREE.CylinderGeometry(0.005, 0.005, 0.004, 10));
  const pinDotMat = track(new THREE.MeshStandardMaterial({ color: 0x18120e, roughness: 0.3 }));

  for (let s = 0; s < NUM_STRINGS; s++) {
    const pz = stringZ(s, saddleX);
    const pin = new THREE.Mesh(pinGeo, bindingMat);
    pin.position.set(saddleX + 0.1, 0.033, pz);
    rootGroup.add(pin);

    const pinDot = new THREE.Mesh(pinDotGeo, pinDotMat);
    pinDot.position.set(saddleX + 0.1, 0.043, pz);
    rootGroup.add(pinDot);
  }

  // 9. 6 Realistic Steel & Phosphor-Bronze Strings
  const bronzeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd49a56,
      metalness: 0.86,
      roughness: 0.24,
      bumpMap: bronzeBump,
      bumpScale: 0.002,
    }),
  );
  const steelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdde2e8,
      metalness: 0.94,
      roughness: 0.14,
    }),
  );

  const strings: StringMeshState[] = [];
  const startStringX = nutX - 0.016;
  const endStringX = saddleX;
  const stringSpan = endStringX - startStringX;
  const openFreqs = [82.41, 110.0, 146.83, 196.0, 246.94, 329.63];

  for (let s = 0; s < NUM_STRINGS; s++) {
    const radius = STRING_GAUGES[s];
    const geo = track(new THREE.CylinderGeometry(radius, radius, stringSpan, 8, 48, false));
    geo.rotateZ(-Math.PI / 2);

    const pos = geo.attributes.position;
    const basePositions = new Float32Array(pos.array.length);
    for (let i = 0; i < pos.count; i++) {
      const localX = pos.getX(i);
      const worldX = (startStringX + endStringX) / 2 + localX;
      const zOff = stringZ(s, worldX);
      pos.setX(i, worldX);
      pos.setY(i, pos.getY(i) + STRING_ELEVATION);
      pos.setZ(i, pos.getZ(i) + zOff);
    }
    basePositions.set(pos.array as Float32Array);
    pos.needsUpdate = true;
    geo.computeVertexNormals();

    const mat = track((s <= 3 ? bronzeMat : steelMat).clone());
    mat.emissive = new THREE.Color(s <= 3 ? 0xe59a3c : 0x8ad8da);
    mat.emissiveIntensity = 0;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    rootGroup.add(mesh);

    strings.push({
      stringIndex: s,
      mesh,
      material: mat,
      basePositions,
      radius,
      activeFret: 0,
      amplitude: 0,
      phase: 0,
      freqHz: openFreqs[s],
      bendOffset: 0,
      liveBendOffset: 0,
      vibratoAmount: 0,
      bendPhase: 0,
      energy: 0,
    });
  }

  // 10. Invisible Hit Planes for exact (stringIndex, fret) raycasting
  const hitMeshes: THREE.Mesh[] = [];
  const hitMat = track(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );

  for (let f = 0; f <= NUM_FRETS; f++) {
    const leftEdge = f === 0 ? nutX - 0.2 : fretX(f - 1);
    const rightEdge = f === 0 ? nutX : fretX(f);
    const cellW = rightEdge - leftEdge;
    const cx = (leftEdge + rightEdge) / 2;

    for (let s = 0; s < NUM_STRINGS; s++) {
      const cz = stringZ(s, cx);
      const cellD = (fretboardHalfWidthAtX(cx) * 2) / NUM_STRINGS;
      const hitGeo = track(new THREE.PlaneGeometry(cellW, cellD));
      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.rotation.x = -Math.PI / 2;
      hitMesh.position.set(cx, FRETBOARD_HEIGHT * 0.5 + 0.025, cz);
      hitMesh.userData = { stringIndex: s, fret: f };
      rootGroup.add(hitMesh);
      hitMeshes.push(hitMesh);
    }
  }

  return {
    rootGroup,
    hitMeshes,
    strings,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
