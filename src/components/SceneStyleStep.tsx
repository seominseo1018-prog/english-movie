import { ArrowLeft, ArrowRight, Check, Loader2 } from 'lucide-react';
import {
  PALETTE_OPTIONS,
  PLACE_SUGGESTIONS,
  STYLE_OPTIONS,
} from '../constants/presets';
import type { SceneConfig } from '../types';

interface SceneStyleStepProps {
  scene: SceneConfig;
  isGenerating: boolean;
  errorMessage: string | null;
  onChange: (next: SceneConfig) => void;
  onBack: () => void;
  onGenerateStoryboard: () => void;
}

export function SceneStyleStep({
  scene,
  isGenerating,
  errorMessage,
  onChange,
  onBack,
  onGenerateStoryboard,
}: SceneStyleStepProps) {
  const updateField = <K extends keyof SceneConfig>(key: K, value: SceneConfig[K]) => {
    onChange({ ...scene, [key]: value });
  };

  const canGenerate =
    scene.place.trim().length > 0 &&
    scene.characters.trim().length > 0 &&
    scene.situation.trim().length > 0;

  return (
    <section className="space-y-8">
      <div className="space-y-2 max-w-2xl">
        <h1 className="text-2xl font-bold tracking-tight text-[#1F2933] sm:text-3xl">
          Set your scene and film style
        </h1>
        <p className="text-base leading-relaxed text-[#52606D] sm:text-lg">
          Choose the setting, characters, and animation look. Your character’s outfit
          and color palette stay consistent across all 4 beats.
        </p>
      </div>

      {/* Scene Fields */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <div className="rounded-2xl border border-[#E6E2D8] bg-white p-5 space-y-5">
            <div>
              <label
                htmlFor="scene-place"
                className="mb-2 block text-base font-semibold text-[#1F2933]"
              >
                Place
              </label>
              <input
                id="scene-place"
                type="text"
                value={scene.place}
                onChange={(e) => updateField('place', e.target.value)}
                placeholder="e.g., University hallway and interview room"
                className="w-full min-h-[48px] rounded-xl border border-[#D8D2C5] bg-[#FAF9F6] px-4 py-3 text-base text-[#1F2933] focus:border-[#2F6B57] focus:bg-white focus:outline-none"
              />
              <div className="mt-2.5 flex flex-wrap gap-2">
                {PLACE_SUGGESTIONS.map((place) => (
                  <button
                    key={place}
                    type="button"
                    onClick={() => updateField('place', place)}
                    className={`min-h-[38px] rounded-lg px-3 py-1.5 text-sm transition-colors whitespace-nowrap ${
                      scene.place === place
                        ? 'bg-[#E8F1ED] text-[#1F4E3F] font-semibold'
                        : 'bg-[#F3F1EC] text-[#52606D] hover:bg-[#E6E2D8]'
                    }`}
                  >
                    {place}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="scene-protagonist"
                  className="mb-2 block text-base font-semibold text-[#1F2933]"
                >
                  Main character name
                </label>
                <input
                  id="scene-protagonist"
                  type="text"
                  value={scene.protagonistName}
                  onChange={(e) => updateField('protagonistName', e.target.value)}
                  placeholder="e.g., Jiwoo"
                  className="w-full min-h-[48px] rounded-xl border border-[#D8D2C5] bg-[#FAF9F6] px-4 py-3 text-base text-[#1F2933] focus:border-[#2F6B57] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="scene-characters"
                  className="mb-2 block text-base font-semibold text-[#1F2933]"
                >
                  Characters in scene
                </label>
                <input
                  id="scene-characters"
                  type="text"
                  value={scene.characters}
                  onChange={(e) => updateField('characters', e.target.value)}
                  placeholder="e.g., Jiwoo and a kind interviewer"
                  className="w-full min-h-[48px] rounded-xl border border-[#D8D2C5] bg-[#FAF9F6] px-4 py-3 text-base text-[#1F2933] focus:border-[#2F6B57] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="scene-situation"
                className="mb-2 block text-base font-semibold text-[#1F2933]"
              >
                Situation
              </label>
              <textarea
                id="scene-situation"
                rows={3}
                value={scene.situation}
                onChange={(e) => updateField('situation', e.target.value)}
                placeholder="Describe what happens across the 30 seconds..."
                className="w-full rounded-xl border border-[#D8D2C5] bg-[#FAF9F6] px-4 py-3 text-base leading-relaxed text-[#1F2933] focus:border-[#2F6B57] focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Locked Outfit & Color Palette */}
        <div className="space-y-5 lg:col-span-5">
          <div className="rounded-2xl border border-[#E6E2D8] bg-white p-5 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-[#1F2933]">
                Consistent Outfit &amp; Colors
              </h2>
              <p className="mt-1 text-sm text-[#52606D]">
                Locked across all 4 beats so your character looks identical from 0s to 30s.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
              {PALETTE_OPTIONS.map((pal) => {
                const selected = scene.palette === pal.id;
                return (
                  <button
                    key={pal.id}
                    type="button"
                    onClick={() => {
                      onChange({
                        ...scene,
                        palette: pal.id,
                        outfitDescription: pal.outfitSummary,
                      });
                    }}
                    className={`flex min-h-[56px] items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${
                      selected
                        ? 'border-[#2F6B57] bg-[#E8F1ED]/60'
                        : 'border-[#E6E2D8] bg-[#FAF9F6] hover:bg-[#F1EEE7]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#1F2933]">{pal.name}</div>
                      <div className="truncate text-sm text-[#52606D]">
                        {pal.outfitSummary}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className="h-5 w-5 rounded-md border border-black/10"
                        style={{ backgroundColor: pal.wallBottom }}
                      />
                      <span
                        className="h-5 w-5 rounded-md border border-black/10"
                        style={{ backgroundColor: pal.sweater }}
                      />
                      <span
                        className="h-5 w-5 rounded-md border border-black/10"
                        style={{ backgroundColor: pal.jacket }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Style Menu */}
      <div className="space-y-4">
        <div>
          <h2 className="text-xl font-bold text-[#1F2933]">Choose visual style</h2>
          <p className="text-base text-[#52606D]">
            Every beat clip is rendered in this style.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STYLE_OPTIONS.map((style) => {
            const selected = scene.style === style.id;
            return (
              <button
                key={style.id}
                type="button"
                onClick={() => updateField('style', style.id)}
                className={`group flex flex-col overflow-hidden rounded-2xl border text-left transition-all ${
                  selected
                    ? 'border-[#2F6B57] ring-2 ring-[#2F6B57]/25 bg-white'
                    : 'border-[#E6E2D8] bg-white hover:border-[#B8B0A0]'
                }`}
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#ECE8DF]">
                  <img
                    src={style.imageUrl}
                    alt={`${style.title} visual style preview`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  {selected && (
                    <span className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#2F6B57] text-white shadow-sm">
                      <Check className="h-4 w-4" />
                    </span>
                  )}
                </div>
                <div className="flex-1 p-4 space-y-1">
                  <div className="text-lg font-bold text-[#1F2933]">{style.title}</div>
                  <p className="text-sm leading-snug text-[#52606D]">{style.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-2xl border border-[#DC2626]/30 bg-[#FEF2F2] p-4 text-base text-[#991B1B]"
        >
          {errorMessage}
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-[#D8D2C5] bg-white px-5 py-3 text-base font-semibold text-[#1F2933] transition-colors hover:bg-[#F1EEE7] whitespace-nowrap"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>Back to Expressions</span>
        </button>

        <button
          type="button"
          disabled={!canGenerate || isGenerating}
          onClick={onGenerateStoryboard}
          className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-xl bg-[#2F6B57] px-7 py-3 text-base font-semibold text-white transition-colors hover:bg-[#265847] disabled:cursor-not-allowed disabled:bg-[#CBD2D9] disabled:text-[#616E7C] whitespace-nowrap"
        >
          {isGenerating ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Writing 4-Beat Storyboard...</span>
            </>
          ) : (
            <>
              <span>Generate 30s Storyboard</span>
              <ArrowRight className="h-5 w-5" />
            </>
          )}
        </button>
      </div>
    </section>
  );
}
