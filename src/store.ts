import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { SIGN_MAP } from './data/signs';

export interface Mastery {
  count: number; // 练习次数
  score: number; // 掌握度 0-100
  last: number; // 最近练习时间戳
}

export function levelOf(xp: number) {
  return 1 + Math.floor(xp / 120);
}
export function levelProgress(xp: number) {
  return (xp % 120) / 120;
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}
function yesterdayStr() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}

// ============ 多档案系统：同一设备上每人一个独立存档，互不干扰、持久保存 ============

export interface ProfileMeta {
  id: string;
  name: string;
  created: number;
}

const IDX_KEY = 'signquest-profiles'; // 档案索引
const ACTIVE_KEY = 'signquest-active'; // 当前激活档案

function readIndex(): ProfileMeta[] {
  try {
    return JSON.parse(localStorage.getItem(IDX_KEY) ?? '[]') as ProfileMeta[];
  } catch {
    return [];
  }
}
function writeIndex(list: ProfileMeta[]) {
  localStorage.setItem(IDX_KEY, JSON.stringify(list));
}

let activeProfileId = localStorage.getItem(ACTIVE_KEY) ?? '';

/** 指向"当前激活档案"的动态存储适配器：切档案只换 key，数据全部持久保存在 localStorage */
const profileStorage = {
  getItem: (name: string) => localStorage.getItem(`signquest-save-${activeProfileId}`) ?? localStorage.getItem(name),
  setItem: (name: string, value: string) => {
    if (activeProfileId) localStorage.setItem(`signquest-save-${activeProfileId}`, value);
  },
  removeItem: (name: string) => localStorage.removeItem(`signquest-save-${activeProfileId}`),
};

export function getActiveProfileId() {
  return activeProfileId;
}

export function listProfiles(): ProfileMeta[] {
  return readIndex();
}

/** 旧版单存档（signquest-save）迁移为档案，老用户的进度不丢失 */
function migrateLegacy(): ProfileMeta[] {
  let list = readIndex();
  const legacy = localStorage.getItem('signquest-save');
  if (list.length === 0 && legacy) {
    const p: ProfileMeta = { id: 'p' + Date.now().toString(36), name: '我的档案', created: Date.now() };
    localStorage.setItem(`signquest-save-${p.id}`, legacy);
    localStorage.removeItem('signquest-save');
    list = [p];
    writeIndex(list);
    activeProfileId = p.id;
    localStorage.setItem(ACTIVE_KEY, p.id);
  }
  return list;
}

export function createProfile(name: string): ProfileMeta {
  const p: ProfileMeta = { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, created: Date.now() };
  const list = readIndex();
  list.push(p);
  writeIndex(list);
  localStorage.setItem(ACTIVE_KEY, p.id);
  activeProfileId = p.id;
  return p;
}

/** 切换档案：写入激活标记后 rehydrate，让 store 从对应档案 key 载入（异步） */
export function switchProfile(id: string): Promise<void> {
  activeProfileId = id;
  localStorage.setItem(ACTIVE_KEY, id);
  return Promise.resolve(useStore.persist.rehydrate()).then(() => undefined);
}

export function deleteProfile(id: string) {
  const list = readIndex().filter((p) => p.id !== id);
  writeIndex(list);
  localStorage.removeItem(`signquest-save-${id}`);
  if (activeProfileId === id) {
    activeProfileId = '';
    localStorage.removeItem(ACTIVE_KEY);
  }
}

/** 首次启动：迁移旧存档、校验激活档案有效性 */
export function bootProfiles(): ProfileMeta[] {
  const list = migrateLegacy();
  if (activeProfileId && !list.some((p) => p.id === activeProfileId)) {
    activeProfileId = '';
    localStorage.removeItem(ACTIVE_KEY);
  }
  return list;
}

export interface Store {
  lang: 'zh' | 'en';
  xp: number;
  streak: number;
  lastDay: string;
  unlocked: string[];
  mastery: Record<string, Mastery>;
  ach: string[];
  runsCleared: number;
  coopCleared: number;
  dailyDone: string | null;
  cameraOk: boolean | null; // null = 未检测

