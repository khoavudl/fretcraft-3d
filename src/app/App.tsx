import { useCallback, useEffect, useRef, useState } from 'react';
import { Focus } from 'lucide-react';
import { FretboardCanvas } from '@/features/fretboard-3d';
import {
  ControlDock,
  TopNavBar,
  useLearningState,
} from '@/features/learning-hud';
import { QuizDock, usePracticeQuiz } from '@/features/practice-quiz';
import {
  CountInOverlay,
  LiveChordCard,
  TabSheetView,
  TabTransportBar,
  useTabPlayer,
  type DetectedChord,
  type VisualBeatPulse,
} from '@/features/tab-player';
import type {
  AppMode,
  FretboardOverlay,
  TabBeatVfxPayload,
  TabLayoutMode,
  TabNoteLabelMode,
} from '@/shared';

const EMPTY_TAB_OVERLAY: FretboardOverlay = {
  markers: [],
  mutedStrings: [],
  barres: [],
  techniqueArcs: [],
};

interface TabStudioHudState {
  pulse: VisualBeatPulse | null;
  trainerEnabled: boolean;
  speed: number;
  trainerTarget: number;
  trainerLap: number;
  currentChord: DetectedChord | null;
}

interface TabWorkspaceProps {
  isActive: boolean;
  onBeatVfx: (payload: TabBeatVfxPayload) => void;
  onLabelModeChange: (mode: TabNoteLabelMode) => void;
  onCapoChange: (capoFret: number) => void;
  onLayoutModeChange: (mode: TabLayoutMode) => void;
  onClearVfx: () => void;
  onHudStateChange: (hud: TabStudioHudState | null) => void;
  spaceHandlerRef: React.MutableRefObject<(() => void) | null>;
}

function TabWorkspace({
  isActive,
  onBeatVfx,
  onLabelModeChange,
  onCapoChange,
  onLayoutModeChange,
  onClearVfx,
  onHudStateChange,
  spaceHandlerRef,
}: TabWorkspaceProps) {
  const tabPlayer = useTabPlayer({
    isActive,
    onBeatVfx,
    onClearVfx,
  });

  useEffect(() => {
    onLabelModeChange(tabPlayer.noteLabelMode);
  }, [onLabelModeChange, tabPlayer.noteLabelMode]);

  const activeCapo = tabPlayer.activeTrack?.capo ?? 0;
  useEffect(() => {
    onCapoChange(activeCapo);
  }, [onCapoChange, activeCapo]);

  useEffect(() => {
    onLayoutModeChange(tabPlayer.tabLayoutMode);
  }, [onLayoutModeChange, tabPlayer.tabLayoutMode]);

  useEffect(() => {
    onHudStateChange({
      pulse: tabPlayer.visualBeatPulse,
      trainerEnabled: tabPlayer.trainerEnabled,
      speed: tabPlayer.speed,
      trainerTarget: tabPlayer.trainerTarget,
      trainerLap: tabPlayer.trainerLap,
      currentChord: tabPlayer.currentChord,
    });
  }, [
    onHudStateChange,
    tabPlayer.currentChord,
    tabPlayer.speed,
    tabPlayer.trainerEnabled,
    tabPlayer.trainerLap,
    tabPlayer.trainerTarget,
    tabPlayer.visualBeatPulse,
  ]);

  useEffect(() => {
    spaceHandlerRef.current = tabPlayer.togglePlayPause;
    return () => {
      spaceHandlerRef.current = null;
      onCapoChange(0);
      onHudStateChange(null);
    };
  }, [onCapoChange, onHudStateChange, spaceHandlerRef, tabPlayer.togglePlayPause]);

  return (
    <div
      className={`tab-workspace-pane ${isActive ? '' : 'is-hidden'} ${
        tabPlayer.tabLayoutMode === 'strip' ? 'is-strip-workspace' : ''
      }`}
      aria-hidden={!isActive}
    >
      <TabTransportBar
        isReady={tabPlayer.isReady}
        isPlaying={tabPlayer.isPlaying}
        speed={tabPlayer.speed}
        isLooping={tabPlayer.isLooping}
        hasRange={tabPlayer.hasRange}
        countIn={tabPlayer.countIn}
        metronome={tabPlayer.metronome}
        trainerEnabled={tabPlayer.trainerEnabled}
        mixMode={tabPlayer.mixMode}
        soundFontQuality={tabPlayer.soundFontQuality}
        soundFontProgress={tabPlayer.soundFontProgress}
        tabTheme={tabPlayer.tabTheme}
        noteLabelMode={tabPlayer.noteLabelMode}
        tabLayoutMode={tabPlayer.tabLayoutMode}
        lookaheadMode={tabPlayer.lookaheadMode}
        tracks={tabPlayer.tracks}
        activeTrackIndex={tabPlayer.activeTrackIndex}
        activeTrack={tabPlayer.activeTrack}
        trackVolumes={tabPlayer.trackVolumes}
        onTrackVolumeChange={tabPlayer.setTrackVolume}
        activeSampleId={tabPlayer.activeSampleId}
        onTogglePlay={tabPlayer.togglePlayPause}
        onStop={tabPlayer.stop}
        onSpeedChange={tabPlayer.setSpeed}
        onToggleLoop={tabPlayer.toggleLoop}
        onToggleTrainer={tabPlayer.toggleTrainer}
        onClearRange={tabPlayer.clearPlaybackRange}
        onToggleCountIn={tabPlayer.toggleCountIn}
        onToggleMetronome={tabPlayer.toggleMetronome}
        onSelectTrack={tabPlayer.selectTrack}
        onMixModeChange={tabPlayer.setMixMode}
        onSoundFontQualityChange={tabPlayer.setSoundFontQuality}
        onSelectSample={tabPlayer.loadSample}
        onFileOpen={tabPlayer.loadFile}
        onThemeChange={tabPlayer.setTabTheme}
        onNoteLabelModeChange={tabPlayer.setNoteLabelMode}
        onTabLayoutModeChange={tabPlayer.setTabLayoutMode}
        onLookaheadModeChange={tabPlayer.setLookaheadMode}
      />
      <TabSheetView
        sheetRef={tabPlayer.sheetRef}
        scrollRef={tabPlayer.scrollRef}
        tabTheme={tabPlayer.tabTheme}
        tabLayoutMode={tabPlayer.tabLayoutMode}
        fileError={tabPlayer.fileError}
        pendingLoopA={tabPlayer.pendingLoopA}
        onCancelPendingA={tabPlayer.clearPlaybackRange}
        onFileDrop={tabPlayer.loadFile}
      />
    </div>
  );
}

