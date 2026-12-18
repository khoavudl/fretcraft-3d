import * as THREE from 'three';
import {
  FRETBOARD_LENGTH,
  FretboardOverlay,
  LabelMode,
  MarkerRole,
  NoteMarker,
  fretCellCenterX,
  fretX,
  stringZ,
} from '@/shared';

const ROLE_COLORS: Record<MarkerRole, { fill: string; ring: string; text: string }> = {
  root: { fill: '#E59A3C', ring: '#FFF0D4', text: '#1A130C' },
  chord: { fill: '#4FA3A5', ring: '#CFF5F5', text: '#0B1B1C' },
  scale: { fill: '#6D9E5B', ring: '#D8F0CE', text: '#0F1A0C' },
  color: { fill: '#261E34', ring: '#B78AF0', text: '#F1E6FF' },
  slide: { fill: '#D96B52', ring: '#FFD6CC', text: '#1C0D0A' },
  natural: { fill: '#C9A97E', ring: '#F6E8D4', text: '#1C140C' },
  prompt: { fill: '#F0B44C', ring: '#FFF3D1', text: '#1A120A' },
  correct: { fill: '#5FB36A', ring: '#D4F5D8', text: '#0C1A0E' },
  wrong: { fill: '#D9534F', ring: '#FFD3D1', text: '#1F0A0A' },
  'heat-good': { fill: '#4E9E5B', ring: '#C9ECCF', text: '#0C1A0E' },
  'heat-mid': { fill: '#D99B38', ring: '#FBE5BE', text: '#1A120A' },
  'heat-weak': { fill: '#CF4D49', ring: '#FBCBC9', text: '#1E0909' },
};

