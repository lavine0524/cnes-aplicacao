import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { navigationItems } from '../types/navigation';
import { Icon } from './Icon';
import { Sidebar } from './Sidebar';
import { useApplicationAuth } from '../auth/AuthProvider';

export function AppShell() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const auth = useApplicationAuth();
  const currentPage = navigationItems.find((item) => item.to === location.pathname) ?? navigationItems[0];
  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="app-layout">
      <button
        className={`mobile-scrim${menuOpen ? ' mobile-scrim--visible' : ''}`}
        type="button"
        aria-label="Fechar menu"
        onClick={closeMenu}
      />
      <Sidebar isOpen={menuOpen} onNavigate={closeMenu} />

      <div className="app-main">
        <header className="topbar">
          <button
            className="mobile-menu-button"
            type="button"
            aria-label={menuOpen ? 'Fechar menu de navegação' : 'Abrir menu de navegação'}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <Icon name={menuOpen ? 'close' : 'menu'} />
          </button>
          <div className="topbar-context">
            <span className="topbar-context__overline">CNES <span>/</span> ANÁLISE DE DADOS</span>
            <strong>{currentPage.label}</strong>
          </div>
          <div className="topbar-meta">
            <span className="environment-badge"><span className="status-dot" /> {import.meta.env.DEV ? 'Ambiente local' : 'Consulta pública'}</span>
            {auth.configured && !auth.loading ? (
              <button
                className="button button--quiet auth-action"
                type="button"
                onClick={() => auth.authenticated ? auth.logout() : void auth.login()}
              >
                {auth.authenticated ? 'Sair' : 'Entrar'}
              </button>
            ) : null}
            <div className="topbar-avatar" aria-label="Projeto acadêmico">U</div>
          </div>
        </header>

        <main className="main-content"><Outlet /></main>
        <footer className="app-footer">
          <span>Cadastro Nacional de Estabelecimentos de Saúde</span>
          <span>UFPB <i>·</i> Projeto acadêmico</span>
        </footer>
      </div>
    </div>
  );
}
