import { useProjectStore } from './store/useProjectStore';
import CloudBaseSmokeTest from './components/CloudBaseSmokeTest';
import EditorLayout from './components/EditorLayout';
import LiveAudienceView from './components/live/LiveAudienceView';
import PlayerPreview from './components/PlayerPreview';
import PropertyPanel from './components/PropertyPanel';
import './styles/global.css';
import './styles/theme-redwhite.css';

const urlParams = new URLSearchParams(window.location.search);
const cloudbaseTest = import.meta.env.DEV && urlParams.has('cloudbase-test');
const audienceRoomId = urlParams.get('audience') === '1' ? urlParams.get('room')?.trim() : '';

export default function App() {
  const mode = useProjectStore((s) => s.mode);
  const layoutEditSession = useProjectStore((s) => s.layoutEditSession);

  if (cloudbaseTest) {
    return <CloudBaseSmokeTest />;
  }

  if (audienceRoomId) {
    return <LiveAudienceView roomId={audienceRoomId} />;
  }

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
