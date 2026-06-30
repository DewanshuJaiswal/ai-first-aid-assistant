import { useState } from 'react';
import type { EmergencyCta, Language, Severity, TriageNode } from '../types';
import { EMERGENCY_TYPES } from '../types';
import { startTriage, answerTriage } from '../services/api';
import { SeverityBadge } from './SeverityBadge';
import { useSpeechSynthesis } from '../hooks/useSpeech';

interface Props {
  sessionId: string | null;
  language: Language;
  t: (k: string) => string;
  onSeverity: (s: Severity, cta: EmergencyCta | null) => void;
}

export function TriageWizard({ sessionId, language, t, onSeverity }: Props) {
  const [emergencyType, setEmergencyType] = useState<string | null>(null);
  const [node, setNode] = useState<TriageNode | null>(null);
  const [history, setHistory] = useState<TriageNode[]>([]);
  const [busy, setBusy] = useState(false);
  const { speak } = useSpeechSynthesis(language);

  async function begin(type: string) {
    setBusy(true);
    try {
      const first = await startTriage(sessionId, type);
      setEmergencyType(type);
      setNode(first);
      setHistory([first]);
      if (first.severity) onSeverity(first.severity, first.emergency_cta);
      speak(first.question || first.instruction || '');
    } finally {
      setBusy(false);
    }
  }

  async function answer(value: string) {
    if (!node || !emergencyType) return;
    setBusy(true);
    try {
      const next = await answerTriage(sessionId, emergencyType, node.node_id, value);
      setNode(next);
      setHistory((h) => [...h, next]);
      if (next.severity) onSeverity(next.severity, next.emergency_cta);
      speak(next.question || next.instruction || '');
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setEmergencyType(null);
    setNode(null);
    setHistory([]);
  }

  if (!emergencyType || !node) {
    return (
      <div>
        <div className="section-title">{t('start_triage')}</div>
        <div className="quick-grid">
          {EMERGENCY_TYPES.map((e) => (
            <button key={e.id} className="quick-card" onClick={() => begin(e.id)} disabled={busy}>
              <span className="emoji">{e.icon}</span>
              <span className="label">{e.label}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="triage-card">
      {node.severity && <SeverityBadge severity={node.severity} t={t} />}

      {node.instruction && <div className="triage-instruction">{node.instruction}</div>}
      {node.question && <div className="triage-question">{node.question}</div>}

      {!node.is_terminal && node.options && (
        <div className="triage-options">
          {node.options.map((opt) => (
            <button key={opt.value} onClick={() => answer(opt.value)} disabled={busy}>
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {node.is_terminal && (
        <div style={{ marginTop: 12, color: 'var(--text-dim)', fontSize: 14 }}>
          {t('triage_complete')}
        </div>
      )}

      <div style={{ marginTop: 16 }}>
        <button className="icon-btn" onClick={reset} disabled={busy}>
          ↺ Restart
        </button>
      </div>
    </div>
  );
}
