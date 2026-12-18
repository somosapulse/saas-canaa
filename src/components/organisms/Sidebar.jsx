import { NavLink } from 'react-router-dom';
import Icon from '../atoms/Icon.jsx';

// Organismo: sidebar única e fixa. Recolhida mostra só ícones; ao passar o mouse (ou focar
// com o teclado) expande sobre o conteúdo e mostra grupos e rótulos.
export default function Sidebar({ groups }) {
  return (
    <aside className="sidebar">
      <nav className="sidebar-inner" aria-label="Menu principal">
        <div className="sb-brand">
          <span className="logo-mark"><Icon name="check-circle" size={20} /></span>
          <span className="sb-label sb-brand-name">Canaã</span>
        </div>
        {groups.map((g) => (
          <div key={g.id} className="sb-group">
            <div className="sb-group-title">
              <span className="sb-label">{g.label}</span>
            </div>
            <ul>
              {g.modules.map((m) => (
                <li key={m.path}>
                  <NavLink to={m.path} end={m.end} title={m.label} className={({ isActive }) => (isActive ? 'active' : '')}>
                    <Icon name={m.icon} />
                    <span className="sb-label">{m.label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}
