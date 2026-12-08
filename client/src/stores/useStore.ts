import { create } from 'zustand';
import type { KqlCategory, ScriptInfo } from '../types';

// ─── Az Scripts store ─────────────────────────────────────────────────────────

interface AzScriptState {
  scriptName: string;
  isRunning: boolean;
  result: any | null;
  count: number | null;
  error: string | null;
  progress: { percent: number; status: string } | null;
}

interface AzScriptsStore {
  scripts: ScriptInfo[];
  rowStates: Record<string, AzScriptState>;
  checkedScripts: Record<string, boolean>;
  isRunningAll: boolean;
  stopRequested: boolean;
  setScripts: (scripts: ScriptInfo[]) => void;
  updateRow: (key: string, patch: Partial<AzScriptState>) => void;
  getRow: (key: string) => AzScriptState | undefined;
  toggleCheck: (key: string) => void;
  setAllChecked: (checked: boolean) => void;
  setIsRunningAll: (v: boolean) => void;
  setStopRequested: (v: boolean) => void;
}

export const useAzScriptsStore = create<AzScriptsStore>((set, get) => ({
  scripts: [],
  rowStates: {},
  checkedScripts: {},
  isRunningAll: false,
  stopRequested: false,
  setScripts: (scripts) => set({ scripts }),
  updateRow: (key, patch) =>
    set(s => ({
      rowStates: {
        ...s.rowStates,
        [key]: { ...(s.rowStates[key] || { scriptName: key, isRunning: false, result: null, count: null, error: null, progress: null }), ...patch },
      },
    })),
  getRow: (key) => get().rowStates[key],
  toggleCheck: (key) =>
    set(s => ({ checkedScripts: { ...s.checkedScripts, [key]: !(s.checkedScripts[key] ?? true) } })),
  setAllChecked: (checked) =>
    set(s => {
      const next: Record<string, boolean> = {};
      for (const sc of s.scripts) next[sc.name] = checked;
      return { checkedScripts: next };
    }),
  setIsRunningAll: (v) => set({ isRunningAll: v }),
  setStopRequested: (v) => set({ stopRequested: v }),
}));

// ─── KQL store ────────────────────────────────────────────────────────────────

interface KqlResultState {
  isRunning: boolean;
  success: boolean | null;
  data: any[];
  count: number | null;
  error: string | null;
}

interface KqlStore {
  categories: KqlCategory[];
  results: Record<string, KqlResultState>;
  checkedQueries: Record<string, boolean>;
  isRunningAll: boolean;
  stopRequested: boolean;
  setCategories: (cats: KqlCategory[]) => void;
  updateResult: (key: string, patch: Partial<KqlResultState>) => void;
  getResult: (key: string) => KqlResultState | undefined;
  toggleCheck: (key: string) => void;
  setAllChecked: (checked: boolean) => void;
  setCategoryChecked: (category: string, checked: boolean) => void;
  setIsRunningAll: (v: boolean) => void;
  setStopRequested: (v: boolean) => void;
}

export const useKqlStore = create<KqlStore>((set, get) => ({
  categories: [],
  results: {},
  checkedQueries: {},
  isRunningAll: false,
  stopRequested: false,
  setCategories: (cats) => set({ categories: cats }),
  updateResult: (key, patch) =>
    set(s => ({
      results: {
        ...s.results,
        [key]: { ...(s.results[key] || { isRunning: false, success: null, data: [], count: null, error: null }), ...patch },
      },
    })),
  getResult: (key) => get().results[key],
  toggleCheck: (key) =>
    set(s => ({ checkedQueries: { ...s.checkedQueries, [key]: !(s.checkedQueries[key] ?? true) } })),
  setAllChecked: (checked) =>
    set(s => {
      const next: Record<string, boolean> = {};
      for (const cat of s.categories) for (const q of cat.queries) next[`${cat.category}/${q.filename}`] = checked;
      return { checkedQueries: next };
    }),
  setCategoryChecked: (category, checked) =>
    set(s => {
      const next = { ...s.checkedQueries };
      for (const cat of s.categories) {
        if (cat.category !== category) continue;
        for (const q of cat.queries) next[`${category}/${q.filename}`] = checked;
      }
      return { checkedQueries: next };
    }),
  setIsRunningAll: (v) => set({ isRunningAll: v }),
  setStopRequested: (v) => set({ stopRequested: v }),
}));

// ─── M365 store ───────────────────────────────────────────────────────────────

interface M365ResultState {
  isRunning: boolean;
  success: boolean | null;
  data: any[];
  count: number | null;
  error: string | null;
  progress: { percent: number; status: string } | null;
}

interface M365Store {
  categories: Array<{ category: string; scripts: any[] }>;
  results: Record<string, M365ResultState>;
  checkedScripts: Record<string, boolean>;
  isRunningAll: boolean;
  stopRequested: boolean;
  setCategories: (cats: Array<{ category: string; scripts: any[] }>) => void;
  updateResult: (key: string, patch: Partial<M365ResultState>) => void;
  getResult: (key: string) => M365ResultState | undefined;
  toggleCheck: (key: string) => void;
  setAllChecked: (checked: boolean) => void;
  setCategoryChecked: (category: string, checked: boolean) => void;
  setIsRunningAll: (v: boolean) => void;
  setStopRequested: (v: boolean) => void;
}

