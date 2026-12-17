import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlphaTabApi,
  LayoutMode,
  ScrollMode,
  StaveProfile,
  midi,
  model,
  synth,
} from '@coderline/alphatab';
import { acousticSynth } from '@/features/acoustic-audio';
import {
  readPreferences,
  savePreferences,
  type TabBeatVfxPayload,
  type TabLayoutMode,
  type TabLookaheadMode,
  type TabNoteLabelMode,
} from '@/shared';
import { SAMPLE_TABS } from '../data/sampleTabs';
import { attachStudioFx, type StudioFxController } from '../services/studioFxChain';
import type {
  AudioMixMode,
  SoundFontQuality,
  TabTheme,
  TabTrackInfo,
} from '../types';
import { type BeatInput, mapBeatToVfxPayload } from '../utils/beatToOverlay';
import {
  type DetectedChord,
  detectScoreBarChords,
  resolveBeatChord,
} from '../utils/chordDetector';
import { humanizeMidiFile } from '../utils/midiHumanizer';
import {
  buildAbPlaybackRange,
  computeNextTrainerSpeed,
  resolveKeyRootPc,
} from '../utils/speedTrainer';
import { formatTuning, pickDefaultGuitarTrack } from '../utils/trackSelector';

const DARK_RESOURCES = {
  staffLineColor: 'rgba(181, 167, 149, 0.32)',
  barSeparatorColor: 'rgba(244, 236, 225, 0.25)',
  barNumberColor: '#E59A3C',
  mainGlyphColor: '#F4ECE1',
  secondaryGlyphColor: 'rgba(244, 236, 225, 0.45)',
  scoreInfoColor: '#E59A3C',
};

const LIGHT_RESOURCES = {
  staffLineColor: '#9A9288',
  barSeparatorColor: '#3A322B',
  barNumberColor: '#B85D19',
  mainGlyphColor: '#1E1915',
  secondaryGlyphColor: 'rgba(30, 25, 21, 0.45)',
  scoreInfoColor: '#1E1915',
};

const soundFontCache: Partial<Record<SoundFontQuality, Uint8Array>> = {};

const SUPPORTED_TAB_EXTENSIONS = new Set([
  'gp',
  'gp3',
  'gp4',
  'gp5',
  'gp6',
  'gp7',
  'gp8',
  'gpx',
  'xml',
  'musicxml',
  'mxl',
  'cap',
  'ptb',
  'tef',
  'tex',
]);

function getTabDisplayScale(width: number): number {
  if (width < 640) return 0.72;
  if (width < 960) return 0.82;
  return 0.92;
}

export interface AbLoopPoint {
  tick: number;
  barNumber: number | null;
}

export interface VisualBeatPulse {
  beat: number;
  total: number;
  seq: number;
}

export interface UseTabPlayerOptions {
  isActive?: boolean;
  onBeatVfx?: (payload: TabBeatVfxPayload) => void;
  onClearVfx?: () => void;
}