  setLang: (l: 'zh' | 'en') => void;
  setCameraOk: (ok: boolean) => void;
  touchStreak: () => boolean; // 返回 streak 是否+1
  addXp: (n: number) => void;
  completePractice: (id: string, score: number) => void;
  unlockAch: (id: string) => void;
  clearRun: () => void;
  clearCoop: () => void;
  markDaily: () => void;
  resetAll: () => void;
}

export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      lang: 'zh',
      xp: 0,
      streak: 0,
      lastDay: '',
      unlocked: [],
      mastery: {},
      ach: [],
      runsCleared: 0,
      coopCleared: 0,
      dailyDone: null,
      cameraOk: null,

      setLang: (lang) => set({ lang }),
      setCameraOk: (cameraOk) => set({ cameraOk }),

      touchStreak: () => {
        const s = get();
        const t = todayStr();
        if (s.lastDay === t) return false;
        const streak = s.lastDay === yesterdayStr() ? s.streak + 1 : 1;
        set({ streak, lastDay: t });
        if (streak >= 3) get().unlockAch('streak3');
        return true;
      },

      addXp: (n) => set((s) => ({ xp: s.xp + n })),

      completePractice: (id, score) => {
        const s = get();
        if (!SIGN_MAP[id]) return;
        const m = s.mastery[id] ?? { count: 0, score: 0, last: 0 };
        const newScore = Math.max(m.score, Math.min(100, Math.round(score)));
        const count = m.count + 1;
        set({
          mastery: { ...s.mastery, [id]: { count, score: newScore, last: Date.now() } },
          unlocked: s.unlocked.includes(id) ? s.unlocked : [...s.unlocked, id],
        });
        get().addXp(30);
        get().touchStreak();
        get().unlockAch('first_step');
        if (get().unlocked.length >= 5) get().unlockAch('scholar');
        if (newScore >= 90 && count >= 5) get().unlockAch('master');
      },

      unlockAch: (id) =>
        set((s) => (s.ach.includes(id) ? s : { ach: [...s.ach, id] })),

      clearRun: () => {
        set((s) => ({ runsCleared: s.runsCleared + 1 }));
        get().unlockAch('run_clear');
        get().addXp(60);
        get().touchStreak();
      },
      clearCoop: () => {
        set((s) => ({ coopCleared: s.coopCleared + 1 }));
        get().unlockAch('coop_clear');
        get().addXp(50);
        get().touchStreak();
      },
      markDaily: () => {
        set({ dailyDone: todayStr() });
        get().unlockAch('daily_done');
        get().addXp(40);
        get().touchStreak();
      },

      resetAll: () =>
        set({ xp: 0, streak: 0, lastDay: '', unlocked: [], mastery: {}, ach: [], runsCleared: 0, coopCleared: 0, dailyDone: null }),
    }),
    // name 仅作 fallback 标识；实际读写经由 profileStorage 指向当前档案 key
    { name: 'signquest-save', storage: createJSONStorage(() => profileStorage) },
  ),
);

export const ACH_DEFS: { id: string; icon: string; zh: string; en: string }[] = [
  { id: 'first_step', icon: '🪶', zh: '初次结印', en: 'First Sign' },
  { id: 'scholar', icon: '📚', zh: '五词入门', en: 'Five Words' },
  { id: 'master', icon: '🏅', zh: '词汇精通', en: 'Word Mastery' },
  { id: 'combiner', icon: '🔗', zh: '首次组合', en: 'First Combo' },
  { id: 'run_clear', icon: '🏛️', zh: '初探遗迹', en: 'Ruin Explorer' },
  { id: 'coop_clear', icon: '🤝', zh: '双星协力', en: 'Twin Stars' },
  { id: 'daily_done', icon: '📅', zh: '每日挑战', en: 'Daily Done' },
  { id: 'streak3', icon: '🔥', zh: '三辉不灭', en: 'Three Flames' },
];
