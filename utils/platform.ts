// File: /utils/platform.ts
// ============================================================================

/**
 * Platform detection utilities
 */

export function isMac(): boolean {
  if (typeof navigator === 'undefined') return false;
  return navigator.platform.toUpperCase().indexOf('MAC') >= 0;
}

export function isWindows(): boolean {
  if (typeof navigator === 'undefined') return false;
  return navigator.platform.toUpperCase().indexOf('WIN') >= 0;
}

export function getModifierKey(): string {
  return isMac() ? '⌘' : 'Ctrl';
}

export function formatShortcut(shortcut: string): string {
  if (!isMac()) {
    return shortcut
      .replace(/⌘/g, 'Ctrl')
      .replace(/⌥/g, 'Alt')
      .replace(/⇧/g, 'Shift');
  }
  return shortcut;
}