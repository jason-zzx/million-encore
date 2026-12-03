import type { AudioMode, BattleEvent, SceneBgmKey, Specialty } from '../types/game';
import { loadAudioMode, saveAudioMode } from './storage';

export type BgmTrackKey =
  | Exclude<SceneBgmKey, 'map'>
  | 'map_courtyard'
  | 'map_tokusatsu'
  | 'map_castle'
  | 'map_rift'
  | 'battle_boss_enraged';
export type UiClickKind = 'tap' | 'confirm' | 'cancel' | 'disabled' | 'node' | 'select';
export type CombatSfxKind =
  | 'slash'
  | 'beam'
  | 'aoe'
  | 'enemy_hit'
  | 'shield_block'
  | 'evade'
  | 'heal'
  | 'shield_gain'
  | 'buff'
  | 'swap'
  | 'ko';

type DrumHit = 'K' | 'S' | 'H' | 'KH' | 'KS';

interface BgmPattern {
  bpm: number;
  bass: readonly (number | null)[];
  bassDurSteps: number;
  lead: readonly (number | null)[];
  leadWave: OscillatorType;
  leadDetuneCents?: number;
  leadCutoff: number;
  leadDurSteps: number;
  leadGain: number;
  arp?: readonly (number | null)[];
  arpWave?: OscillatorType;
  arpGain?: number;
  chords?: readonly (readonly number[] | null)[];
  chordWave?: OscillatorType;
  chordDurSteps?: number;
  chordGain?: number;
  drums: readonly (DrumHit | null)[];
  drumGain: number;
}

const BGM_VOLUME = 0.27;
const SFX_VOLUME = 0.78;
const LOOKAHEAD_SEC = 0.14;
const SCHEDULER_MS = 40;
const PATTERN_STEPS = 64;

const midiToHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

