import { NavLink } from 'react-router-dom';
import { Icon } from './Icon';
import { navigationItems } from '../types/navigation';

interface SidebarProps {
  isOpen: boolean;
  onNavigate: () => void;
}

export function Sidebar({ isOpen, onNavigate }: SidebarProps) {
  return (
    <aside className={`sidebar${isOpen ? ' sidebar--open' : ''}`}>
      <div className="brand-lockup">
        <div className="brand-mark" aria-hidden="true"><span /><span /></div>
        <div className="brand-copy">
          <strong>CNES</strong>
          <span>Painel de análise</span>
        </div>
      </div>

      <div className="sidebar-section-label">ESPAÇO DE TRABALHO</div>
      <nav className="primary-nav" aria-label="Navegação principal">
        {navigationItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            onClick={onNavigate}
            className={({ isActive }) => `nav-link${isActive ? ' nav-link--active' : ''}`}
          >
            <span className="nav-link__icon"><Icon name={item.icon} /></span>
            <span className="nav-link__copy">
              <span className="nav-link__label">{item.label}</span>
              <span className="nav-link__description">{item.description}</span>
            </span>
            <span className="nav-link__indicator" />
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-spacer" />
      <div className="sidebar-note">
        <div className="sidebar-note__icon"><Icon name="pulse" size={18} /></div>
        <div>
          <strong>Projeto acadêmico</strong>
          <span>Banco de Dados · UFPB</span>
        </div>
      </div>
      <div className="sidebar-footer"><span className="status-dot" /> Execução local</div>
    </aside>
  );
}