function createDiscTexture(
  label: string,
  fill: string,
  ring: string,
  textColor: string,
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  // Outer ring
  ctx.beginPath();
  ctx.arc(128, 128, 118, 0, Math.PI * 2);
  ctx.fillStyle = ring;
  ctx.fill();

  // Inner circle
  ctx.beginPath();
  ctx.arc(128, 128, 102, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();

  // Crisp centered label
  const fontSize = label.length >= 3 ? 84 : label.length === 2 ? 98 : 114;
  ctx.font = `700 ${fontSize}px "Be Vietnam Pro", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = textColor;
  ctx.fillText(label, 128, 132);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function resolveMarkerLabel(marker: NoteMarker, labelMode: LabelMode): string {
  if (marker.customLabel !== undefined) return marker.customLabel;
  if (labelMode === 'interval') return marker.intervalLabel;
  if (labelMode === 'finger') {
    if (marker.fret === 0) return '0';
    return marker.finger !== undefined ? String(marker.finger) : marker.noteName;
  }
  return marker.noteName;
}

export class OverlayRenderer {
  public readonly group = new THREE.Group();
  private disposables: Array<{ dispose: () => void }> = [];

  private track<T extends { dispose: () => void }>(d: T): T {
    this.disposables.push(d);
    return d;
  }

  public clear(): void {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
  }

  public render(overlay: FretboardOverlay, labelMode: LabelMode): void {
    this.clear();

    // 1. Barre bars (flattened and tucked cleanly underneath note discs at y = 0.026)
    for (const barre of overlay.barres) {
      const bx = fretCellCenterX(barre.fret);
      const z1 = stringZ(barre.fromString, bx);
      const z2 = stringZ(barre.toString, bx);
      const span = Math.abs(z1 - z2) + 0.055;
      const cz = (z1 + z2) / 2;

      const barGeo = this.track(new THREE.CapsuleGeometry(0.026, Math.max(0.02, span - 0.052), 6, 12));
      barGeo.rotateX(Math.PI / 2);
      const barMat = this.track(
        new THREE.MeshStandardMaterial({
          color: 0xe59a3c,
          emissive: 0x4d2d07,
          transparent: true,
          opacity: 0.36,
          roughness: 0.35,
          depthWrite: false,
        }),
      );
      const barMesh = new THREE.Mesh(barGeo, barMat);
      barMesh.scale.set(1, 0.32, 1);
      barMesh.position.set(bx, 0.026, cz);
      this.group.add(barMesh);
    }

    // 2. Octave connector lines (Stage 2)
    if (overlay.octaveLinks && overlay.octaveLinks.length > 0) {
      const lineMat = this.track(
        new THREE.MeshStandardMaterial({
          color: 0xe59a3c,
          emissive: 0x6b3e0d,
          transparent: true,
          opacity: 0.65,
          roughness: 0.3,
        }),
      );
      for (const link of overlay.octaveLinks) {
        const [s1, f1] = link.from;
        const [s2, f2] = link.to;
        const x1 = f1 === 0 ? fretX(0) - 0.095 : fretCellCenterX(f1);
        const z1 = stringZ(s1, x1);
        const x2 = f2 === 0 ? fretX(0) - 0.095 : fretCellCenterX(f2);
        const z2 = stringZ(s2, x2);

        const curve = new THREE.LineCurve3(
          new THREE.Vector3(x1, 0.048, z1),
          new THREE.Vector3(x2, 0.048, z2),
        );
        const tubeGeo = this.track(new THREE.TubeGeometry(curve, 1, 0.005, 6, false));
        this.group.add(new THREE.Mesh(tubeGeo, lineMat));
      }
    }

    // 2b. Technique Arcs (Slide glowing rail, Hammer/Pull curved hop)
    if (overlay.techniqueArcs && overlay.techniqueArcs.length > 0) {
      const slideMat = this.track(
        new THREE.MeshStandardMaterial({
          color: 0xd96b52,
          emissive: 0x7a2b1a,
          transparent: true,
          opacity: 0.85,
          roughness: 0.25,
        }),
      );
      const hpMat = this.track(
        new THREE.MeshStandardMaterial({
          color: 0x4fa3a5,
          emissive: 0x164a4c,
          transparent: true,
          opacity: 0.85,
          roughness: 0.25,
        }),
      );

      for (const arc of overlay.techniqueArcs) {
        const [s1, f1] = arc.from;
        const [s2, f2] = arc.to;
        const x1 = f1 === 0 ? fretX(0) - 0.095 : fretCellCenterX(f1);
        const z1 = stringZ(s1, x1);
        const x2 = f2 === 0 ? fretX(0) - 0.095 : fretCellCenterX(f2);
        const z2 = stringZ(s2, x2);

        if (arc.kind === 'slide') {
          const curve = new THREE.LineCurve3(
            new THREE.Vector3(x1, 0.049, z1),
            new THREE.Vector3(x2, 0.049, z2),
          );
          const tubeGeo = this.track(new THREE.TubeGeometry(curve, 1, 0.008, 6, false));
          this.group.add(new THREE.Mesh(tubeGeo, slideMat));
        } else {
          const midX = (x1 + x2) / 2;
          const midZ = (z1 + z2) / 2;
          const arcHeight = 0.09 + Math.min(0.08, Math.abs(x2 - x1) * 0.14);
          const curve = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(x1, 0.054, z1),
            new THREE.Vector3(midX, arcHeight, midZ),
            new THREE.Vector3(x2, 0.054, z2),
          );
          const tubeGeo = this.track(new THREE.TubeGeometry(curve, 14, 0.006, 6, false));
          this.group.add(new THREE.Mesh(tubeGeo, hpMat));
        }
      }
    }

    // 3. Note marker discs (3D pucks clearly above strings & barre bars)
    const sideMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x1e1814,
        roughness: 0.45,
        metalness: 0.2,
      }),
    );

    const puckScaleByFret = (fret: number) => {
      if (fret === 0) return 0.04;
      const t = fret / FRETBOARD_LENGTH;
      return Math.max(0.032, 0.044 - t * 0.005);
    };

    for (const marker of overlay.markers) {
      const cx = marker.fret === 0 ? fretX(0) - 0.095 : fretCellCenterX(marker.fret);
      const cz = stringZ(marker.stringIndex, cx);
      const radius =
        puckScaleByFret(marker.fret) *
        (marker.isGhost ? 0.84 : marker.role === 'color' ? 0.9 : 1);

      const palette = ROLE_COLORS[marker.role];
      const fill = marker.groupColor ?? palette.fill;
      const ring = marker.role === 'root' ? '#FFF0D4' : palette.ring;
      const label = resolveMarkerLabel(marker, labelMode);
      const topTex = this.track(createDiscTexture(label, fill, ring, palette.text));

      const topMat = this.track(
        new THREE.MeshBasicMaterial({
          map: topTex,
          transparent: true,
          opacity: marker.isGhost ? 0.36 : 1,
        }),
      );

      const puckSideMat = marker.isGhost
        ? this.track(
            new THREE.MeshStandardMaterial({
              color: 0x1e1814,
              transparent: true,
              opacity: 0.36,
            }),
          )
        : sideMat;

      const puckGeo = this.track(new THREE.CylinderGeometry(radius, radius, 0.011, 24));
      const puck = new THREE.Mesh(puckGeo, [puckSideMat, topMat, puckSideMat]);
      puck.rotation.y = Math.PI / 2;
      puck.position.set(cx, marker.isGhost ? 0.047 : 0.054, cz);
      this.group.add(puck);
    }

    // 4. Muted string X badges neatly next to the nut
    if (overlay.mutedStrings.length > 0) {
      const xTex = this.track(createDiscTexture('X', '#35221E', '#D96B52', '#FFD6CC'));
      const xTopMat = this.track(
        new THREE.MeshBasicMaterial({ map: xTex, transparent: true }),
      );
      const xBadgeGeo = this.track(new THREE.CylinderGeometry(0.032, 0.032, 0.009, 20));
      const nutBadgeX = fretX(0) - 0.095;

      for (const s of overlay.mutedStrings) {
        const cz = stringZ(s, nutBadgeX);
        const badge = new THREE.Mesh(xBadgeGeo, [sideMat, xTopMat, sideMat]);
        badge.rotation.y = Math.PI / 2;
        badge.position.set(nutBadgeX, 0.054, cz);
        this.group.add(badge);
      }
    }
  }
}