// 64-step (4-bar) distinct compositions with separate scales, bass grooves, chords, and timbres
const BGM_PATTERNS: Record<BgmTrackKey, BgmPattern> = {
  // Title: Eb major 104 BPM — lush theater ballad / idol showtime overture, warm pads, no arcade drums
  title: {
    bpm: 104,
    bassDurSteps: 6,
    leadWave: 'sine',
    leadDetuneCents: 6,
    leadCutoff: 2400,
    leadDurSteps: 3.5,
    leadGain: 0.17,
    arpWave: 'triangle',
    arpGain: 0.055,
    chordWave: 'triangle',
    chordDurSteps: 7.5,
    chordGain: 0.055,
    drumGain: 0.025,
    bass: [
      51, null, null, null, null, null, null, null, 46, null, null, null, null, null, 50, null,
      44, null, null, null, null, null, null, null, 51, null, null, null, null, null, 43, null,
      41, null, null, null, null, null, null, null, 46, null, null, null, null, null, 50, null,
      48, null, null, null, 46, null, null, null, 51, null, null, null, null, null, null, null,
    ],
    chords: [
      [63, 67, 70, 74], null, null, null, null, null, null, null,
      [62, 67, 70, 74], null, null, null, null, null, null, null,
      [63, 68, 72, 75], null, null, null, null, null, null, null,
      [63, 67, 70, 75], null, null, null, null, null, null, null,
      [65, 68, 72, 75], null, null, null, null, null, null, null,
      [62, 65, 68, 70], null, null, null, null, null, null, null,
      [63, 67, 70, 72], null, null, null, [65, 68, 70, 75], null, null, null,
      [63, 67, 70, 75], null, null, null, null, null, null, null,
    ],
    lead: [
      79, null, null, null, 77, null, 75, null, 70, null, null, null, null, null, 72, null,
      75, null, null, null, 79, null, null, null, 80, null, 79, null, 75, null, null, null,
      77, null, null, null, 75, null, 74, null, 72, null, null, null, 74, null, 75, null,
      79, null, null, null, 77, null, 74, null, 75, null, null, null, null, null, null, null,
    ],
    arp: [
      null, null, 70, null, 75, null, 79, null, null, null, 70, null, 74, null, 79, null,
      null, null, 72, null, 75, null, 80, null, null, null, 70, null, 75, null, 79, null,
      null, null, 72, null, 75, null, 77, null, null, null, 68, null, 72, null, 74, null,
      null, null, 72, null, 75, null, 74, null, null, null, 70, null, 75, null, null, null,
    ],
    drums: [
      'K', null, null, null, null, null, null, null, 'H', null, null, null, null, null, null, null,
      'K', null, null, null, null, null, null, null, 'H', null, null, null, null, null, null, null,
      'K', null, null, null, null, null, null, null, 'H', null, null, null, null, null, null, null,
      'K', null, null, null, null, null, null, null, 'H', null, null, null, 'H', null, null, null,
    ],
  },

  // Act 1 Map (courtyard): C major 122 BPM — jaunty RPG overworld march, walking bass + staccato marimba
  map_courtyard: {
    bpm: 122,
    bassDurSteps: 2.2,
    leadWave: 'triangle',
    leadCutoff: 3000,
    leadDurSteps: 1.4,
    leadGain: 0.16,
    arpWave: 'sine',
    arpGain: 0.06,
    drumGain: 0.085,
    bass: [
      48, null, null, null, 52, null, null, null, 55, null, null, null, 52, null, null, null,
      45, null, null, null, 48, null, null, null, 52, null, null, null, 55, null, null, null,
      41, null, null, null, 45, null, null, null, 50, null, null, null, 45, null, null, null,
      43, null, null, null, 47, null, null, null, 50, null, null, null, 55, null, 53, null,
    ],
    lead: [
      76, null, null, 79, null, null, 81, null, 79, null, 76, null, 74, null, 72, null,
      69, null, null, 72, null, null, 76, null, 74, null, null, null, null, null, 72, null,
      77, null, 76, null, 74, null, 72, null, 69, null, null, 72, 74, null, 76, null,
      74, null, null, 79, null, null, 77, null, 74, null, 71, null, 67, null, null, null,
    ],
    arp: [
      60, null, 64, null, 67, null, 64, null, 60, null, 64, null, 67, null, 64, null,
      57, null, 60, null, 64, null, 60, null, 57, null, 60, null, 64, null, 60, null,
      65, null, 69, null, 72, null, 69, null, 62, null, 65, null, 69, null, 65, null,
      67, null, 71, null, 74, null, 71, null, 67, null, 71, null, 74, null, null, null,
    ],
    drums: [
      'K', null, 'H', null, 'S', null, 'H', null, 'K', null, 'K', null, 'S', null, 'H', null,
      'K', null, 'H', null, 'S', null, 'H', null, 'K', null, 'H', null, 'S', null, 'H', 'S',
      'K', null, 'H', null, 'S', null, 'H', null, 'K', null, 'K', null, 'S', null, 'H', null,
      'K', null, 'H', null, 'S', null, 'H', null, 'K', null, 'S', null, 'S', null, 'H', null,
    ],
  },

  // Act 2 Map (tokusatsu): A minor 128 BPM — neon tokusatsu hero patrol synthwave
  map_tokusatsu: {
    bpm: 128,
    bassDurSteps: 1.6,
    leadWave: 'square',
    leadDetuneCents: 6,
    leadCutoff: 2150,
    leadDurSteps: 1.7,
    leadGain: 0.085,
    arpWave: 'triangle',
    arpGain: 0.05,
    chordWave: 'sawtooth',
    chordDurSteps: 2.0,
    chordGain: 0.04,
    drumGain: 0.1,
    bass: [
      45, null, 45, null, 45, null, 45, null, 45, null, 45, null, 43, null, 45, null,
      41, null, 41, null, 41, null, 41, null, 43, null, 43, null, 43, null, 43, null,
      38, null, 38, null, 38, null, 41, null, 45, null, 45, null, 43, null, 45, null,
      41, null, 41, null, 41, null, 41, null, 40, null, 40, null, 44, null, 47, null,
    ],
    chords: [
      [69, 72, 76], null, null, null, null, null, [69, 72, 76], null,
      null, null, null, null, [67, 71, 74], null, null, null,
      [65, 69, 72], null, null, null, null, null, [65, 69, 72], null,
      [67, 71, 74], null, null, null, null, null, null, null,
      [62, 65, 69], null, null, null, null, null, [65, 69, 72], null,
      [69, 72, 76], null, null, null, null, null, null, null,
      [65, 69, 72], null, null, null, null, null, [65, 69, 72], null,
      [64, 68, 71], null, null, null, [64, 68, 74], null, null, null,
    ],
    lead: [
      69, null, 76, null, 74, null, 72, null, 74, null, 76, null, 79, null, null, null,
      77, null, 76, null, 74, null, 72, null, 74, null, null, null, 71, null, null, null,
      74, null, 77, null, 76, null, 74, null, 72, null, 76, null, 81, null, null, null,
      79, null, 77, null, 76, null, 74, null, 76, null, null, null, 71, null, null, null,
    ],
    arp: [
      null, 69, null, 72, null, 76, null, 72, null, 69, null, 72, null, 76, null, 72,
      null, 65, null, 69, null, 72, null, 69, null, 67, null, 71, null, 74, null, 71,
      null, 62, null, 65, null, 69, null, 65, null, 69, null, 72, null, 76, null, 72,
      null, 65, null, 69, null, 72, null, 69, null, 64, null, 68, null, 71, null, 68,
    ],
    drums: [
      'K', null, 'H', null, 'S', null, 'H', null, 'K', null, 'H', 'K', 'S', null, 'H', null,
      'K', null, 'H', null, 'S', null, 'H', null, 'K', null, 'H', null, 'S', null, 'H', 'S',
      'K', null, 'H', null, 'S', null, 'H', null, 'K', null, 'H', 'K', 'S', null, 'H', null,
      'K', null, 'H', null, 'S', null, 'H', null, 'K', null, 'S', null, 'S', null, 'KH', null,
    ],
  },

  // Act 3 Map (castle): D harmonic minor 114 BPM — gothic Demon Castle harpsichord & stately march
  map_castle: {
    bpm: 114,
    bassDurSteps: 3.2,
    leadWave: 'triangle',
    leadCutoff: 2500,
    leadDurSteps: 1.8,
    leadGain: 0.145,
    arpWave: 'sawtooth',
    arpGain: 0.045,
    drumGain: 0.075,
    bass: [
      50, null, null, null, 45, null, null, null, 50, null, null, null, 48, null, null, null,
      46, null, null, null, 41, null, null, null, 45, null, null, null, 49, null, null, null,
      43, null, null, null, 46, null, null, null, 50, null, null, null, 45, null, null, null,
      40, null, null, null, 46, null, null, null, 45, null, null, null, 33, null, null, null,
    ],
    lead: [
      74, null, 76, null, 77, null, 81, null, 80, null, 81, null, 77, null, 74, null,
      70, null, 72, null, 74, null, 77, null, 76, null, null, null, 73, null, null, null,
      79, null, 77, null, 75, null, 74, null, 77, null, 76, null, 74, null, 69, null,
      70, null, 74, null, 76, null, 74, null, 73, null, null, null, 69, null, null, null,
    ],
    arp: [
      62, 65, 69, 74, 62, 65, 69, 74, 62, 65, 69, 74, 60, 65, 69, 72,
      58, 62, 65, 70, 58, 62, 65, 70, 57, 61, 64, 69, 61, 64, 69, 73,
      55, 58, 62, 67, 55, 58, 62, 67, 62, 65, 69, 74, 62, 65, 69, 74,
      58, 64, 67, 70, 58, 64, 67, 70, 57, 61, 64, 69, 61, 64, 67, 73,
    ],
    drums: [
      'K', null, null, null, 'S', null, 'H', null, 'K', null, null, null, 'S', null, 'H', null,
      'K', null, null, null, 'S', null, 'H', null, 'K', null, 'H', null, 'S', null, 'H', null,
      'K', null, null, null, 'S', null, 'H', null, 'K', null, null, null, 'S', null, 'H', null,
      'K', null, null, null, 'S', null, 'H', null, 'K', null, 'S', null, 'S', null, 'H', null,
    ],
  },

  // Act 4 Map (rift): F# minor 130 BPM — crystalline cosmic space-time rift
  map_rift: {
    bpm: 130,
    bassDurSteps: 2.5,
    leadWave: 'sine',
    leadDetuneCents: 8,
    leadCutoff: 2800,
    leadDurSteps: 3.0,
    leadGain: 0.145,
    arpWave: 'sine',
    arpGain: 0.06,
    drumGain: 0.065,
    bass: [
      42, null, null, 42, null, null, 42, null, 42, null, null, 42, null, null, 49, null,
      38, null, null, 38, null, null, 38, null, 38, null, null, 38, null, null, 45, null,
      35, null, null, 35, null, null, 35, null, 40, null, null, 40, null, null, 47, null,
      37, null, null, 37, null, null, 37, null, 37, null, null, 44, null, null, 49, null,
    ],
    lead: [
      85, null, null, null, 83, null, null, null, 81, null, null, null, 80, null, null, null,
      78, null, null, null, null, null, 81, null, 80, null, null, null, 76, null, null, null,
      74, null, null, null, 78, null, null, null, 76, null, null, null, 80, null, null, null,
      78, null, null, null, 77, null, null, null, 73, null, null, null, null, null, null, null,
    ],
    arp: [
      66, 69, 73, 78, 66, 69, 73, 78, 66, 69, 73, 80, 78, 73, 69, 66,
      62, 66, 69, 73, 62, 66, 69, 73, 62, 66, 69, 76, 73, 69, 66, 62,
      59, 62, 66, 69, 59, 62, 66, 69, 64, 68, 71, 76, 71, 68, 64, 59,
      61, 66, 68, 73, 61, 66, 68, 73, 61, 65, 68, 73, 77, 73, 68, 61,
    ],
    drums: [
      'K', null, 'H', null, null, null, 'K', null, 'H', null, 'K', null, 'S', null, 'H', null,
      'K', null, 'H', null, null, null, 'K', null, 'H', null, 'K', null, 'S', null, 'H', null,
      'K', null, 'H', null, null, null, 'K', null, 'H', null, 'K', null, 'S', null, 'H', null,
      'K', null, 'H', null, null, null, 'K', null, 'H', null, 'S', null, 'S', null, 'H', null,
    ],
  },

  // Shop: Fmaj7 96 BPM — relaxed Bossa lounge electric-piano chords + syncopated bass
  shop: {
    bpm: 96,
    bassDurSteps: 2.8,
    leadWave: 'sine',
    leadCutoff: 1650,
    leadDurSteps: 2.2,
    leadGain: 0.13,
    chordWave: 'sine',
    chordDurSteps: 2.3,
    chordGain: 0.065,
    drumGain: 0.035,
    bass: [
      41, null, null, 48, null, null, 41, null, null, null, 48, null, null, null, 41, null,
      40, null, null, 47, null, null, 40, null, null, null, 47, null, null, null, 40, null,
      38, null, null, 45, null, null, 38, null, null, null, 45, null, null, null, 43, null,
      48, null, null, 55, null, null, 48, null, null, null, 55, null, null, null, 52, null,
    ],
    chords: [
      [65, 69, 72, 76], null, null, [65, 69, 72, 76], null, null, [65, 69, 72, 76], null,
      null, null, [65, 69, 72, 76], null, [65, 69, 72, 76], null, null, null,
      [64, 67, 71, 74], null, null, [64, 67, 71, 74], null, null, [64, 67, 71, 74], null,
      null, null, [64, 67, 71, 74], null, [64, 67, 71, 74], null, null, null,
      [62, 65, 69, 72], null, null, [62, 65, 69, 72], null, null, [62, 65, 69, 72], null,
      null, null, [62, 65, 69, 72], null, [67, 71, 74, 77], null, null, null,
      [64, 67, 71, 72], null, null, [64, 67, 71, 72], null, null, [64, 67, 71, 72], null,
      null, null, [64, 67, 71, 72], null, null, null, null, null,
    ],
    lead: [
      null, null, 76, null, 77, null, 81, null, null, null, 79, null, 76, null, null, null,
      null, null, 74, null, 76, null, 79, null, null, null, 76, null, 74, null, null, null,
      null, null, 72, null, 74, null, 77, null, null, null, 76, null, 74, null, 72, null,
      71, null, null, 74, null, null, 72, null, null, null, null, null, null, null, null, null,
    ],
    drums: [
      'K', null, 'H', null, null, null, 'K', 'H', null, null, 'H', null, 'K', null, 'H', null,
      'K', null, 'H', null, null, null, 'K', 'H', null, null, 'H', null, 'K', null, 'H', null,
      'K', null, 'H', null, null, null, 'K', 'H', null, null, 'H', null, 'K', null, 'H', null,
      'K', null, 'H', null, null, null, 'K', 'H', null, null, 'H', null, 'S', null, 'H', null,
    ],
  },

  // Event / Campfire: G Dorian 108 BPM — whimsical pizzicato backstage interlude
  event: {
    bpm: 108,
    bassDurSteps: 1.5,
    leadWave: 'triangle',
    leadCutoff: 2100,
    leadDurSteps: 1.2,
    leadGain: 0.145,
    arpWave: 'sine',
    arpGain: 0.065,
    drumGain: 0.05,
    bass: [
      43, null, null, null, 50, null, null, null, 43, null, null, null, 46, null, null, null,
      48, null, null, null, 52, null, null, null, 48, null, null, null, 55, null, null, null,
      39, null, null, null, 46, null, null, null, 39, null, null, null, 43, null, null, null,
      38, null, null, null, 45, null, null, null, 42, null, null, null, 38, null, null, null,
    ],
    lead: [
      74, null, 79, null, 77, null, 74, null, 70, null, null, null, 72, null, null, null,
      76, null, 79, null, 76, null, 74, null, 72, null, null, null, 70, null, null, null,
      75, null, 79, null, 77, null, 75, null, 74, null, null, null, 70, null, null, null,
      69, null, 74, null, 72, null, 69, null, 66, null, null, null, 69, null, null, null,
    ],
    arp: [
      null, null, 67, null, null, null, 70, null, null, null, 67, null, null, null, 74, null,
      null, null, 67, null, null, null, 72, null, null, null, 67, null, null, null, 76, null,
      null, null, 67, null, null, null, 70, null, null, null, 67, null, null, null, 75, null,
      null, null, 66, null, null, null, 69, null, null, null, 66, null, null, null, 74, null,
    ],
    drums: [
      'K', null, null, null, 'H', null, null, null, 'K', null, null, null, 'S', null, 'H', null,
      'K', null, null, null, 'H', null, null, null, 'K', null, null, null, 'S', null, 'H', null,
      'K', null, null, null, 'H', null, null, null, 'K', null, null, null, 'S', null, 'H', null,
      'K', null, null, null, 'H', null, null, null, 'K', null, 'H', null, 'S', null, 'H', null,
    ],
  },

  // Normal Battle: E minor 144 BPM — driving J-Rock / Idol Live Stage, 8th bass + detuned lead + power chord stabs
  battle_normal: {
    bpm: 144,
    bassDurSteps: 1.5,
    leadWave: 'square',
    leadDetuneCents: 9,
    leadCutoff: 2500,
    leadDurSteps: 1.8,
    leadGain: 0.085,
    arpWave: 'triangle',
    arpGain: 0.055,
    chordWave: 'sawtooth',
    chordDurSteps: 1.4,
    chordGain: 0.045,
    drumGain: 0.13,
    bass: [
      40, null, 40, null, 40, null, 40, null, 40, null, 40, null, 42, null, 43, null,
      48, null, 48, null, 48, null, 48, null, 50, null, 50, null, 50, null, 50, null,
      43, null, 43, null, 43, null, 42, null, 40, null, 40, null, 40, null, 40, null,
      48, null, 48, null, 48, null, 48, null, 47, null, 47, null, 51, null, 54, null,
    ],
    chords: [
      [64, 71], null, null, [64, 71], null, null, [64, 71], null,
      null, null, [64, 71], null, [64, 71], null, null, null,
      [60, 67], null, null, [60, 67], null, null, [62, 69], null,
      null, null, [62, 69], null, [62, 69], null, null, null,
      [67, 74], null, null, [66, 74], null, null, [64, 71], null,
      null, null, [64, 71], null, [64, 71], null, null, null,
      [60, 67], null, null, [60, 67], null, null, [59, 66], null,
      null, null, [59, 66], null, [63, 71], null, null, null,
    ],
    lead: [
      76, null, 76, null, 79, null, 78, null, 74, null, 76, null, 71, null, null, null,
      72, null, 74, null, 76, null, 79, null, 81, null, null, null, 78, null, null, null,
      79, null, 78, null, 76, null, 74, null, 76, null, 79, null, 83, null, null, null,
      81, null, 79, null, 78, null, 76, null, 75, null, null, null, 71, null, null, null,
    ],
    arp: [
      64, null, 67, null, 71, null, 67, null, 64, null, 67, null, 71, null, 74, null,
      60, null, 64, null, 67, null, 64, null, 62, null, 66, null, 69, null, 66, null,
      67, null, 71, null, 74, null, 71, null, 64, null, 67, null, 71, null, 67, null,
      60, null, 64, null, 67, null, 64, null, 59, null, 63, null, 66, null, 71, null,
    ],
    drums: [
      'KH', null, 'H', null, 'S', null, 'H', 'K', 'KH', null, 'K', null, 'S', null, 'H', null,
      'KH', null, 'H', null, 'S', null, 'H', 'K', 'KH', null, 'K', null, 'S', 'H', 'S', 'H',
      'KH', null, 'H', null, 'S', null, 'H', 'K', 'KH', null, 'K', null, 'S', null, 'H', null,
      'KH', null, 'H', null, 'S', null, 'H', 'K', 'KH', null, 'S', 'K', 'S', 'S', 'KS', 'S',
    ],
  },

  // Boss Battle: C# minor 156 BPM — galloping symphonic metal bass + neoclassical lead + organ stabs
  battle_boss: {
    bpm: 156,
    bassDurSteps: 1.0,
    leadWave: 'sawtooth',
    leadDetuneCents: 12,
    leadCutoff: 2550,
    leadDurSteps: 1.7,
    leadGain: 0.085,
    arpWave: 'triangle',
    arpGain: 0.055,
    chordWave: 'sawtooth',
    chordDurSteps: 3.5,
    chordGain: 0.05,
    drumGain: 0.145,
    bass: [
      37, null, 37, 37, 37, null, 37, 37, 37, null, 37, 37, 44, null, 40, null,
      33, null, 33, 33, 33, null, 33, 33, 35, null, 35, 35, 35, null, 35, 35,
      42, null, 42, 42, 42, null, 42, 42, 37, null, 37, 37, 37, null, 40, null,
      32, null, 32, 32, 32, null, 32, 32, 32, null, 39, null, 44, null, 48, null,
    ],
    chords: [
      [61, 64, 68], null, null, null, null, null, null, null,
      [61, 64, 68], null, null, null, null, null, null, null,
      [57, 61, 64], null, null, null, null, null, null, null,
      [59, 63, 66], null, null, null, null, null, null, null,
      [61, 66, 69], null, null, null, null, null, null, null,
      [61, 64, 68], null, null, null, null, null, null, null,
      [60, 63, 68], null, null, null, null, null, null, null,
      [60, 63, 68], null, null, null, [63, 68, 72], null, null, null,
    ],
    lead: [
      80, null, 81, null, 80, null, 78, null, 76, null, 75, null, 73, null, null, null,
      81, null, null, null, 79, null, 78, null, 75, null, null, null, 71, null, null, null,
      78, null, 80, null, 81, null, 85, null, 83, null, 81, null, 80, null, null, null,
      79, null, 80, null, 75, null, 73, null, 72, null, null, null, 68, null, null, null,
    ],
    arp: [
      61, null, 68, null, 64, null, 68, null, 61, null, 68, null, 64, null, 68, null,
      57, null, 64, null, 61, null, 64, null, 59, null, 66, null, 63, null, 66, null,
      66, null, 73, null, 69, null, 73, null, 61, null, 68, null, 64, null, 68, null,
      60, null, 68, null, 63, null, 68, null, 60, null, 68, null, 72, null, 75, null,
    ],
    drums: [
      'KH', null, 'K', 'H', 'S', null, 'H', 'K', 'KH', null, 'K', 'H', 'S', null, 'H', 'S',
      'KH', null, 'K', 'H', 'S', null, 'H', 'K', 'KH', null, 'K', 'H', 'S', 'H', 'S', 'H',
      'KH', null, 'K', 'H', 'S', null, 'H', 'K', 'KH', null, 'K', 'H', 'S', null, 'H', 'S',
      'KH', null, 'K', 'H', 'S', null, 'S', 'K', 'KS', null, 'S', 'K', 'S', 'S', 'KH', 'S',
    ],
  },

  // Boss Phase 2/3: Same C# minor clock, adds frantic baroque 16th shred arp & double-kick frenzy
  battle_boss_enraged: {
    bpm: 158,
    bassDurSteps: 1.0,
    leadWave: 'sawtooth',
    leadDetuneCents: 14,
    leadCutoff: 3400,
    leadDurSteps: 1.7,
    leadGain: 0.095,
    arpWave: 'square',
    arpGain: 0.055,
    chordWave: 'sawtooth',
    chordDurSteps: 3.5,
    chordGain: 0.055,
    drumGain: 0.155,
    bass: [
      37, 37, 37, 37, 37, null, 37, 37, 37, 37, 37, 37, 44, null, 40, null,
      33, 33, 33, 33, 33, null, 33, 33, 35, 35, 35, 35, 35, null, 35, 35,
      42, 42, 42, 42, 42, null, 42, 42, 37, 37, 37, 37, 37, null, 40, null,
      32, 32, 32, 32, 32, null, 32, 32, 32, null, 39, null, 44, null, 48, null,
    ],
    chords: [
      [61, 64, 68], null, null, null, null, null, null, null,
      [61, 64, 68], null, null, null, null, null, null, null,
      [57, 61, 64], null, null, null, null, null, null, null,
      [59, 63, 66], null, null, null, null, null, null, null,
      [61, 66, 69], null, null, null, null, null, null, null,
      [61, 64, 68], null, null, null, null, null, null, null,
      [60, 63, 68], null, null, null, null, null, null, null,
      [60, 63, 68], null, null, null, [63, 68, 72], null, null, null,
    ],
    lead: [
      80, null, 81, null, 80, null, 78, null, 76, null, 75, null, 73, null, 75, 76,
      81, null, 83, null, 81, null, 79, null, 75, null, null, null, 71, null, 75, null,
      78, null, 80, null, 81, null, 85, null, 83, null, 81, null, 80, null, null, null,
      84, null, 83, null, 80, null, 78, null, 75, null, 72, null, 75, null, 80, null,
    ],
    arp: [
      61, 64, 68, 73, 61, 64, 68, 73, 61, 64, 68, 73, 64, 68, 73, 76,
      57, 61, 64, 69, 57, 61, 64, 69, 59, 63, 66, 71, 59, 63, 66, 71,
      66, 69, 73, 78, 66, 69, 73, 78, 61, 64, 68, 73, 64, 68, 73, 76,
      60, 63, 68, 72, 60, 63, 68, 72, 63, 68, 72, 75, 68, 72, 75, 80,
    ],
    drums: [
      'KH', 'K', 'K', 'H', 'S', 'H', 'K', 'K', 'KH', 'K', 'K', 'H', 'S', 'H', 'K', 'S',
      'KH', 'K', 'K', 'H', 'S', 'H', 'K', 'K', 'KH', 'K', 'K', 'H', 'S', 'H', 'S', 'H',
      'KH', 'K', 'K', 'H', 'S', 'H', 'K', 'K', 'KH', 'K', 'K', 'H', 'S', 'H', 'K', 'S',
      'KH', 'K', 'K', 'H', 'S', 'H', 'S', 'K', 'KS', 'K', 'S', 'K', 'S', 'S', 'KH', 'S',
    ],
  },
};

