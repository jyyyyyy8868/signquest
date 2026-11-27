import { useEffect, useState } from 'react';
import { I18nProvider, useT } from './i18n';
import { useStore, ACH_DEFS, levelOf, bootProfiles, getActiveProfileId } from './store';
import { onUi, achievement } from './ui';
import HomePage from './components/HomePage';
import Academy from './components/Academy';
import RunPage from './components/RunPage';
import Codex from './components/Codex';
import CoopPage from './components/CoopPage';
import ProfileGate, { ProfileChip } from './components/ProfileGate';

export type Page = 'home' | 'academy' | 'run' | 'codex' | 'coop';

export default function App() {
  return (
    <I18nProvider>
      <Shell />
    </I18nProvider>
  );
}

function Shell() {
  const t = useT();
  const s = useStore();
  const [page, setPage] = useState<Page>('home');
  const [toasts, setToasts] = useState<{ id: number; text: string; icon?: string }[]>([]);
  const [achPop, setAchPop] = useState<{ text: string; icon: string } | null>(null);
  // 多档案：无激活档案时显示档案选择门；bootProfiles 兼容迁移旧存档
  const [gate, setGate] = useState(() => {
    bootProfiles();
    return !getActiveProfileId();
  });

  // toast / 成就事件
  useEffect(() => {
    let n = 0;
    return onUi(({ kind, text, icon }) => {
      if (kind === 'toast') {
        const id = ++n;
        setToasts((ts) => [...ts, { id, text, icon }]);
        setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), 2600);
      } else if (kind === 'ach') {
        setAchPop({ text, icon: icon ?? '🏅' });
        setTimeout(() => setAchPop(null), 3200);
      }
    });
  }, []);

  // 成就检测 → 弹窗
  useEffect(() => {
    let prev = useStore.getState().ach;
    return useStore.subscribe((st) => {
      if (st.ach.length > prev.length) {
        const added = st.ach.filter((a) => !prev.includes(a));
        added.forEach((id) => {
          const def = ACH_DEFS.find((d) => d.id === id);
          if (def) achievement(s.lang === 'zh' ? `${def.zh} · 成就达成` : `${def.en} · Achievement`, def.icon);
        });
      }
      prev = st.ach;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.lang]);

  if (gate) return <ProfileGate onEnter={() => setGate(false)} />;

  return (
    <div className="app" data-page={page}>
      <header className="topbar">
        <button className="logo" onClick={() => setPage('home')}>
          <span className="logo-mark">🜲</span> Sign<span>Quest</span>
        </button>
        <nav className="topnav">
          {page !== 'home' && (
            <button className="btn ghost sm" onClick={() => setPage('home')}>← {t('back')}</button>
          )}
        </nav>
        <div className="top-right">
          <ProfileChip onSwitch={() => setGate(true)} />
          <span className="streak-chip" title={t('streakRecord')}>🔥 {s.streak}</span>
          <span className="lv-chip-sm">{t('level')} {levelOf(s.xp)}</span>
          <button
            className="lang-btn"
            title="切换语言 · Switch language"
            onClick={() => s.setLang(s.lang === 'zh' ? 'en' : 'zh')}
          >
            {s.lang === 'zh' ? 'EN' : '中文'}
          </button>
        </div>
      </header>

      <main className="main">
        {page === 'home' && <HomePage go={setPage} />}
        {page === 'academy' && <Academy />}
        {page === 'run' && <RunPage />}
        {page === 'codex' && <Codex />}
        {page === 'coop' && <CoopPage />}
      </main>

      <div className="toast-stack">
        {toasts.map((x) => (
          <div key={x.id} className="toast">{x.icon} {x.text}</div>
        ))}
      </div>

      {achPop && (
        <div className="ach-pop">
          <span className="ach-pop-icon">{achPop.icon}</span>
          <span>{achPop.text}</span>
        </div>
      )}
    </div>
  );
}
