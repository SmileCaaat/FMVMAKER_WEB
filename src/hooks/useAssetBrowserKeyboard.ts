import { useEffect } from 'react';

function isEditingText(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function isInAssetBrowser(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && !!target.closest('.asset-browser');
}

function isCtrlLike(event: KeyboardEvent): boolean {
  return event.ctrlKey || event.metaKey;
}

export interface AssetBrowserKeyboardHandlers {
  onCopy: () => void;
  onCut: () => void;
  onPaste: () => void;
  onUndo: () => void;
  onRename: () => void;
  onDelete: () => void;
  canPaste: () => boolean;
  canUndo: () => boolean;
}

export function isAssetBrowserTarget(target: EventTarget | null): boolean {
  return isInAssetBrowser(target);
}

export function useAssetBrowserKeyboard(enabled: boolean, handlers: AssetBrowserKeyboardHandlers) {
  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditingText(event.target)) return;
      if (!isInAssetBrowser(event.target)) return;

      const ctrl = isCtrlLike(event);
      const key = event.key.toLowerCase();

      if (ctrl && key === 'z' && !event.shiftKey) {
        if (!handlers.canUndo()) return;
        event.preventDefault();
        handlers.onUndo();
        return;
      }

      if (ctrl && key === 'c') {
        event.preventDefault();
        handlers.onCopy();
        return;
      }

      if (ctrl && key === 'x') {
        event.preventDefault();
        handlers.onCut();
        return;
      }

      if (ctrl && key === 'v') {
        if (!handlers.canPaste()) return;
        event.preventDefault();
        handlers.onPaste();
        return;
      }

      if (key === 'f2') {
        event.preventDefault();
        handlers.onRename();
        return;
      }

      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        handlers.onDelete();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, handlers]);
}
