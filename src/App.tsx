import { Pin } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExpressionsStep } from './components/ExpressionsStep';
import { FinalStep } from './components/FinalStep';
import { SceneStyleStep } from './components/SceneStyleStep';
import { StoryboardStep } from './components/StoryboardStep';
import { VideoStep } from './components/VideoStep';
import {
  cloneFixedStoryboardBeats,
  cloneFixedVoiceClips,
  FIXED_STORYBOARD_BEATS,
  FIXED_VOICE_CLIPS,
  PALETTE_OPTIONS,
  SAMPLE_EXPRESSIONS,
  SAMPLE_SCENE,
} from './constants/presets';
import type {
  BeatAudioClip,
  BeatId,
  ExpressionItem,
  PinnedFilmRecord,
  SceneConfig,
  StepId,
  StoryboardBeat,
} from './types';
import {
  clearPinnedFilmLocal,
  clearPinnedFilmRemote,
  loadPinnedFilmLocal,
  loadPinnedFilmRemote,
  savePinnedFilmLocal,
  savePinnedFilmRemote,
} from './utils/filmStorage';
import { safeFetchJson } from './utils/apiClient';
import { compile30SecondVideo } from './utils/videoCompiler';

const STEP_LABELS: { id: StepId; label: string }[] = [
  { id: 1, label: '1. Expressions' },
  { id: 2, label: '2. Scene' },
  { id: 3, label: '3. Storyboard' },
  { id: 4, label: '4. Video' },
  { id: 5, label: '5. Final' },
];

