export type SoundPreset = 'local' | 'scanner' | 'chime' | 'loud' | 'arcade' | 'windows';
export type ScanSoundEvent = 'matched' | 'merged' | 'duplicate' | 'not_found' | 'error';

export interface WindowsSoundOption {
  file: string;
  label: string;
  popular: boolean;
}

export interface LocalSoundOption {
  file: string;
  label: string;
  group: 'main' | 'ans' | 'hal' | 'ok' | 'duplicate' | 'not_found' | 'other';
}

export interface SoundSettings {
  enabled: boolean;
  volume: number; // 0.1 to 1.0
  preset: SoundPreset;
  events: {
    matched: boolean;
    duplicate: boolean;
    not_found: boolean;
  };
  localSounds: {
    matchedAns: string;
    matchedHal: string;
    duplicate: string;
    not_found: string;
  };
  windowsSounds: {
    matched: string;
    duplicate: string;
    not_found: string;
  };
  customSuccessDataUrl: string;
  customSuccessName: string;
  customAlertDataUrl: string;
  customAlertName: string;
}

// Bumped to v2 so the user's downloaded sound/ folder pack activates immediately
const STORAGE_KEY = 'scan-hang-hong-sound-v2';

export const DEFAULT_LOCAL_SOUNDS = {
  matchedAns: 'ScanThanhCong.wav',
  matchedHal: 'ScanThanhCong.wav',
  duplicate: 'CanhBao_CoiHu.wav',
  not_found: 'am_goc/ngoai_bip_ba.wav',
};

export const DEFAULT_WINDOWS_SOUNDS = {
  matched: 'Windows Ding.wav',
  duplicate: 'Windows Exclamation.wav',
  not_found: 'Windows Critical Stop.wav',
};

export const DEFAULT_SOUND_SETTINGS: SoundSettings = {
  enabled: true,
  volume: 0.85,
  preset: 'local',
  events: {
    matched: true,
    duplicate: true,
    not_found: true,
  },
  localSounds: { ...DEFAULT_LOCAL_SOUNDS },
  windowsSounds: { ...DEFAULT_WINDOWS_SOUNDS },
  customSuccessDataUrl: '',
  customSuccessName: '',
  customAlertDataUrl: '',
  customAlertName: '',
};

export function loadSoundSettings(): SoundSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_SOUND_SETTINGS,
        events: { ...DEFAULT_SOUND_SETTINGS.events },
        localSounds: { ...DEFAULT_LOCAL_SOUNDS },
        windowsSounds: { ...DEFAULT_WINDOWS_SOUNDS },
      };
    }
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SOUND_SETTINGS,
      ...parsed,
      volume:
        typeof parsed.volume === 'number'
          ? Math.max(0.05, Math.min(1, parsed.volume))
          : DEFAULT_SOUND_SETTINGS.volume,
      events: {
        ...DEFAULT_SOUND_SETTINGS.events,
        ...(parsed.events || {}),
      },
      localSounds: {
        ...DEFAULT_LOCAL_SOUNDS,
        ...(parsed.localSounds || {}),
      },
      windowsSounds: {
        ...DEFAULT_WINDOWS_SOUNDS,
        ...(parsed.windowsSounds || {}),
      },
    };
  } catch {
    return {
      ...DEFAULT_SOUND_SETTINGS,
      events: { ...DEFAULT_SOUND_SETTINGS.events },
      localSounds: { ...DEFAULT_LOCAL_SOUNDS },
      windowsSounds: { ...DEFAULT_WINDOWS_SOUNDS },
    };
  }
}

export function saveSoundSettings(settings: SoundSettings) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota errors
  }
}

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return null;
    audioCtx = new AudioContextCtor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function tone(
  freq: number,
  durationMs: number,
  delayMs: number,
  type: OscillatorType,
  gain: number
) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delayMs / 1000;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(Math.max(0.001, gain), now + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationMs / 1000 + 0.025);
}

function playAudioUrl(src: string, volume: number): boolean {
  if (!src) return false;
  try {
    const audio = new Audio(src);
    audio.volume = Math.max(0, Math.min(1, volume));
    audio.play().catch(() => {});
    return true;
  } catch {
    return false;
  }
}

export function playLocalSoundFile(relPath: string, volume = 0.85) {
  if (!relPath) return false;
  const url = `/api/local-sounds/file?path=${encodeURIComponent(relPath)}`;
  return playAudioUrl(url, volume);
}

export function playWindowsSoundFile(filename: string, volume = 0.85) {
  if (!filename) return false;
  const url = `/api/windows-sounds/${encodeURIComponent(filename)}`;
  return playAudioUrl(url, volume);
}

