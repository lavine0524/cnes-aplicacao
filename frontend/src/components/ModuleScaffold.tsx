import type { ReactNode } from 'react';
import { Icon } from './Icon';
import type { IconName } from '../types/navigation';
import { PageHeading } from './PageHeading';

interface ModuleScaffoldProps {
  eyebrow: string;
  title: string;
  description: string;
  icon: IconName;
  panelTitle: string;
  panelDescription: string;
  filters: string[];
  children?: ReactNode;
}

export function ModuleScaffold({
  eyebrow,
  title,
  description,
  icon,
  panelTitle,
  panelDescription,
  filters,
  children,
}: ModuleScaffoldProps) {
  return (
    <div className="page-stack">
      <PageHeading eyebrow={eyebrow} title={title} description={description} />
      <section className="content-panel scaffold-panel">
        <div className="panel-heading">
          <div className="panel-heading__title-group">
            <div className="panel-heading__icon"><Icon name={icon} size={19} /></div>
            <div><h2>{panelTitle}</h2><p>{panelDescription}</p></div>
          </div>
          <span className="stage-badge">ESTRUTURA INICIAL</span>
        </div>

        <div className="filter-preview" aria-label="Filtros previstos">
          <span className="filter-preview__label">FILTROS</span>
          {filters.map((filter) => <span className="filter-chip" key={filter}>{filter}</span>)}
        </div>

        <div className="empty-state">
          <div className="empty-state__art"><Icon name={icon} size={24} /></div>
          <h3>Área pronta para receber os dados</h3>
          <p>{panelDescription}</p>
          <span className="empty-state__footnote">A consulta visual será conectada em uma próxima etapa.</span>
        </div>
        {children}
      </section>
    </div>
  );
}
