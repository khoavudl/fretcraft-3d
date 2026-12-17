export type { TabLayoutMode, TabLookaheadMode } from '@/shared';

export type AudioMixMode = 'full' | 'solo' | 'backing';

export type SoundFontQuality = 'lite' | 'hq';

export type StudioFxPreset = 'dry' | 'studio' | 'live';

export type TabTheme = 'dark' | 'light';

export interface TabTrackInfo {
  index: number;
  name: string;
  isPercussion: boolean;
  stringCount: number;
  tuningLabel: string;
  capo: number;
  program: number;
}

export interface SampleTab {
  id: string;
  title: string;
  subtitle: string;
  alphaTex?: string;
  fileUrl?: string;
}
