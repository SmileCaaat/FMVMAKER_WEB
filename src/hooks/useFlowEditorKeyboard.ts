import { useEffect } from 'react';
import { isAssetBrowserTarget } from './useAssetBrowserKeyboard';
import { isFlowContextType } from '../lib/contextNodeTypes';
import { useProjectStore } from '../store/useProjectStore';

function isEditingText(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function isCtrlLike(event: KeyboardEvent): boolean {
  return event.ctrlKey || event.metaKey;
}

function hasSelectedContextBlock(store: ReturnType<typeof useProjectStore.getState>): boolean {
  const { selectedContextBlockId, selectedNodeId, nodes } = store;
  if (!selectedContextBlockId || !selectedNodeId) return false;
  const node = nodes.find((n) => n.id === selectedNodeId);
  return !!node && isFlowContextType(node.type);
}

export function useFlowEditorKeyboard(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditingText(event.target)) return;
      if (isAssetBrowserTarget(event.target)) return;

      const store = useProjectStore.getState();
      const ctrl = isCtrlLike(event);
      const key = event.key.toLowerCase();
      const contextBlockSelected = hasSelectedContextBlock(store);

      if (key === 'escape') return;

      if (ctrl && key === 'z' && !event.shiftKey) {
        event.preventDefault();
        store.undo();
        return;
      }

      if ((ctrl && key === 'y') || (ctrl && key === 'z' && event.shiftKey)) {
        event.preventDefault();
        store.redo();
        return;
      }

      if (contextBlockSelected) {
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
          event.preventDefault();
          store.deleteSelectedContextBlock();
        }
        return;
      }

      if (ctrl && key === 'a') {
        event.preventDefault();
        store.selectAllNodesAction();
        return;
      }

      if (ctrl && key === 'c') {
        event.preventDefault();
        store.copySelected();
        return;
      }

      if (ctrl && key === 'x') {
        event.preventDefault();
        store.cutSelected();
        return;
      }

      if (ctrl && key === 'v') {
        event.preventDefault();
        store.pasteFromClipboard();
        return;
      }

      if (ctrl && key === 'd') {
        event.preventDefault();
        store.duplicateSelected();
        return;
      }

      if (!ctrl && !event.metaKey && !event.altKey && key === 'c') {
        event.preventDefault();
        store.addCommentAroundSelection();
        return;
      }

      if (!ctrl && !event.metaKey && !event.altKey && key === 'f2') {
        event.preventDefault();
        store.beginNodeRename();
        return;
      }

      if (!ctrl && !event.metaKey && !event.altKey && key === 'q') {
        event.preventDefault();
        store.alignSelectedTop();
        return;
      }

      if (event.key === 'Delete' && event.shiftKey) {
        event.preventDefault();
        store.deleteSelectedWithReconnect();
        return;
      }

      if (event.key === 'Delete') {
        event.preventDefault();
        store.deleteSelected();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}
