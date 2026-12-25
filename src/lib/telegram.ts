export interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

export interface TelegramThemeParams {
  bg_color?: string;
  secondary_bg_color?: string;
  text_color?: string;
  hint_color?: string;
  link_color?: string;
  button_color?: string;
  button_text_color?: string;
  header_bg_color?: string;
  section_bg_color?: string;
  section_header_text_color?: string;
  subtitle_text_color?: string;
  destructive_text_color?: string;
}

interface TelegramButton {
  isVisible: boolean;
  isActive: boolean;
  setText: (text: string) => void;
  onClick: (cb: () => void) => void;
  offClick: (cb: () => void) => void;
  show: () => void;
  hide: () => void;
  enable: () => void;
  disable: () => void;
}

interface TelegramBackButton {
  isVisible: boolean;
  onClick: (cb: () => void) => void;
  offClick: (cb: () => void) => void;
  show: () => void;
  hide: () => void;
}

interface TelegramHapticFeedback {
  impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
  notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
  selectionChanged: () => void;
}

interface TelegramCloudStorage {
  getItem: (key: string, cb: (err: Error | null, value?: string) => void) => void;
  setItem: (key: string, value: string, cb?: (err: Error | null, stored?: boolean) => void) => void;
  removeItem: (key: string, cb?: (err: Error | null, removed?: boolean) => void) => void;
}

export interface TelegramWebApp {
  initData: string;
  initDataUnsafe: {
    user?: TelegramUser;
    start_param?: string;
  };
  version: string;
  platform: string;
  colorScheme: 'light' | 'dark';
  themeParams: TelegramThemeParams;
  isExpanded: boolean;
  ready: () => void;
  expand: () => void;
  close: () => void;
  enableClosingConfirmation?: () => void;
  disableClosingConfirmation?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  sendData: (data: string) => void;
  openTelegramLink?: (url: string) => void;
  showAlert?: (message: string, cb?: () => void) => void;
  showConfirm?: (message: string, cb?: (confirmed: boolean) => void) => void;
  onEvent: (eventType: string, cb: () => void) => void;
  offEvent: (eventType: string, cb: () => void) => void;
  MainButton: TelegramButton;
  BackButton: TelegramBackButton;
  HapticFeedback?: TelegramHapticFeedback;
  CloudStorage?: TelegramCloudStorage;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

export function getTelegramWebApp(): TelegramWebApp | null {
  const tg = window.Telegram?.WebApp;
  if (!tg) return null;
  return tg;
}

const INIT_DATA_CACHE_KEY = 'tg_cached_init_data';

export function getTelegramInitData(): string {
  const tg = getTelegramWebApp();
  if (tg?.initData && tg.initData.length > 0) {
    try {
      window.sessionStorage.setItem(INIT_DATA_CACHE_KEY, tg.initData);
    } catch {
      // ignore
    }
    return tg.initData;
  }
  try {
    const hash = window.location.hash.replace(/^#/, '');
    if (hash) {
      const fromHash = new URLSearchParams(hash).get('tgWebAppData');
      if (fromHash && fromHash.length > 0) {
        window.sessionStorage.setItem(INIT_DATA_CACHE_KEY, fromHash);
        return fromHash;
      }
    }
    const fromSearch = new URLSearchParams(window.location.search).get('tgWebAppData');
    if (fromSearch && fromSearch.length > 0) {
      window.sessionStorage.setItem(INIT_DATA_CACHE_KEY, fromSearch);
      return fromSearch;
    }
    const cached = window.sessionStorage.getItem(INIT_DATA_CACHE_KEY);
    if (cached && cached.length > 0) return cached;
  } catch {
    // ignore URL/storage errors
  }
  return '';
}

export async function waitForTelegramInitData(timeoutMs = 700): Promise<string> {
  const immediate = getTelegramInitData();
  if (immediate.length > 0) return immediate;
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await new Promise((r) => window.setTimeout(r, 120));
    const found = getTelegramInitData();
    if (found.length > 0) return found;
  }
  return '';
}

export function isRunningInTelegram(): boolean {
  const tg = getTelegramWebApp();
  if (getTelegramInitData().length > 0) return true;
  if (!tg) return false;
  return tg.platform !== 'unknown';
}

export function hasCloudStorage(): boolean {
  const tg = getTelegramWebApp();
  if (!tg || !tg.CloudStorage || !isRunningInTelegram()) return false;
  const ver = parseFloat(tg.version || '0');
  return ver >= 6.9;
}

export function initTelegramApp(): TelegramWebApp | null {
  const tg = getTelegramWebApp();
  if (!tg) return null;
  try {
    tg.ready();
    tg.expand();
  } catch {
    // Running outside Telegram client
  }
  return tg;
}

export function applyTelegramThemeParams(tg: TelegramWebApp | null, effectiveTheme: 'light' | 'dark'): void {
  const root = document.documentElement;
  root.setAttribute('data-theme', effectiveTheme);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', effectiveTheme === 'dark' ? '#070C16' : '#0F2A4A');
  }

