import { useRef, useState } from 'react';
import type { EmergencyCta, ImageAnalysis, Severity } from '../types';
import { analyzeImage } from '../services/api';
import { SeverityBadge } from './SeverityBadge';

interface Props {
  sessionId: string | null;
  t: (k: string) => string;
  onSeverity: (s: Severity, cta: EmergencyCta | null) => void;
}

export function ImageUpload({ sessionId, t, onSeverity }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<ImageAnalysis | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File) {
    setError(null);
    setResult(null);
    setPreview(URL.createObjectURL(file));
    setBusy(true);
    try {
      const res = await analyzeImage(sessionId, file);
      setResult(res);
      if (res.severity) {
        onSeverity(
          res.severity,
          res.severity === 'red' || res.severity === 'yellow'
            ? { numbers: ['102', '108', '112'], action: 'call_ambulance' }
            : null
        );
      }
    } catch (e: any) {
      setError(e.message || 'Analysis failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="section-title">{t('upload_image')}</div>
      <div className="upload-zone" onClick={() => inputRef.current?.click()}>
        {busy ? (
          <>
            <span className="spinner" /> Analyzing...
          </>
        ) : (
          <>📷 Tap to upload or take a photo</>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          capture="environment"
          style={{ display: 'none' }}
          onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
        />
      </div>

      {preview && <img src={preview} className="upload-preview" alt="upload preview" />}
      {error && <div className="error-text">{error}</div>}

      {result && (
        <div className="analysis-card">
          <SeverityBadge severity={result.severity} t={t} />
          <p>{result.analysis}</p>

          {result.observations.length > 0 && (
            <>
              <div className="section-title">Observations</div>
              <ul>
                {result.observations.map((o, i) => (
                  <li key={i}>{o}</li>
                ))}
              </ul>
            </>
          )}

          {result.first_aid_steps.length > 0 && (
            <>
              <div className="section-title">First-aid steps</div>
              <ul>
                {result.first_aid_steps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </>
          )}

          <div className="disclaimer" style={{ marginTop: 10 }}>
            ⚠️ {result.disclaimer} ({t('not_diagnosis')}, mode: {result.mode})
          </div>
        </div>
      )}
    </div>
  );
}
