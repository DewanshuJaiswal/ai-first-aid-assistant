import type { Severity } from '../types';

const LABELS: Record<Severity, string> = {
  green: 'Mild',
  yellow: 'Urgent',
  red: 'Critical',
};

export function SeverityBadge({ severity, t }: { severity: Severity; t?: (k: string) => string }) {
  const label = t ? t(`severity_${severity}`) : LABELS[severity];
  return (
    <span className={`severity-badge ${severity}`}>
      <span className="dot" />
      {label}
    </span>
  );
}
