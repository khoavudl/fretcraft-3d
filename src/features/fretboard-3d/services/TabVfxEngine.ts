import * as THREE from 'three';
import {
  ActiveTabNote,
  BendPointNorm,
  TabBeatVfxPayload,
  TabNoteLabelMode,
  UpcomingTabNote,
  fretCellCenterX,
  fretX,
  stringZ,
} from '@/shared';
import type { StringMeshState } from '../utils/guitarGeometry';

interface PaletteColors {
  rim: string;
  glowHex: number;
  text: string;
}

const TECHNIQUE_PALETTES: Record<string, PaletteColors> = {
  normal: { rim: '#E8A045', glowHex: 0xe8a045, text: '#F7EFE3' },
  root: { rim: '#FFD278', glowHex: 0xf7b944, text: '#FFF9EC' },
  vibrato: { rim: '#E8A045', glowHex: 0xf2b55c, text: '#F7EFE3' },
  bend: { rim: '#E06D4F', glowHex: 0xe57350, text: '#FFEAE3' },
  slide: { rim: '#E06D4F', glowHex: 0xe57350, text: '#FFEAE3' },
  hammer: { rim: '#52B2B5', glowHex: 0x52b2b5, text: '#E3FAFB' },
  pull: { rim: '#52B2B5', glowHex: 0x52b2b5, text: '#E3FAFB' },
  dead: { rim: '#9C5B58', glowHex: 0x9c5b58, text: '#F2D2D0' },
  'palm-mute': { rim: '#C9A97E', glowHex: 0xc9a97e, text: '#F4ECE1' },
  harmonic: { rim: '#6EC8CA', glowHex: 0x6ec8ca, text: '#E8FCFC' },
  upcoming: { rim: '#E8DEC8', glowHex: 0xf2c272, text: '#FFF7E8' },
  upcomingPhrase: { rim: 'rgba(244, 236, 225, 0.72)', glowHex: 0xe8dec8, text: '#F4ECE1' },
};

function createSoftHaloTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.42)');
  grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.1)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createThinRingTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.lineWidth = 11;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getNotePalette(note: ActiveTabNote): PaletteColors {
  if (note.isRoot && (note.technique === 'normal' || note.technique === 'vibrato')) {
    return TECHNIQUE_PALETTES.root;
  }
  return TECHNIQUE_PALETTES[note.technique] ?? TECHNIQUE_PALETTES.normal;
}

