import { useEffect } from 'react';
import { HashRouter, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { db } from './store/db';
import { loadSettings } from './store/settings';
import InstallHint from './ui/InstallHint';
import SettingsPage from './ui/SettingsPage';
import TaskEditor from './ui/TaskEditor';
import TasksPage from './ui/TasksPage';
import TodayPage from './ui/TodayPage';
import ViewPage from './ui/ViewPage';
import SyncBadge from './ui/SyncBadge';
import './App.css';

const TABS = [
  { to: '/', label: '今天' },
  { to: '/view', label: '檢視' },
  { to: '/tasks', label: '任務' },
  { to: '/settings', label: '設定' },
];

/** 首次啟動（未設定同步、本機沒有任務）時導向設定頁。 */
function FirstRunRedirect() {
  const navigate = useNavigate();
  useEffect(() => {
    if (loadSettings()) return;
    void db.tasks.count().then((n) => {
      if (n === 0) navigate('/settings', { replace: true });
    });
  }, [navigate]);
  return null;
}

export default function App() {
  return (
    <HashRouter>
      <FirstRunRedirect />
      <div className="app">
        <header className="app-header">
          <SyncBadge />
        </header>
        <InstallHint />
        <main className="app-main">
          <Routes>
            <Route path="/" element={<TodayPage />} />
            <Route path="/view" element={<ViewPage />} />
            <Route path="/tasks" element={<TasksPage />} />
            <Route path="/tasks/new" element={<TaskEditor />} />
            <Route path="/tasks/:id" element={<TaskEditor />} />
            <Route path="/settings" element={<SettingsPage />} />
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
