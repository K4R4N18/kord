import { useCallback, useEffect, useRef, useState } from 'react';
import { createLevelMeter } from '../utils/audioLevel';

const MAX_DURATION_MS = 180000;
const PEAK_COUNT = 48;
const MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
];

function pickMimeType() {
  if (typeof window === 'undefined' || typeof window.MediaRecorder === 'undefined') return '';
  return (
    MIME_CANDIDATES.find((type) => {
      try {
        return window.MediaRecorder.isTypeSupported(type);
      } catch {
        return false;
      }
    }) || ''
  );
}

async function computePeaks(blob, count = PEAK_COUNT) {
  const Ctx = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
  if (!Ctx) return [];
  const ctx = new Ctx();
  try {
    const buffer = await ctx.decodeAudioData(await blob.arrayBuffer());
    const data = buffer.getChannelData(0);
    if (!data.length) return [];
    const block = Math.max(1, Math.floor(data.length / count));
    const step = Math.max(1, Math.floor(block / 200));
    const peaks = [];
    for (let i = 0; i < count; i += 1) {
      let max = 0;
      const start = i * block;
      for (let j = 0; j < block; j += step) {
        const value = Math.abs(data[start + j] || 0);
        if (value > max) max = value;
      }
      peaks.push(max);
    }
    const loudest = Math.max(...peaks, 0.001);
    return peaks.map((value) => Math.round((value / loudest) * 100) / 100);
  } catch {
    return [];
  } finally {
    ctx.close().catch(() => {});
  }
}

/**
 * Records a short voice note in the browser and returns a ready-to-upload blob
 * with its duration and a 48-bar waveform preview.
 */
export default function useVoiceRecorder({ maxDurationMs = MAX_DURATION_MS } = {}) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const startedAtRef = useRef(0);
  const meterRef = useRef(null);
  const levelTimerRef = useRef(null);
  const tickTimerRef = useRef(null);
  const autoStopRef = useRef(null);
  const stoppingRef = useRef(false);
  // Bumped whenever a recording session ends, so a late getUserMedia callback
  // from a previous (e.g. StrictMode) mount is thrown away instead of leaking.
  const sessionRef = useRef(0);

  const teardown = useCallback(() => {
    sessionRef.current += 1;
    clearInterval(levelTimerRef.current);
    clearInterval(tickTimerRef.current);
    clearTimeout(autoStopRef.current);
    levelTimerRef.current = null;
    tickTimerRef.current = null;
    autoStopRef.current = null;
    if (meterRef.current) {
      meterRef.current.stop();
      meterRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setLevel(0);
  }, []);

  const finish = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === 'inactive' || stoppingRef.current) return;
    stoppingRef.current = true;
    try {
      recorder.stop();
    } catch {
      stoppingRef.current = false;
    }
  }, []);

  const start = useCallback(async () => {
    if (recording) return;
    sessionRef.current += 1;
    const session = sessionRef.current;

    setError('');
    setResult(null);
    setSeconds(0);

    if (!navigator.mediaDevices?.getUserMedia || typeof window.MediaRecorder === 'undefined') {
      setError('Voice recording is not supported in this browser.');
      return;
    }

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
    } catch (err) {
      if (sessionRef.current !== session) return;
      const denied = err?.name === 'NotAllowedError' || err?.name === 'SecurityError';
      setError(
        denied
          ? 'Microphone access was denied. Allow it in your browser to record voice notes.'
          : 'Could not access a microphone.'
      );
      return;
    }

    if (sessionRef.current !== session) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    streamRef.current = stream;
    chunksRef.current = [];
    stoppingRef.current = false;

    const mimeType = pickMimeType();
    let recorder;
    try {
      recorder = mimeType
        ? new window.MediaRecorder(stream, { mimeType })
        : new window.MediaRecorder(stream);
    } catch {
      teardown();
      setError('Could not start the recorder in this browser.');
      return;
    }

    recorderRef.current = recorder;
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onerror = () => setError('Recording failed. Please try again.');
    recorder.onstop = async () => {
      const durationMs = Math.min(Date.now() - startedAtRef.current, maxDurationMs);
      const type = recorder.mimeType || mimeType || 'audio/webm';
      const blob = new Blob(chunksRef.current, { type });
      chunksRef.current = [];
      recorderRef.current = null;
      stoppingRef.current = false;
      teardown();
      setRecording(false);

      if (!blob.size) {
        setError('The recording was empty. Try again.');
        return;
      }
      const peaks = await computePeaks(blob);
      setResult({ blob, mimeType: type, durationMs, peaks });
    };

    try {
      recorder.start();
    } catch {
      teardown();
      setError('Could not start recording.');
      return;
    }

    startedAtRef.current = Date.now();
    setRecording(true);

    tickTimerRef.current = setInterval(() => {
      setSeconds(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }, 250);
    autoStopRef.current = setTimeout(() => finish(), maxDurationMs);

    const meter = createLevelMeter(stream);
    if (meter) {
      meterRef.current = meter;
      levelTimerRef.current = setInterval(() => {
        // A louder signal fills more bars, but the value stays in 0–1.
        setLevel(Math.min(1, meter.read() * 3));
      }, 100);
    }
  }, [finish, maxDurationMs, recording, teardown]);

  const cancel = useCallback(() => {
    const recorder = recorderRef.current;
    recorderRef.current = null;
    stoppingRef.current = false;
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = null;
      try {
        recorder.stop();
      } catch {
        // ignore
      }
    }
    chunksRef.current = [];
    teardown();
    setRecording(false);
    setSeconds(0);
    setResult(null);
    setError('');
  }, [teardown]);

  const reset = useCallback(() => {
    setResult(null);
    setSeconds(0);
  }, []);

  useEffect(
    () => () => {
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        recorder.onstop = null;
        try {
          recorder.stop();
        } catch {
          // ignore
        }
      }
      teardown();
    },
    [teardown]
  );

  return { recording, seconds, level, error, result, start, stop: finish, cancel, reset };
}