  // Always let the app's own high-contrast Light/Dark palette control colors so the toggle visibly switches
  root.style.removeProperty('--tg-accent');
  root.style.removeProperty('--tg-accent-text');
  root.style.removeProperty('--tg-surface');
  root.style.removeProperty('--tg-bg');
  root.style.removeProperty('--tg-text');
  root.style.removeProperty('--tg-hint');
  root.style.removeProperty('--tg-danger');

  if (tg && isRunningInTelegram()) {
    try {
      tg.setHeaderColor?.(effectiveTheme === 'dark' ? '#0D1829' : '#0F2A4A');
      tg.setBackgroundColor?.(effectiveTheme === 'dark' ? '#070C16' : '#EEF2F7');
    } catch {
      // Older Telegram clients may ignore color calls
    }
  }
}

export function hapticImpact(style: 'light' | 'medium' | 'heavy' = 'light'): void {
  try {
    getTelegramWebApp()?.HapticFeedback?.impactOccurred(style);
  } catch {
    // ignore outside Telegram
  }
}

export function hapticSelection(): void {
  try {
    getTelegramWebApp()?.HapticFeedback?.selectionChanged();
  } catch {
    // ignore outside Telegram
  }
}

export function hapticNotify(type: 'success' | 'warning' | 'error'): void {
  try {
    getTelegramWebApp()?.HapticFeedback?.notificationOccurred(type);
  } catch {
    // ignore outside Telegram
  }
}

export async function confirmAction(message: string): Promise<boolean> {
  const tg = getTelegramWebApp();
  if (tg && isRunningInTelegram() && tg.showConfirm) {
    return new Promise((resolve) => {
      try {
        tg.showConfirm!(message, (confirmed) => resolve(confirmed));
      } catch {
        resolve(window.confirm(message));
      }
    });
  }
  return window.confirm(message);
}

const STORAGE_KEY = 'plan_tracker_v1';

export async function loadPersistedPlan(): Promise<string | null> {
  if (hasCloudStorage()) {
    const tg = getTelegramWebApp()!;
    const cloudVal = await new Promise<string | null>((resolve) => {
      try {
        tg.CloudStorage!.getItem(STORAGE_KEY, (err, value) => {
          if (err || !value) resolve(null);
          else resolve(value);
        });
      } catch {
        resolve(null);
      }
    });
    if (cloudVal) return cloudVal;
  }
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export async function savePersistedPlan(serialized: string): Promise<void> {
  try {
    window.localStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    // ignore storage quota errors
  }
  if (hasCloudStorage()) {
    const tg = getTelegramWebApp()!;
    // Telegram CloudStorage value max length is 4096 bytes per key
    if (serialized.length <= 3900) {
      await new Promise<void>((resolve) => {
        try {
          tg.CloudStorage!.setItem(STORAGE_KEY, serialized, () => resolve());
        } catch {
          resolve();
        }
      });
    }
  }
}
