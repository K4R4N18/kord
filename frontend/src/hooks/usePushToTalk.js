import { useEffect, useRef } from 'react';

function isTypingTarget(element) {
  if (!element) return false;
  const tag = element.tagName?.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  if (element.isContentEditable) return true;
  return Boolean(element.closest?.('[role="dialog"]'));
}

/**
 * Hold Space to transmit while push-to-talk is on and a voice session is active.
 * Releases on key up, window blur and tab switch so the mic never stays open.
 */
export default function usePushToTalk({ enabled, active, onStart, onStop }) {
  const startRef = useRef(onStart);
  const stopRef = useRef(onStop);
  const talkingRef = useRef(false);

  useEffect(() => {
    startRef.current = onStart;
    stopRef.current = onStop;
  }, [onStart, onStop]);

  useEffect(() => {
    if (!enabled || !active) {
      if (talkingRef.current) {
        talkingRef.current = false;
        stopRef.current?.();
      }
      return undefined;
    }

    const stop = () => {
      if (!talkingRef.current) return;
      talkingRef.current = false;
      stopRef.current?.();
    };

    const handleKeyDown = (event) => {
      if (event.code !== 'Space' || event.repeat) return;
      if (isTypingTarget(event.target)) return;
      event.preventDefault();
      if (talkingRef.current) return;
      talkingRef.current = true;
      startRef.current?.();
    };

    const handleKeyUp = (event) => {
      if (event.code !== 'Space') return;
      if (isTypingTarget(event.target)) return;
      stop();
    };

    const handleBlur = () => stop();
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') stop();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibility);
      stop();
    };
  }, [enabled, active]);
}
