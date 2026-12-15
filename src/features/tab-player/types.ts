export type AudioMixMode = 'full' | 'solo' | 'backing';

export type TabTheme = 'dark' | 'light';

export interface TabTrackInfo {
  index: number;
  name: string;
  isPercussion: boolean;
  stringCount: number;
  tuningLabel: string;
  capo: number;
}

export interface SampleTab {
  id: string;
  title: string;
  subtitle: string;
  alphaTex: string;
}