const UI_CLICKS: Record<
  UiClickKind,
  readonly { wave: OscillatorType; freq: number; freqEnd?: number; dur: number; gain: number; delay?: number }[]
> = {
  disabled: [{ wave: 'triangle', freq: 145, freqEnd: 105, dur: 0.06, gain: 0.14 }],
  cancel: [{ wave: 'triangle', freq: 560, freqEnd: 370, dur: 0.055, gain: 0.14 }],
  select: [{ wave: 'sine', freq: 880, freqEnd: 1040, dur: 0.04, gain: 0.12 }],
  tap: [{ wave: 'triangle', freq: 740, freqEnd: 980, dur: 0.036, gain: 0.13 }],
  node: [
    { wave: 'triangle', freq: 587, dur: 0.06, gain: 0.16 },
    { wave: 'sine', freq: 880, dur: 0.09, gain: 0.16, delay: 0.045 },
  ],
  confirm: [
    { wave: 'triangle', freq: 659, dur: 0.06, gain: 0.16 },
    { wave: 'triangle', freq: 988, dur: 0.095, gain: 0.17, delay: 0.045 },
  ],
};

class TheaterAudioEngine {
  private ctx: AudioContext | null = null;
  private bgmBus: GainNode | null = null;
  private bgmDuck: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private mode: AudioMode = loadAudioMode();
  private scene: BgmTrackKey | null = null;
  private stepIdx = 0;
  private nextStepTime = 0;
  private timerId = 0;
  private duckTimer = 0;
  private lifecycleBound = false;
  private lastSfxAt = new Map<string, number>();
  private listeners = new Set<() => void>();

