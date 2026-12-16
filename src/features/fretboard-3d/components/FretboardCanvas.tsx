import { useEffect, useRef } from 'react';
import type { CameraPreset, FretboardOverlay, LabelMode } from '@/shared';
import { GuitarSceneManager } from '../services/GuitarSceneManager';

export interface FretboardCanvasProps {
  overlay: FretboardOverlay;
  labelMode: LabelMode;
  cameraPreset: CameraPreset;
  capoFret?: number;
  onFretClick: (stringIndex: number, fret: number) => void;
  onFretHover?: (info: { stringIndex: number; fret: number } | null) => void;
  onSceneReady?: (manager: GuitarSceneManager) => void;
}

export function FretboardCanvas({
  overlay,
  labelMode,
  cameraPreset,
  capoFret = 0,
  onFretClick,
  onFretHover,
  onSceneReady,
}: FretboardCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const managerRef = useRef<GuitarSceneManager | null>(null);
  const callbacksRef = useRef({ onFretClick, onFretHover });
  callbacksRef.current = { onFretClick, onFretHover };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const manager = new GuitarSceneManager(el, {
      onFretClick: (s, f) => callbacksRef.current.onFretClick(s, f),
      onFretHover: (info) => callbacksRef.current.onFretHover?.(info),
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

  return <div ref={containerRef} className="fretboard-canvas-container" />;
}
