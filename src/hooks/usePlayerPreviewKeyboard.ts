import { useEffect, useRef } from 'react';

function isEditingText(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export interface PlayerPreviewKeyboardHandlers {
  onPrev: () => void;
  onNext: () => void;
  onTogglePause: () => void;
  canPrev: boolean;
  canNext: boolean;
}

export function usePlayerPreviewKeyboard(enabled: boolean, handlers: PlayerPreviewKeyboardHandlers) {
  const handlersRef = useRefHandlers(handlers);

  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || isEditingText(event.target)) return;
      if (event.key === ' ' && event.target instanceof HTMLButtonElement && event.target.closest('.lesson-stage')) return;

      if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
        if (!handlersRef.current.canPrev) return;
        event.preventDefault();
        if (!event.repeat) handlersRef.current.onPrev();
        return;
      }

      if (event.key === 'ArrowRight' || event.key === 'PageDown') {
        if (!handlersRef.current.canNext) return;
        event.preventDefault();
        if (!event.repeat) handlersRef.current.onNext();
        return;
      }

      if (event.key === ' ' || event.code === 'Space') {
        event.preventDefault();
        handlersRef.current.onTogglePause();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled,handlersRef]);
}

function useRefHandlers<T extends object>(handlers: T) {
  const ref = useRef(handlers);
  ref.current = handlers;
  return ref;
}