export function App() {
  const [appMode, setAppMode] = useState<AppMode>('explore');
  const [hasOpenedTab, setHasOpenedTab] = useState(false);
  const defaultSplitPct =
    typeof window !== 'undefined' && window.innerWidth <= 768 ? 42 : 50;
  const [splitPct, setSplitPct] = useState(defaultSplitPct);
  const pageSplitPctRef = useRef(defaultSplitPct);
  const lastLayoutModeRef = useRef<TabLayoutMode>('page');
  const [tabHudState, setTabHudState] = useState<TabStudioHudState | null>(null);
  const [tabCapoFret, setTabCapoFret] = useState(0);
  const [followHand, setFollowHand] = useState(false);
  const spaceOverrideRef = useRef<(() => void) | null>(null);
  const quizReplayRef = useRef<(() => void) | null>(null);

  const handleLayoutModeChange = useCallback((mode: TabLayoutMode) => {
    if (lastLayoutModeRef.current === mode) return;
    lastLayoutModeRef.current = mode;
    if (mode === 'strip') {
      const stripSplit =
        typeof window !== 'undefined' && window.innerWidth <= 768 ? 66 : 68;
      setSplitPct((cur) => {
        pageSplitPctRef.current = cur;
        return stripSplit;
      });
    } else {
      setSplitPct(pageSplitPctRef.current);
    }
  }, []);

  const handleSelectAppMode = useCallback((mode: AppMode) => {
    if (mode === 'tab') {
      setHasOpenedTab(true);
    }
    setAppMode(mode);
  }, []);

  const learning = useLearningState({
    isExploreActive: appMode === 'explore',
    onSpaceOverride: () => {
      if (appMode === 'quiz') quizReplayRef.current?.();
      else if (appMode === 'tab') spaceOverrideRef.current?.();
    },
  });

  const quiz = usePracticeQuiz(appMode === 'quiz', learning.vibrateString);
  quizReplayRef.current = quiz.replayQuestionAudio;

  const startDragResize = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const onMove = (ev: PointerEvent) => {
      const pct = (ev.clientY / window.innerHeight) * 100;
      const clamped = Math.max(26, Math.min(78, pct));
      setSplitPct(clamped);
      if (lastLayoutModeRef.current === 'page') {
        pageSplitPctRef.current = clamped;
      }
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
  }, []);

  const activeOverlay =
    appMode === 'quiz'
      ? quiz.overlay
      : appMode === 'tab'
        ? EMPTY_TAB_OVERLAY
        : learning.overlay;
  const activeLabelMode = appMode === 'explore' ? learning.state.labelMode : 'note';
  const activeFretClick =
    appMode === 'quiz' ? quiz.handleFretClick : learning.handleFretClick;
  const activeReadout = learning.hoveredInfo ?? learning.lastPlucked;

  return (
    <main className={`app-shell ${appMode === 'tab' ? 'is-split' : ''}`}>
      <div
        className="guitar-stage-pane"
        style={appMode === 'tab' ? { height: `${splitPct}%` } : undefined}
      >
        <FretboardCanvas
          overlay={activeOverlay}
          labelMode={activeLabelMode}
          cameraPreset={learning.state.cameraPreset}
          capoFret={appMode === 'tab' ? tabCapoFret : 0}
          followHand={appMode === 'tab' && followHand}
          onFretClick={activeFretClick}
          onFretHover={appMode === 'explore' ? learning.handleFretHover : undefined}
          onFollowHandAutoPause={() => setFollowHand(false)}
          onSceneReady={learning.handleSceneReady}
        />

        <TopNavBar
          appMode={appMode}
          stage={learning.state.stage}
          quizLevel={quiz.settings.level}
          cameraPreset={learning.state.cameraPreset}
          hudHidden={learning.state.hudHidden}
          onSelectAppMode={handleSelectAppMode}
          onSelectStage={learning.setStage}
          onSelectQuizLevel={quiz.setLevel}
          onSelectCamera={learning.setCameraPreset}
          onToggleHud={learning.toggleHudHidden}
        />

        {!learning.state.hudHidden && appMode === 'explore' && (
          <div className="bottom-hud-stack">
            <ControlDock
              state={learning.state}
              tip={learning.theoryTip}
              activeNote={activeReadout}
              onRootChange={learning.setRootPc}
              onQualityChange={learning.setQuality}
              onAccidentalChange={learning.setAccidentalMode}
              onLabelModeChange={learning.setLabelMode}
              onFretRangeChange={learning.setFretRange}
              onNaturalsOnlyChange={learning.setNaturalsOnly}
              onShowOctaveLinksChange={learning.setShowOctaveLinks}
              onVoicingGroupChange={learning.setVoicingGroup}
              onTriadInversionChange={learning.setTriadInversion}
              onPentatonicModeChange={learning.setPentatonicMode}
              onPentatonicBoxChange={learning.setPentatonicBox}
              onShowCagedOnPentaChange={learning.setShowCagedOnPenta}
              onCombinedModeChange={learning.setCombinedMode}
              onShowChordTonesInCombinedChange={learning.setShowChordTonesInCombined}
              onStrum={learning.triggerStrum}
              onArpeggio={learning.triggerArpeggio}
            />
          </div>
        )}

        {!learning.state.hudHidden && appMode === 'quiz' && (
          <div className="bottom-hud-stack">
            <QuizDock
              settings={quiz.settings}
              question={quiz.question}
              feedback={quiz.feedback}
              showHint={quiz.showHint}
              stats={quiz.stats}
              heatmap={quiz.heatmap}
              onAnswerPitchClass={quiz.handleAnswerPitchClass}
              onReplayAudio={quiz.replayQuestionAudio}
              onSkip={quiz.skipQuestion}
              onToggleHint={quiz.toggleHint}
              onResetHeatmap={quiz.resetHeatmap}
              onFretPresetChange={quiz.setFretPreset}
              onToggleString={quiz.toggleString}
              onStringPreset={quiz.setStringPreset}
              onNaturalsOnlyChange={quiz.setNaturalsOnly}
            />
          </div>
        )}
        {!learning.state.hudHidden && appMode === 'tab' && (
          <>
            {tabHudState?.currentChord && (
              <LiveChordCard chord={tabHudState.currentChord} />
            )}
            <button
              type="button"
              className={`stage-follow-btn ${followHand ? 'is-active' : ''}`}
              onClick={() => setFollowHand((v) => !v)}
              aria-pressed={followHand}
              title={
                followHand
                  ? 'Tắt camera tự trượt theo thế tay'
                  : 'Bật camera tự trượt mượt theo vùng ngăn đang đánh'
              }
            >
              <Focus size={13} />
              <span>Theo tay</span>
            </button>
            {tabHudState && (
              <CountInOverlay
                pulse={tabHudState.pulse}
                trainerEnabled={tabHudState.trainerEnabled}
                speed={tabHudState.speed}
                trainerTarget={tabHudState.trainerTarget}
                trainerLap={tabHudState.trainerLap}
              />
            )}
          </>
        )}
      </div>

      {appMode === 'tab' && (
        <div
          className="split-divider"
          onPointerDown={startDragResize}
          role="separator"
          aria-orientation="horizontal"
          title="Kéo lên/xuống để chỉnh tỷ lệ Đàn 3D và Tab"
        >
          <span className="split-handle" />
        </div>
      )}

      {hasOpenedTab && (
        <TabWorkspace
          isActive={appMode === 'tab'}
          onBeatVfx={learning.triggerTabBeat}
          onLabelModeChange={learning.setTabLabelMode}
          onCapoChange={setTabCapoFret}
          onLayoutModeChange={handleLayoutModeChange}
          onClearVfx={learning.clearTabVfx}
          onHudStateChange={setTabHudState}
          spaceHandlerRef={spaceOverrideRef}
        />
      )}
    </main>
  );
}
