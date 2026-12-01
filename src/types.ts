export type FilmStyleId = '2d-animation' | 'clay' | 'watercolor' | 'live-action';

export type PaletteId = 'sage-cream' | 'navy-oat' | 'terracotta-linen' | 'lavender-slate';

export type BeatId = 'hook' | 'problem' | 'turn' | 'close';

export type VisualLocation =
  | 'hallway'
  | 'interview_room'
  | 'campus_courtyard'
  | 'cafe'
  | 'library';

export type VisualAction =
  | 'tripping'
  | 'nervous_breathing'
  | 'stumbling_then_standing'
  | 'reading_phone_smiling'
  | 'walking'
  | 'talking'
  | 'celebrating';

export type VisualMood = 'shocked' | 'nervous' | 'determined' | 'joyful' | 'calm';

export type CameraMotion = 'zoom_in' | 'pan_left' | 'pan_right' | 'tilt_up' | 'steady';

export interface ExpressionItem {
  id: string;
  expression: string;
  koreanMeaning: string;
  movie: string;
}

export interface SceneConfig {
  place: string;
  characters: string;
  situation: string;
  style: FilmStyleId;
  palette: PaletteId;
  protagonistName: string;
  outfitDescription: string;
}

export interface VisualCue {
  locationType: VisualLocation;
  action: VisualAction;
  mood: VisualMood;
  cameraMotion: CameraMotion;
  hasSecondCharacter: boolean;
}

export interface StoryboardBeat {
  id: BeatId;
  label: 'Hook' | 'Problem' | 'Turn' | 'Close';
  timeRange: '0-7s' | '7-15s' | '15-23s' | '23-30s';
  startSec: number;
  endSec: number;
  durationSec: number;
  sceneDescription: string;
  englishLines: string;
  subtitles: string;
  koreanTranslation?: string;
  usedExpressions: string[];
  visualCue: VisualCue;
}

export interface BeatAudioClip {
  beatId: BeatId;
  audioDataUrl: string;
  durationSec: number;
  spokenText?: string;
}

export type StepId = 1 | 2 | 3 | 4 | 5;

export interface PinnedFilmRecord {
  id: string;
  pinnedAt: string;
  expressions: ExpressionItem[];
  scene: SceneConfig;
  beats: StoryboardBeat[];
  clips: BeatAudioClip[];
  creditName: string;
  compiledMimeType: string;
  compiledBlob?: Blob | null;
  hasServerVideo?: boolean;
  hasBgm?: boolean;
  hasCustomScriptEdits?: boolean;
}
