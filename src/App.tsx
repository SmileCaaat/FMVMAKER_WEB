import { useProjectStore } from './store/useProjectStore';
import EditorLayout from './components/EditorLayout';
import PlayerPreview from './components/PlayerPreview';
import PropertyPanel from './components/PropertyPanel';
import './styles/global.css';

export default function App() {
  const mode = useProjectStore((s) => s.mode);
  const layoutEditSession = useProjectStore((s) => s.layoutEditSession);

  if (mode === 'player') {
    return (
      <div className="player-preview-shell">
        <div className={`player-preview-body${layoutEditSession ? ' with-panel' : ''}`}>
          <PlayerPreview />
          {layoutEditSession ? <PropertyPanel /> : null}
        </div>
      </div>
    );
  }
  return <EditorLayout />;
}
