import React, { useState, useRef, useEffect } from 'react';
import { Volume2 } from 'lucide-react';

interface AudioButtonProps {
  word: string;
  audioUrl?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

// Global reference to stop any previous audio when the user plays another word
let globalActiveAudio: HTMLAudioElement | null = null;

export const AudioButton: React.FC<AudioButtonProps> = ({
  word,
  audioUrl,
  size = 'md',
  className = '',
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const audioInstanceRef = useRef<HTMLAudioElement | null>(null);
  const timeoutRef = useRef<any>(null);

  const cleanup = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setIsPlaying(false);
    audioInstanceRef.current = null;
  };

  useEffect(() => {
    return () => {
      if (audioInstanceRef.current) {
        audioInstanceRef.current.pause();
        audioInstanceRef.current = null;
      }
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const playAudio = (e: React.MouseEvent) => {
    e.stopPropagation();
    // Block strictly if this button is already playing
    if (isPlaying) return;

    // Stop any currently playing audio across the page
    if (globalActiveAudio) {
      try {
        globalActiveAudio.pause();
        globalActiveAudio.currentTime = 0;
      } catch {
        // ignore
      }
      globalActiveAudio = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    setIsPlaying(true);

    // 5s safety timeout in case audio playback hangs
    timeoutRef.current = setTimeout(cleanup, 5000);

    const onFinish = () => {
      cleanup();
      if (globalActiveAudio === audioInstanceRef.current) {
        globalActiveAudio = null;
      }
    };

    if (audioUrl) {
      try {
        const audio = new Audio(audioUrl);
        audioInstanceRef.current = audio;
        globalActiveAudio = audio;
        audio.onended = onFinish;
        audio.onerror = () => {
          fallbackSpeech(onFinish);
        };
        audio.play().catch(() => fallbackSpeech(onFinish));
      } catch {
        fallbackSpeech(onFinish);
      }
    } else {
      fallbackSpeech(onFinish);
    }
  };

  const fallbackSpeech = (onFinish?: () => void) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(word);
      utterance.lang = 'en-US';
      utterance.rate = 0.9;
      utterance.onend = () => {
        if (onFinish) onFinish();
        else cleanup();
      };
      utterance.onerror = () => {
        if (onFinish) onFinish();
        else cleanup();
      };
      window.speechSynthesis.speak(utterance);
    } else {
      if (onFinish) onFinish();
      else cleanup();
    }
  };

  const sizeClasses = {
    sm: 'w-7 h-7 text-xs',
    md: 'w-8 h-8 text-sm',
    lg: 'w-10 h-10 text-base',
  };

  const iconSizes = {
    sm: 'w-3.5 h-3.5',
    md: 'w-4 h-4',
    lg: 'w-5 h-5',
  };

  return (
    <button
      type="button"
      onClick={playAudio}
      disabled={isPlaying}
      title={isPlaying ? 'Đang phát âm thanh...' : `Nghe phát âm: ${word}`}
      className={`inline-flex items-center justify-center rounded-lg border transition-all duration-150 ${
        isPlaying
          ? 'bg-sky-600 border-sky-500 text-white shadow-xs shadow-sky-500/30 cursor-wait ring-2 ring-sky-300'
          : 'bg-slate-100 dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-300 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-slate-200/80 dark:hover:bg-zinc-800/80 hover:border-slate-300 dark:hover:border-zinc-700 active:scale-95 cursor-pointer'
      } ${sizeClasses[size]} ${className}`}
    >
      <Volume2
        className={`${iconSizes[size]} ${isPlaying ? 'animate-pulse' : ''}`}
        strokeWidth={1.75}
      />
    </button>
  );
};
