import { memo, useCallback, useEffect, useState } from 'react';
import { getNodeDisplayLabel, getNodeRenameConfig } from '../../lib/nodeRename';
import { useProjectStore } from '../../store/useProjectStore';
import type { FmvNodeType } from '../../types/project';

interface NodeInlineTitleProps {
  nodeId: string;
  nodeType: FmvNodeType;
  data: Record<string, unknown>;
  labelClassName?: string;
  inputClassName?: string;
}

function NodeInlineTitleComponent({
  nodeId,
  nodeType,
  data,
  labelClassName = 'fmv-node-label',
  inputClassName = 'fmv-node-label-input',
}: NodeInlineTitleProps) {
  const renamingNodeId = useProjectStore((s) => s.renamingNodeId);
  const updateNodeData = useProjectStore((s) => s.updateNodeData);
  const endNodeRename = useProjectStore((s) => s.endNodeRename);
  const commitHistory = useProjectStore((s) => s.commitHistory);

  const config = getNodeRenameConfig(nodeType, data);
  const display = getNodeDisplayLabel(nodeType, data);
  const isRenaming = renamingNodeId === nodeId && config !== null;

  const [draft, setDraft] = useState(config?.value ?? '');

  useEffect(() => {
    if (isRenaming) {
      setDraft(config?.value ?? '');
    }
  }, [isRenaming, config?.value]);

  const commit = useCallback(() => {
    if (!config) {
      endNodeRename();
      return;
    }
    const trimmed = draft.trim();
    const nextValue = trimmed || config.placeholder;
    const current = config.value.trim() || config.placeholder;
    if (nextValue !== current) {
      commitHistory();
      updateNodeData(nodeId, { [config.field]: nextValue });
    }
    endNodeRename();
  }, [config, draft, nodeId, commitHistory, updateNodeData, endNodeRename]);

  const cancel = useCallback(() => {
    setDraft(config?.value ?? '');
    endNodeRename();
  }, [config?.value, endNodeRename]);

  if (!isRenaming) {
    return <div className={labelClassName}>{display}</div>;
  }

  return (
    <input
      className={`${inputClassName} nodrag nopan nowheel`}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') {
          e.preventDefault();
          commit();
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          cancel();
        }
      }}
      autoFocus
      onFocus={(e) => e.target.select()}
    />
  );
}

export default memo(NodeInlineTitleComponent);
