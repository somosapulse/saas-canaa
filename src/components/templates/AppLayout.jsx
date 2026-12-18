import { Component, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import EmptyState from '../molecules/EmptyState.jsx';
import IconSprite from '../atoms/IconSprite.jsx';
import Sidebar from '../organisms/Sidebar.jsx';
import TopBar from '../organisms/TopBar.jsx';
import MobileNav from '../organisms/MobileNav.jsx';
import { useRole } from '../../context/RoleContext.jsx';
import { visibleNav } from '../../routes.jsx';

// Um erro de renderização numa página não pode derrubar a casca inteira (tela branca).
class PageBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <EmptyState icon="alert" title="Não foi possível exibir esta página">
        {String(this.state.error?.message || this.state.error)}
      </EmptyState>
    );
  }
}

// Template: casca autenticada (sidebar + topo + conteúdo).
export default function AppLayout() {
  const { roleId } = useRole();
  const location = useLocation();
  const groups = visibleNav(roleId);
  const [menuOpen, setMenuOpen] = useState(false);

  // Ao navegar, fecha o menu mobile.
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, roleId]);

  // Fecha o menu mobile ao voltar para a largura de desktop.
  useEffect(() => {
    if (!menuOpen) return undefined;
    const mq = window.matchMedia('(min-width: 861px)');
    const onChange = (e) => e.matches && setMenuOpen(false);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [menuOpen]);

  return (
    <>
      <IconSprite />
      <div className="app-shell">
        <Sidebar groups={groups} />
        <div className="app-main">
          <TopBar onOpenMenu={() => setMenuOpen(true)} />
          <main className="app-content">
            <div className="app-content-inner">
              <PageBoundary key={location.pathname}><Outlet /></PageBoundary>
            </div>
          </main>
        </div>
      </div>
      {menuOpen && <MobileNav groups={groups} onClose={() => setMenuOpen(false)} />}
    </>
  );
}
