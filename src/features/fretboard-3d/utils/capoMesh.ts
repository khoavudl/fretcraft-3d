import * as THREE from 'three';
import {
  BODY_JOIN_FRET,
  NUM_FRETS,
  fretX,
  fretboardHalfWidthAtX,
} from '@/shared';

function createCapoBadgeTexture(capoFret: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Rounded dark pill with warm amber rim
  const r = 24;
  const pad = 6;
  const w = canvas.width - pad * 2;
  const h = canvas.height - pad * 2;

  ctx.beginPath();
  ctx.roundRect(pad, pad, w, h, r);
  ctx.fillStyle = 'rgba(22, 18, 15, 0.92)';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#E59A3C';
  ctx.stroke();

  ctx.font = '700 40px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFF0D4';
  ctx.fillText(`CAPO ${capoFret}`, canvas.width / 2, canvas.height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Renders a physical 3D acoustic trigger capo clamped just behind the target fret wire.
 * Trigger handle and badge sit on the -Z side so +Z fret numbers & side dots stay unobstructed.
 */
export class CapoRenderer {
  public readonly group = new THREE.Group();
  private currentFret = 0;
  private disposables: Array<{ dispose: () => void }> = [];

  private track<T extends { dispose: () => void }>(d: T): T {
    this.disposables.push(d);
    return d;
  }

  public get fret(): number {
    return this.currentFret;
  }

  public clear(): void {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
  }

  /** Updates the 3D capo position. Returns true if geometry changed. */
  public setFret(capoFret: number): boolean {
    const normalized =
      capoFret > 0 ? Math.max(1, Math.min(NUM_FRETS, Math.round(capoFret))) : 0;
    if (normalized === this.currentFret) return false;

    this.currentFret = normalized;
    this.clear();
    if (normalized === 0) return true;

    const cellWidth = fretX(normalized) - fretX(normalized - 1);
    const capoX = fretX(normalized) - Math.min(0.036, cellWidth * 0.22);
    const hw = fretboardHalfWidthAtX(capoX);

    const rubberMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x151416,
        roughness: 0.88,
        metalness: 0.05,
      }),
    );
    const bodyMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x2a2726,
        roughness: 0.3,
        metalness: 0.8,
      }),
    );
    const brassAccentMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xd99b43,
        roughness: 0.24,
        metalness: 0.86,
      }),
    );

    // 1. Matte rubber pad clamping the strings just behind the fret wire
    const padGeo = this.track(new THREE.BoxGeometry(0.026, 0.015, hw * 2 + 0.02));
    const padMesh = new THREE.Mesh(padGeo, rubberMat);
    padMesh.position.set(capoX, 0.033, 0);
    padMesh.castShadow = true;
    this.group.add(padMesh);

    // 2. Anodized metallic upper bar + warm brass top accent strip
    const barGeo = this.track(new THREE.CapsuleGeometry(0.015, hw * 2 + 0.024, 6, 12));
    barGeo.rotateX(Math.PI / 2);
    const barMesh = new THREE.Mesh(barGeo, bodyMat);
    barMesh.scale.set(1.12, 0.45, 1);
    barMesh.position.set(capoX, 0.0435, 0);
    barMesh.castShadow = true;
    this.group.add(barMesh);

    const trimGeo = this.track(new THREE.BoxGeometry(0.009, 0.003, hw * 2 + 0.008));
    const trimMesh = new THREE.Mesh(trimGeo, brassAccentMat);
    trimMesh.position.set(capoX, 0.0495, 0);
    this.group.add(trimMesh);

    // 3. Hinge pin & side clamp spine on the -Z edge (keeps +Z fret numbers clear)
    const hingeZ = -(hw + 0.026);
    const pinGeo = this.track(new THREE.CylinderGeometry(0.009, 0.009, 0.036, 12));
    const pinMesh = new THREE.Mesh(pinGeo, brassAccentMat);
    pinMesh.rotation.z = Math.PI / 2;
    pinMesh.position.set(capoX, 0.04, hingeZ);
    this.group.add(pinMesh);

    if (normalized <= BODY_JOIN_FRET) {
      const spineGeo = this.track(new THREE.BoxGeometry(0.03, 0.19, 0.022));
      const spineMesh = new THREE.Mesh(spineGeo, bodyMat);
      spineMesh.position.set(capoX, -0.048, hingeZ);
      spineMesh.castShadow = true;
      this.group.add(spineMesh);

      const lowerJawGeo = this.track(new THREE.BoxGeometry(0.03, 0.022, hw * 0.9));
      const lowerJaw = new THREE.Mesh(lowerJawGeo, rubberMat);
      lowerJaw.position.set(capoX, -0.155, -(hw * 0.52));
      lowerJaw.rotation.x = -0.22;
      this.group.add(lowerJaw);
    }

    // 4. Angled trigger grip extending from -Z side toward headstock
    const armGeo = this.track(new THREE.BoxGeometry(0.028, 0.014, 0.14));
    const armMesh = new THREE.Mesh(armGeo, bodyMat);
    armMesh.position.set(capoX - 0.022, 0.038, -(hw + 0.095));
    armMesh.rotation.y = 0.28;
    armMesh.castShadow = true;
    this.group.add(armMesh);

    // 5. Crisp "CAPO N" label pill resting cleanly on the -Z handle
    const badgeTex = this.track(createCapoBadgeTexture(normalized));
    const badgeMat = this.track(
      new THREE.MeshBasicMaterial({
        map: badgeTex,
        transparent: true,
        depthWrite: false,
      }),
    );
    const badgeGeo = this.track(new THREE.PlaneGeometry(0.18, 0.068));
    const badgeMesh = new THREE.Mesh(badgeGeo, badgeMat);
    badgeMesh.rotation.x = -Math.PI / 2;
    badgeMesh.position.set(capoX - 0.025, 0.052, -(hw + 0.105));
    this.group.add(badgeMesh);

    return true;
  }

  public dispose(): void {
    this.clear();
  }
}
