import type {
  BeatAudioClip,
  ExpressionItem,
  FilmStyleId,
  PaletteId,
  SceneConfig,
  StoryboardBeat,
} from '../types';

export const COVER_IMAGE_URL = '/src/assets/images/adversity_cover_1796113071275.jpg';

export const SAMPLE_EXPRESSIONS: ExpressionItem[] = [
  {
    id: 'exp-1',
    expression: 'I totally messed up.',
    koreanMeaning: '완전히 망쳤어.',
    movie: 'Inside out 2',
  },
  {
    id: 'exp-2',
    expression: 'I’ve got butterflies about the interview',
    koreanMeaning: '면접 때문에 너무 긴장돼.',
    movie: 'Inside out 2',
  },
  {
    id: 'exp-3',
    expression: 'adversity',
    koreanMeaning: '역경, 고난',
    movie: 'Minari',
  },
  {
    id: 'exp-4',
    expression: 'Surreal',
    koreanMeaning: '초현실적인, 믿기지 않는',
    movie: 'Notting Hill',
  },
  {
    id: 'exp-5',
    expression: 'I can’t stop smiling',
    koreanMeaning: '웃음이 멈추질 않아.',
    movie: 'Inside out 2',
  },
];

export const SAMPLE_SCENE: SceneConfig = {
  place: 'University hallway and interview room',
  characters: 'Jiwoo (a university senior) and a kind interviewer',
  situation:
    '0-7s Hook: Tripping and falling down in the interview room, shocked and embarrassed. 7-15s Problem: Waiting nervously in the hallway right before the interview, taking a deep breath. 15-23s Turn: Stumbling while introducing herself, then standing back up with confidence to overcome adversity. 23-30s Close: Reading the acceptance message on her phone screen in disbelief and bursting into a happy smile.',
  style: '2d-animation',
  palette: 'sage-cream',
  protagonistName: 'Jiwoo',
  outfitDescription: 'Cream knit sweater, navy jacket, dark trousers',
};

export interface StyleOption {
  id: FilmStyleId;
  title: string;
  subtitle: string;
  imageUrl: string;
}

export const STYLE_OPTIONS: StyleOption[] = [
  {
    id: '2d-animation',
    title: '2D Animation',
    subtitle: 'Crisp hand-drawn outlines and soft cel shading',
    imageUrl: '/src/assets/images/style_2d_animation_1795581774699.jpg',
  },
  {
    id: 'clay',
    title: 'Clay',
    subtitle: 'Handcrafted stop-motion texture and warm studio light',
    imageUrl: '/src/assets/images/style_claymation_1795581775519.jpg',
  },
  {
    id: 'watercolor',
    title: 'Watercolor',
    subtitle: 'Delicate ink strokes and translucent cotton-paper washes',
    imageUrl: '/src/assets/images/style_watercolor_1795581776620.jpg',
  },
  {
    id: 'live-action',
    title: 'Live-Action Style',
    subtitle: 'Natural 35mm slice-of-life film grain and soft bokeh',
    imageUrl: '/src/assets/images/style_live_action_1795581775884.jpg',
  },
];

export interface PalettePreset {
  id: PaletteId;
  name: string;
  outfitSummary: string;
  wallTop: string;
  wallBottom: string;
  floor: string;
  wood: string;
  jacket: string;
  sweater: string;
  trousers: string;
  hair: string;
  skin: string;
  accent: string;
  sky: string;
}

export const PALETTE_OPTIONS: PalettePreset[] = [
  {
    id: 'sage-cream',
    name: 'Sage & Cream',
    outfitSummary: 'Cream knit sweater · Navy jacket',
    wallTop: '#F3EFE6',
    wallBottom: '#B8C9BA',
    floor: '#D8B994',
    wood: '#8C6239',
    jacket: '#2B4162',
    sweater: '#F5EFE0',
    trousers: '#333C4A',
    hair: '#262328',
    skin: '#F4CEB4',
    accent: '#3B6E5C',
    sky: '#CFE4EC',
  },
  {
    id: 'navy-oat',
    name: 'Oat & Slate',
    outfitSummary: 'Oat cardigan · Soft slate trousers',
    wallTop: '#F5F2EC',
    wallBottom: '#C8CED6',
    floor: '#DFC7A9',
    wood: '#7C5D46',
    jacket: '#3E566E',
    sweater: '#EFE6D5',
    trousers: '#2D3440',
    hair: '#232024',
    skin: '#F2CBB0',
    accent: '#4F6D8A',
    sky: '#D8E3EE',
  },
  {
    id: 'terracotta-linen',
    name: 'Warm Linen',
    outfitSummary: 'Linen shirt · Warm clay cardigan',
    wallTop: '#F7F1E8',
    wallBottom: '#DEC4B0',
    floor: '#D7B08A',
    wood: '#7D5137',
    jacket: '#9E5A47',
    sweater: '#FAF4EB',
    trousers: '#3E3A37',
    hair: '#282220',
    skin: '#F3CAAE',
    accent: '#B4654A',
    sky: '#EBDCCB',
  },
  {
    id: 'lavender-slate',
    name: 'Dusk Mist',
    outfitSummary: 'Ivory turtleneck · Muted plum coat',
    wallTop: '#F3F1F6',
    wallBottom: '#C9C4D6',
    floor: '#D5C3AE',
    wood: '#6E5954',
    jacket: '#524966',
    sweater: '#F7F4F0',
    trousers: '#30323D',
    hair: '#221F26',
    skin: '#F4CEB6',
    accent: '#63587A',
    sky: '#DFDBE9',
  },
];

