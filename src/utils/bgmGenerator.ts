import type { BeatId, StoryboardBeat } from '../types';
import { getBeatVoiceStartOffset } from './filmRenderer';

export interface BgmRenderOptions {
  sampleRate: number;
  durationSec?: number;
  beats: StoryboardBeat[];
  beatAudioDurations?: Partial<Record<BeatId, number>>;
}

// Frequency helper from MIDI note number
function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Schedule a soft felt-piano / warm electric-piano note onto an OfflineAudioContext
function scheduleFeltNote(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  startTime: number,
  duration: number,
  midi: number,
  peakGain: number,
  pan = 0,
) {
  if (startTime >= ctx.length / ctx.sampleRate) return;

  const freq = midiToFreq(midi);
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const env = ctx.createGain();
  const panner = ctx.createStereoPanner();

  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(freq, startTime);

  // Very subtle warm 2nd harmonic for felt-key body without brightness/harshness
  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(freq * 2, startTime);

  const osc2Gain = ctx.createGain();
  osc2Gain.gain.setValueAtTime(0.08, startTime);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(920, startTime);
  filter.Q.setValueAtTime(0.5, startTime);

  panner.pan.setValueAtTime(pan, startTime);

  const attack = 0.035;
  const releaseStart = startTime + attack;
  const endTime = startTime + Math.max(attack + 0.15, duration);

  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(peakGain, releaseStart);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0001, peakGain * 0.28), releaseStart + duration * 0.45);
  env.gain.exponentialRampToValueAtTime(0.0001, endTime);

  osc1.connect(filter);
  osc2.connect(osc2Gain);
  osc2Gain.connect(filter);
  filter.connect(env);
  env.connect(panner);
  panner.connect(dest);

  osc1.start(startTime);
  osc2.start(startTime);
  osc1.stop(endTime + 0.04);
  osc2.stop(endTime + 0.04);
}

// Schedule a soft warm ambient pad chord
function scheduleWarmPadChord(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  startTime: number,
  duration: number,
  midis: number[],
  peakGain: number,
) {
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(560, startTime);
  filter.Q.setValueAtTime(0.4, startTime);

  const env = ctx.createGain();
  const fade = Math.min(0.9, duration * 0.28);
  const endTime = startTime + duration;

  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(peakGain, startTime + fade);
  env.gain.setValueAtTime(peakGain, Math.max(startTime + fade, endTime - fade));
  env.gain.linearRampToValueAtTime(0.0001, endTime);

  filter.connect(env);
  env.connect(dest);

  const perVoiceGain = 1 / Math.max(1, midis.length);

  midis.forEach((midi, idx) => {
    const baseFreq = midiToFreq(midi);
    // Gentle left/right detuned sine voices for calm studio warmth
    const offsets = [-3.5, 3.5];
    offsets.forEach((cents, cIdx) => {
      const osc = ctx.createOscillator();
      const vGain = ctx.createGain();
      const panner = ctx.createStereoPanner();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, startTime);
      osc.detune.setValueAtTime(cents, startTime);

      vGain.gain.setValueAtTime(perVoiceGain * 0.5, startTime);
      panner.pan.setValueAtTime(cIdx === 0 ? -0.22 : 0.22, startTime);

      osc.connect(vGain);
      vGain.connect(panner);
      panner.connect(filter);

      osc.start(startTime);
      osc.stop(endTime + 0.05);
    });

    // Subtle root reinforcement an octave down only for the chord root
    if (idx === 0) {
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(baseFreq / 2, startTime);
      subGain.gain.setValueAtTime(perVoiceGain * 0.28, startTime);
      sub.connect(subGain);
      subGain.connect(filter);
      sub.start(startTime);
      sub.stop(endTime + 0.05);
    }
  });
}

/**
 * Generates a gentle, unobtrusive 30-second instrumental soundtrack tailored
 * for English-learning dialogue films:
 * - Warm felt piano arpeggios + soft ambient pad (no harsh drums or sharp transients)
 * - Presence dip around 2.1 kHz so spoken English voices stay effortless to hear
 * - Automatic voice-ducking envelope during active spoken English windows
 */
