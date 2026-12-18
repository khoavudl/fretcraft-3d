import { useCallback, useEffect, useRef, useState } from 'react';
import { Focus } from 'lucide-react';
import { FretboardCanvas } from '@/features/fretboard-3d';
import {
  ControlDock,
  JamDock,
  TopNavBar,
  useLearningState,
} from '@/features/learning-hud';
import {
  LessonRunner,
  PathMapView,
  useLearningPath,
} from '@/features/learning-path';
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
  const [appMode, setAppMode] = useState<AppMode>('tab');
  const [hasOpenedTab, setHasOpenedTab] = useState(true);
  const defaultSplitPct =
    typeof window !== 'undefined' && window.innerWidth <= 768 ? 42 : 50;
  const [splitPct, setSplitPct] = useState(defaultSplitPct);
  const pageSplitPctRef = useRef(defaultSplitPct);
  const lastLayoutModeRef = useRef<TabLayoutMode>('page');
  const [tabHudState, setTabHudState] = useState<TabStudioHudState | null>(null);
  const [tabCapoFret, setTabCapoFret] = useState(0);
  const [followHand, setFollowHand] = useState(false);
  const spaceOverrideRef = useRef<(() => void) | null>(null);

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
    isJamActive: appMode === 'jam',
    isLookupActive: appMode === 'lookup',
    onSpaceOverride: () => {
      if (appMode === 'tab') spaceOverrideRef.current?.();
    },
  });

  const learningPath = useLearningPath({
    isActive: appMode === 'path',
    onVibrateString: learning.vibrateString,
    onForceCameraPreset: learning.setCameraPreset,
  });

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
    appMode === 'path'
      ? learningPath.overlay
      : appMode === 'tab'
        ? EMPTY_TAB_OVERLAY
        : learning.overlay;
  const activeLabelMode =
    appMode === 'jam'
      ? learning.state.labelMode === 'finger'
        ? 'note'
        : learning.state.labelMode
      : appMode === 'lookup'
        ? learning.state.labelMode
        : appMode === 'path' && learningPath.step === 'concept' && learningPath.session?.kind === 'lesson'
          ? learningPath.session.lesson.concept.overlayState.labelMode ?? 'note'
          : 'note';
  const activeFretClick =
    appMode === 'path' ? learningPath.handleFretClick : learning.handleFretClick;
  const activeReadout = learning.hoveredInfo ?? learning.lastPlucked;

  const activeSessionTitle = learningPath.session
    ? learningPath.session.kind === 'lesson'
      ? learningPath.session.lesson.title
      : learningPath.session.title
    : '';
  const activeSessionSubtitle = learningPath.session
    ? learningPath.session.kind === 'lesson'
      ? learningPath.session.lesson.subtitle
      : learningPath.session.drill.instruction
    : '';
  const activeDrillConfig = learningPath.session
    ? learningPath.session.kind === 'lesson'
      ? learningPath.session.lesson.drill
      : learningPath.session.drill
    : null;

  return (
    <main
      className={`app-shell ${appMode === 'tab' ? 'is-split' : ''}`}
      data-theme={learning.studioTheme}
    >
      <div
        className="guitar-stage-pane"
        style={appMode === 'tab' ? { height: `${splitPct}%` } : undefined}
      >
        <FretboardCanvas
          overlay={activeOverlay}
          labelMode={activeLabelMode}
          cameraPreset={learning.state.cameraPreset}
          studioTheme={learning.studioTheme}
          capoFret={appMode === 'tab' ? tabCapoFret : 0}
          followHand={appMode === 'tab' && followHand}
          onFretClick={activeFretClick}
          onFretHover={
            appMode === 'jam' || appMode === 'lookup'
              ? learning.handleFretHover
              : undefined
          }
          onFollowHandAutoPause={() => setFollowHand(false)}
          onSceneReady={learning.handleSceneReady}
        />

        <TopNavBar
          appMode={appMode}
          stage={learning.state.stage}
          cameraPreset={learning.state.cameraPreset}
          studioTheme={learning.studioTheme}
          hudHidden={learning.state.hudHidden}
          onSelectAppMode={handleSelectAppMode}
          onSelectStage={learning.setStage}
          onSelectCamera={learning.setCameraPreset}
          onToggleStudioTheme={learning.toggleStudioTheme}
          onToggleHud={learning.toggleHudHidden}
        />

        {!learning.state.hudHidden &&
          appMode === 'jam' &&
          learning.jamLoopPlaying &&
          learning.jamTick && (
            <div
              className={`jam-stage-hero is-${learning.jamTick.currentChord.quality}`}
              aria-live="polite"
            >
              <div className="jam-hero-chord-row">
                <span className="jam-hero-chord">
                  {learning.jamTick.isCountIn
                    ? `${learning.jamTick.beatInBar + 1}`
                    : learning.jamTick.currentChord.label}
                </span>
                {!learning.jamTick.isCountIn && (
                  <span className="jam-hero-next">
                    → {learning.jamTick.nextChord.label}
                  </span>
                )}
              </div>
              <div
                className={`jam-eq-bars ${learning.jamTick.beatInBar % 2 === 0 ? 'is-kick' : 'is-snare'}`}
                aria-hidden="true"
              >
                <span />
                <span />
                <span />
                <span />
                <span />
                <span />
                <span />
                <span />
              </div>
            </div>
          )}

        {!learning.state.hudHidden && appMode === 'jam' && (
          <div className="bottom-hud-stack">
            <JamDock
              subMode={learning.jamSubMode}
              activeExerciseId={learning.activeJamExerciseId}
              loopPlaying={learning.jamLoopPlaying}
              presetId={learning.jamPresetId}
              bpm={learning.jamBpm}
              style={learning.jamStyle}
              positionLock={learning.jamPositionLock}
              fretWindow={learning.jamFretWindow}
              colorTones={learning.state.colorTones ?? 'none'}
              labelMode={
                learning.state.labelMode === 'finger' ? 'note' : learning.state.labelMode
              }
              tick={learning.jamTick}
              barsDone={learning.jamBarsDone}
              activeStepIndex={learning.jamActiveStepIndex}
              leadAudioEnabled={learning.jamLeadAudioEnabled}
              leadTone={learning.jamLeadTone}
              rhythmEnabled={learning.jamRhythmEnabled}
              activeNote={activeReadout}
              onSubModeChange={learning.setJamSubMode}
              onSelectExercise={learning.selectJamExercise}
              onToggleLoop={learning.toggleJamLoop}
              onSelectPreset={learning.selectJamPreset}
              onChangeBpm={learning.changeJamBpm}
              onChangeStyle={learning.changeJamStyle}
              onTogglePositionLock={learning.setJamPositionLock}
              onChangeFretWindow={learning.setJamFretWindow}
              onColorTonesChange={learning.setColorTones}
              onLabelModeChange={learning.setLabelMode}
              onToggleLeadAudio={() =>
                learning.setJamLeadAudioEnabled((prev) => !prev)
              }
              onLeadToneChange={learning.setJamLeadTone}
              onToggleRhythm={learning.toggleJamRhythm}
              onAuditionNote={learning.auditionJamNote}
            />
          </div>
        )}

        {!learning.state.hudHidden && appMode === 'lookup' && (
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
              onTriadStringSetChange={learning.setTriadStringSet}
              onPentatonicModeChange={learning.setPentatonicMode}
              onPentatonicBoxChange={learning.setPentatonicBox}
              onShowCagedOnPentaChange={learning.setShowCagedOnPenta}
              onCombinedModeChange={learning.setCombinedMode}
              onShowChordTonesInCombinedChange={learning.setShowChordTonesInCombined}
              onColorTonesChange={learning.setColorTones}
              onStrum={learning.triggerStrum}
              onArpeggio={learning.triggerArpeggio}
            />
          </div>
        )}

        {!learning.state.hudHidden && appMode === 'path' && !learningPath.session && (
          <PathMapView
            progress={learningPath.progress}
            summary={learningPath.summary}
            onSelectInputMode={learningPath.setInputMode}
            onStartLesson={learningPath.startLesson}
            onStartDailyReview={learningPath.startDailyReview}
            onStartSkipTest={learningPath.startUnitSkipTest}
          />
        )}

        {!learning.state.hudHidden &&
          appMode === 'path' &&
          learningPath.session &&
          activeDrillConfig && (
            <div className="bottom-hud-stack">
              <LessonRunner
                title={activeSessionTitle}
                subtitle={activeSessionSubtitle}
                isLesson={learningPath.session.kind === 'lesson'}
                lesson={
                  learningPath.session.kind === 'lesson'
                    ? learningPath.session.lesson
                    : undefined
                }
                drillConfig={activeDrillConfig}
                step={learningPath.step}
                inputMode={learningPath.progress.inputMode}
                handsFreeSeconds={learningPath.progress.handsFreeSeconds}
                handsFreePaused={learningPath.handsFreePaused}
                handsFreeCountdown={learningPath.handsFreeCountdown}
                micActive={learningPath.micActive}
                micError={learningPath.micError}
                micLiveNote={learningPath.micLiveNote}
                question={learningPath.question}
                questionIndex={learningPath.questionIndex}
                feedback={learningPath.feedback}
                revealAnswer={learningPath.revealAnswer}
                jamPlaying={learningPath.jamPlaying}
                jamBpm={learningPath.jamBpm}
                jamTick={learningPath.jamTick}
                jamBarsDone={learningPath.jamBarsDone}
                drillStats={learningPath.drillStats}
                nextLessonId={learningPath.nextLessonId}
                onExit={learningPath.exitSession}
                onSelectInputMode={learningPath.setInputMode}
                onHandsFreeSecondsChange={learningPath.setHandsFreeSeconds}
                onPlayConceptSample={learningPath.playConceptSample}
                onStartDrill={learningPath.startDrillPhase}
                onReplayDrillAudio={learningPath.replayDrillAudio}
                onToggleHandsFreePause={learningPath.toggleHandsFreePause}
                onSkipQuestion={learningPath.skipDrillQuestion}
                onAnswerPitchClass={learningPath.handleAnswerPitchClass}
                onAdvanceToJam={learningPath.advanceToJamStep}
                onToggleJamLoop={learningPath.handleToggleJamLoop}
                onChangeJamBpm={learningPath.handleChangeJamBpm}
                onFinishToSummary={learningPath.finishLessonToSummary}
                onStartNextLesson={learningPath.startLesson}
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