export function useTabPlayer(options?: UseTabPlayerOptions) {
  const isActive = options?.isActive ?? true;
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const apiRef = useRef<AlphaTabApi | null>(null);
  const beatCounterRef = useRef(0);
  const lastTickRef = useRef(0);
  const pulseTimerRef = useRef<number | null>(null);
  const pulseSeqRef = useRef(0);
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;
  const needsRelayoutRef = useRef(false);
  const appliedScaleRef = useRef(
    getTabDisplayScale(typeof window !== 'undefined' ? window.innerWidth : 1200),
  );
  const sampleRequestIdRef = useRef(0);

  const onBeatVfxRef = useRef(options?.onBeatVfx);
  onBeatVfxRef.current = options?.onBeatVfx;
  const onClearVfxRef = useRef(options?.onClearVfx);
  onClearVfxRef.current = options?.onClearVfx;

  const [initialPrefs] = useState(() => readPreferences());
  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeedState] = useState(1);
  const [isLooping, setIsLooping] = useState(false);
  const [hasRange, setHasRange] = useState(false);
  const [pendingLoopA, setPendingLoopA] = useState<AbLoopPoint | null>(null);
  const pendingLoopABeatRef = useRef<model.Beat | null>(null);
  const lastDownBeatRef = useRef<model.Beat | null>(null);
  const lastBeatTapRef = useRef<{ barIndex: number; timeMs: number } | null>(null);
  const [countIn, setCountIn] = useState(false);
  const [metronome, setMetronome] = useState(false);
  const [trainerEnabled, setTrainerEnabled] = useState(false);
  const [trainerTarget] = useState(1.0);
  const [trainerLap, setTrainerLap] = useState(1);
  const [visualBeatPulse, setVisualBeatPulse] = useState<VisualBeatPulse | null>(null);
  const [mixMode, setMixModeState] = useState<AudioMixMode>(() => initialPrefs.mixMode ?? 'full');
  const [soundFontQuality, setSoundFontQualityState] = useState<SoundFontQuality>('hq');
  const [soundFontProgress, setSoundFontProgress] = useState<number | null>(null);
  const [tabTheme, setTabThemeState] = useState<TabTheme>(() => initialPrefs.tabTheme ?? 'dark');
  const [noteLabelMode, setNoteLabelModeState] = useState<TabNoteLabelMode>(
    () => initialPrefs.noteLabelMode ?? 'note',
  );
  const [tabLayoutMode, setTabLayoutModeState] = useState<TabLayoutMode>(
    () => initialPrefs.tabLayoutMode ?? 'page',
  );
  const [lookaheadMode, setLookaheadModeState] = useState<TabLookaheadMode>(
    () => initialPrefs.lookaheadMode ?? 'phrase',
  );
  const [currentChord, setCurrentChord] = useState<DetectedChord | null>(null);
  const barChordsRef = useRef<Map<number, DetectedChord>>(new Map());
  const lookaheadModeRef = useRef<TabLookaheadMode>(lookaheadMode);
  lookaheadModeRef.current = lookaheadMode;
  const tabLayoutModeRef = useRef<TabLayoutMode>(tabLayoutMode);
  tabLayoutModeRef.current = tabLayoutMode;
  const [tracks, setTracks] = useState<TabTrackInfo[]>([]);
  const [activeTrackIndex, setActiveTrackIndex] = useState(0);
  const [trackVolumes, setTrackVolumes] = useState<Record<number, number>>({});
  const activeTrackIndexRef = useRef(0);
  activeTrackIndexRef.current = activeTrackIndex;
  const mixModeRef = useRef<AudioMixMode>(mixMode);
  const [activeSampleId, setActiveSampleId] = useState(SAMPLE_TABS[0].id);
  const [scoreTitle, setScoreTitle] = useState(SAMPLE_TABS[0].title);
  const [fileError, setFileError] = useState<string | null>(null);

  mixModeRef.current = mixMode;
  const soundFontQualityRef = useRef<SoundFontQuality>(soundFontQuality);
  soundFontQualityRef.current = soundFontQuality;
  const soundFontLoadingRef = useRef(false);
  const studioFxRef = useRef<StudioFxController | null>(null);
  const attachedAudioCtxRef = useRef<AudioContext | null>(null);
  const trainerEnabledRef = useRef(trainerEnabled);
  trainerEnabledRef.current = trainerEnabled;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const syncTrackVolumes = useCallback((api: AlphaTabApi) => {
    const score = api.score;
    if (!score) return;
    // AlphaSynth reuses channelList across scores and sets the previous song's
    // metronomeChannel (maxChannel + 1, e.g. ch 2 after a 1-track song) to mixVolume 0.
    // AlphaTab's own readyForPlayback only restores volumes for currently rendered
    // tracks (`api.tracks`), leaving unrendered tracks (like Track 2 on ch 2) muted.
    for (const track of score.tracks) {
      const vol = Math.max(0, Math.min(1, (track.playbackInfo.volume ?? 16) / 16));
      api.changeTrackVolume([track], vol);
    }
  }, []);

  const applyMix = useCallback(
    (api: AlphaTabApi, trackIdx: number, mode: AudioMixMode) => {
      const score = api.score;
      if (!score) return;
      const targetTrack = score.tracks[trackIdx];
      if (!targetTrack) return;

      api.changeTrackSolo(score.tracks, false);
      api.changeTrackMute(score.tracks, false);

      if (mode === 'solo') {
        api.changeTrackSolo([targetTrack], true);
      } else if (mode === 'backing') {
        api.changeTrackMute([targetTrack], true);
      }
    },
    [],
  );

  const ensureStudioFxAttached = useCallback((api: AlphaTabApi) => {
    const ctx = (
      api.player as unknown as { output?: { context?: AudioContext | null } } | null
    )?.output?.context;
    if (!ctx || ctx === attachedAudioCtxRef.current) return;

    studioFxRef.current?.dispose();
    studioFxRef.current = attachStudioFx(ctx, 'live');
    attachedAudioCtxRef.current = ctx;
  }, []);

  useEffect(() => {
    const container = sheetRef.current;
    const scrollEl = scrollRef.current;
    if (!container || !scrollEl) return;

    const base = import.meta.env.BASE_URL;
    const initialScale = getTabDisplayScale(window.innerWidth);
    appliedScaleRef.current = initialScale;
    const initialResources = tabTheme === 'light' ? LIGHT_RESOURCES : DARK_RESOURCES;
    const initialLayout = tabLayoutModeRef.current;
    const api = new AlphaTabApi(container, {
      core: {
        fontDirectory: `${base}font/`,
        useWorkers: true,
      },
      display: {
        layoutMode: initialLayout === 'strip' ? LayoutMode.Horizontal : LayoutMode.Page,
        staveProfile: initialLayout === 'strip' ? StaveProfile.Tab : StaveProfile.Default,
        scale: initialScale,
        resources: initialResources,
      },
      player: {
        enablePlayer: true,
        enableCursor: true,
        enableUserInteraction: true,
        soundFont: `${base}soundfont/MuseScore_General.sf3`,
        scrollElement: scrollEl,
        scrollMode: ScrollMode.Continuous,
        scrollOffsetX: initialLayout === 'strip' ? -120 : 0,
        scrollOffsetY: -65,
        scrollSpeed: 300,
        slide: {
          simpleSlidePitchOffset: 4,
          simpleSlideDurationRatio: 0.18,
          shiftSlideDurationRatio: 0.35,
        },
        vibrato: {
          noteSlightLength: 260,
          noteSlightAmplitude: 0.25,
          noteWideLength: 220,
          noteWideAmplitude: 0.55,
          beatSlightLength: 320,
          beatSlightAmplitude: 0.35,
          beatWideLength: 280,
          beatWideAmplitude: 0.7,
        },
      },
    });
    apiRef.current = api;
    api.midiEventsPlayedFilter = [midi.MidiEventType.AlphaTabMetronome];
    ensureStudioFxAttached(api);

    api.midiLoad.on((midiFile) => {
      if (api.score) {
        humanizeMidiFile(midiFile, api.score);
      }
    });

    api.playerReady.on(() => {
      setIsReady(true);
      ensureStudioFxAttached(api);
      syncTrackVolumes(api);
      applyMix(api, activeTrackIndexRef.current, mixModeRef.current);
    });

    api.playerStateChanged.on((args) => {
      const playing = args.state === synth.PlayerState.Playing;
      isPlayingRef.current = playing;
      setIsPlaying(playing);
      if (!playing) {
        setVisualBeatPulse(null);
      }
    });

    api.playbackRangeChanged.on((args) => {
      const active = args.playbackRange !== null;
      setHasRange(active);
      if (active) {
        setPendingLoopA(null);
      }
    });

    api.beatMouseDown.on((beat) => {
      lastDownBeatRef.current = beat;
    });

    api.beatMouseUp.on((beat) => {
      const downBeat = lastDownBeatRef.current;
      lastDownBeatRef.current = null;
      if (!beat || !downBeat) return;

      const downBarIdx = downBeat.voice?.bar?.index ?? -1;
      const upBarIdx = beat.voice?.bar?.index ?? -1;
      if (
        downBarIdx < 0 ||
        upBarIdx !== downBarIdx ||
        Math.abs((downBeat.absolutePlaybackStart ?? 0) - (beat.absolutePlaybackStart ?? 0)) > 480
      ) {
        return;
      }

      const now = performance.now();
      const prevTap = lastBeatTapRef.current;

      if (prevTap && now - prevTap.timeMs <= 420 && prevTap.barIndex === upBarIdx) {
        lastBeatTapRef.current = null;
        const beatA = pendingLoopABeatRef.current;

        if (!beatA) {
          pendingLoopABeatRef.current = beat;
          setPendingLoopA({
            tick: beat.absolutePlaybackStart ?? 0,
            barNumber: upBarIdx + 1,
          });
          window.setTimeout(() => {
            if (apiRef.current !== api) return;
            if (api.playbackRange) {
              api.playbackRange = null;
              api.clearPlaybackRangeHighlight();
            }
          }, 0);
        } else {
          const barA = beatA.voice?.bar;
          const barB = beat.voice?.bar;
          const barAIdx = barA?.index ?? upBarIdx;
          const barBIdx = barB?.index ?? upBarIdx;
          const startBar = barAIdx <= barBIdx ? barA : barB;
          const endBar = barAIdx <= barBIdx ? barB : barA;
          const startBeats = startBar?.voices.find((v) => v.beats.length > 0)?.beats;
          const endBeats = endBar?.voices.find((v) => v.beats.length > 0)?.beats;
          const startBeat = startBeats?.[0] ?? (barAIdx <= barBIdx ? beatA : beat);
          const endBeat =
            endBeats?.[endBeats.length - 1] ?? (barAIdx <= barBIdx ? beat : beatA);

          pendingLoopABeatRef.current = null;
          setPendingLoopA(null);

          window.setTimeout(() => {
            if (apiRef.current !== api) return;
            if (startBeat !== endBeat) {
              try {
                api.highlightPlaybackRange(startBeat, endBeat);
                api.applyPlaybackRangeFromHighlight();
              } catch {
                const tickA = startBeat.absolutePlaybackStart ?? 0;
                const tickB =
                  (endBeat.absolutePlaybackStart ?? 0) + (endBeat.playbackDuration || 480);
                const { startTick, endTick } = buildAbPlaybackRange(tickA, tickB);
                const range = new synth.PlaybackRange();
                range.startTick = startTick;
                range.endTick = endTick;
                api.playbackRange = range;
              }
            } else {
              const tickA = startBeat.absolutePlaybackStart ?? 0;
              const tickB =
                (endBeat.absolutePlaybackStart ?? 0) + (endBeat.playbackDuration || 480);
              const { startTick, endTick } = buildAbPlaybackRange(tickA, tickB);
              const range = new synth.PlaybackRange();
              range.startTick = startTick;
              range.endTick = endTick;
              api.playbackRange = range;
            }
            api.isLooping = true;
            setIsLooping(true);
            setHasRange(true);
          }, 0);
        }
      } else {
        lastBeatTapRef.current = { barIndex: upBarIdx, timeMs: now };
      }
    });

    api.playerPositionChanged.on((args) => {
      const prev = lastTickRef.current;
      lastTickRef.current = args.currentTick;

      // Detect loop wrap when Speed Trainer is active
      if (trainerEnabledRef.current && isPlayingRef.current && prev > args.currentTick + 120) {
        const nextSpeed = computeNextTrainerSpeed(speedRef.current, trainerTarget, 0.05);
        speedRef.current = nextSpeed;
        setSpeedState(nextSpeed);
        api.playbackSpeed = nextSpeed;
        setTrainerLap((l) => l + 1);
      }
    });

    api.midiEventsPlayed.on((args) => {
      for (const ev of args.events) {
        const meta = ev as unknown as {
          isMetronome?: boolean;
          metronomeNumerator?: number;
        };
        if (meta.isMetronome) {
          const beatNum = ((meta.metronomeNumerator ?? 0) % 4) + 1;
          pulseSeqRef.current += 1;
          setVisualBeatPulse({ beat: beatNum, total: 4, seq: pulseSeqRef.current });

          if (pulseTimerRef.current !== null) {
            window.clearTimeout(pulseTimerRef.current);
          }
          pulseTimerRef.current = window.setTimeout(() => {
            setVisualBeatPulse(null);
          }, 680);
        }
      }
    });

    api.scoreLoaded.on((score) => {
      setFileError(null);
      setScoreTitle(score.title || 'Guitar Pro Tab');
      lastTickRef.current = 0;
      lastDownBeatRef.current = null;
      lastBeatTapRef.current = null;
      pendingLoopABeatRef.current = null;
      setPendingLoopA(null);
      const barChords = detectScoreBarChords(score);
      barChordsRef.current = barChords;
      setCurrentChord(barChords.get(0) ?? null);
      const parsedTracks: TabTrackInfo[] = score.tracks.map((t, idx) => {
        const mainStaff = t.staves[0];
        const tuning = mainStaff?.tuning ?? [];
        const capo = mainStaff?.capo ?? 0;
        return {
          index: idx,
          name: t.name || `Track ${idx + 1}`,
          isPercussion: Boolean(t.isPercussion),
          stringCount: tuning.length,
          tuningLabel: formatTuning(tuning, capo),
          capo,
          program: t.playbackInfo?.program ?? 25,
        };
      });
      setTracks(parsedTracks);
      const vols: Record<number, number> = {};
      score.tracks.forEach((t, idx) => {
        vols[idx] = Math.max(0, Math.min(1, (t.playbackInfo.volume ?? 16) / 16));
      });
      setTrackVolumes(vols);

      const defaultIdx = pickDefaultGuitarTrack(parsedTracks);
      setActiveTrackIndex(defaultIdx);
      activeTrackIndexRef.current = defaultIdx;
      const selectedTrack = score.tracks[defaultIdx];
      if (selectedTrack) {
        api.renderTracks([selectedTrack]);
        // Clear any stale mute/solo flags on higher channels left over from a previous score
        // before AlphaTab's loadMidiForScore() applies this score's transposition pitches.
        api.player?.resetChannelStates();
        syncTrackVolumes(api);
        applyMix(api, defaultIdx, mixModeRef.current);
      }
      onClearVfxRef.current?.();
    });

    api.activeBeatsChanged.on((args) => {
      // Only follow beats of the track chosen in the dropdown (all voices merged)
      const trackBeats = args.activeBeats.filter(
        (b) => b.voice.bar.staff.track.index === activeTrackIndexRef.current,
      );
      const beat = trackBeats[0];
      const staff =
        beat?.voice?.bar?.staff ?? api.score?.tracks[activeTrackIndexRef.current]?.staves[0];
      const mappingOptions = {
        capo: staff?.capo ?? 0,
        tuningHighToLow: staff?.tuning,
        lookaheadBeats: lookaheadModeRef.current === 'phrase' ? 5 : 1,
      };
      const merged: BeatInput | null = beat
        ? ({
            notes: trackBeats.flatMap((b) => [...b.notes]),
            nextBeat: beat.nextBeat,
          } as unknown as BeatInput)
        : null;

      if (!beat || !merged) {
        onClearVfxRef.current?.();
        return;
      }
      const tempo = api.score?.tempo || 90;
      const playSpeed = api.playbackSpeed || 1;
      const ticks = beat.playbackDuration || 480;
      const durationMs = Math.max(140, (ticks / 960) * (60000 / (tempo * playSpeed)));
      const masterBar = beat?.voice?.bar?.masterBar;
      const keyRootPc = masterBar
        ? resolveKeyRootPc(masterBar.keySignature, masterBar.keySignatureType)
        : undefined;

      beatCounterRef.current += 1;
      const vfxPayload = mapBeatToVfxPayload(
        merged,
        merged.nextBeat,
        beatCounterRef.current,
        durationMs,
        'sharp',
        keyRootPc,
        mappingOptions,
      );
      if (vfxPayload.activeNotes.some((n) => n.technique === 'slide')) {
        acousticSynth.playFretSqueak(0.45, attachedAudioCtxRef.current);
      }
      const nextChord = resolveBeatChord(beat, barChordsRef.current);
      setCurrentChord((prev) => {
        if (prev?.name === nextChord?.name && prev?.source === nextChord?.source) {
          return prev;
        }
        return nextChord;
      });
      onBeatVfxRef.current?.(vfxPayload);
    });

    api.error.on((err) => {
      setFileError(err.message || 'Không đọc được file tab này.');
    });

    if (SAMPLE_TABS[0]?.alphaTex) {
      api.tex(SAMPLE_TABS[0].alphaTex);
    }

    let resizeTimer: number | null = null;
    const handleResize = () => {
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        if (!isActiveRef.current) {
          needsRelayoutRef.current = true;
          return;
        }
        const nextScale = getTabDisplayScale(window.innerWidth);
        if (Math.abs(nextScale - appliedScaleRef.current) < 0.01) return;
        if (!api.score || isPlayingRef.current) return;
        appliedScaleRef.current = nextScale;
        api.settings.display.scale = nextScale;
        api.updateSettings();
        api.render();
      }, 180);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (resizeTimer !== null) {
        window.clearTimeout(resizeTimer);
      }
      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current);
      }
      onClearVfxRef.current?.();
      studioFxRef.current?.dispose();
      studioFxRef.current = null;
      attachedAudioCtxRef.current = null;
      api.destroy();
      apiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;
    if (!isActive) {
      if (isPlayingRef.current) {
        api.pause();
      }
      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current);
        pulseTimerRef.current = null;
      }
      setVisualBeatPulse(null);
      onClearVfxRef.current?.();
      return;
    }

    if (needsRelayoutRef.current && api.score && !isPlayingRef.current) {
      needsRelayoutRef.current = false;
      const nextScale = getTabDisplayScale(window.innerWidth);
      if (Math.abs(nextScale - appliedScaleRef.current) >= 0.01) {
        appliedScaleRef.current = nextScale;
        api.settings.display.scale = nextScale;
        api.updateSettings();
      }
      api.render();
    }
  }, [isActive]);

  const togglePlayPause = useCallback(() => {
    const api = apiRef.current;
    if (!api) return;
    ensureStudioFxAttached(api);
    api.playPause();
  }, [ensureStudioFxAttached]);

  const stop = useCallback(() => {
    lastTickRef.current = 0;
    setVisualBeatPulse(null);
    setCurrentChord(barChordsRef.current.get(0) ?? null);
    apiRef.current?.stop();
    onClearVfxRef.current?.();
  }, []);

  const setSpeed = useCallback((nextSpeed: number) => {
    setSpeedState(nextSpeed);
    if (apiRef.current) {
      apiRef.current.playbackSpeed = nextSpeed;
    }
  }, []);

  const toggleLoop = useCallback(() => {
    setIsLooping((prev) => {
      const next = !prev;
      if (apiRef.current) apiRef.current.isLooping = next;
      return next;
    });
  }, []);

  const toggleTrainer = useCallback(() => {
    setTrainerEnabled((prev) => {
      const next = !prev;
      if (next) {
        setTrainerLap(1);
        setIsLooping(true);
        if (apiRef.current) apiRef.current.isLooping = true;
        if (speedRef.current >= trainerTarget) {
          setSpeedState(0.65);
          if (apiRef.current) apiRef.current.playbackSpeed = 0.65;
        }
      }
      return next;
    });
  }, [trainerTarget]);

  const clearPlaybackRange = useCallback(() => {
    if (apiRef.current) {
      apiRef.current.playbackRange = null;
      apiRef.current.clearPlaybackRangeHighlight();
    }
    setHasRange(false);
    setPendingLoopA(null);
    pendingLoopABeatRef.current = null;
    lastDownBeatRef.current = null;
    lastBeatTapRef.current = null;
  }, []);

  const toggleCountIn = useCallback(() => {
    setCountIn((prev) => {
      const next = !prev;
      if (apiRef.current) apiRef.current.countInVolume = next ? 1 : 0;
      return next;
    });
  }, []);

  const toggleMetronome = useCallback(() => {
    setMetronome((prev) => {
      const next = !prev;
      if (apiRef.current) apiRef.current.metronomeVolume = next ? 1 : 0;
      return next;
    });
  }, []);

  const selectTrack = useCallback(
    (trackIdx: number) => {
      const api = apiRef.current;
      if (!api || !api.score) return;
      const track = api.score.tracks[trackIdx];
      if (!track) return;
      setActiveTrackIndex(trackIdx);
      activeTrackIndexRef.current = trackIdx;
      onClearVfxRef.current?.();
      api.renderTracks([track]);
      applyMix(api, trackIdx, mixModeRef.current);
    },
    [applyMix],
  );

  const setTrackVolume = useCallback((trackIdx: number, volume: number) => {
    const api = apiRef.current;
    const track = api?.score?.tracks[trackIdx];
    if (!api || !track) return;
    const v = Math.max(0, Math.min(1, volume));
    track.playbackInfo.volume = v * 16; // persists across MIDI reloads
    api.changeTrackVolume([track], v);
    setTrackVolumes((prev) => ({ ...prev, [trackIdx]: v }));
  }, []);

  const setMixMode = useCallback(
    (mode: AudioMixMode) => {
      setMixModeState(mode);
      mixModeRef.current = mode;
      savePreferences({ mixMode: mode });
      if (apiRef.current) {
        applyMix(apiRef.current, activeTrackIndexRef.current, mode);
      }
    },
    [applyMix],
  );

  const setSoundFontQuality = useCallback(async (quality: SoundFontQuality) => {
    const api = apiRef.current;
    if (!api || soundFontLoadingRef.current || quality === soundFontQualityRef.current) {
      return;
    }

    setFileError(null);
    const cached = soundFontCache[quality];
    if (cached) {
      api.loadSoundFont(cached.slice(), false);
      soundFontQualityRef.current = quality;
      setSoundFontQualityState(quality);
      return;
    }

    const base = import.meta.env.BASE_URL;
    const url =
      quality === 'hq'
        ? `${base}soundfont/MuseScore_General.sf3`
        : `${base}soundfont/sonivox.sf2`;

    soundFontLoadingRef.current = true;
    setSoundFontProgress(0);
    try {
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      let bytes: Uint8Array;
      const total = Number(res.headers.get('content-length') ?? 0);
      const reader = res.body?.getReader();
      if (reader) {
        const chunks: Uint8Array[] = [];
        let received = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            received += value.byteLength;
            if (total > 0) {
              setSoundFontProgress(Math.min(100, Math.round((received / total) * 100)));
            }
          }
        }
        bytes = new Uint8Array(received);
        let offset = 0;
        for (const chunk of chunks) {
          bytes.set(chunk, offset);
          offset += chunk.byteLength;
        }
      } else {
        bytes = new Uint8Array(await res.arrayBuffer());
      }

      soundFontCache[quality] = bytes;
      if (apiRef.current === api) {
        api.loadSoundFont(bytes.slice(), false);
        soundFontQualityRef.current = quality;
        setSoundFontQualityState(quality);
      }
    } catch {
      setFileError('Không tải được bộ âm thanh HQ. Đang giữ bộ âm thanh hiện tại.');
    } finally {
      soundFontLoadingRef.current = false;
      setSoundFontProgress(null);
    }
  }, []);

  const loadSample = useCallback(async (sampleId: string) => {
    const sample = SAMPLE_TABS.find((s) => s.id === sampleId);
    const api = apiRef.current;
    if (!sample || !api) return;
    const reqId = ++sampleRequestIdRef.current;
    setActiveSampleId(sampleId);
    setFileError(null);
    lastTickRef.current = 0;
    api.stop();

    if (sample.fileUrl) {
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}${sample.fileUrl}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buffer = await res.arrayBuffer();
        if (sampleRequestIdRef.current !== reqId || apiRef.current !== api) return;
        const loaded = api.load(new Uint8Array(buffer));
        if (!loaded) {
          setFileError(`Không thể đọc bài mẫu "${sample.title}".`);
        }
      } catch {
        if (sampleRequestIdRef.current === reqId) {
          setFileError(`Không tải được bài mẫu "${sample.title}".`);
        }
      }
      return;
    }

    if (sample.alphaTex) {
      api.tex(sample.alphaTex);
    }
  }, []);

  const loadFile = useCallback(async (file: File) => {
    const api = apiRef.current;
    if (!api) return;
    const reqId = ++sampleRequestIdRef.current;
    setFileError(null);
    const dot = file.name.lastIndexOf('.');
    const ext = dot >= 0 ? file.name.slice(dot + 1).toLowerCase() : '';
    if (ext && !SUPPORTED_TAB_EXTENSIONS.has(ext)) {
      setFileError(
        `Định dạng "${file.name}" không được hỗ trợ. Hãy chọn file Guitar Pro (.gp, .gp3–.gp5, .gpx) hoặc MusicXML.`,
      );
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      if (sampleRequestIdRef.current !== reqId || apiRef.current !== api) return;
      lastTickRef.current = 0;
      api.stop();
      const loaded = api.load(new Uint8Array(buffer));
      if (!loaded) {
        setFileError('Không thể đọc file Guitar Pro này. Hãy thử file .gp, .gp5 hoặc .gpx.');
        return;
      }
      setActiveSampleId('custom');
    } catch {
      if (sampleRequestIdRef.current === reqId) {
        setFileError('Không thể đọc file Guitar Pro này. Hãy thử file .gp, .gp5 hoặc .gpx.');
      }
    }
  }, []);

  const setTabTheme = useCallback((theme: TabTheme) => {
    setTabThemeState(theme);
    savePreferences({ tabTheme: theme });
    const api = apiRef.current;
    if (!api) return;
    const raw = theme === 'dark' ? DARK_RESOURCES : LIGHT_RESOURCES;
    const r = api.settings.display.resources;
    r.staffLineColor = model.Color.fromJson(raw.staffLineColor)!;
    r.barSeparatorColor = model.Color.fromJson(raw.barSeparatorColor)!;
    r.barNumberColor = model.Color.fromJson(raw.barNumberColor)!;
    r.mainGlyphColor = model.Color.fromJson(raw.mainGlyphColor)!;
    r.secondaryGlyphColor = model.Color.fromJson(raw.secondaryGlyphColor)!;
    r.scoreInfoColor = model.Color.fromJson(raw.scoreInfoColor)!;
    api.updateSettings();
    api.render();
  }, []);

  const setNoteLabelMode = useCallback((mode: TabNoteLabelMode) => {
    setNoteLabelModeState(mode);
    savePreferences({ noteLabelMode: mode });
  }, []);

  const setTabLayoutMode = useCallback((mode: TabLayoutMode) => {
    setTabLayoutModeState(mode);
    tabLayoutModeRef.current = mode;
    savePreferences({ tabLayoutMode: mode });
    const api = apiRef.current;
    if (!api) return;
    api.settings.display.layoutMode =
      mode === 'strip' ? LayoutMode.Horizontal : LayoutMode.Page;
    api.settings.display.staveProfile =
      mode === 'strip' ? StaveProfile.Tab : StaveProfile.Default;
    api.settings.player.scrollOffsetX = mode === 'strip' ? -120 : 0;
    api.updateSettings();
    if (api.score) {
      api.render();
    }
  }, []);

  const setLookaheadMode = useCallback((mode: TabLookaheadMode) => {
    setLookaheadModeState(mode);
    lookaheadModeRef.current = mode;
    savePreferences({ lookaheadMode: mode });
  }, []);

  const activeTrack = tracks[activeTrackIndex] ?? null;

  return {
    sheetRef,
    scrollRef,
    isReady,
    isPlaying,
    speed,
    isLooping,
    hasRange,
    pendingLoopA,
    countIn,
    metronome,
    trainerEnabled,
    trainerTarget,
    trainerLap,
    visualBeatPulse,
    mixMode,
    soundFontQuality,
    soundFontProgress,
    tabTheme,
    noteLabelMode,
    tabLayoutMode,
    lookaheadMode,
    currentChord,
    tracks,
    activeTrackIndex,
    activeTrack,
    trackVolumes,
    setTrackVolume,
    activeSampleId,
    scoreTitle,
    fileError,
    togglePlayPause,
    stop,
    setSpeed,
    toggleLoop,
    toggleTrainer,
    clearPlaybackRange,
    toggleCountIn,
    toggleMetronome,
    selectTrack,
    setMixMode,
    setSoundFontQuality,
    loadSample,
    loadFile,
    setTabTheme,
    setNoteLabelMode,
    setTabLayoutMode,
    setLookaheadMode,
  };
}
