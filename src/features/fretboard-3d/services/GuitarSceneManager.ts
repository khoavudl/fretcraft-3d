import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  CameraPreset,
  FretboardOverlay,
  LabelMode,
  TabBeatVfxPayload,
  TabNoteLabelMode,
  bridgeX,
  fretCellCenterX,
  fretX,
  stringZ,
} from '@/shared';
import { GuitarRig, buildAcousticGuitarRig } from '../utils/guitarGeometry';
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
}

export class GuitarSceneManager {
  private container: HTMLElement;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private rig: GuitarRig;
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

  constructor(container: HTMLElement, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x12100e);
    this.scene.fog = new THREE.FogExp2(0x12100e, 0.045);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 40);
    this.camera.position.copy(CAMERA_POSES.pov.position);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    container.appendChild(this.renderer.domElement);

    this.setupLighting();

    this.rig = buildAcousticGuitarRig();
    this.scene.add(this.rig.rootGroup);
    this.renderer.shadowMap.needsUpdate = true;

    this.overlayRenderer = new OverlayRenderer();
    this.scene.add(this.overlayRenderer.group);

    this.tabVfx = new TabVfxEngine();
    this.scene.add(this.tabVfx.group);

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
    this.controls.target.copy(CAMERA_POSES.pov.target);
    this.controls.minDistance = 0.7;
    this.controls.maxDistance = 8.5;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.minPolarAngle = 0.005;

    this.bindEvents();
    this.requestRender();
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xffe8cc, 0x1b1512, 0.85);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.2);
    keyLight.position.set(-1.2, 5.5, 2.8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -5;
    keyLight.shadow.camera.right = 5;
    keyLight.shadow.camera.top = 3;
    keyLight.shadow.camera.bottom = -3;
    keyLight.shadow.bias = -0.0005;
    this.scene.add(keyLight);

    // Cool rim light for crisp specular highlights on nickel frets & bronze strings
    const rimLight = new THREE.DirectionalLight(0xc2dcff, 0.95);
    rimLight.position.set(3.0, 2.2, -3.5);
    this.scene.add(rimLight);

    const warmFill = new THREE.PointLight(0xe59a3c, 0.65, 10);
    warmFill.position.set(-2.5, 1.2, 2.2);
    this.scene.add(warmFill);
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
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

  private handleControlsStart = (): void => {
    this.transitionTarget = null;
    this.requestRender();
  };

  private handleWheel = (): void => {
    this.transitionTarget = null;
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
    this.pointerDownPos.set(e.clientX, e.clientY);
    this.transitionTarget = null;
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );
    if (dist > 5) return; // Dragged camera, not a click
    this.updatePointer(e);
    const hit = this.raycastHit();
    if (hit) {
      this.vibrateString(hit.stringIndex, hit.fret);
      this.callbacks.onFretClick(hit.stringIndex, hit.fret);
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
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
    this.requestRender();
  };

  public setCameraPreset(preset: CameraPreset): void {
    const targetPose = CAMERA_POSES[preset];
    if (preset === 'front') {
      this.controls.mouseButtons = {
        LEFT: THREE.MOUSE.PAN,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.ROTATE,
      };
    } else {
      this.controls.mouseButtons = {
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.PAN,
      };
    }
    this.transitionTarget = {
      position: targetPose.position.clone(),
      target: targetPose.target.clone(),
    };
    this.requestRender();
  }

  public setOverlay(overlay: FretboardOverlay, labelMode: LabelMode): void {
    this.overlayRenderer.render(overlay, labelMode);
    this.requestRender();
  }

  public triggerTabBeat(payload: TabBeatVfxPayload): void {
    this.tabVfx.triggerBeat(payload, this.rig.strings);
    this.requestRender();
  }

  public setTabLabelMode(mode: TabNoteLabelMode): void {
    this.tabVfx.setLabelMode(mode);
    this.requestRender();
  }

  public clearTabVfx(): void {
    this.tabVfx.clear(this.rig.strings);
    this.requestRender();
  }

  public vibrateString(stringIndex: number, fret: number): void {
    this.applyStringEffect(stringIndex, fret);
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
          const bendEnv =
            bx <= bendPeakX
              ? Math.max(0, (bx - nX) / Math.max(0.1, bendPeakX - nX))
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
      const alpha = 1 - Math.exp(-dt * 6.5);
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
    this.renderer.render(this.scene, this.camera);

    const shouldContinue =
      this.needsRender ||
      this.transitionTarget !== null ||
      stringsActive ||
      this.tabVfx.hasActiveAnimations() ||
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
    this.overlayRenderer.clear();
    this.tabVfx.dispose();
    this.rig.dispose();
    this.hoverRing.geometry.dispose();
    (this.hoverRing.material as THREE.Material).dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
