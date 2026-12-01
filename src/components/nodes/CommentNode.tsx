import { memo } from 'react';
import { NodeResizer, type NodeProps } from '@xyflow/react';
import NodeInlineTitle from './NodeInlineTitle';

function CommentNodeComponent({ id, data, selected }: NodeProps) {
  return (
    <>
      <NodeResizer
        color="#6d28d9"
        isVisible={selected}
        minWidth={120}
        minHeight={80}
        handleClassName="comment-resizer-handle"
        lineClassName="comment-resizer-line"
      />
      <div className={`comment-node ${selected ? 'selected' : ''}`}>
        <div className="comment-node-badge">注释</div>
        {id && (
          <NodeInlineTitle
            nodeId={id}
            nodeType="Comment"
            data={data as Record<string, unknown>}
            labelClassName="comment-node-text"
            inputClassName="comment-node-text-input"
          />
        )}
      </div>
    </>
  );
}

export default memo(CommentNodeComponent);
