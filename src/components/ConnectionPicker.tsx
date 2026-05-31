import { useMemo } from 'react';
import { createPortal } from 'react-dom';
import type { Node } from '@xyflow/react';
import { CREATABLE_LABELS, getNodeDisplayName } from '../lib/connectionRules';
import type { FmvNodeType } from '../types/project';

export interface ConnectionPickerState {
  sourceNodeId: string;
  sourceHandleId: string;
  screenX: number;
  screenY: number;
  flowX: number;
  flowY: number;
}

interface ConnectionPickerProps {
  picker: ConnectionPickerState;
  sourceNode: Node;
  targets: Node[];
  creatableTypes: FmvNodeType[];
  onPickTarget: (targetNodeId: string) => void;
  onCreateNode: (type: FmvNodeType) => void;
  onClose: () => void;
}

function clampMenuPosition(x: number, y: number) {
  const width = 280;
  const height = 360;
  const padding = 12;
  return {
    left: Math.max(padding, Math.min(x, window.innerWidth - width - padding)),
    top: Math.max(padding, Math.min(y, window.innerHeight - height - padding)),
  };
}

export default function ConnectionPicker({
  picker,
  sourceNode,
  targets,
  creatableTypes,
  onPickTarget,
  onCreateNode,
  onClose,
}: ConnectionPickerProps) {
  const sourceName = getNodeDisplayName(sourceNode);
  const position = useMemo(
    () => clampMenuPosition(picker.screenX, picker.screenY),
    [picker.screenX, picker.screenY],
  );

  return createPortal(
    <>
      <button type="button" className="connection-picker-backdrop" aria-label="关闭" onClick={onClose} />
      <div
        className="connection-picker"
        style={{ left: position.left, top: position.top }}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="connection-picker-header">
          <strong>连接到节点</strong>
          <span className="hint">从 {sourceName}</span>
        </div>

        {targets.length > 0 ? (
          <ul className="connection-picker-list">
            {targets.map((node) => (
              <li key={node.id}>
                <button type="button" className="connection-picker-item" onClick={() => onPickTarget(node.id)}>
                  <span className="picker-node-type">{node.type}</span>
                  <span className="picker-node-name">{getNodeDisplayName(node)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="connection-picker-empty">没有可连接的现有节点</p>
        )}

        {creatableTypes.length > 0 && (
          <div className="connection-picker-create">
            <div className="connection-picker-subtitle">新建并连接</div>
            <div className="connection-picker-create-row">
              {creatableTypes.map((type) => (
                <button key={type} type="button" className="btn btn-sm" onClick={() => onCreateNode(type)}>
                  + {CREATABLE_LABELS[type]}
                </button>
              ))}
            </div>
          </div>
        )}

        <button type="button" className="btn btn-sm connection-picker-cancel" onClick={onClose}>
          取消
        </button>
      </div>
    </>,
    document.body,
  );
}
