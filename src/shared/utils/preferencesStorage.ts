import type {
  AccidentalMode,
  CameraPreset,
  LabelMode,
  TabLayoutMode,
  TabLookaheadMode,
  TabNoteLabelMode,
} from '../types/music';

const STORAGE_KEY = 'fretcraft-3d:prefs:v1';

export type StoredMixMode = 'full' | 'solo' | 'backing';
export type StoredStudioFxPreset = 'dry' | 'studio' | 'live';
export type StoredTabTheme = 'dark' | 'light';

export interface UserPreferences {
  cameraPreset?: CameraPreset;
  accidentalMode?: AccidentalMode;
  labelMode?: LabelMode;
  tabTheme?: StoredTabTheme;
  noteLabelMode?: TabNoteLabelMode;
  mixMode?: StoredMixMode;
  studioFxPreset?: StoredStudioFxPreset;
  tabLayoutMode?: TabLayoutMode;
  lookaheadMode?: TabLookaheadMode;
}

const VALID_CAMERA: ReadonlySet<string> = new Set(['pov', 'front', 'studio']);
const VALID_ACCIDENTAL: ReadonlySet<string> = new Set(['sharp', 'flat']);
const VALID_LABEL: ReadonlySet<string> = new Set(['note', 'interval', 'finger']);
const VALID_TAB_THEME: ReadonlySet<string> = new Set(['dark', 'light']);
const VALID_TAB_NOTE_LABEL: ReadonlySet<string> = new Set(['note', 'fret']);
const VALID_MIX_MODE: ReadonlySet<string> = new Set(['full', 'solo', 'backing']);
const VALID_FX_PRESET: ReadonlySet<string> = new Set(['dry', 'studio', 'live']);
const VALID_TAB_LAYOUT: ReadonlySet<string> = new Set(['page', 'strip']);
const VALID_LOOKAHEAD: ReadonlySet<string> = new Set(['single', 'phrase']);

function sanitizePreferences(raw: unknown): UserPreferences {
  if (!raw || typeof raw !== 'object') return {};
  const src = raw as Record<string, unknown>;
  const prefs: UserPreferences = {};

  if (typeof src.cameraPreset === 'string' && VALID_CAMERA.has(src.cameraPreset)) {
    prefs.cameraPreset = src.cameraPreset as CameraPreset;
  }
  if (typeof src.accidentalMode === 'string' && VALID_ACCIDENTAL.has(src.accidentalMode)) {
    prefs.accidentalMode = src.accidentalMode as AccidentalMode;
  }
  if (typeof src.labelMode === 'string' && VALID_LABEL.has(src.labelMode)) {
    prefs.labelMode = src.labelMode as LabelMode;
  }
  if (typeof src.tabTheme === 'string' && VALID_TAB_THEME.has(src.tabTheme)) {
    prefs.tabTheme = src.tabTheme as StoredTabTheme;
  }
  if (typeof src.noteLabelMode === 'string' && VALID_TAB_NOTE_LABEL.has(src.noteLabelMode)) {
    prefs.noteLabelMode = src.noteLabelMode as TabNoteLabelMode;
  }
  if (typeof src.mixMode === 'string' && VALID_MIX_MODE.has(src.mixMode)) {
    prefs.mixMode = src.mixMode as StoredMixMode;
  }
  if (typeof src.studioFxPreset === 'string' && VALID_FX_PRESET.has(src.studioFxPreset)) {
    prefs.studioFxPreset = src.studioFxPreset as StoredStudioFxPreset;
  }
  if (typeof src.tabLayoutMode === 'string' && VALID_TAB_LAYOUT.has(src.tabLayoutMode)) {
    prefs.tabLayoutMode = src.tabLayoutMode as TabLayoutMode;
  }
  if (typeof src.lookaheadMode === 'string' && VALID_LOOKAHEAD.has(src.lookaheadMode)) {
    prefs.lookaheadMode = src.lookaheadMode as TabLookaheadMode;
  }

  return prefs;
}

export function readPreferences(): UserPreferences {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return sanitizePreferences(JSON.parse(raw));
  } catch {
    return {};
  }
}

export function savePreferences(patch: Partial<UserPreferences>): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const current = readPreferences();
    const merged = sanitizePreferences({ ...current, ...patch });
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // Ignore storage quota or disabled localStorage
  }
}
