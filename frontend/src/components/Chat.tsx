import { useEffect, useRef, useState } from 'react';
import type { ChatMessage, EmergencyCta, Language, Severity } from '../types';
import { streamChat } from '../services/api';
import { SeverityBadge } from './SeverityBadge';
import { useSpeechRecognition, useSpeechSynthesis } from '../hooks/useSpeech';

interface Props {
  sessionId: string | null;
  language: Language;
  t: (k: string) => string;
  onSeverity: (s: Severity, cta: EmergencyCta | null) => void;
  presetMessage?: string;
  onPresetConsumed?: () => void;
}

export function Chat({ sessionId, language, t, onSeverity, presetMessage, onPresetConsumed }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [handsFree, setHandsFree] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const { listening, supported, start, stop } = useSpeechRecognition(language);
  const { speak, cancel } = useSpeechSynthesis(language);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (presetMessage) {
      void handleSend(presetMessage);
      onPresetConsumed?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetMessage]);

  async function handleSend(text: string) {
    const content = text.trim();
    if (!content || busy) return;
    setError(null);
    setInput('');
    setMessages((m) => [...m, { role: 'user', content }]);
    setBusy(true);

    // Placeholder assistant message we fill as tokens stream in.
    let assistantIndex = -1;
    setMessages((m) => {
      assistantIndex = m.length;
      return [...m, { role: 'assistant', content: '', streaming: true }];
    });

    let severity: Severity = 'green';
    let cta: EmergencyCta | null = null;
    let assembled = '';

    try {
      await streamChat(sessionId, content, language, {
        onMeta: (meta) => {
          severity = meta.severity;
          cta = meta.emergency_cta;
          onSeverity(severity, cta);
          setMessages((m) =>
            m.map((msg, i) =>
              i === assistantIndex ? { ...msg, severity, emergencyCta: cta } : msg
            )
          );
        },
        onToken: (token) => {
          assembled += token;
          setMessages((m) =>
            m.map((msg, i) => (i === assistantIndex ? { ...msg, content: assembled } : msg))
          );
        },
        onReplace: (textVal) => {
          assembled = textVal;
          setMessages((m) =>
            m.map((msg, i) => (i === assistantIndex ? { ...msg, content: assembled } : msg))
          );
        },
        onSources: (sources) => {
          setMessages((m) =>
            m.map((msg, i) => (i === assistantIndex ? { ...msg, sources } : msg))
          );
        },
        onDone: (data) => {
          setMessages((m) =>
            m.map((msg, i) =>
              i === assistantIndex
                ? {
                    ...msg,
                    streaming: false,
                    disclaimer: data.disclaimer,
                    emergencyCta: data.emergency_cta || cta,
                  }
                : msg
            )
          );
          if (handsFree && assembled) speak(assembled);
        },
      });
    } catch (e: any) {
      setError(e.message || 'Something went wrong');
      setMessages((m) =>
        m.map((msg, i) =>
          i === assistantIndex
            ? { ...msg, streaming: false, content: 'Connection error. If this is serious, call 102 / 108 / 112.' }
            : msg
        )
      );
    } finally {
      setBusy(false);
    }
  }

  function handleMic() {
    if (listening) {
      stop();
      return;
    }
    cancel();
    start((text) => {
      setInput(text);
      void handleSend(text);
    });
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
      <div className="chat-window" ref={scrollRef}>
        {messages.length === 0 && (
          <div className="hint">
            {t('describe_emergency')}
            <br />
            <br />
            e.g. "My friend is choking and cannot speak"
          </div>
        )}
        {messages.map((msg, i) => (
          <div key={i} className={`msg ${msg.role}`}>
            {msg.role === 'assistant' && msg.severity && (
              <SeverityBadge severity={msg.severity} t={t} />
            )}
            <div>
              {msg.content}
              {msg.streaming && <span className="spinner" style={{ marginLeft: 6 }} />}
            </div>
            {msg.sources && msg.sources.length > 0 && (
              <div className="sources">
                {t('sources')}: {msg.sources.join('; ')}
              </div>
            )}
            {msg.role === 'assistant' && !msg.streaming && msg.disclaimer && (
              <div className="disclaimer">{msg.disclaimer}</div>
            )}
          </div>
        ))}
      </div>

      {error && <div className="error-text">{error}</div>}

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '4px 0' }}>
        <label style={{ fontSize: 13, color: 'var(--text-dim)', display: 'flex', gap: 6, alignItems: 'center' }}>
          <input
            type="checkbox"
            checked={handsFree}
            onChange={(e) => setHandsFree(e.target.checked)}
          />
          {t('hands_free')}
        </label>
      </div>

      <div className="composer">
        <textarea
          value={input}
          rows={1}
          placeholder={t('describe_emergency')}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void handleSend(input);
            }
          }}
        />
        {supported && (
          <button
            className={`icon-btn ${listening ? 'recording' : ''}`}
            onClick={handleMic}
            title={t('speak_now')}
            type="button"
          >
            {listening ? '⏹' : '🎤'}
          </button>
        )}
        <button className="primary-btn" disabled={busy || !input.trim()} onClick={() => handleSend(input)}>
          {t('send')}
        </button>
      </div>
    </div>
  );
}
