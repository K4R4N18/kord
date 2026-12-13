const MAX_VOICE_DURATION_MS = 600000;
const MAX_PEAKS = 48;

function clampDurationMs(raw) {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(Math.round(num), MAX_VOICE_DURATION_MS);
}

function clampPeaks(raw) {
  let list = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      list = [];
    }
  }
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_PEAKS).map((value) => {
    const num = Number(value);
    if (!Number.isFinite(num)) return 0;
    return Math.round(Math.min(Math.max(num, 0), 1) * 100) / 100;
  });
}

module.exports = {
  clampDurationMs,
  clampPeaks,
};
