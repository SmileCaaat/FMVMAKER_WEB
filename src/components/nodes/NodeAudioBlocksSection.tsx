import { AUDIO_BLOCK_COLOR, getAudioBlockLabel } from '../../lib/audioBlocks';
import { useProjectStore } from '../../store/useProjectStore';
import type { AudioEmbeddedBlock } from '../../types/project';

interface NodeAudioBlocksSectionProps {
  nodeId: string;
  blocks: AudioEmbeddedBlock[];
  isNodeSelected: boolean;
}

export default function NodeAudioBlocksSection({ nodeId, blocks, isNodeSelected }: NodeAudioBlocksSectionProps) {
  const addAudioBlock = useProjectStore((s) => s.addAudioBlock);
  const removeAudioBlock = useProjectStore((s) => s.removeAudioBlock);
  const selectNode = useProjectStore((s) => s.selectNode);
  const selectAudioBlock = useProjectStore((s) => s.selectAudioBlock);
  const selectedNodeId = useProjectStore((s) => s.selectedNodeId);
  const selectedAudioBlockId = useProjectStore((s) => s.selectedAudioBlockId);

  const handleAdd = (event: React.MouseEvent) => {
    event.stopPropagation();
    addAudioBlock(nodeId);
  };

  const handleSelect = (event: React.MouseEvent, blockId: string) => {
    event.stopPropagation();
    selectNode(nodeId);
    selectAudioBlock(blockId);
  };

  const handleRemove = (event: React.MouseEvent, blockId: string) => {
    event.stopPropagation();
    removeAudioBlock(nodeId, blockId);
  };

  return (
    <div className="context-blocks-section nodrag nopan node-audio-section">
      <div className="context-blocks-header">音频</div>
      {blocks.length === 0 ? (
        <div className="context-blocks-empty">点击下方 + 添加 AudioBlock</div>
      ) : (
        <ul className="context-block-list">
          {blocks.map((block) => {
            const active = isNodeSelected && selectedNodeId === nodeId && selectedAudioBlockId === block.id;
            return (
              <li key={block.id}>
                <button
                  type="button"
                  className={`context-block-chip ${active ? 'active' : ''}`}
                  style={{ borderColor: AUDIO_BLOCK_COLOR }}
                  onClick={(e) => handleSelect(e, block.id)}
                >
                  <span className="chip-main">
                    <span className="chip-type" style={{ background: AUDIO_BLOCK_COLOR }}>
                      Audio
                    </span>
                    <span className="chip-label">{getAudioBlockLabel(block)}</span>
                  </span>
                  <span
                    role="button"
                    tabIndex={0}
                    className="chip-remove nodrag nopan"
                    onClick={(e) => handleRemove(e, block.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleRemove(e as unknown as React.MouseEvent, block.id);
                    }}
                  >
                    ×
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="context-add-row">
        <button
          type="button"
          className="context-add-btn nodrag nopan"
          style={{ borderColor: AUDIO_BLOCK_COLOR }}
          title="添加 AudioBlock"
          onClick={handleAdd}
        >
          + 音频
        </button>
      </div>
    </div>
  );
}