  getMode(): AudioMode {
    return this.mode;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  cycleMode(): AudioMode {
    const next: AudioMode = this.mode === 'mute' ? 'all' : this.mode === 'all' ? 'sfx' : 'mute';
    this.mode = next;
    saveAudioMode(next);
    this.syncBusGains();
    if (next === 'all') {
      this.ensureCtx();
      this.syncScheduler();
    } else {
      this.stopScheduler();
    }
    if (next !== 'mute') this.playUiClick('confirm');
    for (const listener of this.listeners) listener();
    return next;
  }

  bindLifecycle(): void {
    if (this.lifecycleBound || typeof window === 'undefined') return;
    this.lifecycleBound = true;
    const onGesture = () => this.unlock();
    window.addEventListener('pointerdown', onGesture, { passive: true });
    window.addEventListener('keydown', onGesture, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) {
        this.stopScheduler();
        void this.ctx.suspend();
        return;
      }
      this.unlock();
    });
  }

  unlock(): void {
    if (this.mode === 'mute') return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        if (this.ctx) this.nextStepTime = this.ctx.currentTime + 0.04;
        this.syncScheduler();
      });
      return;
    }
    this.syncScheduler();
  }

  setBgmScene(next: BgmTrackKey | null): void {
    const prev = this.scene;
    if (prev === next) return;
    const keepClock =
      (prev === 'battle_boss' && next === 'battle_boss_enraged') ||
      (prev === 'battle_boss_enraged' && next === 'battle_boss');
    this.scene = next;
    if (!keepClock) {
      this.stepIdx = 0;
      if (this.ctx) this.nextStepTime = this.ctx.currentTime + 0.06;
    }
    this.syncBusGains();
    this.syncScheduler();
  }

  private ensureCtx(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === 'undefined' || typeof window.AudioContext !== 'function') return null;
    try {
      const ctx = new window.AudioContext();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -13;
      comp.knee.value = 16;
      comp.ratio.value = 6;
      comp.attack.value = 0.003;
      comp.release.value = 0.14;
      comp.connect(ctx.destination);

      const bgmBus = ctx.createGain();
      const bgmDuck = ctx.createGain();
      const sfxBus = ctx.createGain();
      bgmDuck.gain.value = 1;
      bgmDuck.connect(bgmBus);
      bgmBus.connect(comp);
      sfxBus.connect(comp);

      const len = ctx.sampleRate;
      const noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;

      this.ctx = ctx;
      this.bgmBus = bgmBus;
      this.bgmDuck = bgmDuck;
      this.sfxBus = sfxBus;
      this.noiseBuf = noiseBuf;
      this.syncBusGains();
      return ctx;
    } catch {
      return null;
    }
  }

  private syncBusGains(): void {
    if (!this.ctx || !this.bgmBus || !this.sfxBus) return;
    const t = this.ctx.currentTime;
    const bgmTarget = this.mode === 'all' && this.scene ? BGM_VOLUME : 0;
    const sfxTarget = this.mode === 'mute' ? 0 : SFX_VOLUME;
    this.bgmBus.gain.cancelScheduledValues(t);
    this.bgmBus.gain.setTargetAtTime(bgmTarget, t, 0.04);
    this.sfxBus.gain.cancelScheduledValues(t);
    this.sfxBus.gain.setTargetAtTime(sfxTarget, t, 0.02);
  }

  private syncScheduler(): void {
    if (
      this.mode !== 'all' ||
      !this.scene ||
      !this.ctx ||
      this.ctx.state !== 'running' ||
      (typeof document !== 'undefined' && document.hidden)
    ) {
      this.stopScheduler();
      return;
    }
    if (this.timerId) return;
    if (this.nextStepTime < this.ctx.currentTime) {
      this.nextStepTime = this.ctx.currentTime + 0.04;
    }
    this.timerId = window.setInterval(() => this.pumpBgm(), SCHEDULER_MS);
    this.pumpBgm();
  }

  private stopScheduler(): void {
    if (!this.timerId || typeof window === 'undefined') return;
    window.clearInterval(this.timerId);
    this.timerId = 0;
  }

  private pumpBgm(): void {
    if (!this.ctx || !this.scene || this.mode !== 'all' || this.ctx.state !== 'running') return;
    const pat = BGM_PATTERNS[this.scene];
    const stepSec = 60 / pat.bpm / 4;
    // Clamp catch-up if tab stalled briefly so notes never pile onto one instant
    if (this.nextStepTime < this.ctx.currentTime - 0.15) {
      this.nextStepTime = this.ctx.currentTime + 0.03;
    }
    while (this.nextStepTime < this.ctx.currentTime + LOOKAHEAD_SEC) {
      const idx = this.stepIdx % PATTERN_STEPS;
      this.scheduleBgmStep(pat, idx, this.nextStepTime, stepSec);
      this.nextStepTime += stepSec;
      this.stepIdx = (idx + 1) % PATTERN_STEPS;
    }
  }

  private scheduleBgmStep(pat: BgmPattern, idx: number, t: number, stepSec: number): void {
    const dest = this.bgmDuck;
    if (!this.ctx || !dest) return;
    const bassMidi = pat.bass[idx];
    if (bassMidi !== null) {
      this.tone(dest, t, {
        wave: 'triangle',
        freq: midiToHz(bassMidi),
        dur: stepSec * pat.bassDurSteps,
        gain: 0.22,
        attack: 0.006,
      });
    }
    const chord = pat.chords?.[idx];
    if (chord) {
      for (const m of chord) {
        this.tone(dest, t, {
          wave: pat.chordWave ?? 'triangle',
          freq: midiToHz(m),
          dur: stepSec * (pat.chordDurSteps ?? 2),
          gain: pat.chordGain ?? 0.05,
          attack: 0.015,
          cutoff: 1700,
        });
      }
    }
    const leadMidi = pat.lead[idx];
    if (leadMidi !== null) {
      const leadFreq = midiToHz(leadMidi);
      this.tone(dest, t, {
        wave: pat.leadWave,
        freq: leadFreq,
        dur: stepSec * pat.leadDurSteps,
        gain: pat.leadGain,
        attack: 0.009,
        cutoff: pat.leadCutoff,
      });
      if (pat.leadDetuneCents) {
        this.tone(dest, t, {
          wave: pat.leadWave,
          freq: leadFreq,
          detuneCents: pat.leadDetuneCents,
          dur: stepSec * pat.leadDurSteps,
          gain: pat.leadGain * 0.65,
          attack: 0.012,
          cutoff: pat.leadCutoff,
        });
      }
    }
    const arpMidi = pat.arp?.[idx] ?? null;
    if (arpMidi !== null) {
      this.tone(dest, t, {
        wave: pat.arpWave ?? 'sine',
        freq: midiToHz(arpMidi),
        dur: stepSec * 0.85,
        gain: pat.arpGain ?? 0.05,
        attack: 0.004,
        cutoff: 2800,
      });
    }
    const drum = pat.drums[idx];
    if (!drum || pat.drumGain <= 0) return;
    if (drum === 'K' || drum === 'KH' || drum === 'KS') {
      this.tone(dest, t, {
        wave: 'sine',
        freq: 130,
        freqEnd: 42,
        dur: 0.095,
        gain: pat.drumGain * 1.55,
        attack: 0.002,
      });
    }
    if (drum === 'S' || drum === 'KS') {
      this.tone(dest, t, {
        wave: 'triangle',
        freq: 195,
        freqEnd: 105,
        dur: 0.05,
        gain: pat.drumGain * 0.7,
        attack: 0.002,
      });
      this.noise(dest, t, {
        dur: 0.08,
        gain: pat.drumGain * 0.95,
        filterType: 'bandpass',
        freq: 2100,
        q: 1.1,
      });
    }
    if (drum === 'H' || drum === 'KH') {
      this.noise(dest, t, {
        dur: 0.026,
        gain: pat.drumGain * 0.45,
        filterType: 'highpass',
        freq: 6800,
      });
    }
  }

  private duckBgm(durationMs: number): void {
    if (!this.ctx || !this.bgmDuck || this.mode !== 'all') return;
    const t = this.ctx.currentTime;
    this.bgmDuck.gain.cancelScheduledValues(t);
    this.bgmDuck.gain.setTargetAtTime(0.28, t, 0.03);
    if (this.duckTimer) window.clearTimeout(this.duckTimer);
    this.duckTimer = window.setTimeout(() => {
      this.duckTimer = 0;
      if (!this.ctx || !this.bgmDuck) return;
      this.bgmDuck.gain.setTargetAtTime(1, this.ctx.currentTime, 0.14);
    }, durationMs);
  }

  private readySfx(throttleKey?: string, minGapMs = 0): { ctx: AudioContext; bus: GainNode; t: number } | null {
    if (this.mode === 'mute') return null;
    if (throttleKey && minGapMs > 0 && typeof performance !== 'undefined') {
      const now = performance.now();
      const prev = this.lastSfxAt.get(throttleKey) ?? 0;
      if (now - prev < minGapMs) return null;
      this.lastSfxAt.set(throttleKey, now);
    }
    const ctx = this.ensureCtx();
    if (!ctx || !this.sfxBus) return null;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    return { ctx, bus: this.sfxBus, t: ctx.currentTime };
  }

  private tone(
    dest: AudioNode,
    t: number,
    opts: {
      wave: OscillatorType;
      freq: number;
      freqEnd?: number;
      detuneCents?: number;
      dur: number;
      gain: number;
      attack?: number;
      cutoff?: number;
      modFreq?: number;
      modDepth?: number;
      modDepthEnd?: number;
    },
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = opts.wave;
    osc.frequency.setValueAtTime(opts.freq, t);
    if (opts.detuneCents) osc.detune.setValueAtTime(opts.detuneCents, t);
    if (opts.freqEnd && opts.freqEnd !== opts.freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), t + opts.dur);
    }

    if (opts.modFreq && opts.modDepth) {
      const mod = this.ctx.createOscillator();
      const modGain = this.ctx.createGain();
      mod.type = 'sine';
      mod.frequency.setValueAtTime(opts.modFreq, t);
      modGain.gain.setValueAtTime(opts.modDepth, t);
      if (opts.modDepthEnd !== undefined) {
        modGain.gain.exponentialRampToValueAtTime(Math.max(1, opts.modDepthEnd), t + opts.dur);
      }
      mod.connect(modGain);
      modGain.connect(osc.frequency);
      mod.start(t);
      mod.stop(t + opts.dur + 0.02);
    }

    const atk = opts.attack ?? (opts.modFreq ? 0.003 : 0.005);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(opts.gain, t + atk);
    env.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(atk + 0.01, opts.dur));

    if (opts.cutoff) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(opts.cutoff, t);
      osc.connect(filter);
      filter.connect(env);
    } else {
      osc.connect(env);
    }
    env.connect(dest);
    osc.start(t);
    osc.stop(t + opts.dur + 0.02);
  }

  private noise(
    dest: AudioNode,
    t: number,
    opts: {
      dur: number;
      gain: number;
      filterType: BiquadFilterType;
      freq: number;
      freqEnd?: number;
      q?: number;
    },
  ): void {
    if (!this.ctx || !this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = opts.filterType;
    filter.frequency.setValueAtTime(opts.freq, t);
    if (opts.freqEnd) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), t + opts.dur);
    }
    if (opts.q) filter.Q.value = opts.q;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(opts.gain, t + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);

    src.connect(filter);
    filter.connect(env);
    env.connect(dest);
    src.start(t);
    src.stop(t + opts.dur + 0.02);
  }

  playUiClick(kind: UiClickKind = 'tap'): void {
    const s = this.readySfx(`ui_${kind}`, 35);
    if (!s) return;
    for (const step of UI_CLICKS[kind]) {
      this.tone(s.bus, s.t + (step.delay ?? 0), step);
    }
  }

  playNotePush(specialty: Specialty, slotIndex: number): void {
    const s = this.readySfx('note_push', 35);
    if (!s) return;
    const baseMidi = specialty === 'vocal' ? 76 : specialty === 'dance' ? 73 : 71;
    const freq = midiToHz(baseMidi + (slotIndex >= 1 ? 4 : 0));
    this.tone(s.bus, s.t, {
      wave: 'sine',
      freq,
      modFreq: freq * 2,
      modDepth: 140,
      modDepthEnd: 15,
      dur: 0.15,
      gain: 0.17,
    });
  }

  playCombatSfx(kind: CombatSfxKind, opts?: { crit?: boolean }): void {
    const isHit = kind === 'slash' || kind === 'beam' || kind === 'aoe';
    const key = isHit ? (opts?.crit ? 'player_hit_crit' : 'player_hit') : kind;
    const s = this.readySfx(key, isHit || kind === 'enemy_hit' ? 42 : 55);
    if (!s) return;
    const jitter = 0.96 + Math.random() * 0.08;

    if (kind === 'slash') {
      // Blade shing -> air slice -> solid impact thud
      this.tone(s.bus, s.t, {
        wave: 'sine',
        freq: 1850 * jitter,
        freqEnd: 980,
        modFreq: 4460,
        modDepth: 620,
        modDepthEnd: 40,
        dur: 0.055,
        gain: 0.14,
      });
      this.noise(s.bus, s.t, {
        dur: 0.075,
        gain: 0.24,
        filterType: 'bandpass',
        freq: 3200 * jitter,
        freqEnd: 650,
        q: 1.6,
      });
      this.tone(s.bus, s.t + 0.02, { wave: 'triangle', freq: 215 * jitter, freqEnd: 52, dur: 0.11, gain: 0.3 });
    } else if (kind === 'beam') {
      // Crystalline FM energy beam + resonant fifth tail
      this.tone(s.bus, s.t, {
        wave: 'sine',
        freq: 1280 * jitter,
        freqEnd: 360,
        modFreq: 310,
        modDepth: 520,
        modDepthEnd: 40,
        dur: 0.16,
        gain: 0.2,
      });
      this.tone(s.bus, s.t + 0.035, { wave: 'sine', freq: 784 * jitter, dur: 0.14, gain: 0.12 });
      this.tone(s.bus, s.t + 0.055, { wave: 'sine', freq: 1175 * jitter, dur: 0.13, gain: 0.09 });
    } else if (kind === 'aoe') {
      // Sweeping surge -> deep sub boom -> wide detuned impact & sparkle tail
      this.noise(s.bus, s.t, { dur: 0.22, gain: 0.24, filterType: 'bandpass', freq: 650, freqEnd: 2400, q: 1.0 });
      this.tone(s.bus, s.t + 0.02, { wave: 'sine', freq: 145 * jitter, freqEnd: 36, dur: 0.25, gain: 0.34 });
      this.tone(s.bus, s.t + 0.03, {
        wave: 'sine',
        freq: 260 * jitter,
        freqEnd: 110,
        modFreq: 520,
        modDepth: 380,
        modDepthEnd: 20,
        dur: 0.22,
        gain: 0.18,
      });
      this.noise(s.bus, s.t + 0.08, { dur: 0.14, gain: 0.12, filterType: 'highpass', freq: 3200 });
    } else if (kind === 'enemy_hit') {
      // Heavy low monster crunch distinct from idol attacks
      this.noise(s.bus, s.t, { dur: 0.12, gain: 0.22, filterType: 'lowpass', freq: 620 });
      this.tone(s.bus, s.t, { wave: 'sawtooth', freq: 150 * jitter, freqEnd: 42, dur: 0.16, gain: 0.26, cutoff: 560 });
      this.tone(s.bus, s.t, { wave: 'square', freq: 175, freqEnd: 118, dur: 0.075, gain: 0.11, cutoff: 700 });
    } else if (kind === 'shield_block') {
      // Metallic / energy deflector CLANG!
      this.tone(s.bus, s.t, {
        wave: 'sine',
        freq: 680 * jitter,
        modFreq: 1720 * jitter,
        modDepth: 950,
        modDepthEnd: 45,
        dur: 0.19,
        gain: 0.24,
      });
      this.tone(s.bus, s.t, { wave: 'triangle', freq: 1180, freqEnd: 2350, dur: 0.045, gain: 0.13 });
      this.tone(s.bus, s.t + 0.05, {
        wave: 'sine',
        freq: 1020 * jitter,
        modFreq: 2580,
        modDepth: 280,
        modDepthEnd: 20,
        dur: 0.12,
        gain: 0.08,
      });
    } else if (kind === 'evade') {
      // Swift airy wind dash + agile twin staccato glint
      this.noise(s.bus, s.t, { dur: 0.085, gain: 0.2, filterType: 'bandpass', freq: 600, freqEnd: 3600, q: 2.0 });
      this.tone(s.bus, s.t + 0.015, { wave: 'sine', freq: 1318, dur: 0.045, gain: 0.14 });
      this.tone(s.bus, s.t + 0.052, { wave: 'sine', freq: 1760, freqEnd: 2093, dur: 0.065, gain: 0.15 });
    } else if (kind === 'heal') {
      // Warm harp glissando + gentle octave echo tail
      [698, 880, 1046, 1397].forEach((f, i) => {
        const at = s.t + i * 0.046;
        this.tone(s.bus, at, { wave: 'sine', freq: f, dur: 0.18, gain: 0.15 });
        this.tone(s.bus, at + 0.08, { wave: 'sine', freq: f * 2, dur: 0.14, gain: 0.045 });
      });
    } else if (kind === 'shield_gain') {
      // Barrier power-up locking into a crystalline snap
      this.tone(s.bus, s.t, { wave: 'triangle', freq: 330, freqEnd: 660, dur: 0.09, gain: 0.15 });
      [880, 1320].forEach((f, i) => {
        this.tone(s.bus, s.t + 0.05 + i * 0.025, {
          wave: 'sine',
          freq: f,
          modFreq: f * 1.5,
          modDepth: 260,
          modDepthEnd: 25,
          dur: 0.18,
          gain: 0.13,
        });
      });
    } else if (kind === 'buff') {
      [440, 554, 659, 880].forEach((f, i) => {
        this.tone(s.bus, s.t + i * 0.032, { wave: 'triangle', freq: f, dur: 0.12, gain: 0.14 });
      });
    } else if (kind === 'swap') {
      this.noise(s.bus, s.t, { dur: 0.09, gain: 0.15, filterType: 'bandpass', freq: 550, freqEnd: 2400, q: 1.5 });
      [587, 880, 1175].forEach((f, i) => {
        this.tone(s.bus, s.t + 0.015 + i * 0.03, { wave: 'triangle', freq: f, dur: 0.1, gain: 0.14 });
      });
    } else if (kind === 'ko') {
      this.tone(s.bus, s.t, { wave: 'sawtooth', freq: 320, freqEnd: 68, dur: 0.32, gain: 0.22, cutoff: 950 });
      this.tone(s.bus, s.t, { wave: 'sine', freq: 196, freqEnd: 110, modFreq: 277, modDepth: 190, modDepthEnd: 10, dur: 0.34, gain: 0.16 });
      this.noise(s.bus, s.t, { dur: 0.16, gain: 0.16, filterType: 'lowpass', freq: 580 });
    }

    if (opts?.crit && isHit) {
      this.tone(s.bus, s.t, { wave: 'sine', freq: 122, freqEnd: 34, dur: 0.18, gain: 0.32 });
      this.tone(s.bus, s.t + 0.008, {
        wave: 'sine',
        freq: 2093,
        modFreq: 3136,
        modDepth: 750,
        modDepthEnd: 30,
        dur: 0.2,
        gain: 0.18,
      });
      this.tone(s.bus, s.t + 0.06, { wave: 'sine', freq: 3136, dur: 0.14, gain: 0.08 });
    }
  }

  playResonanceSfx(type: NonNullable<BattleEvent['resonanceType']>, isInterrupt = false): void {
    const s = this.readySfx(`res_${type}`, 120);
    if (!s) return;

    if (type === 'jam') {
      this.tone(s.bus, s.t, { wave: 'sawtooth', freq: 118, freqEnd: 88, dur: 0.22, gain: 0.22, cutoff: 1200 });
      this.tone(s.bus, s.t, { wave: 'square', freq: 163, freqEnd: 128, dur: 0.22, gain: 0.16, cutoff: 1300 });
      this.noise(s.bus, s.t, { dur: 0.16, gain: 0.22, filterType: 'bandpass', freq: 1450, q: 2.4 });
      return;
    }

    if (type === 'vo3') {
      [76, 80, 83, 88].forEach((m, i) => {
        const f = midiToHz(m);
        this.tone(s.bus, s.t + i * 0.036, { wave: 'sine', freq: f, modFreq: f * 2, modDepth: 160, modDepthEnd: 15, dur: 0.28, gain: 0.16 });
      });
      this.noise(s.bus, s.t, { dur: 0.22, gain: 0.14, filterType: 'bandpass', freq: 1200, freqEnd: 3600, q: 1.5 });
      return;
    }

    if (type === 'da3') {
      [69, 73, 76, 81, 88].forEach((m, i) => {
        this.tone(s.bus, s.t + i * 0.04, { wave: 'triangle', freq: midiToHz(m), dur: 0.14, gain: 0.16 });
      });
      this.tone(s.bus, s.t + 0.22, { wave: 'sine', freq: midiToHz(93), dur: 0.18, gain: 0.11 });
      return;
    }

    if (type === 'vi3') {
      [67, 71, 74, 78, 81].forEach((m, i) => {
        const f = midiToHz(m);
        this.tone(s.bus, s.t + i * 0.025, { wave: 'sine', freq: f, modFreq: f * 1.5, modDepth: 180, modDepthEnd: 15, dur: 0.32, gain: 0.14 });
      });
      return;
    }

    // Trinity resonance (Vo + Da + Vi) + optional BREAK interrupt punch
    [72, 76, 79, 84].forEach((m, i) => {
      const f = midiToHz(m);
      this.tone(s.bus, s.t + i * 0.038, { wave: 'sine', freq: f, modFreq: f * 2, modDepth: 220, modDepthEnd: 20, dur: 0.36, gain: 0.17 });
      this.tone(s.bus, s.t + i * 0.038 + 0.07, { wave: 'sine', freq: f * 2, dur: 0.22, gain: 0.06 });
    });
    this.tone(s.bus, s.t, { wave: 'sine', freq: 135, freqEnd: 44, dur: 0.24, gain: 0.3 });

    if (isInterrupt) {
      this.tone(s.bus, s.t + 0.02, {
        wave: 'sine',
        freq: 520,
        freqEnd: 140,
        modFreq: 1310,
        modDepth: 950,
        modDepthEnd: 40,
        dur: 0.24,
        gain: 0.22,
      });
      this.noise(s.bus, s.t + 0.03, { dur: 0.2, gain: 0.24, filterType: 'bandpass', freq: 2400, freqEnd: 450, q: 1.2 });
    }
  }

  playCutInFanfare(): void {
    const s = this.readySfx('cutin_fanfare', 200);
    if (!s) return;
    this.duckBgm(1550);
    this.noise(s.bus, s.t, { dur: 0.24, gain: 0.2, filterType: 'bandpass', freq: 400, freqEnd: 3200, q: 1.3 });
    [65, 69, 72, 76].forEach((m) => {
      this.tone(s.bus, s.t + 0.02, { wave: 'sawtooth', freq: midiToHz(m), dur: 0.22, gain: 0.09, cutoff: 2600 });
    });
    [67, 71, 74, 79, 84].forEach((m, i) => {
      const f = midiToHz(m);
      this.tone(s.bus, s.t + 0.14 + i * 0.028, { wave: 'sine', freq: f, modFreq: f * 2, modDepth: 200, modDepthEnd: 20, dur: 0.42, gain: 0.16 });
    });
  }

  playCutInSparkle(): void {
    const s = this.readySfx('cutin_sparkle', 150);
    if (!s) return;
    [84, 88, 91].forEach((m, i) => {
      this.tone(s.bus, s.t + i * 0.035, { wave: 'sine', freq: midiToHz(m), dur: 0.18, gain: 0.12 });
    });
  }

  playCutInImpact(): void {
    const s = this.readySfx('cutin_impact', 150);
    if (!s) return;
    this.tone(s.bus, s.t, { wave: 'sine', freq: 145, freqEnd: 36, dur: 0.36, gain: 0.38 });
    this.noise(s.bus, s.t, { dur: 0.28, gain: 0.28, filterType: 'lowpass', freq: 1850, freqEnd: 260 });
    [72, 79, 84].forEach((m) => {
      const f = midiToHz(m);
      this.tone(s.bus, s.t + 0.04, { wave: 'sine', freq: f, modFreq: f * 1.5, modDepth: 240, modDepthEnd: 20, dur: 0.42, gain: 0.14 });
    });
  }

  playPersonalBurst(): void {
    const s = this.readySfx('personal_burst', 180);
    if (!s) return;
    this.duckBgm(950);
    this.noise(s.bus, s.t, { dur: 0.14, gain: 0.16, filterType: 'bandpass', freq: 650, freqEnd: 2600, q: 1.4 });
    [69, 73, 76, 81].forEach((m, i) => {
      const f = midiToHz(m);
      this.tone(s.bus, s.t + i * 0.032, { wave: 'sine', freq: f, modFreq: f * 2, modDepth: 160, modDepthEnd: 20, dur: 0.28, gain: 0.16 });
    });
  }

  playBossPhase(): void {
    const s = this.readySfx('boss_phase', 250);
    if (!s) return;
    this.duckBgm(900);
    this.tone(s.bus, s.t, { wave: 'sawtooth', freq: 370, dur: 0.14, gain: 0.18, cutoff: 1800 });
    this.tone(s.bus, s.t + 0.15, { wave: 'sawtooth', freq: 523, freqEnd: 262, dur: 0.3, gain: 0.2, cutoff: 2000 });
  }

  playReliefAlert(): void {
    const s = this.readySfx('relief_alert', 200);
    if (!s) return;
    this.tone(s.bus, s.t, { wave: 'triangle', freq: 659, dur: 0.09, gain: 0.18 });
    this.tone(s.bus, s.t + 0.08, { wave: 'triangle', freq: 988, dur: 0.18, gain: 0.18 });
  }

  playStageWipe(mode: 'battle_enter' | 'battle_exit'): void {
    const s = this.readySfx('stage_wipe', 180);
    if (!s) return;
    this.noise(s.bus, s.t, {
      dur: 0.22,
      gain: 0.18,
      filterType: 'bandpass',
      freq: mode === 'battle_enter' ? 350 : 1600,
      freqEnd: mode === 'battle_enter' ? 1900 : 380,
      q: 1.2,
    });
  }

  playStarUp(stars: 2 | 3): void {
    const s = this.readySfx('star_up', 250);
    if (!s) return;
    this.duckBgm(950);
    const notes = stars === 3 ? [72, 76, 79, 84, 88, 91] : [72, 76, 79, 84];
    notes.forEach((m, i) => {
      this.tone(s.bus, s.t + i * 0.065, { wave: 'triangle', freq: midiToHz(m), dur: 0.22, gain: 0.17 });
    });
  }

  playButterflyReveal(): void {
    const s = this.readySfx('butterfly_reveal', 350);
    if (!s) return;
    this.duckBgm(1300);
    const notes = [72, 76, 79, 83, 86, 91, 96];
    notes.forEach((m, i) => {
      this.tone(s.bus, s.t + i * 0.055, {
        wave: i >= 4 ? 'sine' : 'triangle',
        freq: midiToHz(m),
        dur: i === notes.length - 1 ? 0.5 : 0.22,
        gain: 0.16,
      });
    });
  }

  playLuckyTrigger(): void {
    const s = this.readySfx('lucky_trigger', 220);
    if (!s) return;
    [84, 88, 96].forEach((m, i) => {
      this.tone(s.bus, s.t + i * 0.055, {
        wave: 'square',
        freq: midiToHz(m),
        dur: i === 2 ? 0.22 : 0.09,
        gain: 0.11,
        cutoff: 3200,
      });
    });
  }

  playEncoreReady(tier: 50 | 100): void {
    const s = this.readySfx(`encore_${tier}`, 250);
    if (!s) return;
    if (tier === 100) {
      this.tone(s.bus, s.t, { wave: 'sine', freq: 1046, dur: 0.12, gain: 0.15 });
      this.tone(s.bus, s.t + 0.07, { wave: 'sine', freq: 1568, dur: 0.22, gain: 0.16 });
      return;
    }
    this.tone(s.bus, s.t, { wave: 'sine', freq: 988, dur: 0.14, gain: 0.13 });
  }

  playBattleEnd(victory: boolean): void {
    const s = this.readySfx('battle_end', 400);
    if (!s) return;
    this.duckBgm(1600);
    const notes = victory ? [67, 69, 71, 74, 79] : [76, 74, 72, 69];
    notes.forEach((m, i) => {
      this.tone(s.bus, s.t + i * (victory ? 0.095 : 0.13), {
        wave: victory ? 'triangle' : 'sine',
        freq: midiToHz(m),
        dur: i === notes.length - 1 ? 0.45 : 0.18,
        gain: 0.18,
      });
    });
  }
}

export const audioEngine = new TheaterAudioEngine();