function createLuminousDiscTexture(
  label: string,
  rimColor: string,
  textColor: string,
  isGhost: boolean,
  isRootAccent: boolean = false,
  ghostStyle: 'next' | 'phrase' = 'next',
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Translucent dark-glass core so the vibrating string remains visible behind the ring
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.fillStyle = isGhost
    ? ghostStyle === 'phrase'
      ? 'rgba(12, 10, 8, 0.56)'
      : 'rgba(16, 13, 10, 0.52)'
    : 'rgba(16, 13, 10, 0.72)';
  ctx.fill();

  // Outer soft rim bloom
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = isGhost ? (ghostStyle === 'phrase' ? 8 : 11) : 16;
  ctx.stroke();

  // Subtle double-ring accent for Key Root notes
  if (isRootAccent && !isGhost) {
    ctx.beginPath();
    ctx.arc(128, 128, 90, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 224, 150, 0.65)';
    ctx.lineWidth = 4;
    ctx.stroke();
  } else if (!isGhost) {
    ctx.beginPath();
    ctx.arc(128, 128, 96, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 248, 235, 0.35)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  const fontSize = label.length >= 3 ? 82 : label.length === 2 ? 98 : 116;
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

function getFretXPos(fret: number): number {
  if (fret <= 0) return fretX(0) - 0.095;
  const lo = Math.floor(fret);
  const hi = Math.ceil(fret);
  if (lo === hi) return fretCellCenterX(lo);
  const frac = fret - lo;
  const xLo = lo === 0 ? fretX(0) - 0.095 : fretCellCenterX(lo);
  const xHi = fretCellCenterX(hi);
  return xLo + (xHi - xLo) * frac;
}

function evaluateBendSemitones(
  points: readonly BendPointNorm[] | undefined,
  u: number,
): number {
  if (!points || points.length === 0) return 0;
  if (points.length === 1) {
    return points[0].semitones * Math.min(1, u / 0.35);
  }
  if (u <= points[0].t) return points[0].semitones;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (u <= b.t) {
      const span = Math.max(0.0001, b.t - a.t);
      const local = (u - a.t) / span;
      return a.semitones + (b.semitones - a.semitones) * local;
    }
  }
  return points[points.length - 1].semitones;
}

function formatNoteLabel(
  note: { fret: number; noteName: string; isDead?: boolean; technique?: string },
  mode: TabNoteLabelMode,
): string {
  if (note.isDead) return 'X';
  if (mode === 'fret') return String(note.fret);
  return note.noteName;
}

interface ActiveVisual {
  note: ActiveTabNote;
  discMesh: THREE.Mesh;
  discMat: THREE.MeshBasicMaterial;
  haloMesh: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
  baseX: number;
  baseZ: number;
  bendArcMesh?: THREE.Mesh;
  bendArcGeo?: THREE.BufferGeometry;
  slideTrailMesh?: THREE.Mesh;
  slideTrailMat?: THREE.MeshBasicMaterial;
  hpCurve?: THREE.QuadraticBezierCurve3;
  hpArcMesh?: THREE.Mesh;
  cometMesh?: THREE.Mesh;
  cometSpawnedLanding?: boolean;
}

interface UpcomingVisual {
  note: UpcomingTabNote;
  stepIndex: number;
  baseOpacity: number;
  previewMesh: THREE.Mesh;
  previewMat: THREE.MeshBasicMaterial;
  countdownMesh?: THREE.Mesh;
  countdownMat?: THREE.MeshBasicMaterial;
  x: number;
  z: number;
}

interface TransitionCometTail {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

interface TransitionCometVisual {
  curve: THREE.QuadraticBezierCurve3;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  arcH: number;
  headMesh: THREE.Mesh;
  headMat: THREE.MeshBasicMaterial;
  haloMesh: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
  tails: TransitionCometTail[];
}

interface RippleVisual {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  startScale: number;
  endScale: number;
}

export class TabVfxEngine {
  public readonly group = new THREE.Group();

  private readonly softHaloTex: THREE.CanvasTexture;
  private readonly ringTex: THREE.CanvasTexture;
  private readonly labelTexCache = new Map<string, THREE.CanvasTexture>();

  private readonly discPlaneGeo: THREE.PlaneGeometry;
  private readonly haloPlaneGeo: THREE.PlaneGeometry;
  private readonly cometHaloPlaneGeo: THREE.PlaneGeometry;
  private readonly ringPlaneGeo: THREE.PlaneGeometry;
  private readonly cometGeo: THREE.SphereGeometry;

  private labelMode: TabNoteLabelMode = 'note';
  private activeVisuals: ActiveVisual[] = [];
  private upcomingVisuals: UpcomingVisual[] = [];
  private transitionComets: TransitionCometVisual[] = [];
  private ripples: RippleVisual[] = [];
  private beatDisposableObjects: Array<{ dispose: () => void }> = [];

  private beatElapsed = 0;
  private beatDurationSec = 0.5;

  constructor() {
    this.softHaloTex = createSoftHaloTexture();
    this.ringTex = createThinRingTexture();
    this.discPlaneGeo = new THREE.PlaneGeometry(0.092, 0.092);
    this.haloPlaneGeo = new THREE.PlaneGeometry(0.28, 0.28);
    this.cometHaloPlaneGeo = new THREE.PlaneGeometry(0.16, 0.16);
    this.ringPlaneGeo = new THREE.PlaneGeometry(0.11, 0.11);
    this.cometGeo = new THREE.SphereGeometry(0.018, 12, 12);
  }

  private getLabelTexture(
    label: string,
    rimColor: string,
    textColor: string,
    isGhost: boolean,
    isRootAccent: boolean = false,
    ghostStyle: 'next' | 'phrase' = 'next',
  ): THREE.CanvasTexture {
    const key = `${label}|${rimColor}|${textColor}|${isGhost ? 1 : 0}|${isRootAccent ? 1 : 0}|${ghostStyle}`;
    const existing = this.labelTexCache.get(key);
    if (existing) return existing;

    const tex = createLuminousDiscTexture(
      label,
      rimColor,
      textColor,
      isGhost,
      isRootAccent,
      ghostStyle,
    );
    if (this.labelTexCache.size > 160) {
      const firstKey = this.labelTexCache.keys().next().value;
      if (firstKey) {
        this.labelTexCache.get(firstKey)?.dispose();
        this.labelTexCache.delete(firstKey);
      }
    }
    this.labelTexCache.set(key, tex);
    return tex;
  }

  private clearBeatVisuals(): void {
    for (const a of this.activeVisuals) {
      this.group.remove(a.discMesh, a.haloMesh);
      if (a.bendArcMesh) this.group.remove(a.bendArcMesh);
      if (a.slideTrailMesh) this.group.remove(a.slideTrailMesh);
      if (a.hpArcMesh) this.group.remove(a.hpArcMesh);
      if (a.cometMesh) this.group.remove(a.cometMesh);
    }
    for (const u of this.upcomingVisuals) {
      this.group.remove(u.previewMesh);
      if (u.countdownMesh) this.group.remove(u.countdownMesh);
    }
    for (const c of this.transitionComets) {
      this.group.remove(c.headMesh, c.haloMesh);
      for (const tail of c.tails) {
        this.group.remove(tail.mesh);
      }
    }
    for (const d of this.beatDisposableObjects) {
      d.dispose();
    }
    this.activeVisuals = [];
    this.upcomingVisuals = [];
    this.transitionComets = [];
    this.beatDisposableObjects = [];
  }

  private spawnRipple(
    x: number,
    z: number,
    colorHex: number,
    duration = 0.42,
    startScale = 0.85,
    endScale = 3.1,
    initialOpacity = 0.9,
  ): void {
    const mat = new THREE.MeshBasicMaterial({
      map: this.ringTex,
      color: colorHex,
      transparent: true,
      opacity: initialOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringPlaneGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.043, z);
    this.group.add(mesh);
    this.ripples.push({
      mesh,
      mat,
      age: 0,
      duration,
      startScale,
      endScale,
    });
  }

  public setLabelMode(mode: TabNoteLabelMode): void {
    if (this.labelMode === mode) return;
    this.labelMode = mode;

    for (const a of this.activeVisuals) {
      const palette = getNotePalette(a.note);
      const label = formatNoteLabel(a.note, mode);
      a.discMat.map = this.getLabelTexture(
        label,
        palette.rim,
        palette.text,
        false,
        Boolean(a.note.isRoot),
      );
      a.discMat.needsUpdate = true;
    }
    for (const u of this.upcomingVisuals) {
      const isStepOne = u.stepIndex === 1;
      const palette = isStepOne ? TECHNIQUE_PALETTES.upcoming : TECHNIQUE_PALETTES.upcomingPhrase;
      const label = formatNoteLabel(u.note, mode);
      u.previewMat.map = this.getLabelTexture(
        label,
        palette.rim,
        palette.text,
        true,
        false,
        isStepOne ? 'next' : 'phrase',
      );
      u.previewMat.needsUpdate = true;
    }
  }

  public triggerBeat(payload: TabBeatVfxPayload, strings?: StringMeshState[]): void {
    this.clearBeatVisuals();
    this.beatElapsed = 0;
    this.beatDurationSec = Math.max(0.14, payload.durationMs / 1000);

    // Reset any residual bend on strings that are no longer bending
    if (strings) {
      for (const st of strings) {
        st.liveBendOffset = 0;
      }
    }

    for (const note of payload.activeNotes) {
      const palette = getNotePalette(note);
      const baseX = getFretXPos(note.fret);
      const baseZ = stringZ(note.stringIndex, baseX);
      const label = formatNoteLabel(note, this.labelMode);

      const discMat = new THREE.MeshBasicMaterial({
        map: this.getLabelTexture(
          label,
          palette.rim,
          palette.text,
          false,
          Boolean(note.isRoot),
        ),
        transparent: true,
        opacity: 1,
        depthWrite: false,
      });
      this.beatDisposableObjects.push(discMat);

      const discMesh = new THREE.Mesh(this.discPlaneGeo, discMat);
      discMesh.rotation.x = -Math.PI / 2;
      discMesh.position.set(baseX, 0.056, baseZ);
      this.group.add(discMesh);

      const haloMat = new THREE.MeshBasicMaterial({
        map: this.softHaloTex,
        color: palette.glowHex,
        transparent: true,
        opacity: note.isDead ? 0.35 : 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.beatDisposableObjects.push(haloMat);

      const haloMesh = new THREE.Mesh(this.haloPlaneGeo, haloMat);
      haloMesh.rotation.x = -Math.PI / 2;
      haloMesh.position.set(baseX, 0.041, baseZ);
      this.group.add(haloMesh);

      // Impact shockwave on strike (double concentric rings for regular/accented hits)
      if (note.isDead || note.isPalmMute) {
        this.spawnRipple(baseX, baseZ, palette.glowHex, 0.2, 0.85, 2.2, 0.72);
      } else {
        this.spawnRipple(baseX, baseZ, palette.glowHex, 0.4, 0.85, 2.75, 0.92);
        this.spawnRipple(baseX, baseZ, 0xf7b944, 0.56, 0.95, 3.6, 0.52);
      }

      // Kick string physical vibration + emissive energy
      if (strings && strings[note.stringIndex]) {
        const st = strings[note.stringIndex];
        st.activeFret = note.fret;
        st.amplitude = note.isDead ? 0.004 : note.isPalmMute ? 0.008 : 0.017;
        st.phase = 0;
        st.energy = note.isDead ? 0.25 : note.isLetRing ? 1.15 : 0.95;
      }

      const visual: ActiveVisual = {
        note,
        discMesh,
        discMat,
        haloMesh,
        haloMat,
        baseX,
        baseZ,
      };

      // Bend trajectory line (from unbent string line -> bent note)
      if (note.technique === 'bend' && note.bendPoints && note.bendPoints.length > 0) {
        const bendArcGeo = new THREE.BufferGeometry();
        bendArcGeo.setAttribute(
          'position',
          new THREE.Float32BufferAttribute([baseX, 0.048, baseZ, baseX, 0.048, baseZ], 3),
        );
        const bendLineMat = new THREE.LineBasicMaterial({
          color: palette.glowHex,
          transparent: true,
          opacity: 0.9,
        });
        this.beatDisposableObjects.push(bendArcGeo, bendLineMat);
        const bendArcMesh = new THREE.Line(
          bendArcGeo,
          bendLineMat,
        ) as unknown as THREE.Mesh;
        this.group.add(bendArcMesh);
        visual.bendArcGeo = bendArcGeo;
        visual.bendArcMesh = bendArcMesh;
      }

      // Slide glowing trail rail (outer warm glow + luminous inner core)
      if (note.technique === 'slide' && note.slideToFret !== undefined) {
        const toX = getFretXPos(note.slideToFret);
        const toZ = stringZ(note.stringIndex, toX);
        const slideCurve = new THREE.LineCurve3(
          new THREE.Vector3(baseX, 0.046, baseZ),
          new THREE.Vector3(toX, 0.046, toZ),
        );
        const trailGeo = new THREE.TubeGeometry(slideCurve, 1, 0.012, 6, false);
        const slideTrailMat = new THREE.MeshBasicMaterial({
          color: palette.glowHex,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const coreGeo = new THREE.TubeGeometry(slideCurve, 1, 0.005, 6, false);
        const coreMat = new THREE.MeshBasicMaterial({
          color: 0xfff6dc,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        this.beatDisposableObjects.push(trailGeo, slideTrailMat, coreGeo, coreMat);
        const slideTrailMesh = new THREE.Mesh(trailGeo, slideTrailMat);
        const coreMesh = new THREE.Mesh(coreGeo, coreMat);
        slideTrailMesh.add(coreMesh);
        this.group.add(slideTrailMesh);
        visual.slideTrailMesh = slideTrailMesh;
        visual.slideTrailMat = slideTrailMat;
      }

      // Hammer-on / Pull-off arched energy comet
      if (
        (note.technique === 'hammer' || note.technique === 'pull') &&
        note.hammerPullFromFret !== undefined &&
        note.hammerPullToFret !== undefined
      ) {
        const fromX = getFretXPos(note.hammerPullFromFret);
        const fromZ = stringZ(note.stringIndex, fromX);
        const toX = getFretXPos(note.hammerPullToFret);
        const toZ = stringZ(note.stringIndex, toX);
        const midX = (fromX + toX) / 2;
        const midZ = (fromZ + toZ) / 2;
        const arcH = 0.1 + Math.min(0.08, Math.abs(toX - fromX) * 0.16);
        const hpCurve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(fromX, 0.048, fromZ),
          new THREE.Vector3(midX, arcH, midZ),
          new THREE.Vector3(toX, 0.048, toZ),
        );
        const hpGeo = new THREE.TubeGeometry(hpCurve, 18, 0.0055, 6, false);
        const hpMat = new THREE.MeshBasicMaterial({
          color: palette.glowHex,
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const cometMat = new THREE.MeshBasicMaterial({
          color: 0xb8feff,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        this.beatDisposableObjects.push(hpGeo, hpMat, cometMat);

        const hpArcMesh = new THREE.Mesh(hpGeo, hpMat);
        const cometMesh = new THREE.Mesh(this.cometGeo, cometMat);
        cometMesh.position.copy(hpCurve.getPoint(0));
        this.group.add(hpArcMesh, cometMesh);

        visual.hpCurve = hpCurve;
        visual.hpArcMesh = hpArcMesh;
        visual.cometMesh = cometMesh;
      }

      this.activeVisuals.push(visual);
    }

    // Stepped lookahead preview discs (step 1 with countdown ring, step 2..N minimalist ghosts)
    const stepOneUpcoming: UpcomingTabNote[] = [];
    for (const up of payload.upcomingNotes) {
      const step = up.stepIndex ?? 1;
      const isStepOne = step === 1;
      if (isStepOne) stepOneUpcoming.push(up);

      const palette = isStepOne ? TECHNIQUE_PALETTES.upcoming : TECHNIQUE_PALETTES.upcomingPhrase;
      const ux = getFretXPos(up.fret);
      const uz = stringZ(up.stringIndex, ux);
      const label = formatNoteLabel(up, this.labelMode);

      const stepOpacity =
        step === 1
          ? 0.38
          : step === 2
            ? 0.58
            : step === 3
              ? 0.44
              : step === 4
                ? 0.32
                : 0.22;
      const stepScale =
        step === 1
          ? 0.86
          : step === 2
            ? 0.84
            : step === 3
              ? 0.8
              : step === 4
                ? 0.76
                : 0.72;

      const previewMat = new THREE.MeshBasicMaterial({
        map: this.getLabelTexture(
          label,
          palette.rim,
          palette.text,
          true,
          false,
          isStepOne ? 'next' : 'phrase',
        ),
        transparent: true,
        opacity: stepOpacity,
        depthWrite: false,
      });
      const previewMesh = new THREE.Mesh(this.discPlaneGeo, previewMat);
      previewMesh.rotation.x = -Math.PI / 2;
      previewMesh.scale.setScalar(stepScale);
      previewMesh.position.set(ux, isStepOne ? 0.047 : 0.044, uz);

      this.beatDisposableObjects.push(previewMat);
      this.group.add(previewMesh);

      if (isStepOne) {
        const countdownMat = new THREE.MeshBasicMaterial({
          map: this.ringTex,
          color: palette.glowHex,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const countdownMesh = new THREE.Mesh(this.ringPlaneGeo, countdownMat);
        countdownMesh.rotation.x = -Math.PI / 2;
        countdownMesh.scale.setScalar(2.15);
        countdownMesh.position.set(ux, 0.045, uz);

        this.beatDisposableObjects.push(countdownMat);
        this.group.add(countdownMesh);

        this.upcomingVisuals.push({
          note: up,
          stepIndex: step,
          baseOpacity: stepOpacity,
          previewMesh,
          previewMat,
          countdownMesh,
          countdownMat,
          x: ux,
          z: uz,
        });
      } else {
        this.upcomingVisuals.push({
          note: up,
          stepIndex: step,
          baseOpacity: stepOpacity,
          previewMesh,
          previewMat,
          x: ux,
          z: uz,
        });
      }
    }

    // Bouncing Transition Comets from active notes -> immediate next-beat (step 1) notes
    if (payload.activeNotes.length > 0 && stepOneUpcoming.length > 0) {
      const leadActive = [...payload.activeNotes]
        .sort((a, b) => b.stringIndex - a.stringIndex)
        .slice(0, 2);
      const tailScales = [0.82, 0.68, 0.54, 0.42, 0.3, 0.2];
      const tailColors = [0xfff8e6, 0xfff0cc, 0xfce1a8, 0xf8d084, 0xf5c26c, 0xf2b55c];

      for (const src of leadActive) {
        let bestTarget = stepOneUpcoming[0];
        let bestDist = Infinity;
        for (const cand of stepOneUpcoming) {
          const d = Math.abs(cand.stringIndex - src.stringIndex) * 10 + Math.abs(cand.fret - src.fret);
          if (d < bestDist) {
            bestDist = d;
            bestTarget = cand;
          }
        }
        if (!bestTarget) continue;

        const isSlideToTarget =
          src.technique === 'slide' &&
          src.stringIndex === bestTarget.stringIndex &&
          src.slideToFret === bestTarget.fret;
        const isHpToTarget =
          (src.technique === 'hammer' || src.technique === 'pull') &&
          src.stringIndex === bestTarget.stringIndex &&
          src.hammerPullToFret === bestTarget.fret;
        if (isSlideToTarget || isHpToTarget) continue;

        const fromX = getFretXPos(src.fret);
        const fromZ = stringZ(src.stringIndex, fromX);
        const toX = getFretXPos(bestTarget.fret);
        const toZ = stringZ(bestTarget.stringIndex, toX);
        const dist = Math.hypot(toX - fromX, toZ - fromZ);
        const arcH = dist < 0.02 ? 0.16 : 0.12 + Math.min(0.15, dist * 0.22);

        const curve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(fromX, 0.056, fromZ),
          new THREE.Vector3((fromX + toX) / 2, arcH, (fromZ + toZ) / 2),
          new THREE.Vector3(toX, 0.056, toZ),
        );

        const headMat = new THREE.MeshBasicMaterial({
          color: 0xfffdf6,
          transparent: true,
          opacity: 0.96,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const headMesh = new THREE.Mesh(this.cometGeo, headMat);
        headMesh.scale.setScalar(1.05);
        headMesh.position.set(fromX, 0.056, fromZ);

        const haloMat = new THREE.MeshBasicMaterial({
          map: this.softHaloTex,
          color: 0xffe4a8,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const haloMesh = new THREE.Mesh(this.cometHaloPlaneGeo, haloMat);
        haloMesh.rotation.x = -Math.PI / 2;
        haloMesh.position.set(fromX, 0.058, fromZ);

        this.beatDisposableObjects.push(headMat, haloMat);
        this.group.add(headMesh, haloMesh);

        const tails: TransitionCometTail[] = [];
        for (let k = 0; k < tailScales.length; k++) {
          const tailMat = new THREE.MeshBasicMaterial({
            color: tailColors[k],
            transparent: true,
            opacity: Math.max(0.18, 0.78 - k * 0.11),
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          const tailMesh = new THREE.Mesh(this.cometGeo, tailMat);
          tailMesh.scale.setScalar(tailScales[k]);
          tailMesh.position.set(fromX, 0.056, fromZ);
          this.beatDisposableObjects.push(tailMat);
          this.group.add(tailMesh);
          tails.push({ mesh: tailMesh, mat: tailMat });
        }

        this.transitionComets.push({
          curve,
          fromX,
          fromZ,
          toX,
          toZ,
          arcH,
          headMesh,
          headMat,
          haloMesh,
          haloMat,
          tails,
        });
      }
    }
  }

  public update(dt: number, strings: StringMeshState[]): void {
    this.beatElapsed += dt;
    const u = Math.min(1, this.beatElapsed / this.beatDurationSec);

    // 1. Update active note physics + visual sync
    for (const a of this.activeVisuals) {
      const { note } = a;
      const st = strings[note.stringIndex];
      let curX = a.baseX;
      let curZ = a.baseZ;
      let liveDz = 0;

      // Bend: push BOTH the note disc and the physical 3D string together!
      if (note.technique === 'bend' && note.bendPoints && note.bendPoints.length > 0) {
        const semitones = evaluateBendSemitones(note.bendPoints, u);
        const bendDir = note.stringIndex >= 3 ? 1 : -1;
        liveDz = bendDir * semitones * 0.044;
        curZ = a.baseZ + liveDz;

        if (a.bendArcGeo) {
          const pos = a.bendArcGeo.attributes.position as THREE.BufferAttribute;
          pos.setXYZ(0, a.baseX, 0.048, a.baseZ);
          pos.setXYZ(1, curX, 0.052, curZ);
          pos.needsUpdate = true;
        }
      }

      // Slide: glide smoothly from origin fret -> target fret along the string
      if (note.technique === 'slide' && note.slideToFret !== undefined) {
        const slideT = Math.min(1, u / 0.85);
        const eased = 1 - Math.pow(1 - slideT, 3);
        const curFret = note.fret + (note.slideToFret - note.fret) * eased;
        curX = getFretXPos(curFret);
        curZ = stringZ(note.stringIndex, curX);
        if (a.slideTrailMat) {
          a.slideTrailMat.opacity = 0.85 * (1 - u * 0.55);
        }
      }

      // Vibrato: oscillate both the note disc and string laterally at ~5.5 Hz
      if (note.vibrato) {
        const ramp = Math.min(1, this.beatElapsed / 0.05);
        const vibDz = Math.sin(this.beatElapsed * Math.PI * 2 * 5.5) * 0.017 * ramp;
        liveDz += vibDz;
        curZ += vibDz;
      }

      // Hammer-on / Pull-off comet animation
      if (a.hpCurve && a.cometMesh) {
        const cometT = Math.min(1, this.beatElapsed / Math.min(0.24, this.beatDurationSec * 0.7));
        const pt = a.hpCurve.getPoint(cometT);
        a.cometMesh.position.copy(pt);
        a.cometMesh.visible = cometT < 1;
        if (cometT >= 1 && !a.cometSpawnedLanding) {
          a.cometSpawnedLanding = true;
          const endPt = a.hpCurve.getPoint(1);
          this.spawnRipple(endPt.x, endPt.z, TECHNIQUE_PALETTES.hammer.glowHex, 0.36);
        }
      }

      // Dead / Palm mute quick flash envelope
      if (note.isDead) {
        const flash = Math.max(0, 1 - this.beatElapsed / 0.16);
        a.discMat.opacity = 0.25 + 0.75 * flash;
        a.haloMat.opacity = 0.45 * flash;
      } else {
        const pulse = 1 + 0.08 * Math.sin(this.beatElapsed * Math.PI * 2 * 3.5);
        a.haloMesh.scale.setScalar(pulse);
        a.haloMat.opacity = 0.58 + 0.18 * Math.sin(this.beatElapsed * 10);
      }

      a.discMesh.position.set(curX, 0.056, curZ);
      a.haloMesh.position.set(curX, 0.041, curZ);

      if (st) {
        st.liveBendOffset = liveDz;
      }
    }

    // 2. Update Upcoming Ghosts + Approaching Countdown Rings (step 1 shrinks 2.15 -> 1.0)
    for (const up of this.upcomingVisuals) {
      if (up.stepIndex === 1 && up.countdownMesh && up.countdownMat) {
        const shrink = 2.15 - 1.15 * u;
        up.countdownMesh.scale.setScalar(shrink);
        up.countdownMat.opacity = 0.34 + 0.54 * u;
        up.previewMat.opacity = 0.38 + 0.34 * u;
      } else {
        up.previewMat.opacity = Math.min(0.85, up.baseOpacity + 0.12 * u);
      }
    }

    // 2b. Update Bouncing Transition Comets + Luminous Trails
    const cometT = Math.min(1, u / 0.96);
    const cometVisible = cometT < 1;
    const sampleCometPos = (c: TransitionCometVisual, rawT: number, out: THREE.Vector3) => {
      const clamped = Math.max(0, Math.min(1, rawT));
      const easeXZ = clamped * clamped * (3 - 2 * clamped);
      const x = c.fromX + (c.toX - c.fromX) * easeXZ;
      const z = c.fromZ + (c.toZ - c.fromZ) * easeXZ;
      const y = 0.056 + 4 * clamped * (1 - clamped) * (c.arcH - 0.056);
      out.set(x, y, z);
    };
    const tmpPos = new THREE.Vector3();
    for (const c of this.transitionComets) {
      c.headMesh.visible = cometVisible;
      c.haloMesh.visible = cometVisible;
      if (cometVisible) {
        sampleCometPos(c, cometT, tmpPos);
        c.headMesh.position.copy(tmpPos);
        c.haloMesh.position.set(tmpPos.x, tmpPos.y + 0.002, tmpPos.z);
        c.headMat.opacity = cometT > 0.85 ? ((1 - cometT) / 0.15) * 0.96 : 0.96;
        c.haloMat.opacity = cometT > 0.85 ? ((1 - cometT) / 0.15) * 0.72 : 0.72;
      }
      for (let k = 0; k < c.tails.length; k++) {
        const tailT = cometT - (k + 1) * 0.042;
        const tail = c.tails[k];
        const showTail = cometVisible && tailT > 0;
        tail.mesh.visible = showTail;
        if (showTail) {
          sampleCometPos(c, tailT, tmpPos);
          tail.mesh.position.copy(tmpPos);
          tail.mat.opacity = Math.max(0.12, 0.78 - k * 0.11) * (cometT > 0.85 ? (1 - cometT) / 0.15 : 1);
        }
      }
    }

    // 3. Update expanding Shockwave Impact Ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.age += dt;
      const t = r.age / r.duration;
      if (t >= 1) {
        this.group.remove(r.mesh);
        r.mat.dispose();
        this.ripples.splice(i, 1);
      } else {
        const ease = 1 - Math.pow(1 - t, 2);
        const s = r.startScale + (r.endScale - r.startScale) * ease;
        r.mesh.scale.setScalar(s);
        r.mat.opacity = 0.85 * (1 - t);
      }
    }
  }

  public hasActiveAnimations(): boolean {
    if (this.ripples.length > 0) return true;
    if (this.transitionComets.length > 0 && this.beatElapsed < this.beatDurationSec) {
      return true;
    }
    if (this.activeVisuals.length > 0 && this.beatElapsed < this.beatDurationSec + 0.45) {
      return true;
    }
    if (this.upcomingVisuals.length > 0 && this.beatElapsed < this.beatDurationSec) {
      return true;
    }
    return false;
  }

  public clear(strings?: StringMeshState[]): void {
    this.clearBeatVisuals();
    for (const r of this.ripples) {
      this.group.remove(r.mesh);
      r.mat.dispose();
    }
    this.ripples = [];
    if (strings) {
      for (const st of strings) {
        st.liveBendOffset = 0;
        st.energy = 0;
        st.material.emissiveIntensity = 0;
      }
    }
  }

  public dispose(): void {
    this.clear();
    this.softHaloTex.dispose();
    this.ringTex.dispose();
    this.discPlaneGeo.dispose();
    this.haloPlaneGeo.dispose();
    this.cometHaloPlaneGeo.dispose();
    this.ringPlaneGeo.dispose();
    this.cometGeo.dispose();
    for (const tex of this.labelTexCache.values()) {
      tex.dispose();
    }
    this.labelTexCache.clear();
  }
}
