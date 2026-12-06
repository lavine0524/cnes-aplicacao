import { Icon } from './Icon';
import type { IconName } from '../types/navigation';

interface MetricPreviewProps {
  label: string;
  value: number;
  icon: IconName;
  accent: 'green' | 'blue' | 'teal' | 'slate';
  hint: string;
}

const numberFormatter = new Intl.NumberFormat('pt-BR');

export function MetricPreview({ label, value, icon, accent, hint }: MetricPreviewProps) {
  return (
    <article className="metric-card">
      <div className={`metric-card__icon metric-card__icon--${accent}`}><Icon name={icon} size={19} /></div>
      <span className="metric-card__label">{label}</span>
      <strong className="metric-card__value">{numberFormatter.format(value)}</strong>
      <span className="metric-card__hint">{hint}</span>
    </article>
  );
}
