import type { EmergencyCta } from '../types';

export function EmergencyBanner({ cta, t }: { cta: EmergencyCta; t: (k: string) => string }) {
  return (
    <div className="emergency-banner" role="alert">
      <div>
        <strong>{t('emergency_call')}</strong>
        <div style={{ fontSize: 13, opacity: 0.9 }}>{cta.label || t('call_now')}</div>
      </div>
      <div className="call-btns">
        {cta.numbers.map((n) => (
          <a key={n} href={`tel:${n}`}>
            {n}
          </a>
        ))}
      </div>
    </div>
  );
}