export function playScanSound(
  kind: ScanSoundEvent,
  settings: SoundSettings = loadSoundSettings(),
  { forcePlay = false, carrier }: { forcePlay?: boolean; carrier?: 'ANS' | 'HAL' } = {}
) {
  if (!forcePlay && !settings.enabled) return;

  const isSuccess = kind === 'matched' || kind === 'merged';
  const isDuplicate = kind === 'duplicate';
  const isMiss = kind === 'not_found' || kind === 'error';

  if (!forcePlay) {
    if (isSuccess && !settings.events.matched) return;
    if (isDuplicate && !settings.events.duplicate) return;
    if (isMiss && !settings.events.not_found) return;
  }

  const vol = Math.max(0.05, Math.min(1, settings.volume));

  // 1. Custom uploaded audio file takes priority if set
  if (isSuccess && settings.customSuccessDataUrl) {
    if (playAudioUrl(settings.customSuccessDataUrl, vol)) return;
  }
  if ((isDuplicate || isMiss) && settings.customAlertDataUrl) {
    if (playAudioUrl(settings.customAlertDataUrl, vol)) return;
  }

  // 2. Local downloaded sound/ folder pack (default)
  if (settings.preset === 'local') {
    const file = isSuccess
      ? carrier === 'HAL'
        ? settings.localSounds?.matchedHal || DEFAULT_LOCAL_SOUNDS.matchedHal
        : settings.localSounds?.matchedAns || DEFAULT_LOCAL_SOUNDS.matchedAns
      : isDuplicate
      ? settings.localSounds?.duplicate || DEFAULT_LOCAL_SOUNDS.duplicate
      : settings.localSounds?.not_found || DEFAULT_LOCAL_SOUNDS.not_found;
    if (playLocalSoundFile(file, vol)) return;
  }

  // 3. Built-in Windows Media (.wav) preset
  if (settings.preset === 'windows') {
    const winFile = isSuccess
      ? settings.windowsSounds?.matched || DEFAULT_WINDOWS_SOUNDS.matched
      : isDuplicate
      ? settings.windowsSounds?.duplicate || DEFAULT_WINDOWS_SOUNDS.duplicate
      : settings.windowsSounds?.not_found || DEFAULT_WINDOWS_SOUNDS.not_found;
    if (playWindowsSoundFile(winFile, vol)) return;
  }

  const gain = 0.24 * vol;
  const preset = settings.preset || 'scanner';

  try {
    if (preset === 'chime') {
      if (kind === 'matched') {
        tone(659.25, 130, 0, 'sine', gain);
        tone(880, 210, 110, 'sine', gain);
      } else if (kind === 'merged') {
        tone(659.25, 110, 0, 'sine', gain);
        tone(880, 110, 100, 'sine', gain);
        tone(1174.66, 220, 200, 'sine', gain);
      } else if (kind === 'duplicate') {
        tone(440, 130, 0, 'triangle', gain * 0.9);
        tone(370, 190, 150, 'triangle', gain * 0.9);
      } else {
        tone(311, 160, 0, 'sine', gain * 0.9);
        tone(233, 240, 160, 'sine', gain * 0.9);
      }
      return;
    }

    if (preset === 'loud') {
      const loudGain = Math.min(0.45, 0.34 * vol);
      if (kind === 'matched') {
        tone(1850, 95, 0, 'square', loudGain * 0.55);
        tone(2200, 130, 100, 'square', loudGain * 0.55);
      } else if (kind === 'merged') {
        tone(1600, 80, 0, 'square', loudGain * 0.5);
        tone(2000, 80, 85, 'square', loudGain * 0.5);
        tone(2400, 140, 170, 'square', loudGain * 0.55);
      } else if (kind === 'duplicate') {
        tone(700, 140, 0, 'sawtooth', loudGain * 0.6);
        tone(700, 140, 175, 'sawtooth', loudGain * 0.6);
      } else {
        tone(260, 320, 0, 'sawtooth', loudGain * 0.65);
      }
      return;
    }

    if (preset === 'arcade') {
      if (kind === 'matched') {
        tone(987.77, 75, 0, 'square', gain * 0.45);
        tone(1318.51, 180, 75, 'square', gain * 0.45);
      } else if (kind === 'merged') {
        tone(784, 65, 0, 'square', gain * 0.42);
        tone(1046.5, 65, 65, 'square', gain * 0.42);
        tone(1568, 170, 130, 'square', gain * 0.45);
      } else if (kind === 'duplicate') {
        tone(523, 90, 0, 'square', gain * 0.45);
        tone(392, 160, 105, 'square', gain * 0.45);
      } else {
        tone(330, 110, 0, 'sawtooth', gain * 0.5);
        tone(220, 230, 115, 'sawtooth', gain * 0.5);
      }
      return;
    }

    // Default synthesized beep fallback
    if (kind === 'matched') {
      tone(1040, 85, 0, 'sine', gain);
      tone(1420, 115, 90, 'sine', gain);
    } else if (kind === 'merged') {
      tone(920, 75, 0, 'sine', gain * 0.95);
      tone(1220, 75, 80, 'sine', gain * 0.95);
      tone(1620, 125, 160, 'sine', gain);
    } else if (kind === 'duplicate') {
      tone(540, 115, 0, 'triangle', gain * 1.05);
      tone(430, 175, 135, 'triangle', gain * 1.05);
    } else {
      tone(290, 230, 0, 'sawtooth', gain * 0.72);
    }
  } catch {
    // Ignore AudioContext restriction errors
  }
}
