import { useEffect, useRef } from 'react';
import type { CameraPreset, FretboardOverlay, LabelMode } from '@/shared';
import { GuitarSceneManager, type StudioTheme } from '../services/GuitarSceneManager';

export interface FretboardCanvasProps {
  overlay: FretboardOverlay;
  labelMode: LabelMode;
  cameraPreset: CameraPreset;
  studioTheme?: StudioTheme;
  capoFret?: number;
  followHand?: boolean;
  onFretClick: (stringIndex: number, fret: number) => void;
  onFretHover?: (info: { stringIndex: number; fret: number } | null) => void;
  onFollowHandAutoPause?: () => void;
  onSceneReady?: (manager: GuitarSceneManager) => void;
}

export function FretboardCanvas({
  overlay,
  labelMode,
  cameraPreset,
  studioTheme = 'loft',
  capoFret = 0,
  followHand = false,
  onFretClick,
  onFretHover,
  onFollowHandAutoPause,
  onSceneReady,
}: FretboardCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const managerRef = useRef<GuitarSceneManager | null>(null);
  const callbacksRef = useRef({ onFretClick, onFretHover, onFollowHandAutoPause });
  callbacksRef.current = { onFretClick, onFretHover, onFollowHandAutoPause };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const manager = new GuitarSceneManager(el, {
      onFretClick: (s, f) => callbacksRef.current.onFretClick(s, f),
      onFretHover: (info) => callbacksRef.current.onFretHover?.(info),
      onFollowHandAutoPause: () => callbacksRef.current.onFollowHandAutoPause?.(),
    });
    managerRef.current = manager;
    onSceneReady?.(manager);

    return () => {
      managerRef.current = null;
      manager.dispose();
    };
  }, [onSceneReady]);

  useEffect(() => {
    managerRef.current?.setOverlay(overlay, labelMode);
  }, [overlay, labelMode]);

  useEffect(() => {
    managerRef.current?.setCapoFret(capoFret);
  }, [capoFret]);

  useEffect(() => {
    managerRef.current?.setCameraPreset(cameraPreset);
  }, [cameraPreset]);

  useEffect(() => {
    managerRef.current?.setStudioTheme(studioTheme);
  }, [studioTheme]);

  useEffect(() => {
    managerRef.current?.setFollowHand(Boolean(followHand));
  }, [followHand]);

  return <div ref={containerRef} className="fretboard-canvas-container" />;
}
