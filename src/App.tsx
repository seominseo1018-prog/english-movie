import { useCallback, useEffect, useRef, useState } from 'react';
import { ExpressionsStep } from './components/ExpressionsStep';
import { FinalStep } from './components/FinalStep';
import { SceneStyleStep } from './components/SceneStyleStep';
import { StoryboardStep } from './components/StoryboardStep';
import { VideoStep } from './components/VideoStep';
import {
  PALETTE_OPTIONS,
  SAMPLE_EXPRESSIONS,
  SAMPLE_SCENE,
} from './constants/presets';
import type {
  BeatAudioClip,
  BeatId,
  ExpressionItem,
  SceneConfig,
  StepId,
  StoryboardBeat,
} from './types';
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
  const [beats, setBeats] = useState<StoryboardBeat[]>([]);
  const [clips, setClips] = useState<BeatAudioClip[]>([]);

  const [isGeneratingStoryboard, setIsGeneratingStoryboard] = useState(false);
  const [regeneratingBeatId, setRegeneratingBeatId] = useState<BeatId | null>(null);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [audioProgressLabel, setAudioProgressLabel] = useState('');
  const [isCompilingVideo, setIsCompilingVideo] = useState(false);
  const [compileProgressSec, setCompileProgressSec] = useState(0);

  const [compiledVideoUrl, setCompiledVideoUrl] = useState<string | null>(null);
  const [compiledMimeType, setCompiledMimeType] = useState<string>('video/webm');
  const [creditName, setCreditName] = useState('Minseo Seo');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const compiledUrlRef = useRef<string | null>(null);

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
    setCompiledVideoUrl(null);
  }, []);

  const activePalette =
    PALETTE_OPTIONS.find((p) => p.id === scene.palette) || PALETTE_OPTIONS[0];

  const handleLoadSample = () => {
    setExpressions(SAMPLE_EXPRESSIONS.map((e) => ({ ...e })));
    setScene({ ...SAMPLE_SCENE });
    setBeats([]);
    setClips([]);
    clearCompiledVideo();
    setErrorMessage(null);
  };

  const handleGenerateStoryboard = async () => {
    setErrorMessage(null);
    setIsGeneratingStoryboard(true);
    try {
      const validExpressions = expressions.filter(
        (e) => e.expression.trim().length > 0 && e.movie.trim().length > 0,
      );
      const resp = await fetch('/api/storyboard/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expressions: validExpressions, scene }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not generate storyboard.');
      }
      setBeats(data.beats);
      setClips([]);
      clearCompiledVideo();
      setMaxUnlockedStep((prev) => (prev < 3 ? 3 : prev));
      setStep(3);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to generate storyboard.');
    } finally {
      setIsGeneratingStoryboard(false);
    }
  };

  const handleUpdateBeat = (beatId: BeatId, patch: Partial<StoryboardBeat>) => {
    setBeats((prev) =>
      prev.map((b) => (b.id === beatId ? { ...b, ...patch } : b)),
    );
    setClips([]);
    clearCompiledVideo();
  };

  const handleSwapBeats = (indexA: number, indexB: number) => {
    setBeats((prev) => {
      if (
        indexA < 0 ||
        indexB < 0 ||
        indexA >= prev.length ||
        indexB >= prev.length
      ) {
        return prev;
      }
      const next = prev.map((b) => ({ ...b }));
      const a = next[indexA];
      const b = next[indexB];
      const swapFields = (
        target: StoryboardBeat,
        source: StoryboardBeat,
      ): StoryboardBeat => ({
        ...target,
        sceneDescription: source.sceneDescription,
        englishLines: source.englishLines,
        subtitles: source.subtitles,
        usedExpressions: source.usedExpressions,
        visualCue: source.visualCue,
      });
      next[indexA] = swapFields(a, prev[indexB]);
      next[indexB] = swapFields(b, prev[indexA]);
      return next;
    });
    setClips([]);
    clearCompiledVideo();
  };

  const handleRegenerateBeat = async (beatId: BeatId) => {
    setErrorMessage(null);
    setRegeneratingBeatId(beatId);
    try {
      const validExpressions = expressions.filter(
        (e) => e.expression.trim().length > 0 && e.movie.trim().length > 0,
      );
      const resp = await fetch('/api/storyboard/regenerate-beat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          beatId,
          expressions: validExpressions,
          scene,
          allBeats: beats,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to regenerate beat.');
      }
      setBeats((prev) =>
        prev.map((b) => (b.id === beatId ? data.beat : b)),
      );
      setClips([]);
      clearCompiledVideo();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to regenerate beat.');
    } finally {
      setRegeneratingBeatId(null);
    }
  };

  const generateAllBeatVoices = useCallback(
    async (forceReset = false) => {
      setErrorMessage(null);
      setIsGeneratingAudio(true);
      clearCompiledVideo();

      const currentClips = new Map<BeatId, BeatAudioClip>(
        forceReset ? [] : clips.map((c) => [c.beatId, c]),
      );
      if (forceReset) {
        setClips([]);
      }

      try {
        for (let i = 0; i < beats.length; i++) {
          const beat = beats[i];
          if (currentClips.has(beat.id)) continue;

          setAudioProgressLabel(
            `Recording ${beat.label} voice (${i + 1} of ${beats.length})...`,
          );

          const resp = await fetch('/api/tts/beat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              beatId: beat.id,
              englishLines: beat.englishLines,
              subtitles: beat.subtitles,
              protagonistName: scene.protagonistName,
            }),
          });
          const data = await resp.json();
          if (!resp.ok) {
            throw new Error(data.error || `Voice failed for ${beat.label}.`);
          }

          currentClips.set(beat.id, {
            beatId: beat.id,
            audioDataUrl: data.audioDataUrl,
            durationSec: beat.durationSec,
          });

          const orderedPartial = beats
            .map((b) => currentClips.get(b.id))
            .filter((x): x is BeatAudioClip => Boolean(x));
          setClips(orderedPartial);
        }

        setMaxUnlockedStep((prev) => (prev < 5 ? 5 : prev));
      } catch (err: any) {
        setErrorMessage(err?.message || 'Failed to generate English voice tracks.');
      } finally {
        setIsGeneratingAudio(false);
      }
    },
    [beats, clips, scene.protagonistName, clearCompiledVideo],
  );

  const handleGoToVideoStep = async () => {
    setStep(4);
    setMaxUnlockedStep((prev) => (prev < 4 ? 4 : prev));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (clips.length !== beats.length) {
      await generateAllBeatVoices(false);
    }
  };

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
        onProgress: (sec) => setCompileProgressSec(sec),
      });
      compiledUrlRef.current = result.url;
      setCompiledVideoUrl(result.url);
      setCompiledMimeType(result.mimeType);
      setMaxUnlockedStep(5);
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
    setBeats([]);
    setClips([]);
    clearCompiledVideo();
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

          <button
            type="button"
            disabled={isGeneratingStoryboard || isCompilingVideo}
            onClick={handleStartNewFilm}
            className="hidden sm:inline-flex min-h-[40px] items-center justify-center rounded-xl border border-[#DDD7CB] bg-white px-4 py-1.5 text-sm font-semibold text-[#1F2933] transition-colors hover:bg-[#EFECE4] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            New Film
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
        {step === 1 && (
          <ExpressionsStep
            expressions={expressions}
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
            regeneratingBeatId={regeneratingBeatId}
            errorMessage={errorMessage}
            onUpdateBeat={handleUpdateBeat}
            onSwapBeats={handleSwapBeats}
            onRegenerateBeat={handleRegenerateBeat}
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
            scene={scene}
            palette={activePalette}
            clips={clips}
            creditName={creditName}
            isGeneratingAudio={isGeneratingAudio}
            audioProgressLabel={audioProgressLabel}
            isCompilingVideo={isCompilingVideo}
            compileProgressSec={compileProgressSec}
            errorMessage={errorMessage}
            onRegenerateVoices={() =>
              generateAllBeatVoices(clips.length === beats.length)
            }
            onCompileAndFinish={() => handleCompileVideo(true)}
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
            onChangeCreditName={setCreditName}
            onCompileVideo={() => handleCompileVideo(false)}
            onBack={() => {
              setStep(4);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onStartNewFilm={handleStartNewFilm}
          />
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
