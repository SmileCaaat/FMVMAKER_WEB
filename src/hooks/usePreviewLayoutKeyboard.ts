import { useEffect } from 'react';
import { useProjectStore } from '../store/useProjectStore';

function isEditingText(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function isCtrlLike(event: KeyboardEvent): boolean {
  return event.ctrlKey || event.metaKey;
}

export interface PreviewLayoutKeyboardHandlers {
  onSave: () => void;
  onExit: () => void;
  onDeleteSelected: () => void;
}

export function usePreviewLayoutKeyboard(enabled: boolean, handlers: PreviewLayoutKeyboardHandlers) {
  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditingText(event.target)) return;

      const store = useProjectStore.getState();
      if (!store.layoutEditSession) return;

      const ctrl = isCtrlLike(event);
      const key = event.key.toLowerCase();
      const blockId = store.selectedContextBlockId;

      if (key === 'escape') {
        event.preventDefault();
        handlers.onExit();
        return;
      }

      if (ctrl && key === 's') {
        event.preventDefault();
        handlers.onSave();
        return;
      }

      if (ctrl && key === 'z' && !event.shiftKey) {
        event.preventDefault();
        store.undoLayoutEdit();
        return;
      }

      if ((ctrl && key === 'y') || (ctrl && key === 'z' && event.shiftKey)) {
        event.preventDefault();
        store.redoLayoutEdit();
        return;
      }

      if (ctrl && key === 'c') {
        event.preventDefault();
        store.copySelectedContextBlock();
        return;
      }

      if (ctrl && key === 'x') {
        event.preventDefault();
        store.cutSelectedContextBlock();
        return;
      }

      if (ctrl && key === 'v') {
        event.preventDefault();
        store.pasteContextBlock();
        return;
      }

      if (ctrl && key === 'd') {
        event.preventDefault();
        store.duplicateSelectedContextBlock();
        return;
      }

      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (!blockId) return;
        event.preventDefault();
        handlers.onDeleteSelected();
        return;
      }

      if (!blockId || ctrl || event.altKey) return;

      const step = event.shiftKey ? 0.01 : 0.005;
      let dx = 0;
      let dy = 0;
      switch (event.key) {
        case 'ArrowLeft':
          dx = -step;
          break;
        case 'ArrowRight':
          dx = step;
          break;
        case 'ArrowUp':
          dy = -step;
          break;
        case 'ArrowDown':
          dy = step;
          break;
        default:
          return;
      }
      event.preventDefault();
      store.nudgeLayoutEditBlock(blockId, dx, dy);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, handlers]);
}
