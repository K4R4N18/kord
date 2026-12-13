import { useCallback, useEffect, useState } from 'react';
import { nextVoiceSpeed, readVoiceSpeed, saveVoiceSpeed } from '../utils/voice';

/**
 * Playback speed shared by every voice player.
 * The choice is saved in localStorage, so a new player starts at the same speed.
 */
export default function useVoiceSpeed(audioRef) {
  const [speed, setSpeed] = useState(readVoiceSpeed);

  useEffect(() => {
    if (audioRef?.current) audioRef.current.playbackRate = speed;
  }, [speed, audioRef]);

  const cycleSpeed = useCallback(() => {
    setSpeed((prev) => {
      const next = nextVoiceSpeed(prev);
      saveVoiceSpeed(next);
      return next;
    });
  }, []);

  return { speed, cycleSpeed };
}
