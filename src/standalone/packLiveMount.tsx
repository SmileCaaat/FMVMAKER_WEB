import { createRoot } from 'react-dom/client';
import PackLiveLayer from './PackLiveLayer';
import type { PackPlayerLiveApi } from './packPlayerLiveApi';

export function mountPackLiveLayer(api: PackPlayerLiveApi): void {
  const el = document.getElementById('pack-live-root');
  if (!el) return;
  const root = createRoot(el);
  root.render(<PackLiveLayer api={api} />);
}