export const useM365Store = create<M365Store>((set, get) => ({
  categories: [],
  results: {},
  checkedScripts: {},
  isRunningAll: false,
  stopRequested: false,
  setCategories: (cats) => set({ categories: cats }),
  updateResult: (key, patch) =>
    set(s => ({
      results: {
        ...s.results,
        [key]: {
          ...(s.results[key] || { isRunning: false, success: null, data: [], count: null, error: null, progress: null }),
          ...patch,
        },
      },
    })),
  getResult: (key) => get().results[key],
  toggleCheck: (key) =>
    set(s => ({ checkedScripts: { ...s.checkedScripts, [key]: !(s.checkedScripts[key] ?? true) } })),
  setAllChecked: (checked) =>
    set(s => {
      const next: Record<string, boolean> = {};
      for (const cat of s.categories) for (const sc of cat.scripts) next[`${cat.category}/${sc.name}`] = checked;
      return { checkedScripts: next };
    }),
  setCategoryChecked: (category, checked) =>
    set(s => {
      const next = { ...s.checkedScripts };
      for (const cat of s.categories) {
        if (cat.category !== category) continue;
        for (const sc of cat.scripts) next[`${category}/${sc.name}`] = checked;
      }
      return { checkedScripts: next };
    }),
  setIsRunningAll: (v) => set({ isRunningAll: v }),
  setStopRequested: (v) => set({ stopRequested: v }),
}));

// ─── Az Governance store ──────────────────────────────────────────────────────

interface AzGovResultState {
  isRunning: boolean;
  success: boolean | null;
  data: any[];
  count: number | null;
  error: string | null;
  warnings: string[];
  notes: string[];
}

interface AzGovStore {
  categories: Array<{ category: string; reports: any[] }>;
  results: Record<string, AzGovResultState>;
  checkedReports: Record<string, boolean>;
  isRunningAll: boolean;
  stopRequested: boolean;
  setCategories: (cats: Array<{ category: string; reports: any[] }>) => void;
  updateResult: (key: string, patch: Partial<AzGovResultState>) => void;
  getResult: (key: string) => AzGovResultState | undefined;
  toggleCheck: (key: string) => void;
  setAllChecked: (checked: boolean) => void;
  setCategoryChecked: (category: string, checked: boolean) => void;
  setIsRunningAll: (v: boolean) => void;
  setStopRequested: (v: boolean) => void;
}

export const useAzGovStore = create<AzGovStore>((set, get) => ({
  categories: [],
  results: {},
  checkedReports: {},
  isRunningAll: false,
  stopRequested: false,
  setCategories: (cats) => set({ categories: cats }),
  updateResult: (key, patch) =>
    set(s => ({
      results: {
        ...s.results,
        [key]: {
          ...(s.results[key] || { isRunning: false, success: null, data: [], count: null, error: null, warnings: [], notes: [] }),
          ...patch,
        },
      },
    })),
  getResult: (key) => get().results[key],
  toggleCheck: (key) =>
    set(s => ({ checkedReports: { ...s.checkedReports, [key]: !(s.checkedReports[key] ?? true) } })),
  setAllChecked: (checked) =>
    set(s => {
      const next: Record<string, boolean> = {};
      for (const cat of s.categories) for (const r of cat.reports) next[`${cat.category}/${r.filename}`] = checked;
      return { checkedReports: next };
    }),
  setCategoryChecked: (category, checked) =>
    set(s => {
      const next = { ...s.checkedReports };
      for (const cat of s.categories) {
        if (cat.category !== category) continue;
        for (const r of cat.reports) next[`${category}/${r.filename}`] = checked;
      }
      return { checkedReports: next };
    }),
  setIsRunningAll: (v) => set({ isRunningAll: v }),
  setStopRequested: (v) => set({ stopRequested: v }),
}));

// ─── Notifications store ──────────────────────────────────────────────────────

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: 'success' | 'error' | 'info';
  time: Date;
  read: boolean;
}

interface NotificationsStore {
  notifications: AppNotification[];
  addNotification: (n: Omit<AppNotification, 'id' | 'time' | 'read'>) => void;
  markAllRead: () => void;
  dismiss: (id: string) => void;
  unreadCount: () => number;
}

export const useNotificationsStore = create<NotificationsStore>((set, get) => ({
  notifications: [],
  addNotification: (n) =>
    set(s => ({
      notifications: [
        { ...n, id: crypto.randomUUID(), time: new Date(), read: false },
        ...s.notifications.slice(0, 49),
      ],
    })),
  markAllRead: () =>
    set(s => ({ notifications: s.notifications.map(n => ({ ...n, read: true })) })),
  dismiss: (id) =>
    set(s => ({ notifications: s.notifications.filter(n => n.id !== id) })),
  unreadCount: () => get().notifications.filter(n => !n.read).length,
}));

// ─── Connection store ─────────────────────────────────────────────────────────

interface ConnectionStore {
  connected: boolean;
  setConnected: (v: boolean) => void;
}

export const useConnectionStore = create<ConnectionStore>(set => ({
  connected: false,
  setConnected: (v) => set({ connected: v }),
}));