export async function renderBackgroundMusicBuffer({
  sampleRate,
  durationSec = 30.2,
  beats,
  beatAudioDurations = {},
}: BgmRenderOptions): Promise<AudioBuffer> {
  const safeSampleRate = Math.max(22050, Math.min(48000, Math.round(sampleRate || 44100)));
  const totalSamples = Math.ceil(safeSampleRate * durationSec);
  const offline = new OfflineAudioContext(2, totalSamples, safeSampleRate);

  const musicBus = offline.createGain();
  musicBus.gain.setValueAtTime(1, 0);

  // Carve subtle space in the 2.1 kHz vocal clarity band
  const speechSpaceEq = offline.createBiquadFilter();
  speechSpaceEq.type = 'peaking';
  speechSpaceEq.frequency.setValueAtTime(2100, 0);
  speechSpaceEq.Q.setValueAtTime(0.8, 0);
  speechSpaceEq.gain.setValueAtTime(-3.5, 0);

  // Warm low-cut so small phone speakers don't muddle the voiceover
  const highpass = offline.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.setValueAtTime(95, 0);

  // Voice-ducking master gain: soft bed overall (~0.085 when speaking, ~0.145 during pauses/intro)
  const duckGain = offline.createGain();
  const baseBedGain = 0.145;
  const duckedGain = 0.082;

  duckGain.gain.setValueAtTime(0.0001, 0);
  duckGain.gain.linearRampToValueAtTime(baseBedGain, 0.75);

  for (const beat of beats) {
    const offset = getBeatVoiceStartOffset(beat.id);
    const voiceDur = beatAudioDurations[beat.id] ?? Math.max(2.5, beat.durationSec - offset - 0.6);
    const voiceStart = Math.max(0.8, beat.startSec + offset - 0.12);
    const voiceEnd = Math.min(29.3, beat.startSec + offset + voiceDur + 0.18);

    if (voiceEnd > voiceStart + 0.2) {
      duckGain.gain.setValueAtTime(baseBedGain, Math.max(0.75, voiceStart - 0.18));
      duckGain.gain.linearRampToValueAtTime(duckedGain, voiceStart + 0.08);
      duckGain.gain.setValueAtTime(duckedGain, Math.max(voiceStart + 0.1, voiceEnd - 0.12));
      duckGain.gain.linearRampToValueAtTime(baseBedGain, Math.min(29.4, voiceEnd + 0.35));
    }
  }

  // Smooth ending fade-out at end card
  duckGain.gain.setValueAtTime(baseBedGain, 28.1);
  duckGain.gain.linearRampToValueAtTime(0.0001, 29.85);

  musicBus.connect(highpass);
  highpass.connect(speechSpaceEq);
  speechSpaceEq.connect(duckGain);
  duckGain.connect(offline.destination);

  // 8 calm chord sections across 30s matching the story's emotional arc:
  // Cover+Hook (0-7s): Fmaj7 -> Em7 (light relatable opening)
  // Problem (7-15s): Am7 -> Dm7 -> Gsus4 (calm reflective tension)
  // Turn (15-23s): Fmaj7 -> G6 (hopeful lift)
  // Close (23-30s): Cmaj9 (warm peaceful resolution)
  const chordPlan: {
    start: number;
    end: number;
    pad: number[];
    arp: number[];
    melody?: { at: number; midi: number; dur: number }[];
  }[] = [
    {
      start: 0.0,
      end: 3.6,
      pad: [53, 57, 60, 64], // Fmaj7
      arp: [65, 69, 72, 76, 72, 69],
      melody: [{ at: 0.9, midi: 76, dur: 1.6 }],
    },
    {
      start: 3.6,
      end: 7.0,
      pad: [52, 55, 59, 62], // Em7
      arp: [64, 67, 71, 74, 71, 67],
    },
    {
      start: 7.0,
      end: 11.0,
      pad: [57, 60, 64, 67], // Am7
      arp: [69, 72, 76, 79, 76, 72],
    },
    {
      start: 11.0,
      end: 15.0,
      pad: [50, 53, 57, 60], // Dm7 -> gentle Gsus4 lift at tail
      arp: [62, 65, 69, 72, 69, 65],
    },
    {
      start: 15.0,
      end: 19.0,
      pad: [53, 57, 60, 64], // Fmaj7
      arp: [65, 69, 72, 76, 79, 76],
      melody: [
        { at: 15.2, midi: 76, dur: 1.4 },
        { at: 17.1, midi: 77, dur: 1.4 },
      ],
    },
    {
      start: 19.0,
      end: 23.0,
      pad: [55, 59, 62, 64], // G6
      arp: [67, 71, 74, 76, 79, 76],
      melody: [
        { at: 19.2, midi: 79, dur: 1.5 },
        { at: 21.1, midi: 81, dur: 1.5 },
      ],
    },
    {
      start: 23.0,
      end: 29.8,
      pad: [48, 55, 60, 64, 67, 74], // Cmaj9 warm finale
      arp: [64, 67, 72, 74, 76, 79, 76, 74],
      melody: [
        { at: 23.2, midi: 84, dur: 1.9 },
        { at: 25.5, midi: 79, dur: 1.8 },
        { at: 27.4, midi: 76, dur: 2.1 },
      ],
    },
  ];

  const stepSec = 0.65; // gentle ~92 BPM quarter-pulse arpeggio spacing

  for (const section of chordPlan) {
    const dur = section.end - section.start;
    scheduleWarmPadChord(offline, musicBus, section.start, dur, section.pad, 0.34);

    let stepIdx = 0;
    for (let t = section.start + 0.15; t < section.end - 0.35; t += stepSec) {
      const midi = section.arp[stepIdx % section.arp.length];
      const pan = stepIdx % 2 === 0 ? -0.18 : 0.18;
      scheduleFeltNote(offline, musicBus, t, 1.35, midi, 0.24, pan);
      stepIdx += 1;
    }

    if (section.melody) {
      for (const m of section.melody) {
        scheduleFeltNote(offline, musicBus, m.at, m.dur, m.midi, 0.22, 0.08);
      }
    }
  }

  return await offline.startRendering();
}
