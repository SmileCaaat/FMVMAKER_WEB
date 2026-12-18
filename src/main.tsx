import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { useProjectStore } from './store/useProjectStore';
import { resolvePreviewStartNodeId } from './lib/runtimeEngine';

async function start() {
  const params = new URLSearchParams(window.location.search);
  const course = params.get('localCourse');
  if (import.meta.env.DEV && course && !params.has('audience') && !/[\\/]|^\.{1,2}$/.test(course)) {
    const store = useProjectStore.getState();
    try {
      await store.openLocalCourse(course);
      if (params.get('classroom') === '1') {
        const from = params.get('from');
        store.startClassroomMode();
        if (from) {
          const previewStartNodeId = resolvePreviewStartNodeId(store.getProjectJson(), from);
          if (previewStartNodeId) useProjectStore.setState({ previewStartNodeId });
        }
      }
    } catch (error) {
      store.setStatus('打开本地课程失败 ' + String(error));
    }
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void start();
