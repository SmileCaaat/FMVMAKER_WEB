import { useEffect, useRef } from 'react';
import { useProjectStore } from '../store/useProjectStore';

/** 编辑器全局自动保存间隔（毫秒） */
export const EDITOR_AUTO_SAVE_MS = 5 * 60 * 1000;

/**
 * 在已关联本地项目目录时，每 5 分钟静默保存一次。
 * 未关联目录、预览模式、布局编辑未提交时不触发。
 */
export function useEditorAutoSave() {
  const dirHandle = useProjectStore((s) => s.dirHandle);
  const autoSaveProject = useProjectStore((s) => s.autoSaveProject);
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (!dirHandle) return;

    const tick = () => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      void autoSaveProject().finally(() => {
        inFlightRef.current = false;
      });
    };

    const timerId = window.setInterval(tick, EDITOR_AUTO_SAVE_MS);
    return () => window.clearInterval(timerId);
  }, [dirHandle, autoSaveProject]);
}