export const PLACE_SUGGESTIONS = [
  'University hallway and interview room',
  'Sunlit campus courtyard and bench',
  'Quiet study cafe near campus',
  'University library reading room',
];

export const FIXED_STORYBOARD_BEATS: StoryboardBeat[] = [
  {
    id: 'hook',
    label: 'Hook',
    timeRange: '0-7s',
    startSec: 0,
    endSec: 7,
    durationSec: 7,
    sceneDescription:
      'Jiwoo trips and falls down in the university interview hallway, shocked and embarrassed as her folder slips from her hand.',
    englishLines:
      'Jiwoo: Oh no, I totally messed up. My dream of getting this job is truly gone now.',
    subtitles:
      'Oh no, I totally messed up. My dream of getting this job is truly gone now.',
    koreanTranslation:
      '아, 완전히 망쳤어. 이 일자리를 얻겠다는 내 꿈은 이제 정말 끝났구나.',
    usedExpressions: ['I totally messed up.'],
    visualCue: {
      locationType: 'hallway',
      action: 'tripping',
      mood: 'shocked',
      cameraMotion: 'zoom_in',
      hasSecondCharacter: false,
    },
  },
  {
    id: 'problem',
    label: 'Problem',
    timeRange: '7-15s',
    startSec: 7,
    endSec: 15,
    durationSec: 8,
    sceneDescription:
      'Moments earlier in the hallway right before the interview, Jiwoo waits nervously, takes a slow deep breath, and calms herself.',
    englishLines:
      'Jiwoo: I’ve got butterflies about the interview today. I need to be calm and keep breathing deep.',
    subtitles:
      'I’ve got butterflies about the interview today. I need to be calm and keep breathing deep.',
    koreanTranslation:
      '오늘 면접 때문에 속이 울렁거릴 만큼 긴장돼. 침착하게 마음을 가다듬고 깊게 숨을 계속 쉬어야겠어.',
    usedExpressions: ['I’ve got butterflies about the interview'],
    visualCue: {
      locationType: 'hallway',
      action: 'nervous_breathing',
      mood: 'nervous',
      cameraMotion: 'steady',
      hasSecondCharacter: false,
    },
  },
  {
    id: 'turn',
    label: 'Turn',
    timeRange: '15-23s',
    startSec: 15,
    endSec: 23,
    durationSec: 8,
    sceneDescription:
      'Inside the interview room, Jiwoo stumbles briefly, catches her balance, and stands tall with calm determination before the interviewer.',
    englishLines:
      'Jiwoo: Even after facing such sudden adversity, I will stand tall and perform my best today truly.',
    subtitles:
      'Even after facing such sudden adversity, I will stand tall and perform my best today truly.',
    koreanTranslation:
      '이렇게 갑작스러운 역경에 직면하더라도, 난 당당히 일어나 오늘 정말 최선을 다할 거야.',
    usedExpressions: ['adversity'],
    visualCue: {
      locationType: 'interview_room',
      action: 'stumbling_then_standing',
      mood: 'determined',
      cameraMotion: 'tilt_up',
      hasSecondCharacter: true,
    },
  },
  {
    id: 'close',
    label: 'Close',
    timeRange: '23-30s',
    startSec: 23,
    endSec: 30,
    durationSec: 7,
    sceneDescription:
      'Jiwoo reads the acceptance message on her phone screen in disbelief and bursts into a bright, joyful smile.',
    englishLines:
      'Jiwoo: This feels surreal. I can’t stop smiling because I actually got the position after all yes.',
    subtitles:
      'This feels surreal. I can’t stop smiling because I actually got the position after all yes.',
    koreanTranslation:
      '이게 꿈만 같아. 결국 진짜로 합격했다니 웃음이 멈추질 않아, 진짜 해냈어!',
    usedExpressions: ['Surreal', 'I can’t stop smiling'],
    visualCue: {
      locationType: 'interview_room',
      action: 'reading_phone_smiling',
      mood: 'joyful',
      cameraMotion: 'zoom_in',
      hasSecondCharacter: false,
    },
  },
];

export const FIXED_VOICE_CLIPS: BeatAudioClip[] = [
  {
    beatId: 'hook',
    audioDataUrl: '/src/assets/audio/beat-hook.wav',
    durationSec: 7,
    spokenText: FIXED_STORYBOARD_BEATS[0].subtitles,
  },
  {
    beatId: 'problem',
    audioDataUrl: '/src/assets/audio/beat-problem.wav',
    durationSec: 8,
    spokenText: FIXED_STORYBOARD_BEATS[1].subtitles,
  },
  {
    beatId: 'turn',
    audioDataUrl: '/src/assets/audio/beat-turn.wav',
    durationSec: 8,
    spokenText: FIXED_STORYBOARD_BEATS[2].subtitles,
  },
  {
    beatId: 'close',
    audioDataUrl: '/src/assets/audio/beat-close.wav',
    durationSec: 7,
    spokenText: FIXED_STORYBOARD_BEATS[3].subtitles,
  },
];

export function cloneFixedStoryboardBeats(): StoryboardBeat[] {
  return FIXED_STORYBOARD_BEATS.map((b) => ({
    ...b,
    usedExpressions: [...b.usedExpressions],
    visualCue: { ...b.visualCue },
  }));
}

export function cloneFixedVoiceClips(): BeatAudioClip[] {
  return FIXED_VOICE_CLIPS.map((c) => ({ ...c }));
}
