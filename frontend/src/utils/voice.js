const VOICE_SPEEDS = [0.75, 1, 1.5, 2];
const VOICE_BAR_COUNT = 48;

const PLAYED_KEY = 'kord_voice_played';
const SPEED_KEY = 'kord_voice_speed';
const MAX_PLAYED = 500;
const INBOX_EVENT = 'kord:voice-inbox-changed';

/** Tell the sidebar badge that the unheard count may have changed. */
export function notifyVoiceInboxChanged() {
  try {
    window.dispatchEvent(new Event(INBOX_EVENT));
  } catch {
    // ignore missing window during tests
  }
}

export const VOICE_INBOX_EVENT = INBOX_EVENT;

function readStorage(key, fallback) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || 'null');
    return raw === null ? fallback : raw;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage limits
  }
}

export function getListenedIds() {
  const list = readStorage(PLAYED_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function isVoiceListened(id) {
  if (!id) return false;
  return getListenedIds().includes(id);
}

export function markVoiceListened(id) {
  if (!id) return;
  const next = getListenedIds().filter((entry) => entry !== id);
  next.push(id);
  writeStorage(PLAYED_KEY, next.slice(-MAX_PLAYED));
}

export function readVoiceSpeed() {
  const stored = Number(localStorage.getItem(SPEED_KEY));
  return VOICE_SPEEDS.includes(stored) ? stored : 1;
}

export function saveVoiceSpeed(speed) {
  try {
    localStorage.setItem(SPEED_KEY, String(speed));
  } catch {
    // ignore storage limits
  }
}

export function nextVoiceSpeed(speed) {
  const index = VOICE_SPEEDS.indexOf(speed);
  return VOICE_SPEEDS[(index + 1) % VOICE_SPEEDS.length];
}

function fallbackPeaks(seed = '', count = VOICE_BAR_COUNT) {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) % 9973;
  return Array.from({ length: count }, (_, index) => 0.25 + ((hash + index * 37) % 70) / 100);
}

/**
 * Waveform bars for a note, with a stable placeholder when peaks are missing.
 * Short peak lists are stretched so the waveform always fills every bar.
 */
export function voicePeaks(attachment, count = VOICE_BAR_COUNT) {
  const peaks = (Array.isArray(attachment?.peaks) ? attachment.peaks : [])
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value >= 0);
  if (!peaks.length) return fallbackPeaks(attachment?.id || attachment?.url || '', count);
  if (peaks.length === count) return peaks.map((value) => Math.min(1, value));

  const out = [];
  const last = peaks.length - 1;
  for (let i = 0; i < count; i += 1) {
    const pos = count === 1 ? 0 : (i / (count - 1)) * last;
    const low = Math.floor(pos);
    const high = Math.min(last, low + 1);
    const mix = pos - low;
    out.push(Math.min(1, peaks[low] * (1 - mix) + peaks[high] * mix));
  }
  return out;
}
