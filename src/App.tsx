import { useProjectStore } from './store/useProjectStore';
import EditorLayout from './components/EditorLayout';
import PlayerPreview from './components/PlayerPreview';
import './styles/global.css';

export default function App() {
  const mode = useProjectStore((s) => s.mode);

  if (mode === 'player') return <PlayerPreview />;
  return <EditorLayout />;
}
