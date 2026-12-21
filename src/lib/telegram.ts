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

export function isRunningInTelegram(): boolean {
  const tg = getTelegramWebApp();
  if (!tg) return false;
  return Boolean(tg.initData && tg.initData.length > 0) || tg.platform !== 'unknown';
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
    metaTheme.setAttribute('content', effectiveTheme === 'dark' ? '#0B1220' : '#0F2A4A');
  }

  if (tg && isRunningInTelegram()) {
    const p = tg.themeParams || {};
    if (p.button_color) root.style.setProperty('--tg-accent', p.button_color);
    if (p.button_text_color) root.style.setProperty('--tg-accent-text', p.button_text_color);
    if (p.bg_color) root.style.setProperty('--tg-surface', p.bg_color);
    if (p.secondary_bg_color) root.style.setProperty('--tg-bg', p.secondary_bg_color);
    if (p.text_color) root.style.setProperty('--tg-text', p.text_color);
    if (p.hint_color) root.style.setProperty('--tg-hint', p.hint_color);
    if (p.destructive_text_color) root.style.setProperty('--tg-danger', p.destructive_text_color);
    try {
      tg.setHeaderColor?.(effectiveTheme === 'dark' ? '#0E172A' : '#0F2A4A');
      tg.setBackgroundColor?.(p.secondary_bg_color || (effectiveTheme === 'dark' ? '#0B1220' : '#F3F6FA'));
    } catch {
      // Older Telegram clients may ignore color calls
    }
  } else {
    root.style.removeProperty('--tg-accent');
    root.style.removeProperty('--tg-accent-text');
    root.style.removeProperty('--tg-surface');
    root.style.removeProperty('--tg-bg');
    root.style.removeProperty('--tg-text');
    root.style.removeProperty('--tg-hint');
    root.style.removeProperty('--tg-danger');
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

const STORAGE_KEY = 'karoora_beriyaansii_2019_v1';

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
