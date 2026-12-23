import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { getNodeColor } from '../../lib/nodeColors';
import type { AudioEmbeddedBlock, FmvNodeType } from '../../types/project';
import NodeAudioBlocksSection from './NodeAudioBlocksSection';
import NodeInlineTitle from './NodeInlineTitle';
import NodeMediaPreview from './NodeMediaPreview';
import BayNode from './BayNode';
import type { Lesson } from '../../types/lesson';

function FmvNodeComponent({ id, data, type, selected }: NodeProps) {
  const nodeType = (type as FmvNodeType) ?? 'Video';
  const color = getNodeColor(nodeType);
  const videoPath = (data.video as string | undefined)?.trim();
  const imagePath = (data.image as string | undefined)?.trim();
  const audioBlocks = (data.audioBlocks as AudioEmbeddedBlock[] | undefined) ?? [];
  const lesson = data.lesson as Lesson | undefined;
  if (nodeType === 'Image' && (lesson?.kind === 'flowBoard' || lesson?.kind === 'bayAtlas' || lesson?.kind==='bayVoyage')) {
    return <BayNode id={id} lesson={lesson} data={data} audio={audioBlocks} selected={!!selected}/>;
  }

  const isBlock =
    nodeType === 'VideoBlock' ||
    nodeType === 'ImageBlock' ||
    nodeType === 'TextBlock' ||
    nodeType === 'HotspotBlock';
  const isContext = nodeType === 'VideoContext' || nodeType === 'ImageContext';
  const supportsAudio = !isBlock && nodeType !== 'Comment';
  const hasFlowIn = nodeType !== 'Start';
  const hasFlowOut = nodeType !== 'End' && nodeType !== 'Failed' && !isBlock;

  return (
    <div className={`fmv-node ${selected ? 'selected' : ''}`} style={{ borderColor: color }}>
      {hasFlowIn && (
        <Handle type="target" position={Position.Left} id="flow-in" className="handle-flow" />
      )}
      {isContext && (
        <Handle type="target" position={Position.Top} id="block-in" className="handle-block" />
      )}
      <div className="fmv-node-badge" style={{ background: color }}>
        {nodeType}
      </div>
      {id && (
        <NodeInlineTitle nodeId={id} nodeType={nodeType} data={data as Record<string, unknown>} />
      )}

      {nodeType === 'Video' && (
        <div className="node-preview-wrap nodrag nopan">
          <NodeMediaPreview path={videoPath} kind="video" />
          {videoPath && <div className="node-preview-path">{videoPath.split('/').pop()}</div>}
        </div>
      )}

      {nodeType === 'Image' && (
        <div className="node-preview-wrap nodrag nopan">
          <NodeMediaPreview path={imagePath} kind="image" />
          {imagePath && <div className="node-preview-path">{imagePath.split('/').pop()}</div>}
        </div>
      )}

      {nodeType === 'Failed' && (
        <div className="node-preview-wrap nodrag nopan">
          {videoPath ? (
            <>
              <NodeMediaPreview path={videoPath} kind="video" />
              <div className="node-preview-path">{videoPath.split('/').pop()}</div>
            </>
          ) : imagePath ? (
            <>
              <NodeMediaPreview path={imagePath} kind="image" />
              <div className="node-preview-path">{imagePath.split('/').pop()}</div>
            </>
          ) : (
            <div className="node-preview-path">{(data.message as string) || '失败页'}</div>
          )}
        </div>
      )}

      {nodeType === 'ImageBlock' && (
        <div className="node-preview-wrap nodrag nopan">
          <NodeMediaPreview path={imagePath} kind="image" />
          {imagePath && <div className="node-preview-path">{imagePath.split('/').pop()}</div>}
        </div>
      )}

      {nodeType === 'HotspotBlock' && (
        <div className="node-preview-wrap nodrag nopan">
          <div className="node-preview-path">{(data.label as string) || '热区'}</div>
        </div>
      )}

      {nodeType === 'LiveAnalytics' && (
        <div className="node-preview-wrap nodrag nopan">
          <div className="node-preview-path">弹幕词云 · 投票图表</div>
        </div>
      )}

      {supportsAudio && id && (
        <NodeAudioBlocksSection nodeId={id} blocks={audioBlocks} isNodeSelected={!!selected} />
      )}

      {hasFlowOut && (
        <Handle type="source" position={Position.Right} id="flow-out" className="handle-flow" />
      )}
      {isBlock && (
        <Handle type="source" position={Position.Bottom} id="block-out" className="handle-block" />
      )}
    </div>
  );
}

export default memo(FmvNodeComponent);
