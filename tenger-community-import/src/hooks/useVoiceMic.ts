import { useCallback, useEffect, useRef, useState } from 'react';

interface UseVoiceMicOptions {
  muted: boolean;
  deafened: boolean;
  onSpeakingChange: (speaking: boolean) => void;
}

export function useVoiceMic({ muted, deafened, onSpeakingChange }: UseVoiceMicOptions) {
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastSpeakingRef = useRef<boolean>(false);
  const mutedRef = useRef(muted);
  const deafenedRef = useRef(deafened);
  const onSpeakingRef = useRef(onSpeakingChange);

  mutedRef.current = muted;
  deafenedRef.current = deafened;
  onSpeakingRef.current = onSpeakingChange;

  const stopMic = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    setMicActive(false);
    setAudioLevel(0);
    if (lastSpeakingRef.current) {
      lastSpeakingRef.current = false;
      onSpeakingRef.current(false);
    }
  }, []);

  const startMic = useCallback(async () => {
    setMicError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicError('Энэ хөтөч микрофон дэмжихгүй байна.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const AudioContextCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioContextCtor();
      audioCtxRef.current = audioCtx;

      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      setMicActive(true);

      const tick = () => {
        if (!streamRef.current) return;
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        const normalized = Math.min(1, avg / 55);
        setAudioLevel(mutedRef.current || deafenedRef.current ? 0 : normalized);

        const isSpeaking = !mutedRef.current && !deafenedRef.current && avg > 14;
        if (isSpeaking !== lastSpeakingRef.current) {
          lastSpeakingRef.current = isSpeaking;
          onSpeakingRef.current(isSpeaking);
        }
        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setMicError('Микрофоны зөвшөөрөл олгогдоогүй байна.');
      stopMic();
    }
  }, [stopMic]);

  useEffect(() => {
    if ((muted || deafened) && lastSpeakingRef.current) {
      lastSpeakingRef.current = false;
      onSpeakingRef.current(false);
    }
  }, [muted, deafened]);

  useEffect(() => {
    return () => {
      stopMic();
    };
  }, [stopMic]);

  return {
    micActive,
    micError,
    audioLevel,
    startMic,
    stopMic,
  };
}
