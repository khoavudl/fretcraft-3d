import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  BODY_JOIN_FRET,
  CameraPreset,
  ChordQuality,
  FretboardOverlay,
  LabelMode,
  TabBeatVfxPayload,
  TabNoteLabelMode,
  bridgeX,
  fretCellCenterX,
  fretX,
  stringZ,
} from '@/shared';

export type StudioTheme = 'loft' | 'stage';

interface SoundRipple {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  startScale: number;
  endScale: number;
  baseOpacity: number;
}
import { GuitarRig, buildAcousticGuitarRig } from '../utils/guitarGeometry';
import { CapoRenderer } from '../utils/capoMesh';
import { OverlayRenderer } from '../utils/markerSprites';
import { TabVfxEngine } from './TabVfxEngine';

interface CameraPose {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

const CAMERA_POSES: Record<CameraPreset, CameraPose> = {
  // Player's own POV: looking down from above +Z (Low E6 closest, side dots & open nut markers unclipped)
  pov: {
    position: new THREE.Vector3(-0.28, 3.25, 3.15),
    target: new THREE.Vector3(-0.28, -0.14, 0.05),
  },
  // Straight-down diagram view (High e1 top -Z, Low E6 bottom +Z, full nut..fret 20 + soundhole)
  front: {
    position: new THREE.Vector3(0.05, 5.25, 0.06),
    target: new THREE.Vector3(0.05, -0.12, 0.0),
  },
  // Luthier 3/4 studio view looking down the neck toward the dreadnought body
  studio: {
    position: new THREE.Vector3(-3.85, 2.25, 2.95),
    target: new THREE.Vector3(0.35, -0.14, 0.0),
  },
};

export interface SceneCallbacks {
  onFretClick: (stringIndex: number, fret: number) => void;
  onFretHover?: (info: { stringIndex: number; fret: number } | null) => void;
  onFollowHandAutoPause?: () => void;
}

export class GuitarSceneManager {
  private container: HTMLElement;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private rig: GuitarRig;
  private capoRenderer: CapoRenderer;
  private overlayRenderer: OverlayRenderer;
  private tabVfx: TabVfxEngine;
  private hoverRing: THREE.Mesh;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pointerDownPos = new THREE.Vector2();
  private callbacks: SceneCallbacks;

  private animFrameId = 0;
  private lastTime = performance.now();
  private transitionTarget: CameraPose | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private needsRender = true;
  private isLoopRunning = false;
  private lastHoverKey = '';
  private displacedStrings = new Set<number>();
  private disposed = false;
  private currentPreset: CameraPreset = 'pov';
  private lastAspect = 1.6;
  private followHandEnabled = false;
  private followAnchorX: number | null = null;
  private lastBeatCenterX: number | null = null;
  private activePointers = new Set<number>();
  private hadMultiTouch = false;
  private sceneFog: THREE.FogExp2;
  private studioTheme: StudioTheme = 'loft';
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private warmFillLight!: THREE.PointLight;
  private moodTargetColor = new THREE.Color(0xe59a3c);
  private studioFloor!: THREE.Mesh;
  private rippleGroup = new THREE.Group();
  private rippleGeo = new THREE.RingGeometry(0.46, 0.54, 48);
  private ripples: SoundRipple[] = [];

  constructor(container: HTMLElement, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf4ede2);
    this.sceneFog = new THREE.FogExp2(0xf4ede2, 0.022);
    this.scene.fog = this.sceneFog;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 65);
    const initPose = this.getAdaptedPose('pov');
    this.camera.position.copy(initPose.position);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    this.setupLighting();

