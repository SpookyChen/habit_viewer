import { HashRouter, NavLink, Route, Routes } from 'react-router-dom';
import './App.css';

function Placeholder({ title }: { title: string }) {
  return <h1>{title}</h1>;
}

const TABS = [
  { to: '/', label: '今天' },
  { to: '/view', label: '檢視' },
  { to: '/tasks', label: '任務' },
  { to: '/settings', label: '設定' },
];

export default function App() {
  return (
    <HashRouter>
      <div className="app">
        <main className="app-main">
          <Routes>
            <Route path="/" element={<Placeholder title="今天" />} />
            <Route path="/view" element={<Placeholder title="檢視" />} />
            <Route path="/tasks/*" element={<Placeholder title="任務" />} />
            <Route path="/settings" element={<Placeholder title="設定" />} />
          </Routes>
        </main>
        <nav className="tabbar">
          {TABS.map((t) => (
            <NavLink key={t.to} to={t.to} end={t.to === '/'}>
              {t.label}
            </NavLink>
          ))}
        </nav>
      </div>
    </HashRouter>
  );
}
