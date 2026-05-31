import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import {
  IMAGE_CONTEXT_BLOCK_TYPES,
  getContextBlockColor,
  getEmbeddedBlockLabel,
} from '../../lib/contextBlocks';
import { useProjectStore } from '../../store/useProjectStore';
import type { AudioEmbeddedBlock, ContextEmbeddedBlock, ImageBlockNodeData, ImageContextNodeData } from '../../types/project';
import NodeAudioBlocksSection from './NodeAudioBlocksSection';
import NodeInlineTitle from './NodeInlineTitle';
import NodeMediaPreview from './NodeMediaPreview';

function ContextBlockChip({
  block,
  active,
  onSelect,
  onRemove,
}: {
  block: ContextEmbeddedBlock;
  active: boolean;
  onSelect: (event: React.MouseEvent) => void;
  onRemove: (event: React.MouseEvent) => void;
}) {
  const imagePath =
    block.type === 'ImageBlock' ? (block.data as ImageBlockNodeData).image?.trim() : undefined;

  return (
    <button
      type="button"
      className={`context-block-chip ${active ? 'active' : ''} ${block.type === 'ImageBlock' ? 'has-preview' : ''}`}
      style={{ borderColor: getContextBlockColor(block.type) }}
      onClick={onSelect}
    >
      {block.type === 'ImageBlock' && (
        <NodeMediaPreview path={imagePath} kind="image" compact className="chip-preview" />
      )}
      <span className="chip-main">
        <span className="chip-type" style={{ background: getContextBlockColor(block.type) }}>
          {block.type.replace('Block', '')}
        </span>
        <span className="chip-label">{getEmbeddedBlockLabel(block)}</span>
      </span>
      <span
        role="button"
        tabIndex={0}
        className="chip-remove nodrag nopan"
        onClick={onRemove}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onRemove(e as unknown as React.MouseEvent);
        }}
      >
        ×
      </span>
    </button>
  );
}

function ImageContextNodeComponent({ id, data, selected }: NodeProps) {
  const ctxData = data as ImageContextNodeData & { label?: string };
  const blocks = ctxData.blocks ?? [];
  const audioBlocks = (ctxData.audioBlocks as AudioEmbeddedBlock[] | undefined) ?? [];
  const imagePath = ctxData.image?.trim();

  const addContextBlock = useProjectStore((s) => s.addContextBlock);
  const removeContextBlock = useProjectStore((s) => s.removeContextBlock);
  const selectNode = useProjectStore((s) => s.selectNode);
  const selectContextBlock = useProjectStore((s) => s.selectContextBlock);
  const selectedNodeId = useProjectStore((s) => s.selectedNodeId);
  const selectedContextBlockId = useProjectStore((s) => s.selectedContextBlockId);

  const isSelected = selected || selectedNodeId === id;

  return (
    <div className={`fmv-node fmv-node-context ${isSelected ? 'selected' : ''}`} style={{ borderColor: '#4f46e5' }}>
      <Handle type="target" position={Position.Left} id="flow-in" className="handle-flow" />

      <div className="fmv-node-badge" style={{ background: '#4f46e5' }}>
        ImageContext
      </div>
      {id && (
        <NodeInlineTitle nodeId={id} nodeType="ImageContext" data={ctxData as Record<string, unknown>} />
      )}

      <div className="node-preview-wrap nodrag nopan">
        <NodeMediaPreview path={imagePath} kind="image" />
        {imagePath && <div className="node-preview-path">{imagePath.split('/').pop()}</div>}
      </div>

      <div className="context-blocks-section nodrag nopan">
        <div className="context-blocks-header">子块</div>
        {blocks.length === 0 ? (
          <div className="context-blocks-empty">点击下方 + 添加选项 / 热区 / 图片 / 文字</div>
        ) : (
          <ul className="context-block-list">
            {blocks.map((block) => {
              const active = selectedContextBlockId === block.id && selectedNodeId === id;
              return (
                <li key={block.id}>
                  <ContextBlockChip
                    block={block}
                    active={active}
                    onSelect={(e) => {
                      e.stopPropagation();
                      selectNode(id!);
                      selectContextBlock(block.id);
                    }}
                    onRemove={(e) => {
                      e.stopPropagation();
                      removeContextBlock(id!, block.id);
                    }}
                  />
                </li>
              );
            })}
          </ul>
        )}

        <div className="context-add-row">
          {IMAGE_CONTEXT_BLOCK_TYPES.map(({ type, short }) => (
            <button
              key={type}
              type="button"
              className="context-add-btn nodrag nopan"
              style={{ borderColor: getContextBlockColor(type) }}
              title={`添加 ${type}`}
              onClick={(e) => {
                e.stopPropagation();
                addContextBlock(id!, type);
              }}
            >
              + {short}
            </button>
          ))}
        </div>
      </div>

      <NodeAudioBlocksSection nodeId={id!} blocks={audioBlocks} isNodeSelected={!!isSelected} />

      <Handle type="source" position={Position.Right} id="flow-out" className="handle-flow" />
    </div>
  );
}

export default memo(ImageContextNodeComponent);
