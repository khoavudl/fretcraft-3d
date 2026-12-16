import { midi, type model } from '@coderline/alphatab';

const GUITAR_PROGRAM_MIN = 24;
const GUITAR_PROGRAM_MAX = 31;
const BEND_CENTER = 2147483648;
const BEND_PER_SEMITONE = BEND_CENTER / 16;

function hashInt(seed: number): number {
  let x = (seed ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

function resolveNoteMidi(
  note: model.Note,
  tuningHighToLow: readonly number[],
  capo: number,
): number {
  if (typeof note.realValue === 'number' && note.realValue > 0) {
    return note.realValue;
  }
  const idx = tuningHighToLow.length - note.string;
  const openMidi =
    idx >= 0 && idx < tuningHighToLow.length
      ? tuningHighToLow[idx]
      : 40 + (note.string - 1) * 5;
  return openMidi + note.fret + capo;
}

/**
 * Dynamically collects MIDI primary/secondary channels belonging to non-percussion
 * guitar tracks (4..7 strings, GM program 24..31). Works across any tab file.
 */
export function collectGuitarChannels(score: model.Score): Set<number> {
  const channels = new Set<number>();
  for (const track of score.tracks) {
    if (track.isPercussion) continue;
    const stringCount = track.staves[0]?.tuning?.length ?? 0;
    const program = track.playbackInfo?.program ?? 0;
    if (
      stringCount >= 4 &&
      stringCount <= 7 &&
      program >= GUITAR_PROGRAM_MIN &&
      program <= GUITAR_PROGRAM_MAX
    ) {
      channels.add(track.playbackInfo.primaryChannel);
      channels.add(track.playbackInfo.secondaryChannel);
    }
  }
  return channels;
}

/**
 * Collects `${channel}:${originMidi}->${destMidi}` transitions for every
 * hammer-on / pull-off pair across all guitar tracks in any score.
 */
export function collectHammerPullPairs(score: model.Score): Set<string> {
  const pairs = new Set<string>();
  for (const track of score.tracks) {
    if (track.isPercussion) continue;
    const staff = track.staves[0];
    const tuning = staff?.tuning ?? [];
    const program = track.playbackInfo?.program ?? 0;
    if (
      tuning.length < 4 ||
      tuning.length > 7 ||
      program < GUITAR_PROGRAM_MIN ||
      program > GUITAR_PROGRAM_MAX
    ) {
      continue;
    }

    const capo = staff.capo ?? 0;
    const ch1 = track.playbackInfo.primaryChannel;
    const ch2 = track.playbackInfo.secondaryChannel;

    for (const bar of staff.bars) {
      for (const voice of bar.voices) {
        for (const beat of voice.beats) {
          for (const note of beat.notes) {
            if (!note.hammerPullOrigin) continue;
            const origMidi = resolveNoteMidi(note.hammerPullOrigin, tuning, capo);
            const destMidi = resolveNoteMidi(note, tuning, capo);
            if (origMidi === destMidi) continue;
            pairs.add(`${ch1}:${origMidi}->${destMidi}`);
            if (ch2 !== ch1) {
              pairs.add(`${ch2}:${origMidi}->${destMidi}`);
            }
          }
        }
      }
    }
  }
  return pairs;
}

function isNoteOn(ev: midi.MidiEvent): ev is midi.NoteOnEvent {
  return ev.type === midi.MidiEventType.NoteOn;
}

function isNoteOff(ev: midi.MidiEvent): ev is midi.NoteOffEvent {
  return ev.type === midi.MidiEventType.NoteOff;
}

function isPerNotePitchBend(ev: midi.MidiEvent): ev is midi.NoteBendEvent {
  return ev.type === midi.MidiEventType.PerNotePitchBend;
}

interface TimeSigSegment {
  startTick: number;
  numerator: number;
  beatTicks: number;
  barTicks: number;
}

function buildTimeSigSegments(
  events: readonly midi.MidiEvent[],
  division: number,
): TimeSigSegment[] {
  const raw = events
    .filter((ev): ev is midi.TimeSignatureEvent => ev.type === midi.MidiEventType.TimeSignature)
    .sort((a, b) => a.tick - b.tick);

  const segments: TimeSigSegment[] = [];
  for (const ts of raw) {
    const denom = Math.pow(2, ts.denominatorIndex || 2);
    const beatTicks = Math.max(120, Math.round((division * 4) / denom));
    const numerator = Math.max(1, ts.numerator || 4);
    segments.push({
      startTick: ts.tick,
      numerator,
      beatTicks,
      barTicks: beatTicks * numerator,
    });
  }

  if (segments.length === 0 || segments[0].startTick > 0) {
    segments.unshift({
      startTick: 0,
      numerator: 4,
      beatTicks: division,
      barTicks: division * 4,
    });
  }
  return segments;
}

function resolveMetricAccent(
  tick: number,
  segments: readonly TimeSigSegment[],
): number {
  let seg = segments[0];
  for (let i = 1; i < segments.length; i++) {
    if (segments[i].startTick <= tick) seg = segments[i];
    else break;
  }

  const tickInBar = Math.max(0, tick - seg.startTick) % seg.barTicks;
  const beatIndex = Math.floor(tickInBar / seg.beatTicks);
  const posInBeat = (tickInBar % seg.beatTicks) / seg.beatTicks;

  if (posInBeat < 0.08) {
    if (beatIndex === 0) return 1.07;
    if (
      (seg.numerator === 4 && beatIndex === 2) ||
      (seg.numerator === 6 && beatIndex === 3)
    ) {
      return 1.01;
    }
    return 0.93;
  }
  if (Math.abs(posInBeat - 0.5) <= 0.09) {
    return 0.84;
  }
  return 0.78;
}

function eventSortPriority(ev: midi.MidiEvent): number {
  switch (ev.type) {
    case midi.MidiEventType.TimeSignature:
    case midi.MidiEventType.TempoChange:
      return 0;
    case midi.MidiEventType.ControlChange:
    case midi.MidiEventType.ProgramChange:
      return 1;
    case midi.MidiEventType.NoteOff:
      return 2;
    case midi.MidiEventType.PitchBend:
    case midi.MidiEventType.PerNotePitchBend:
      return 3;
    case midi.MidiEventType.NoteOn:
      return 4;
    case midi.MidiEventType.EndOfTrack:
      return 99;
    default:
      return 5;
  }
}

function applyTrueSampleLegato(
  events: midi.MidiEvent[],
  guitarChannels: Set<number>,
  hammerPullPairs: Set<string>,
): midi.MidiEvent[] {
  if (hammerPullPairs.size === 0) return events;

  const activeByKey = new Map<string, number[]>();
  const pairedNotesByChannel = new Map<
    number,
    Array<{ onIdx: number; offIdx: number }>
  >();
  const bendEventsByKey = new Map<string, midi.NoteBendEvent[]>();
  const centerBendIdxByKeyTick = new Map<string, number[]>();

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (isPerNotePitchBend(ev) && guitarChannels.has(ev.channel)) {
      const k = `${ev.channel}:${ev.noteKey}`;
      const bList = bendEventsByKey.get(k);
      if (bList) bList.push(ev);
      else bendEventsByKey.set(k, [ev]);

      if (Math.abs(ev.value - BEND_CENTER) <= 1024) {
        const kt = `${ev.channel}:${ev.noteKey}:${ev.tick}`;
        const idxList = centerBendIdxByKeyTick.get(kt);
        if (idxList) idxList.push(i);
        else centerBendIdxByKeyTick.set(kt, [i]);
      }
    } else if (isNoteOn(ev) && guitarChannels.has(ev.channel)) {
      const k = `${ev.channel}:${ev.noteKey}`;
      const list = activeByKey.get(k);
      if (list) list.push(i);
      else activeByKey.set(k, [i]);
    } else if (isNoteOff(ev) && guitarChannels.has(ev.channel)) {
      const k = `${ev.channel}:${ev.noteKey}`;
      const list = activeByKey.get(k);
      if (list && list.length > 0) {
        const onIdx = list.shift()!;
        const chList = pairedNotesByChannel.get(ev.channel);
        const pair = { onIdx, offIdx: i };
        if (chList) chList.push(pair);
        else pairedNotesByChannel.set(ev.channel, [pair]);
      }
    }
  }

  const hasNonCenterBend = (onIdx: number, offIdx: number): boolean => {
    const onEv = events[onIdx] as midi.NoteOnEvent;
    const offEv = events[offIdx] as midi.NoteOffEvent;
    const list = bendEventsByKey.get(`${onEv.channel}:${onEv.noteKey}`);
    if (!list) return false;
    for (const b of list) {
      if (
        b.tick >= onEv.tick &&
        b.tick <= offEv.tick &&
        Math.abs(b.value - BEND_CENTER) > 1024
      ) {
        return true;
      }
    }
    return false;
  };

  const removedIndices = new Set<number>();
  const addedEvents: midi.MidiEvent[] = [];

  for (const [ch, pairs] of pairedNotesByChannel.entries()) {
    pairs.sort((a, b) => events[a.onIdx].tick - events[b.onIdx].tick);

    let chain: {
      rootOnIdx: number;
      rootOffIdx: number;
      rootKey: number;
      rootVel: number;
      prevKey: number;
      prevEndTick: number;
    } | null = null;

    for (const cur of pairs) {
      const curOn = events[cur.onIdx] as midi.NoteOnEvent;
      const curOff = events[cur.offIdx] as midi.NoteOffEvent;

      if (
        chain &&
        curOn.tick === chain.prevEndTick &&
        hammerPullPairs.has(`${ch}:${chain.prevKey}->${curOn.noteKey}`) &&
        Math.abs(curOn.noteKey - chain.rootKey) <= 5 &&
        !hasNonCenterBend(chain.rootOnIdx, chain.rootOffIdx) &&
        !hasNonCenterBend(cur.onIdx, cur.offIdx) &&
        (curOn.noteVelocity < chain.rootVel || chain.prevKey !== chain.rootKey)
      ) {
        // Extend original sustained sample across the hammered/pulled note
        const rootOff = events[chain.rootOffIdx] as midi.NoteOffEvent;
        rootOff.tick = curOff.tick;

        removedIndices.add(cur.onIdx);
        removedIndices.add(cur.offIdx);
        const centerBends = centerBendIdxByKeyTick.get(
          `${ch}:${curOn.noteKey}:${curOn.tick}`,
        );
        if (centerBends && centerBends.length > 0) {
          removedIndices.add(centerBends.shift()!);
        }

        const prevBend = Math.max(
          0,
          Math.min(
            0xffffffff,
            BEND_CENTER + Math.round((chain.prevKey - chain.rootKey) * BEND_PER_SEMITONE),
          ),
        );
        const targetBend = Math.max(
          0,
          Math.min(
            0xffffffff,
            BEND_CENTER + Math.round((curOn.noteKey - chain.rootKey) * BEND_PER_SEMITONE),
          ),
        );
        const midBend = Math.round((prevBend + targetBend) / 2);
        const t = curOn.tick;
        const settleTick =
          t + Math.min(10, Math.max(1, Math.floor((curOff.tick - t) / 3)));

        addedEvents.push(
          new midi.NoteBendEvent(curOn.track, t, ch, chain.rootKey, midBend),
          new midi.NoteBendEvent(
            curOn.track,
            settleTick,
            ch,
            chain.rootKey,
            targetBend,
          ),
        );

        chain.prevKey = curOn.noteKey;
        chain.prevEndTick = curOff.tick;
      } else {
        chain = {
          rootOnIdx: cur.onIdx,
          rootOffIdx: cur.offIdx,
          rootKey: curOn.noteKey,
          rootVel: curOn.noteVelocity,
          prevKey: curOn.noteKey,
          prevEndTick: curOff.tick,
        };
      }
    }
  }

  if (removedIndices.size === 0 && addedEvents.length === 0) {
    return events;
  }

  const next = events.filter((_, idx) => !removedIndices.has(idx));
  next.push(...addedEvents);
  return next;
}

function quantizeFrettedSlides(
  events: midi.MidiEvent[],
  guitarChannels: Set<number>,
): void {
  const bendsByKey = new Map<string, midi.NoteBendEvent[]>();
  for (const ev of events) {
    if (!isPerNotePitchBend(ev) || !guitarChannels.has(ev.channel)) continue;
    const k = `${ev.channel}:${ev.noteKey}`;
    const list = bendsByKey.get(k);
    if (list) list.push(ev);
    else bendsByKey.set(k, [ev]);
  }

  for (const list of bendsByKey.values()) {
    if (list.length < 6) continue;
    list.sort((a, b) => a.tick - b.tick);

    let start = 0;
    while (start < list.length) {
      let end = start;
      while (end + 1 < list.length && list[end + 1].tick - list[end].tick <= 80) {
        end += 1;
      }
      const runLen = end - start + 1;
      if (runLen >= 6) {
        const first = list[start];
        const last = list[end];
        const totalDelta = last.value - first.value;
        if (Math.abs(totalDelta) >= BEND_PER_SEMITONE * 1.5) {
          const sign = totalDelta > 0 ? 1 : -1;
          let monotonic = true;
          for (let i = start + 1; i <= end; i++) {
            const step = (list[i].value - list[i - 1].value) * sign;
            if (step < -BEND_PER_SEMITONE * 0.15) {
              monotonic = false;
              break;
            }
          }
          if (monotonic) {
            for (let i = start + 1; i < end; i++) {
              const semis = (list[i].value - BEND_CENTER) / BEND_PER_SEMITONE;
              const snapped =
                BEND_CENTER + Math.round(semis) * BEND_PER_SEMITONE;
              list[i].value = Math.max(
                0,
                Math.min(
                  0xffffffff,
                  Math.round(snapped * 0.75 + list[i].value * 0.25),
                ),
              );
            }
          }
        }
      }
      start = end + 1;
    }
  }
}

/**
 * Applies universal, zero-hardcode MIDI humanization to guitar channels:
 * 1. True Sample Legato (PerNotePitchBend on sustained SoundFont samples, 0 pick noise).
 * 2. Fretted Slide Quantization (subtle chromatic fret stepping on slides).
 * 3. Auto micro-strum on simultaneous >= 3-note chords lacking an existing brush.
 * 4. Deterministic micro-timing & velocity humanization on consecutive notes.
 */
export function humanizeMidiFile(
  midiFile: midi.MidiFile,
  score: model.Score,
): void {
  const guitarChannels = collectGuitarChannels(score);
  if (guitarChannels.size === 0) return;

  const hammerPullPairs = collectHammerPullPairs(score);

  for (const track of midiFile.tracks) {
    if (track.events.length === 0) continue;

    // Pass 1: True Sample Legato
    let events = applyTrueSampleLegato(
      track.events,
      guitarChannels,
      hammerPullPairs,
    );

    // Pass 2: Fretted Slide Quantization
    quantizeFrettedSlides(events, guitarChannels);

    // Pass 3: Pair NoteOn/NoteOff after legato merge for micro-strum & humanize
    const pairedNoteOffTick = new Map<number, number>();
    const minAllowedOnTick = new Map<number, number>();
    const lastNoteOffTickByKey = new Map<string, number>();
    const activeNoteIndices = new Map<string, number[]>();

    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (isNoteOn(ev) && guitarChannels.has(ev.channel)) {
        const key = `${ev.channel}:${ev.noteKey}`;
        const prevOff = lastNoteOffTickByKey.get(key);
        if (prevOff !== undefined) {
          minAllowedOnTick.set(i, prevOff);
        }
        const list = activeNoteIndices.get(key);
        if (list) list.push(i);
        else activeNoteIndices.set(key, [i]);
      } else if (isNoteOff(ev) && guitarChannels.has(ev.channel)) {
        const key = `${ev.channel}:${ev.noteKey}`;
        lastNoteOffTickByKey.set(key, ev.tick);
        const list = activeNoteIndices.get(key);
        if (list && list.length > 0) {
          const onIdx = list.shift()!;
          pairedNoteOffTick.set(onIdx, ev.tick);
        }
      }
    }

    const shiftedStartTick = new Map<string, number>();

    // Auto Micro-Strum on simultaneous >= 3-note guitar chords
    const groups = new Map<string, number[]>();
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (!isNoteOn(ev) || !guitarChannels.has(ev.channel)) continue;
      const gKey = `${ev.channel}:${ev.tick}`;
      const arr = groups.get(gKey);
      if (arr) arr.push(i);
      else groups.set(gKey, [i]);
    }

    const chordHandled = new Set<number>();
    let chordOrder = 0;

    for (const indices of groups.values()) {
      if (indices.length < 3) continue;

      const firstEv = events[indices[0]] as midi.NoteOnEvent;
      const baseTick = firstEv.tick;
      const ch = firstEv.channel;

      const downStroke = chordOrder % 4 !== 3;
      chordOrder += 1;
      const sorted = [...indices].sort((a, b) => {
        const na = events[a] as midi.NoteOnEvent;
        const nb = events[b] as midi.NoteOnEvent;
        return downStroke ? na.noteKey - nb.noteKey : nb.noteKey - na.noteKey;
      });

      const stepTicks = sorted.length >= 5 ? 12 : 14;
      for (let pos = 0; pos < sorted.length; pos++) {
        const idx = sorted[pos];
        const noteOn = events[idx] as midi.NoteOnEvent;
        const offTick = pairedNoteOffTick.get(idx);
        const minTick = minAllowedOnTick.get(idx) ?? 0;
        const maxTick = offTick !== undefined ? offTick - 12 : baseTick + pos * stepTicks;
        const nextTick = Math.min(
          maxTick,
          Math.max(minTick, baseTick + pos * stepTicks),
        );
        if (nextTick !== baseTick) {
          shiftedStartTick.set(`${ch}:${noteOn.noteKey}:${baseTick}`, nextTick);
          noteOn.tick = nextTick;
        }
        const velFactor = pos === 0 ? 1.02 : Math.max(0.92, 1.0 - pos * 0.014);
        noteOn.noteVelocity = Math.max(
          24,
          Math.min(127, Math.round(noteOn.noteVelocity * velFactor)),
        );
        chordHandled.add(idx);
      }
    }

    // Musical phrasing humanization on continuous / non-chord guitar notes:
    // Metric Accent + Alternate Picking (Down/Upstroke + Micro-Groove) + Phrase Contour
    const division = Math.max(120, midiFile.division || 960);
    const timeSigSegments = buildTimeSigSegments(events, division);
    const runGapThreshold = Math.round(division * 0.6);

    const nonChordByChannel = new Map<number, number[]>();
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (!isNoteOn(ev) || !guitarChannels.has(ev.channel) || chordHandled.has(i)) {
        continue;
      }
      const list = nonChordByChannel.get(ev.channel);
      if (list) list.push(i);
      else nonChordByChannel.set(ev.channel, [i]);
    }

    for (const idxList of nonChordByChannel.values()) {
      idxList.sort((a, b) => events[a].tick - events[b].tick);
      const snapshot = idxList.map((idx) => {
        const noteOn = events[idx] as midi.NoteOnEvent;
        return { idx, tick: noteOn.tick, key: noteOn.noteKey };
      });

      let runIndex = 0;
      for (let k = 0; k < snapshot.length; k++) {
        const { idx, tick: origTick, key: curKey } = snapshot[k];
        const ev = events[idx] as midi.NoteOnEvent;
        const prev = k > 0 ? snapshot[k - 1] : null;
        const next = k + 1 < snapshot.length ? snapshot[k + 1] : null;

        const connectedPrev = prev !== null && origTick - prev.tick <= runGapThreshold;
        const connectedNext = next !== null && next.tick - origTick <= runGapThreshold;
        const isInRun = connectedPrev || connectedNext;

        if (connectedPrev) {
          runIndex += 1;
        } else {
          runIndex = 0;
        }

        const h = hashInt(origTick * 31 + curKey * 17 + ev.channel * 13 + idx);
        const metricAccent = resolveMetricAccent(origTick, timeSigSegments);

        let pickVel = 1.0;
        let rawOffset: number;
        if (isInRun) {
          if (runIndex % 2 === 1) {
            // Upstroke: softer velocity and subtle laid-back micro-groove
            pickVel = 0.9;
            rawOffset = 8 + (h % 8); // +8..+15 ticks
          } else {
            // Downstroke: firmer attack and tight timing
            pickVel = 1.03;
            rawOffset = (h % 9) - 4; // -4..+4 ticks
          }
        } else {
          rawOffset = (h % 7) - 3; // -3..+3 ticks
        }

        let contourVel = 1.0;
        if (prev !== null && next !== null) {
          if (curKey > prev.key && curKey > next.key) {
            contourVel = 1.06; // Melodic peak
          } else if (curKey < prev.key && curKey < next.key) {
            contourVel = 1.02; // Melodic trough
          } else if (isInRun && prev.key < curKey && curKey < next.key) {
            contourVel = 1.02; // Ascending run momentum
          }
        }

        const microPct = 0.97 + ((h >>> 8) % 7) * 0.01; // 0.97..1.03
        const offTick = pairedNoteOffTick.get(idx);
        const minTick = minAllowedOnTick.get(idx) ?? 0;
        const maxTick = offTick !== undefined ? offTick - 12 : origTick + rawOffset;
        const nextTick = Math.max(minTick, Math.min(maxTick, origTick + rawOffset));

        if (nextTick !== origTick) {
          shiftedStartTick.set(`${ev.channel}:${curKey}:${origTick}`, nextTick);
          ev.tick = nextTick;
        }

        ev.noteVelocity = Math.max(
          32,
          Math.min(
            127,
            Math.round(ev.noteVelocity * metricAccent * pickVel * contourVel * microPct),
          ),
        );
      }
    }

    // Keep PerNotePitchBend reset events aligned with their shifted NoteOn ticks
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (!isPerNotePitchBend(ev) || !guitarChannels.has(ev.channel)) continue;
      const shifted = shiftedStartTick.get(`${ev.channel}:${ev.noteKey}:${ev.tick}`);
      if (shifted !== undefined) {
        ev.tick = shifted;
      }
    }

    // Stable sort by tick (keeping EndOfTrack at the very end)
    const indexed = events.map((ev, index) => ({ ev, index }));
    const maxEventTick = indexed.reduce(
      (max, item) => (item.ev.tick > max ? item.ev.tick : max),
      0,
    );
    for (const item of indexed) {
      if (item.ev.type === midi.MidiEventType.EndOfTrack && item.ev.tick < maxEventTick) {
        item.ev.tick = maxEventTick;
      }
    }

    indexed.sort((a, b) => {
      if (a.ev.tick !== b.ev.tick) return a.ev.tick - b.ev.tick;
      const pa = eventSortPriority(a.ev);
      const pb = eventSortPriority(b.ev);
      if (pa !== pb) return pa - pb;
      return a.index - b.index;
    });

    track.events.splice(0, track.events.length, ...indexed.map((x) => x.ev));
  }
}
