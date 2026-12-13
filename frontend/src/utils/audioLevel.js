/**
 * Live audio level meter for a microphone stream.
 * Used by the recorder bar and by the speaking indicator in voice rooms.
 */
export function createLevelMeter(stream) {
  const AudioCtx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!AudioCtx || !stream) return null;

  const ctx = new AudioCtx();
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);
  const data = new Uint8Array(analyser.fftSize);

  return {
    /** Root mean square of the current buffer, 0 to 1. */
    read() {
      analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i += 1) {
        const value = (data[i] - 128) / 128;
        sum += value * value;
      }
      return Math.sqrt(sum / data.length);
    },
    stop() {
      try {
        source.disconnect();
      } catch {
        // the context may already be closed
      }
      ctx.close().catch(() => {});
    },
  };
}
