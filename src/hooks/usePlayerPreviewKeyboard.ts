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
      if (isEditingText(event.target)) return;

      if (event.key === 'ArrowLeft') {
        if (!handlersRef.current.canPrev) return;
        event.preventDefault();
        handlersRef.current.onPrev();
        return;
      }

      if (event.key === 'ArrowRight') {
        if (!handlersRef.current.canNext) return;
        event.preventDefault();
        handlersRef.current.onNext();
        return;
      }

      if (event.key === ' ' || event.code === 'Space') {
        event.preventDefault();
        handlersRef.current.onTogglePause();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}

function useRefHandlers<T extends object>(handlers: T) {
  const ref = useRef(handlers);
  ref.current = handlers;
  return ref;
}
