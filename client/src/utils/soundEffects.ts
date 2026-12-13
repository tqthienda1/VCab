/**
 * Web Audio API & audio file sound effects utility.
 * Provides correct/incorrect feedback chimes and session-complete victory music.
 */

let sharedAudioCtx: AudioContext | null = null;
let activeVictoryAudio: HTMLAudioElement | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioContextClass) return null;

  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioContextClass();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Correct answer chime (Major Triad Chime — bright, encouraging tone)
 * C5 (523.25Hz) -> E5 (659.25Hz) -> G5 (783.99Hz)
 * @returns estimated playback duration (ms)
 */
export function playCorrectSound(volume = 0.18): number {
  try {
    const ctx = getAudioContext();
    if (!ctx) return 0;

    const now = ctx.currentTime;
    const notes = [
      { freq: 523.25, start: 0, duration: 0.1 },     // C5
      { freq: 659.25, start: 0.08, duration: 0.12 }, // E5
      { freq: 783.99, start: 0.16, duration: 0.22 }, // G5
    ];

    notes.forEach(({ freq, start, duration }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle'; // triangle waveform for a warm, gentle chime without harshness
      osc.frequency.setValueAtTime(freq, now + start);

      gain.gain.setValueAtTime(0.0001, now + start);
      gain.gain.exponentialRampToValueAtTime(volume, now + start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + start);
      osc.stop(now + start + duration + 0.02);
    });

    return 380;
  } catch (err) {
    console.warn('Could not play correct sound effect', err);
    return 0;
  }
}

/**
 * Incorrect answer tone (Muted Double Pulse — soft low tone, gentle non-jarring cue)
 * D4 (293.66Hz -> 220Hz) -> F3 (174.61Hz)
 * @returns estimated playback duration (ms)
 */
export function playIncorrectSound(volume = 0.15): number {
  try {
    const ctx = getAudioContext();
    if (!ctx) return 0;

    const now = ctx.currentTime;
    const pulses = [
      { startFreq: 293.66, endFreq: 220, start: 0, duration: 0.12 },
      { startFreq: 220, endFreq: 174.61, start: 0.13, duration: 0.18 },
    ];

    pulses.forEach(({ startFreq, endFreq, start, duration }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine'; // sine waveform for a smooth, rounded low tone
      osc.frequency.setValueAtTime(startFreq, now + start);
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + start + duration);

      gain.gain.setValueAtTime(0.0001, now + start);
      gain.gain.exponentialRampToValueAtTime(volume, now + start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + start);
      osc.stop(now + start + duration + 0.02);
    });

    return 320;
  } catch (err) {
    console.warn('Could not play incorrect sound effect', err);
    return 0;
  }
}

/**
 * Stop any currently playing victory sound
 */
export function stopVictorySound() {
  if (activeVictoryAudio) {
    try {
      activeVictoryAudio.pause();
      activeVictoryAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeVictoryAudio = null;
  }
}

/**
 * Synthesized victory fanfare (Synth Fanfare) via Web Audio API
 * Used as a guaranteed fallback when offline or when audio files are blocked
 */
export function playVictoryFanfareSynth(volume = 0.25): number {
  try {
    const ctx = getAudioContext();
    if (!ctx) return 0;

    const now = ctx.currentTime;
    // Classic victory fanfare motif (C4 - E4 - G4 - sustained C5)
    const melody = [
      { freq: 261.63, start: 0.0, duration: 0.14 },   // C4
      { freq: 329.63, start: 0.15, duration: 0.14 },  // E4
      { freq: 392.00, start: 0.30, duration: 0.14 },  // G4
      { freq: 523.25, start: 0.45, duration: 0.65 },  // C5 (sustained)
      { freq: 392.00, start: 1.15, duration: 0.16 },  // G4
      { freq: 523.25, start: 1.35, duration: 0.90 },  // C5 (grand finale)
    ];

    melody.forEach(({ freq, start, duration }) => {
      // Dual oscillators (sawtooth + triangle) for a warm brass timbre
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, now + start);

      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(freq * 1.002, now + start); // slight chorus detune

      gain.gain.setValueAtTime(0.0001, now + start);
      gain.gain.exponentialRampToValueAtTime(volume * 0.7, now + start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(now + start);
      osc2.start(now + start);
      osc1.stop(now + start + duration + 0.05);
      osc2.stop(now + start + duration + 0.05);
    });

    return 2400;
  } catch (err) {
    console.warn('Could not play fanfare synth', err);
    return 0;
  }
}

/**
 * Play SRS session completion / victory music.
 * Plays the bundled Complete Sound effect (WebM) with automatic fallback to M4A and Web Audio Synth Fanfare.
 */
export function playVictorySound(volume = 0.5): Promise<void> {
  stopVictorySound();

  return new Promise((resolve) => {
    try {
      // Prefer WebM session-complete audio asset
      const audio = new Audio('/sounds/session-complete.webm');
      audio.volume = Math.max(0, Math.min(1, volume));
      activeVictoryAudio = audio;

      let hasFinished = false;
      const cleanup = () => {
        if (!hasFinished) {
          hasFinished = true;
          activeVictoryAudio = null;
          resolve();
        }
      };

      audio.onended = cleanup;

      audio.onerror = () => {
        // Fallback to M4A format
        try {
          const m4aAudio = new Audio('/sounds/session-complete.m4a');
          m4aAudio.volume = Math.max(0, Math.min(1, volume));
          activeVictoryAudio = m4aAudio;
          m4aAudio.onended = cleanup;
          m4aAudio.onerror = () => {
            playVictoryFanfareSynth(volume);
            cleanup();
          };
          m4aAudio.play().catch(() => {
            playVictoryFanfareSynth(volume);
            cleanup();
          });
        } catch {
          playVictoryFanfareSynth(volume);
          cleanup();
        }
      };

      audio.play().catch(() => {
        // Browser blocked autoplay or playback failed; fall back immediately to Web Audio synth
        playVictoryFanfareSynth(volume);
        cleanup();
      });
    } catch {
      playVictoryFanfareSynth(volume);
      resolve();
    }
  });
}
