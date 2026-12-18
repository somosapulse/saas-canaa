import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import Icon from '../atoms/Icon.jsx';

const inGroup = (g, pathname) =>
  g.modules.some((m) => (m.end ? pathname === m.path : pathname === m.path || pathname.startsWith(m.path + '/')));

// Organismo: sidebar única e fixa. Recolhida mostra só os ícones dos tópicos; ao passar o mouse
// (ou focar com o teclado) expande sobre o conteúdo. Cada tópico abre/fecha seus subtópicos
// (um aberto por vez), começando pelo tópico da rota atual.
export default function Sidebar({ groups }) {
  const { pathname } = useLocation();
  const [openId, setOpenId] = useState(() => groups.find((g) => inGroup(g, pathname))?.id);

  useEffect(() => {
    const g = groups.find((x) => inGroup(x, pathname));
    if (g) setOpenId(g.id);
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <aside className="sidebar">
      <nav className="sidebar-inner" aria-label="Menu principal">
        <div className="sb-brand">
          <span className="logo-mark"><Icon name="check-circle" size={20} /></span>
          <span className="sb-label sb-brand-name">Canaã</span>
        </div>
        {groups.map((g) => {
          const open = openId === g.id;
          return (
            <div key={g.id} className={`sb-group ${open ? 'open' : ''} ${inGroup(g, pathname) ? 'current' : ''}`}>
              <button
                type="button"
                className="sb-topic"
                title={g.label}
                aria-expanded={open}
                onClick={() => setOpenId(open ? null : g.id)}
              >
                <Icon name={g.icon} />
                <span className="sb-label">{g.label}</span>
                <span className="sb-label sb-chevron"><Icon name="chevron-down" size={16} /></span>
              </button>
              {open && (
                <ul>
                  {g.modules.map((m) => (
                    <li key={m.path}>
                      <NavLink to={m.path} end={m.end} title={m.label} className={({ isActive }) => (isActive ? 'active' : '')}>
                        <Icon name={m.icon} size={18} />
                        <span className="sb-label">{m.label}</span>
                      </NavLink>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
