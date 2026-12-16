import type { SampleTab } from '../types';

export const SAMPLE_TABS: readonly SampleTab[] = [
  {
    id: 'acoustic-fingerstyle',
    title: 'Acoustic Ballad Arpeggio',
    subtitle: 'Rải dây Am – F – C – G (Let Ring)',
    alphaTex: `
\\title "Acoustic Ballad Arpeggio"
\\subtitle "Am - F - C - G Fingerstyle Etude"
\\tempo 78
\\track "Acoustic Steel"
  \\instrument 25
  \\staff {tabs score}
  0.5 {lr}.8 2.3 {lr}.8 1.2 {lr}.8 0.1 {lr}.8 1.2 {lr}.8 2.3 {lr}.8 2.4 {lr}.8 1.2 {lr}.8 |
  1.6 {lr}.8 3.5 {lr}.8 2.3 {lr}.8 1.2 {lr}.8 2.3 {lr}.8 3.5 {lr}.8 1.6 {lr}.8 2.3 {lr}.8 |
  3.5 {lr}.8 2.4 {lr}.8 0.3 {lr}.8 1.2 {lr}.8 0.1 {lr}.8 1.2 {lr}.8 0.3 {lr}.8 2.4 {lr}.8 |
  3.6 {lr}.8 2.5 {lr}.8 0.4 {lr}.8 0.3 {lr}.8 0.2 {lr}.8 3.1 {lr}.8 0.2 {lr}.8 0.3 {lr}.8 |
`,
  },
  {
    id: 'blues-bends-slides',
    title: 'Blues Bend & Slide Lick',
    subtitle: 'Đẩy dây (Bend), Trượt (Slide) & Rung (Vibrato)',
    alphaTex: `
\\title "Blues Bend & Slide Lick"
\\subtitle "A Minor Pentatonic Phrasing"
\\tempo 86
\\track "Lead Acoustic"
  \\instrument 25
  \\staff {tabs score}
  5.6.8 8.6.8 5.5.8 7.5 {sl}.8 9.5.8 7.4 {v}.4 |
  5.3 {h}.8 7.3 {sl}.8 9.3.8 8.2.8 10.2 {b (0 4)}.4 |
  10.2 {h}.8 8.2.8 9.3 {sl}.8 7.3.8 5.3.8 7.4 {v}.4 |
  5.1.8 8.1 {b (0 2)}.8 5.1.8 8.2.8 5.2.8 7.3 {b (0 4) v}.4 |
`,
  },
  {
    id: 'penta-hammer-pull',
    title: 'Pentatonic Legato & Mute',
    subtitle: 'Hammer-on / Pull-off & Palm Mute + Dead Note',
    alphaTex: `
\\title "Pentatonic Legato & Mute"
\\subtitle "Box 1 -> Box 2 Connection"
\\tempo 94
\\track "Acoustic Rhythm & Lead"
  \\instrument 25
  \\staff {tabs score}
  5.6 {pm}.8 5.6 {pm}.8 x.6.8 8.6.8 5.5 {h}.8 7.5.8 5.4 {h}.8 7.4.8 |
  7.4 {h}.8 5.4.8 7.5 {h}.8 5.5.8 8.6 {h}.8 5.6.8 5.6 {v}.4 |
  5.3 {h}.8 7.3 {sl}.8 9.3.8 8.2 {h}.8 10.2.8 8.1 {h}.8 10.1.8 10.1 {v}.4 |
  10.1 {h}.8 8.1.8 10.2 {h}.8 8.2.8 9.3 {sl}.8 7.3.8 5.3 {v}.4 |
`,
  },
  {
    id: 'multi-track-demo',
    title: 'Band 3 track (test mix)',
    subtitle: 'Rhythm + Lead + Bass: thử chọn track, volume, Solo',
    alphaTex: `
\\title "Band 3 track"
\\tempo 90
\\track "Rhythm Guitar"
  \\instrument 25
  \\staff {tabs score}
  0.3.4 0.2.4 0.1.4 0.2.4 | 2.4.4 2.3.4 2.2.4 2.3.4 |
\\track "Lead Guitar"
  \\instrument 27
  \\staff {tabs score}
  12.1.4 15.1.4 12.2.4 14.2.4 | 12.1.4 10.1.4 12.2.4 10.2.4 |
\\track "Bass"
  \\instrument 33
  \\staff {tabs score}
  0.4.2 0.4.2 | 2.4.2 2.4.2 |
`,
  },
  {
    id: 'hotel-california-hfo',
    title: 'Hotel California (Hell Freezes Over)',
    subtitle: 'The Eagles — Acoustic Live (.gp4)',
    fileUrl: 'tabs/hotel-california-hell-freezes-over.gp4',
  },
];
