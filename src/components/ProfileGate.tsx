import { useState } from 'react';
import { createProfile, deleteProfile, listProfiles, switchProfile, getActiveProfileId, ProfileMeta, useStore } from '../store';
import { useLang } from '../i18n';

/**
 * 档案选择门：同一设备多人使用时，先选择/创建自己的档案再进入游戏。
 * 各档案进度独立保存（localStorage 持久化，关闭浏览器不清空），互不干扰。
 */
export default function ProfileGate({ onEnter }: { onEnter: () => void }) {
  const lang = useLang();
  const [profiles, setProfiles] = useState<ProfileMeta[]>(() => listProfiles());
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  const L = (zh: string, en: string) => (lang === 'zh' ? zh : en);

  const enter = async (id: string) => {
    setBusy(true);
    await switchProfile(id);
    onEnter();
  };

  const create = async () => {
    const n = name.trim() || L('玩家', 'Player');
    setBusy(true);
    const p = createProfile(n);
    setProfiles(listProfiles());
    await switchProfile(p.id);
    onEnter();
  };

  const remove = (id: string) => {
    const meta = profiles.find((p) => p.id === id);
    const label = meta ? `"${meta.name}"` : '';
    const ok = window.confirm(L(`确定删除档案${label}吗？该档案的全部进度将不可恢复。`, `Delete profile ${label}? All its progress will be lost.`));
    if (!ok) return;
    deleteProfile(id);
    setProfiles(listProfiles());
  };

  const summary = (p: ProfileMeta) => {
    try {
      const raw = localStorage.getItem(`signquest-save-${p.id}`);
      if (!raw) return L('新档案', 'New profile');
      const data = JSON.parse(raw)?.state;
      if (!data) return L('新档案', 'New profile');
      const words = (data.unlocked ?? []).length;
      const xp = data.xp ?? 0;
      return `${L('等级', 'Lv.')} ${1 + Math.floor(xp / 120)} · ${words} ${L('词', 'words')}`;
    } catch {
      return L('新档案', 'New profile');
    }
  };

  return (
    <div className="profile-veil">
      <div className="profile-card">
        <div className="logo-mark big">🜲</div>
        <h2>{L('选择你的档案', 'Choose Your Profile')}</h2>
        <p className="muted">{L('同一台设备上每个人的进度独立保存，互不干扰', 'Each person keeps their own progress on this device')}</p>

        <div className="profile-list">
          {profiles.map((p) => (
            <div key={p.id} className="profile-row">
              <button className="profile-item" disabled={busy} onClick={() => enter(p.id)}>
                <span className="pi-icon">🜲</span>
                <span className="pi-name">{p.name}</span>
                <span className="pi-sub">{summary(p)}</span>
              </button>
              <button className="pi-del" title={L('删除档案', 'Delete')} onClick={() => remove(p.id)}>🗑</button>
            </div>
          ))}
          {profiles.length === 0 && <p className="muted empty-hint">{L('还没有档案，创建一个开始吧', 'No profiles yet — create one to start')}</p>}
        </div>

        <div className="profile-new">
          <input
            className="profile-input"
            placeholder={L('输入名字创建新档案', 'Name for a new profile')}
            maxLength={16}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !busy && create()}
          />
          <button className="btn gold" disabled={busy} onClick={create}>
            ＋ {L('新档案', 'New Profile')}
          </button>
        </div>

        <p className="profile-note">{L('进度保存在本设备浏览器中，关闭页面不会丢失；换设备不互通。', 'Progress is stored in this browser and survives closing the page; it does not sync across devices.')}</p>
      </div>
    </div>
  );
}

/** 顶栏当前档案名（点击 = 换档案） */
export function ProfileChip({ onSwitch }: { onSwitch: () => void }) {
  const s = useStore();
  const meta = listProfiles().find((p) => p.id === getActiveProfileId());
  const name = meta?.name ?? '';
  return (
    <button className="profile-chip" title="切换档案 · Switch profile" onClick={onSwitch}>
      🜲 {name} · {s.lang === 'zh' ? '档案' : 'Profile'}
    </button>
  );
}