export default function App() {
  const [step, setStep] = useState<StepId>(1);
  const [maxUnlockedStep, setMaxUnlockedStep] = useState<StepId>(2);

  const [expressions, setExpressions] = useState<ExpressionItem[]>(SAMPLE_EXPRESSIONS);
  const [scene, setScene] = useState<SceneConfig>(SAMPLE_SCENE);
  const [beats, setBeats] = useState<StoryboardBeat[]>(() => cloneFixedStoryboardBeats());
  const [clips, setClips] = useState<BeatAudioClip[]>(() => cloneFixedVoiceClips());

  const [isGeneratingStoryboard, setIsGeneratingStoryboard] = useState(false);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [audioProgressLabel, setAudioProgressLabel] = useState('');
  const [isCompilingVideo, setIsCompilingVideo] = useState(false);
  const [compileProgressSec, setCompileProgressSec] = useState(0);

  const [compiledVideoUrl, setCompiledVideoUrl] = useState<string | null>(null);
  const [compiledMimeType, setCompiledMimeType] = useState<string>('video/webm');
  const [creditName, setCreditName] = useState('Minseo Seo');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [pinnedFilm, setPinnedFilm] = useState<PinnedFilmRecord | null>(null);
  const [isHydratingPinned, setIsHydratingPinned] = useState(true);
  const [isSavingPin, setIsSavingPin] = useState(false);
  const [isTranslatingKorean, setIsTranslatingKorean] = useState(false);
  const [isBgmEnabled, setIsBgmEnabled] = useState(true);
  const [compiledHasBgm, setCompiledHasBgm] = useState(false);

  const compiledUrlRef = useRef<string | null>(null);
  const compiledBlobRef = useRef<Blob | null>(null);
  const translatingRef = useRef(false);
  const beatsRef = useRef<StoryboardBeat[]>([]);
  const pinnedFilmRef = useRef<PinnedFilmRecord | null>(null);

  useEffect(() => {
    beatsRef.current = beats;
  }, [beats]);

  useEffect(() => {
    pinnedFilmRef.current = pinnedFilm;
  }, [pinnedFilm]);

  useEffect(() => {
    return () => {
      if (compiledUrlRef.current) {
        URL.revokeObjectURL(compiledUrlRef.current);
      }
    };
  }, []);

  const clearCompiledVideo = useCallback(() => {
    if (compiledUrlRef.current) {
      URL.revokeObjectURL(compiledUrlRef.current);
      compiledUrlRef.current = null;
    }
    compiledBlobRef.current = null;
    setCompiledVideoUrl(null);
  }, []);

  const applyFilmRecord = useCallback(
    (record: PinnedFilmRecord) => {
      clearCompiledVideo();
      const matchesFixedScript =
        record.beats.length === FIXED_STORYBOARD_BEATS.length &&
        record.beats.every(
          (b, idx) => b.subtitles === FIXED_STORYBOARD_BEATS[idx].subtitles,
        );
      const keepCustomEdits =
        Boolean(record.hasCustomScriptEdits) &&
        record.beats.length === FIXED_STORYBOARD_BEATS.length;

      setExpressions(record.expressions);
      setScene(record.scene);
      setBeats(
        keepCustomEdits
          ? record.beats.map((b) => ({
              ...b,
              usedExpressions: [...b.usedExpressions],
              visualCue: { ...b.visualCue },
            }))
          : cloneFixedStoryboardBeats(),
      );
      setClips(
        keepCustomEdits && record.clips.length === FIXED_VOICE_CLIPS.length
          ? record.clips.map((c) => ({ ...c }))
          : cloneFixedVoiceClips(),
      );
      setCreditName(record.creditName || 'Minseo Seo');
      setCompiledMimeType(record.compiledMimeType || 'video/webm');
      if (record.compiledBlob && (matchesFixedScript || keepCustomEdits) && record.hasBgm) {
        const blobUrl = URL.createObjectURL(record.compiledBlob);
        compiledBlobRef.current = record.compiledBlob;
        compiledUrlRef.current = blobUrl;
        setCompiledVideoUrl(blobUrl);
        setCompiledHasBgm(true);
      } else {
        setCompiledHasBgm(false);
      }
      setMaxUnlockedStep(5);
      setStep(5);
      setErrorMessage(null);
    },
    [clearCompiledVideo],
  );

  const ensureKoreanTranslations = useCallback(
    async (
      targetBeats?: StoryboardBeat[],
      pinRecordOverride?: PinnedFilmRecord | null,
    ) => {
      const sourceBeats = targetBeats ?? beatsRef.current;
      if (sourceBeats.length === 0 || translatingRef.current) return;

      const missing = sourceBeats.filter(
        (b) => b.subtitles.trim().length > 0 && !b.koreanTranslation?.trim(),
      );
      if (missing.length === 0) return;

      translatingRef.current = true;
      setIsTranslatingKorean(true);
      try {
        const data = await safeFetchJson<{ translations: Record<string, string> }>(
          '/api/storyboard/translate-korean',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              beats: missing.map((b) => ({ id: b.id, subtitles: b.subtitles })),
            }),
          },
          'Could not translate English subtitles into Korean.',
        );

        const translations = data.translations || {};
        if (Object.keys(translations).length === 0) return;

        const applyTranslations = (list: StoryboardBeat[]) =>
          list.map((b) =>
            translations[b.id]
              ? { ...b, koreanTranslation: translations[b.id] }
              : b,
          );

        setBeats((prev) => applyTranslations(prev));

        const basePinned = pinRecordOverride ?? pinnedFilmRef.current;
        if (basePinned && basePinned.beats.length > 0) {
          const updatedRecord: PinnedFilmRecord = {
            ...basePinned,
            beats: applyTranslations(basePinned.beats),
          };
          setPinnedFilm(updatedRecord);
          await savePinnedFilmLocal(updatedRecord);
          try {
            await savePinnedFilmRemote(updatedRecord);
          } catch (syncErr) {
            console.warn('Could not sync Korean translations to remote pin:', syncErr);
          }
        }
      } catch (err) {
        console.warn('Could not translate English subtitles into Korean:', err);
      } finally {
        translatingRef.current = false;
        setIsTranslatingKorean(false);
      }
    },
    [],
  );

  // Restore saved & pinned film on launch so it stays fixed across refreshes
  useEffect(() => {
    let cancelled = false;
    async function hydratePinned() {
      try {
        let record = await loadPinnedFilmLocal();
        if (!record) {
          record = await loadPinnedFilmRemote();
          if (record) {
            await savePinnedFilmLocal(record);
          }
        }
        if (!cancelled && record && record.beats.length > 0) {
          setPinnedFilm(record);
          applyFilmRecord(record);
          if (record.beats.some((b) => b.subtitles.trim() && !b.koreanTranslation?.trim())) {
            void ensureKoreanTranslations(record.beats, record);
          }
        }
      } catch (err) {
        console.warn('Could not restore pinned film:', err);
      } finally {
        if (!cancelled) {
          setIsHydratingPinned(false);
        }
      }
    }
    hydratePinned();
    return () => {
      cancelled = true;
    };
  }, [applyFilmRecord, ensureKoreanTranslations]);

  const activePalette =
    PALETTE_OPTIONS.find((p) => p.id === scene.palette) || PALETTE_OPTIONS[0];

  const currentFilmSignature = useMemo(() => {
    return JSON.stringify({
      beats: beats.map((b) => ({ id: b.id, subtitles: b.subtitles, sceneDescription: b.sceneDescription })),
      style: scene.style,
      palette: scene.palette,
      clipsCount: clips.length,
    });
  }, [beats, scene.style, scene.palette, clips.length]);

  const pinnedFilmSignature = useMemo(() => {
    if (!pinnedFilm) return '';
    return JSON.stringify({
      beats: pinnedFilm.beats.map((b) => ({ id: b.id, subtitles: b.subtitles, sceneDescription: b.sceneDescription })),
      style: pinnedFilm.scene.style,
      palette: pinnedFilm.scene.palette,
      clipsCount: pinnedFilm.clips.length,
    });
  }, [pinnedFilm]);

  const isCurrentFilmPinned = Boolean(
    pinnedFilm && beats.length > 0 && currentFilmSignature === pinnedFilmSignature,
  );

  const hasCustomScriptEdits = useMemo(() => {
    return beats.some((b) => {
      const fixed = FIXED_STORYBOARD_BEATS.find((f) => f.id === b.id);
      if (!fixed) return false;
      return (
        b.subtitles.trim() !== fixed.subtitles.trim() ||
        b.sceneDescription.trim() !== fixed.sceneDescription.trim() ||
        (b.koreanTranslation || '').trim() !== (fixed.koreanTranslation || '').trim()
      );
    });
  }, [beats]);

  const handleLoadSample = () => {
    setExpressions(SAMPLE_EXPRESSIONS.map((e) => ({ ...e })));
    setScene({ ...SAMPLE_SCENE });
    setBeats(cloneFixedStoryboardBeats());
    setClips(cloneFixedVoiceClips());
    clearCompiledVideo();
    setErrorMessage(null);
  };

  const handleGenerateStoryboard = async () => {
    setErrorMessage(null);
    setIsGeneratingStoryboard(true);
    try {
      if (beats.length !== FIXED_STORYBOARD_BEATS.length) {
        setBeats(cloneFixedStoryboardBeats());
        setClips(cloneFixedVoiceClips());
      }
      clearCompiledVideo();
      setMaxUnlockedStep((prev) => (prev < 3 ? 3 : prev));
      setStep(3);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setIsGeneratingStoryboard(false);
    }
  };

  const handleEditBeat = useCallback(
    (
      beatId: BeatId,
      patch: {
        sceneDescription: string;
        englishLines: string;
        subtitles: string;
        koreanTranslation?: string;
      },
    ) => {
      clearCompiledVideo();
      setErrorMessage(null);

      const nextBeats = beatsRef.current.map((b) =>
        b.id === beatId
          ? {
              ...b,
              sceneDescription: patch.sceneDescription,
              englishLines: patch.englishLines,
              subtitles: patch.subtitles,
              koreanTranslation: patch.koreanTranslation,
            }
          : b,
      );
      beatsRef.current = nextBeats;
      setBeats(nextBeats);

      // If subtitles snapped back to fixed script, immediately restore fixed WAV clip
      const fixedBeat = FIXED_STORYBOARD_BEATS.find((f) => f.id === beatId);
      const fixedClip = FIXED_VOICE_CLIPS.find((c) => c.beatId === beatId);
      if (fixedBeat && fixedClip && patch.subtitles.trim() === fixedBeat.subtitles.trim()) {
        setClips((prev) =>
          prev.map((c) => (c.beatId === beatId ? { ...fixedClip } : c)),
        );
      }

      if (!patch.koreanTranslation?.trim()) {
        void ensureKoreanTranslations(nextBeats);
      }
    },
    [clearCompiledVideo, ensureKoreanTranslations],
  );

  const handleResetBeat = useCallback(
    (beatId: BeatId) => {
      const fixedBeat = FIXED_STORYBOARD_BEATS.find((f) => f.id === beatId);
      const fixedClip = FIXED_VOICE_CLIPS.find((c) => c.beatId === beatId);
      if (!fixedBeat || !fixedClip) return;
      clearCompiledVideo();
      setErrorMessage(null);
      const nextBeats = beatsRef.current.map((b) =>
        b.id === beatId
          ? {
              ...fixedBeat,
              usedExpressions: [...fixedBeat.usedExpressions],
              visualCue: { ...fixedBeat.visualCue },
            }
          : b,
      );
      beatsRef.current = nextBeats;
      setBeats(nextBeats);
      setClips((prev) =>
        prev.map((c) => (c.beatId === beatId ? { ...fixedClip } : c)),
      );
    },
    [clearCompiledVideo],
  );

  const handleResetAllBeats = useCallback(() => {
    clearCompiledVideo();
    setErrorMessage(null);
    const fixedBeats = cloneFixedStoryboardBeats();
    beatsRef.current = fixedBeats;
    setBeats(fixedBeats);
    setClips(cloneFixedVoiceClips());
  }, [clearCompiledVideo]);

  const syncVoicesForBeats = useCallback(
    async (targetBeats: StoryboardBeat[], forceRegenerateEdited = false) => {
      setErrorMessage(null);
      setIsGeneratingAudio(true);

      try {
        const nextClips: BeatAudioClip[] = [];
        let changedAnyClip = false;

        for (const beat of targetBeats) {
          const fixedBeat = FIXED_STORYBOARD_BEATS.find((f) => f.id === beat.id);
          const fixedClip = FIXED_VOICE_CLIPS.find((c) => c.beatId === beat.id);
          const cleanSub = beat.subtitles.trim();

          if (fixedBeat && fixedClip && cleanSub === fixedBeat.subtitles.trim()) {
            nextClips.push({ ...fixedClip });
            continue;
          }

          const existing = clips.find((c) => c.beatId === beat.id);
          if (
            !forceRegenerateEdited &&
            existing &&
            existing.spokenText?.trim() === cleanSub
          ) {
            nextClips.push(existing);
            continue;
          }

          setAudioProgressLabel(`Recording updated voice for ${beat.label}...`);
          const data = await safeFetchJson<{
            beatId: BeatId;
            audioDataUrl: string;
            spokenText: string;
          }>(
            '/api/tts/beat',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                beatId: beat.id,
                subtitles: cleanSub,
                scene,
              }),
            },
            `Failed to generate English voice for ${beat.label}.`,
          );
          nextClips.push({
            beatId: beat.id,
            audioDataUrl: data.audioDataUrl,
            durationSec: beat.durationSec,
            spokenText: cleanSub,
          });
          changedAnyClip = true;
        }

        if (changedAnyClip) {
          clearCompiledVideo();
        }
        setClips(nextClips);
        setMaxUnlockedStep((prev) => (prev < 5 ? 5 : prev));
      } catch (err: any) {
        setErrorMessage(
          err?.message || 'Could not update English voice for your edited script.',
        );
      } finally {
        setAudioProgressLabel('');
        setIsGeneratingAudio(false);
      }
    },
    [clips, scene, clearCompiledVideo],
  );

  const handleGoToVideoStep = async () => {
    setStep(4);
    setMaxUnlockedStep((prev) => (prev < 4 ? 4 : prev));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    await syncVoicesForBeats(beatsRef.current, false);
  };

  const persistPinRecord = useCallback(
    async (overrideBlob?: Blob | null, overrideMime?: string, overrideHasBgm?: boolean) => {
      const hasVideoBlob = Boolean(
        overrideBlob !== undefined ? overrideBlob : compiledBlobRef.current,
      );
      const record: PinnedFilmRecord = {
        id: `film-${Date.now()}`,
        pinnedAt: new Date().toISOString(),
        expressions,
        scene,
        beats,
        clips,
        creditName: creditName || 'Minseo Seo',
        compiledMimeType: overrideMime || compiledMimeType || 'video/webm',
        compiledBlob: overrideBlob !== undefined ? overrideBlob : compiledBlobRef.current,
        hasServerVideo: hasVideoBlob,
        hasBgm:
          overrideHasBgm !== undefined
            ? overrideHasBgm
            : hasVideoBlob
              ? compiledHasBgm
              : undefined,
        hasCustomScriptEdits,
      };
      await savePinnedFilmLocal(record);
      try {
        await savePinnedFilmRemote(record);
      } catch (err) {
        console.warn('Server pin sync skipped, local IndexedDB pin saved:', err);
      }
      setPinnedFilm(record);
      return record;
    },
    [
      expressions,
      scene,
      beats,
      clips,
      creditName,
      compiledMimeType,
      compiledHasBgm,
      hasCustomScriptEdits,
    ],
  );

  const handlePinFilm = useCallback(
    async (goToFinalAfter = false) => {
      if (beats.length === 0 || clips.length === 0) return;
      setErrorMessage(null);
      setIsSavingPin(true);
      try {
        await persistPinRecord();
        setMaxUnlockedStep(5);
        if (goToFinalAfter) {
          setStep(5);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      } catch (err: any) {
        setErrorMessage(err?.message || 'Could not save and pin this film.');
      } finally {
        setIsSavingPin(false);
      }
    },
    [beats.length, clips.length, persistPinRecord],
  );

  const handleUnpinFilm = useCallback(async () => {
    setIsSavingPin(true);
    try {
      await clearPinnedFilmLocal();
      await clearPinnedFilmRemote();
      setPinnedFilm(null);
    } finally {
      setIsSavingPin(false);
    }
  }, []);

  const handleOpenPinnedFilm = useCallback(() => {
    if (!pinnedFilm) return;
    applyFilmRecord(pinnedFilm);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [pinnedFilm, applyFilmRecord]);

  const handleCompileVideo = async (goToFinalAfter = false) => {
    if (clips.length === 0) return;
    setErrorMessage(null);
    setIsCompilingVideo(true);
    setCompileProgressSec(0);
    clearCompiledVideo();

    try {
      const result = await compile30SecondVideo({
        beats,
        scene,
        palette: activePalette,
        clips,
        creditName: creditName || 'Minseo Seo',
        includeBgm: isBgmEnabled,
        onProgress: (sec) => setCompileProgressSec(sec),
      });
      compiledBlobRef.current = result.blob;
      compiledUrlRef.current = result.url;
      setCompiledVideoUrl(result.url);
      setCompiledMimeType(result.mimeType);
      setCompiledHasBgm(isBgmEnabled);
      setMaxUnlockedStep(5);

      if (isCurrentFilmPinned) {
        await persistPinRecord(result.blob, result.mimeType, isBgmEnabled);
      }

      if (goToFinalAfter) {
        setStep(5);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not compile 30s video.');
    } finally {
      setIsCompilingVideo(false);
    }
  };

  const handleStartNewFilm = () => {
    setStep(1);
    setMaxUnlockedStep(2);
    setBeats(cloneFixedStoryboardBeats());
    setClips(cloneFixedVoiceClips());
    clearCompiledVideo();
    setCompiledHasBgm(false);
    setErrorMessage(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F6F1] text-[#1F2933]">
      {/* Compact Sticky Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E6E2D8] bg-[#F8F6F1]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:gap-8 sm:px-6">
          <button
            type="button"
            onClick={() => setStep(1)}
            className="text-lg font-extrabold tracking-tight text-[#1F2933] whitespace-nowrap shrink-0 sm:text-xl"
          >
            [adversity]
          </button>

          <nav
            aria-label="Film creation steps"
            className="flex items-center gap-1 overflow-x-auto py-0.5 sm:gap-5"
          >
            {STEP_LABELS.map((item) => {
              const unlocked = item.id <= maxUnlockedStep;
              const active = step === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!unlocked || isGeneratingStoryboard || isCompilingVideo}
                  onClick={() => {
                    setStep(item.id);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`min-h-[36px] px-2.5 py-1 text-sm transition-colors whitespace-nowrap shrink-0 rounded-lg ${
                    active
                      ? 'font-bold text-[#2F6B57] underline decoration-[#2F6B57] decoration-2 underline-offset-4'
                      : unlocked
                        ? 'font-medium text-[#52606D] hover:text-[#1F2933]'
                        : 'font-medium text-[#9AA5B1] cursor-not-allowed'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {pinnedFilm && (
              <button
                type="button"
                disabled={isGeneratingStoryboard || isCompilingVideo}
                onClick={handleOpenPinnedFilm}
                className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-sm font-semibold transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 ${
                  isCurrentFilmPinned && step === 5
                    ? 'border-[#2F6B57]/40 bg-[#E8F1ED] text-[#1F4E3F]'
                    : 'border-[#DDD7CB] bg-white text-[#1F2933] hover:bg-[#EFECE4]'
                }`}
              >
                <Pin className="h-3.5 w-3.5" />
                <span>Pinned Film</span>
              </button>
            )}

            <button
              type="button"
              disabled={isGeneratingStoryboard || isCompilingVideo}
              onClick={handleStartNewFilm}
              className="hidden sm:inline-flex min-h-[40px] items-center justify-center rounded-xl border border-[#DDD7CB] bg-white px-4 py-1.5 text-sm font-semibold text-[#1F2933] transition-colors hover:bg-[#EFECE4] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              New Film
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
        {isHydratingPinned ? (
          <div className="py-20 text-center text-base text-[#52606D]">
            Loading your studio...
          </div>
        ) : (
          <>
            {step === 1 && (
              <ExpressionsStep
                expressions={expressions}
                hasPinnedFilm={Boolean(pinnedFilm)}
                onOpenPinnedFilm={handleOpenPinnedFilm}
                onChange={(next) => {
                  setExpressions(next);
                  setErrorMessage(null);
                }}
                onLoadSample={handleLoadSample}
                onNext={() => {
                  setMaxUnlockedStep((prev) => (prev < 2 ? 2 : prev));
                  setStep(2);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            )}

        {step === 2 && (
          <SceneStyleStep
            scene={scene}
            isGenerating={isGeneratingStoryboard}
            errorMessage={errorMessage}
            onChange={(next) => {
              setScene(next);
              clearCompiledVideo();
            }}
            onBack={() => {
              setStep(1);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onGenerateStoryboard={handleGenerateStoryboard}
          />
        )}

        {step === 3 && beats.length > 0 && (
          <StoryboardStep
            beats={beats}
            expressions={expressions}
            protagonistName={scene.protagonistName}
            errorMessage={errorMessage}
            onEditBeat={handleEditBeat}
            onResetBeat={handleResetBeat}
            onResetAllBeats={handleResetAllBeats}
            onBack={() => {
              setStep(2);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onNext={handleGoToVideoStep}
          />
        )}

        {step === 4 && beats.length > 0 && (
          <VideoStep
            beats={beats}
            expressions={expressions}
            scene={scene}
            palette={activePalette}
            clips={clips}
            creditName={creditName}
            isGeneratingAudio={isGeneratingAudio}
            audioProgressLabel={audioProgressLabel}
            isCompilingVideo={isCompilingVideo}
            compileProgressSec={compileProgressSec}
            isSavingPin={isSavingPin}
            isTranslatingKorean={isTranslatingKorean}
            isBgmEnabled={isBgmEnabled}
            hasEditedScript={hasCustomScriptEdits}
            errorMessage={errorMessage}
            onToggleBgm={setIsBgmEnabled}
            onRequestKoreanTranslation={() => void ensureKoreanTranslations()}
            onRegenerateVoices={() =>
              void syncVoicesForBeats(beatsRef.current, hasCustomScriptEdits)
            }
            onCompileAndFinish={() => handleCompileVideo(true)}
            onPinAndFinish={() => handlePinFilm(true)}
            onGoFinalDirectly={() => {
              setMaxUnlockedStep(5);
              setStep(5);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onBack={() => {
              setStep(3);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {step === 5 && beats.length > 0 && (
          <FinalStep
            beats={beats}
            expressions={expressions}
            scene={scene}
            palette={activePalette}
            clips={clips}
            compiledVideoUrl={compiledVideoUrl}
            compiledMimeType={compiledMimeType}
            isCompilingVideo={isCompilingVideo}
            compileProgressSec={compileProgressSec}
            creditName={creditName}
            isCurrentFilmPinned={isCurrentFilmPinned}
            isSavingPin={isSavingPin}
            isTranslatingKorean={isTranslatingKorean}
            isBgmEnabled={isBgmEnabled}
            compiledHasBgm={compiledHasBgm}
            pinnedAt={pinnedFilm?.pinnedAt || null}
            onToggleBgm={setIsBgmEnabled}
            onRequestKoreanTranslation={() => void ensureKoreanTranslations()}
            onChangeCreditName={setCreditName}
            onCompileVideo={() => handleCompileVideo(false)}
            onPinFilm={() => handlePinFilm(false)}
            onUnpinFilm={handleUnpinFilm}
            onBack={() => {
              setStep(4);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onStartNewFilm={handleStartNewFilm}
          />
        )}
          </>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E6E2D8] bg-[#F3F1EC]/70">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-sm text-[#52606D] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>[adversity] · English Movie Expression Short-Film Studio</span>
          <span>Made with Google AI Studio · Script by [{creditName || 'Minseo Seo'}]</span>
        </div>
      </footer>
    </div>
  );
}
