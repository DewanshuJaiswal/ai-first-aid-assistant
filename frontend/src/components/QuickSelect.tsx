import { EMERGENCY_TYPES } from '../types';

interface Props {
  onSelect: (emergencyId: string, label: string) => void;
  t: (k: string) => string;
}

export function QuickSelect({ onSelect, t }: Props) {
  return (
    <div>
      <div className="section-title">{t('quick_select')}</div>
      <div className="quick-grid">
        {EMERGENCY_TYPES.map((e) => (
          <button key={e.id} className="quick-card" onClick={() => onSelect(e.id, e.label)}>
            <span className="emoji">{e.icon}</span>
            <span className="label">{e.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