    const floorGeo = new THREE.PlaneGeometry(42, 28);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xf4ede2,
      roughness: 0.96,
      metalness: 0.0,
    });
    this.studioFloor = new THREE.Mesh(floorGeo, floorMat);
    this.studioFloor.rotation.x = -Math.PI / 2;
    this.studioFloor.position.set(0.8, -1.18, 0);
    this.studioFloor.receiveShadow = true;
    this.scene.add(this.studioFloor);

    this.rig = buildAcousticGuitarRig();
    this.scene.add(this.rig.rootGroup);
    this.renderer.shadowMap.needsUpdate = true;

    this.capoRenderer = new CapoRenderer();
    this.scene.add(this.capoRenderer.group);

    this.overlayRenderer = new OverlayRenderer();
    this.scene.add(this.overlayRenderer.group);

    this.tabVfx = new TabVfxEngine();
    this.scene.add(this.tabVfx.group);

    this.scene.add(this.rippleGroup);

    // Subtle hover highlight ring
    const ringGeo = new THREE.RingGeometry(0.025, 0.036, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf4ece1,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
    });
    this.hoverRing = new THREE.Mesh(ringGeo, ringMat);
    this.hoverRing.rotation.x = -Math.PI / 2;
    this.hoverRing.visible = false;
    this.scene.add(this.hoverRing);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.zoomToCursor = true;
    this.controls.target.copy(initPose.target);
    this.controls.minDistance = 0.7;
    this.controls.maxDistance = 8.5;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.minPolarAngle = 0.005;
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    this.syncViewportCameraLimits(width, height);
    this.lastAspect = width / Math.max(height, 1);

    this.bindEvents();
    this.requestRender();
  }

  private computeAspectScale(width: number, height: number): number {
    const aspect = width / Math.max(height, 1);
    if (aspect >= 1.45) return 1;
    return Math.min(2.45, Math.max(1, 1.32 / Math.max(aspect, 0.42)));
  }

  private getAdaptedPose(preset: CameraPreset): CameraPose {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const aspect = width / Math.max(height, 1);
    const scale = this.computeAspectScale(width, height);
    const base = CAMERA_POSES[preset];
    if (scale <= 1.01 && aspect >= 1.35) {
      return {
        position: base.position.clone(),
        target: base.target.clone(),
      };
    }

    const target = base.target.clone();
    if (aspect < 1.35) {
      const t = Math.min(1, (1.35 - aspect) / 0.65);
      target.x = base.target.x - 0.46 * t;
    }
    const offset = base.position.clone().sub(base.target).multiplyScalar(scale);
    return {
      position: target.clone().add(offset),
      target,
    };
  }

  private getFollowPose(focusX: number): CameraPose {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const aspect = width / Math.max(height, 1);
    const base = this.getAdaptedPose(this.currentPreset);
    const zoomScale = aspect >= 1.45 ? 0.72 : 0.88;
    const minX = fretX(0) + 0.45;
    const maxX = fretX(18) - 0.15;
    const clampedX = Math.max(minX, Math.min(maxX, focusX));
    const offset = base.position.clone().sub(base.target).multiplyScalar(zoomScale);
    const target = new THREE.Vector3(clampedX, base.target.y, base.target.z);
    return {
      position: target.clone().add(offset),
      target,
    };
  }

  private syncViewportCameraLimits(width: number, height: number): void {
    const scale = this.computeAspectScale(width, height);
    this.controls.maxDistance = Math.max(8.5, 8.5 * scale * 1.25);
    const baseDensity = this.studioTheme === 'loft' ? 0.022 : 0.045;
    this.sceneFog.density = baseDensity / scale;
  }

  private setupLighting(): void {
    this.hemiLight = new THREE.HemisphereLight(0xfff4e2, 0xd8c8b4, 1.12);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff3df, 2.15);
    this.keyLight.position.set(-1.2, 5.5, 2.8);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 14;
    this.keyLight.shadow.camera.left = -5;
    this.keyLight.shadow.camera.right = 5;
    this.keyLight.shadow.camera.top = 3;
    this.keyLight.shadow.camera.bottom = -3;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);

    // Cool rim light for crisp specular highlights on nickel frets & bronze strings
    const rimLight = new THREE.DirectionalLight(0xc8e0ff, 0.9);
    rimLight.position.set(3.0, 2.2, -3.5);
    this.scene.add(rimLight);

    this.warmFillLight = new THREE.PointLight(0xe59a3c, 0.72, 11);
    this.warmFillLight.position.set(-2.5, 1.2, 2.2);
    this.scene.add(this.warmFillLight);
  }

  public setStudioTheme(theme: StudioTheme): void {
    this.studioTheme = theme;
    const isLoft = theme === 'loft';
    const bgHex = isLoft ? 0xf4ede2 : 0x12100e;
    this.scene.background = new THREE.Color(bgHex);
    this.sceneFog.color.setHex(bgHex);

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const scale = this.computeAspectScale(width, height);
    this.sceneFog.density = (isLoft ? 0.022 : 0.045) / scale;

    this.hemiLight.color.setHex(isLoft ? 0xfff4e2 : 0xffe8cc);
    this.hemiLight.groundColor.setHex(isLoft ? 0xd8c8b4 : 0x1b1512);
    this.hemiLight.intensity = isLoft ? 1.12 : 0.85;
    this.studioFloor.visible = isLoft;
    this.renderer.toneMappingExposure = isLoft ? 1.15 : 1.12;
    this.renderer.shadowMap.needsUpdate = true;
    this.requestRender();
  }

  public setChordMood(quality: ChordQuality | null): void {
    if (quality === 'major' || quality === 'maj7') {
      this.moodTargetColor.setHex(0xffc663);
    } else if (quality === 'minor' || quality === 'm7') {
      this.moodTargetColor.setHex(0x4eb8cc);
    } else if (quality === '7') {
      this.moodTargetColor.setHex(0xf07855);
    } else {
      this.moodTargetColor.setHex(0xe59a3c);
    }
    this.requestRender();
  }

  public pulseSoundwave(
    colorHex: number = 0xe59a3c,
    intensity: number = 1,
    origin?: { x: number; y: number; z: number },
  ): void {
    if (this.ripples.length >= 8) {
      const oldest = this.ripples.shift()!;
      this.rippleGroup.remove(oldest.mesh);
      oldest.material.dispose();
    }
    const baseOpacity = Math.min(0.6, 0.34 * intensity);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: baseOpacity,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.rippleGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    if (origin) {
      mesh.position.set(origin.x, origin.y, origin.z);
    } else {
      const soundholeX = fretX(BODY_JOIN_FRET) + 1.46;
      mesh.position.set(soundholeX, 0.014, 0);
    }
    const startScale = origin ? 0.08 : 0.95;
    const endScale = origin ? 0.42 : 2.35 + intensity * 0.45;
    mesh.scale.setScalar(startScale);
    this.rippleGroup.add(mesh);
    this.ripples.push({
      mesh,
      material: mat,
      age: 0,
      duration: origin ? 0.52 : 0.88,
      startScale,
      endScale,
      baseOpacity,
    });
    this.requestRender();
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointercancel', this.handlePointerCancel);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerleave', this.handlePointerLeave);
    dom.addEventListener('wheel', this.handleWheel, { passive: true });
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.controls.addEventListener('start', this.handleControlsStart);
    this.controls.addEventListener('change', this.handleControlsChange);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
  }

  private unbindEvents(): void {
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointercancel', this.handlePointerCancel);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerleave', this.handlePointerLeave);
    dom.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.controls.removeEventListener('start', this.handleControlsStart);
    this.controls.removeEventListener('change', this.handleControlsChange);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
  }

  private requestRender(): void {
    this.needsRender = true;
    if (this.disposed || this.isLoopRunning || document.hidden) return;
    this.isLoopRunning = true;
    this.lastTime = performance.now();
    this.animFrameId = requestAnimationFrame(this.animate);
  }

  private pauseFollowOnUserInput(): void {
    if (!this.followHandEnabled) return;
    this.followHandEnabled = false;
    this.followAnchorX = null;
    this.callbacks.onFollowHandAutoPause?.();
  }

  private handleControlsStart = (): void => {
    this.transitionTarget = null;
    this.pauseFollowOnUserInput();
    this.requestRender();
  };

  private handleWheel = (): void => {
    this.transitionTarget = null;
    this.pauseFollowOnUserInput();
    this.requestRender();
  };

  private handleControlsChange = (): void => {
    this.requestRender();
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      cancelAnimationFrame(this.animFrameId);
      this.isLoopRunning = false;
    } else {
      this.requestRender();
    }
  };

  private updatePointer(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private raycastHit(): { stringIndex: number; fret: number } | null {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.rig.hitMeshes, false);
    if (hits.length === 0) return null;
    const { stringIndex, fret } = hits[0].object.userData as {
      stringIndex: number;
      fret: number;
    };
    return { stringIndex, fret };
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.activePointers.add(e.pointerId);
    if (this.activePointers.size > 1) {
      this.hadMultiTouch = true;
    }
    this.pointerDownPos.set(e.clientX, e.clientY);
    this.transitionTarget = null;
  };

  private handlePointerCancel = (e: PointerEvent): void => {
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size === 0) {
      this.hadMultiTouch = false;
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    this.activePointers.delete(e.pointerId);
    if (this.hadMultiTouch) {
      if (this.activePointers.size === 0) {
        this.hadMultiTouch = false;
      }
      return;
    }
    const maxTapDist = e.pointerType === 'touch' ? 12 : 5;
    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );
    if (dist > maxTapDist) return; // Dragged camera, not a click
    this.updatePointer(e);
    const hit = this.raycastHit();
    if (hit) {
      this.vibrateString(hit.stringIndex, hit.fret);
      this.callbacks.onFretClick(hit.stringIndex, hit.fret);
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    this.updatePointer(e);
    const hit = this.raycastHit();
    const hoverKey = hit ? `${hit.stringIndex}:${hit.fret}` : '';
    if (hoverKey === this.lastHoverKey) return;
    this.lastHoverKey = hoverKey;

    if (hit) {
      const cx = fretCellCenterX(hit.fret);
      const cz = stringZ(hit.stringIndex, cx);
      this.hoverRing.position.set(cx, 0.039, cz);
      this.hoverRing.visible = true;
      this.renderer.domElement.style.cursor = 'pointer';
      this.callbacks.onFretHover?.(hit);
    } else {
      this.hoverRing.visible = false;
      this.renderer.domElement.style.cursor = 'grab';
      this.callbacks.onFretHover?.(null);
    }
    this.requestRender();
  };

  private handlePointerLeave = (): void => {
    if (!this.hoverRing.visible && this.lastHoverKey === '') return;
    this.lastHoverKey = '';
    this.hoverRing.visible = false;
    this.callbacks.onFretHover?.(null);
    this.requestRender();
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.syncViewportCameraLimits(width, height);
    const aspect = width / Math.max(height, 1);
    if (Math.abs(aspect - this.lastAspect) > 0.12) {
      this.lastAspect = aspect;
      const focus = this.followAnchorX ?? this.lastBeatCenterX;
      this.transitionTarget =
        this.followHandEnabled && focus !== null
          ? this.getFollowPose(focus)
          : this.getAdaptedPose(this.currentPreset);
    }
    this.requestRender();
  };

  public setFollowHand(enabled: boolean): void {
    if (this.followHandEnabled === enabled) return;
    this.followHandEnabled = enabled;
    if (!enabled) {
      this.followAnchorX = null;
      this.transitionTarget = this.getAdaptedPose(this.currentPreset);
      this.requestRender();
      return;
    }

    this.followAnchorX = null;
    if (this.lastBeatCenterX !== null) {
      this.followAnchorX = this.lastBeatCenterX;
      this.transitionTarget = this.getFollowPose(this.lastBeatCenterX);
      this.requestRender();
    }
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.currentPreset = preset;
    if (preset === 'front') {
      this.controls.mouseButtons = {
        LEFT: THREE.MOUSE.PAN,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.ROTATE,
      };
      this.controls.touches = {
        ONE: THREE.TOUCH.PAN,
        TWO: THREE.TOUCH.DOLLY_PAN,
      };
    } else {
      this.controls.mouseButtons = {
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.PAN,
      };
      this.controls.touches = {
        ONE: THREE.TOUCH.ROTATE,
        TWO: THREE.TOUCH.DOLLY_PAN,
      };
    }
    const focus = this.followAnchorX ?? this.lastBeatCenterX;
    this.transitionTarget =
      this.followHandEnabled && focus !== null
        ? this.getFollowPose(focus)
        : this.getAdaptedPose(preset);
    this.requestRender();
  }

  public setOverlay(overlay: FretboardOverlay, labelMode: LabelMode): void {
    this.overlayRenderer.render(overlay, labelMode);
    this.requestRender();
  }

  public setCapoFret(capoFret: number): void {
    if (this.capoRenderer.setFret(capoFret)) {
      this.renderer.shadowMap.needsUpdate = true;
      this.requestRender();
    }
  }

  public triggerTabBeat(payload: TabBeatVfxPayload): void {
    this.tabVfx.triggerBeat(payload, this.rig.strings);

    let sumX = 0;
    let totalWeight = 0;
    for (const n of payload.activeNotes) {
      sumX += fretCellCenterX(n.fret) * 2;
      totalWeight += 2;
    }
    for (const u of payload.upcomingNotes) {
      sumX += fretCellCenterX(u.fret);
      totalWeight += 1;
    }
    if (totalWeight > 0) {
      const centerX = sumX / totalWeight;
      this.lastBeatCenterX = centerX;
      if (
        this.followHandEnabled &&
        (this.followAnchorX === null || Math.abs(centerX - this.followAnchorX) > 0.58)
      ) {
        this.followAnchorX = centerX;
        this.transitionTarget = this.getFollowPose(centerX);
      }
    }

    this.requestRender();
  }

  public setTabLabelMode(mode: TabNoteLabelMode): void {
    this.tabVfx.setLabelMode(mode);
    this.requestRender();
  }

  public clearTabVfx(): void {
    this.followAnchorX = null;
    this.tabVfx.clear(this.rig.strings);
    this.requestRender();
  }

  public vibrateString(stringIndex: number, fret: number): void {
    this.applyStringEffect(stringIndex, fret);
    const x = fret === 0 ? fretX(0) - 0.095 : fretCellCenterX(fret);
    const z = stringZ(stringIndex, x);
    this.pulseSoundwave(0xe59a3c, 0.85, { x, y: 0.044, z });
  }

  public applyStringEffect(
    stringIndex: number,
    fret: number,
    options?: { bendSemitones?: number; vibrato?: boolean; muted?: boolean },
  ): void {
    const st = this.rig.strings[stringIndex];
    if (!st) return;
    st.activeFret = fret;
    st.amplitude = options?.muted ? 0.005 : 0.017;
    st.phase = 0;
    st.bendPhase = 0;
    st.energy = options?.muted ? 0.25 : 0.9;
    const bendDir = stringIndex >= 3 ? 1 : -1;
    st.bendOffset = options?.bendSemitones
      ? bendDir * Math.min(0.085, options.bendSemitones * 0.036)
      : 0;
    st.vibratoAmount = options?.vibrato ? 0.016 : 0;
    this.requestRender();
  }

  private updateStrings(dt: number): boolean {
    const bX = bridgeX();
    const nX = fretX(0);
    let anyActive = false;

    for (const st of this.rig.strings) {
      if (st.energy > 0.004) {
        st.energy *= Math.exp(-dt * 2.1);
        st.material.emissiveIntensity = Math.min(0.85, st.energy * 0.72);
        anyActive = true;
      } else if (st.material.emissiveIntensity !== 0) {
        st.energy = 0;
        st.material.emissiveIntensity = 0;
      }

      const hasVib = st.amplitude >= 0.0002;
      const hasBend =
        Math.abs(st.bendOffset) >= 0.0004 ||
        Math.abs(st.liveBendOffset) >= 0.0004 ||
        st.vibratoAmount >= 0.0004;

      if (!hasVib && !hasBend) {
        if (this.displacedStrings.has(st.stringIndex)) {
          const pos = st.mesh.geometry.attributes.position;
          (pos.array as Float32Array).set(st.basePositions);
          pos.needsUpdate = true;
          this.displacedStrings.delete(st.stringIndex);
        }
        continue;
      }

      anyActive = true;
      this.displacedStrings.add(st.stringIndex);

      const pos = st.mesh.geometry.attributes.position;
      const base = st.basePositions;
      const startX = fretX(st.activeFret);
      const bendPeakX = fretCellCenterX(st.activeFret);
      const span = Math.max(0.2, bX - startX);

      st.phase += dt * Math.min(95, st.freqHz * 0.45);
      st.amplitude *= Math.exp(-dt * 2.4);
      st.bendPhase += dt * 28;
      st.bendOffset *= Math.exp(-dt * 2.0);
      st.vibratoAmount *= Math.exp(-dt * 1.7);

      const disp = st.amplitude * Math.sin(st.phase);
      const lateralBend =
        st.liveBendOffset + st.bendOffset + st.vibratoAmount * Math.sin(st.bendPhase);

      for (let i = 0; i < pos.count; i++) {
        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        const bz = base[i * 3 + 2];
        let dy = 0;
        let dz = 0;

        if (bx > startX && bx < bX) {
          const u = (bx - startX) / span;
          const env = Math.sin(Math.PI * u);
          dy += disp * env * 0.65;
          dz += disp * env;
        }
        if (Math.abs(lateralBend) > 0.0003) {
          const capoFret = this.capoRenderer.fret;
          const anchorLeftX =
            capoFret > 0 && st.activeFret >= capoFret ? fretX(capoFret) : nX;
          const bendEnv =
            bx <= bendPeakX
              ? Math.max(0, (bx - anchorLeftX) / Math.max(0.1, bendPeakX - anchorLeftX))
              : Math.max(0, (bX - bx) / Math.max(0.1, bX - bendPeakX));
          dz += lateralBend * bendEnv;
        }

        pos.setY(i, by + dy);
        pos.setZ(i, bz + dz);
      }
      pos.needsUpdate = true;
    }

    return anyActive;
  }

  private animate = (): void => {
    if (this.disposed || document.hidden) {
      this.isLoopRunning = false;
      return;
    }

    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.needsRender = false;

    if (this.transitionTarget) {
      const lerpRate = this.followHandEnabled ? 4.2 : 6.5;
      const alpha = 1 - Math.exp(-dt * lerpRate);
      this.camera.position.lerp(this.transitionTarget.position, alpha);
      this.controls.target.lerp(this.transitionTarget.target, alpha);
      if (
        this.camera.position.distanceTo(this.transitionTarget.position) < 0.01 &&
        this.controls.target.distanceTo(this.transitionTarget.target) < 0.01
      ) {
        this.camera.position.copy(this.transitionTarget.position);
        this.controls.target.copy(this.transitionTarget.target);
        this.transitionTarget = null;
      }
    }

    this.tabVfx.update(dt, this.rig.strings);
    const stringsActive = this.updateStrings(dt);
    const controlsMoved = this.controls.update();

    // Smoothly shift mood fill light color
    let moodChanging = false;
    if (
      Math.abs(this.warmFillLight.color.r - this.moodTargetColor.r) > 0.004 ||
      Math.abs(this.warmFillLight.color.g - this.moodTargetColor.g) > 0.004 ||
      Math.abs(this.warmFillLight.color.b - this.moodTargetColor.b) > 0.004
    ) {
      this.warmFillLight.color.lerp(this.moodTargetColor, 1 - Math.exp(-dt * 4.5));
      moodChanging = true;
    }

    // Update soundwave ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.age += dt;
      const t = rp.age / rp.duration;
      if (t >= 1) {
        this.rippleGroup.remove(rp.mesh);
        rp.material.dispose();
        this.ripples.splice(i, 1);
      } else {
        const eased = 1 - Math.pow(1 - t, 2.2);
        rp.mesh.scale.setScalar(rp.startScale + (rp.endScale - rp.startScale) * eased);
        rp.material.opacity = rp.baseOpacity * (1 - t);
      }
    }

    this.renderer.render(this.scene, this.camera);

    const shouldContinue =
      this.needsRender ||
      this.transitionTarget !== null ||
      stringsActive ||
      this.tabVfx.hasActiveAnimations() ||
      this.ripples.length > 0 ||
      moodChanging ||
      controlsMoved;

    if (shouldContinue) {
      this.animFrameId = requestAnimationFrame(this.animate);
    } else {
      this.isLoopRunning = false;
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.animFrameId);
    this.unbindEvents();
    this.controls.dispose();
    this.capoRenderer.dispose();
    this.overlayRenderer.clear();
    this.tabVfx.dispose();
    this.rig.dispose();
    for (const rp of this.ripples) {
      this.rippleGroup.remove(rp.mesh);
      rp.material.dispose();
    }
    this.ripples = [];
    this.rippleGeo.dispose();
    this.studioFloor.geometry.dispose();
    (this.studioFloor.material as THREE.Material).dispose();
    this.hoverRing.geometry.dispose();
    (this.hoverRing.material as THREE.Material).dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
