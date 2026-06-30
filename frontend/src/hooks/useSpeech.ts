import { useCallback, useEffect, useRef, useState } from 'react';
import type { Language } from '../types';

// Web Speech API wrappers (free, browser-built-in). STT works best in Chrome.

const LANG_MAP: Record<Language, string> = { en: 'en-IN', hi: 'hi-IN' };

export function useSpeechRecognition(language: Language) {
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(true);
  const recognitionRef = useRef<any>(null);
  const onResultRef = useRef<((text: string) => void) | null>(null);

  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setSupported(false);
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = LANG_MAP[language];
    recognition.onresult = (e: any) => {
      const text = e.results[0][0].transcript;
      onResultRef.current?.(text);
    };
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognitionRef.current = recognition;
    return () => recognition.abort();
  }, [language]);

  const start = useCallback((onResult: (text: string) => void) => {
    if (!recognitionRef.current) return;
    onResultRef.current = onResult;
    try {
      recognitionRef.current.start();
      setListening(true);
    } catch {
      /* already started */
    }
  }, []);

  const stop = useCallback(() => {
    recognitionRef.current?.stop();
    setListening(false);
  }, []);

  return { listening, supported, start, stop };
}

export function useSpeechSynthesis(language: Language) {
  const speak = useCallback(
    (text: string, onEnd?: () => void) => {
      if (!('speechSynthesis' in window)) {
        onEnd?.();
        return;
      }
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = LANG_MAP[language];
      utter.rate = 1.0;
      utter.onend = () => onEnd?.();
      window.speechSynthesis.speak(utter);
    },
    [language]
  );

  const cancel = useCallback(() => window.speechSynthesis?.cancel(), []);

  return { speak, cancel };
}
