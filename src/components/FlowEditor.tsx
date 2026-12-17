import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  SelectionMode,
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  type Connection,
  type FinalConnectionState,
  type Node,
  type NodeTypes,
  type ReactFlowInstance,
  Panel,
  useReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { getConnectHandleId, shouldOpenConnectionPicker } from '../lib/connectionPicker';
import {
  buildFlowConnection,
  edgeExists,
  getCreatableNodeTypes,
  getValidTargetNodes,
  isValidConnection,
} from '../lib/connectionRules';
import { getTargetNodes, nodeHasConnections } from '../lib/graphCommands';
import {
  canConvertContextNode,
  getContextConversionLabel,
  getContextConversionTarget,
} from '../lib/contextNodeConversion';
import { canPreviewFromNode } from '../lib/runtimeEngine';
import { canRenameNode } from '../lib/nodeRename';
import { getNodeColor, NEW_NODE_DROP_OFFSET } from '../lib/nodeColors';
import { useFlowEditorKeyboard } from '../hooks/useFlowEditorKeyboard';
import { useProjectStore } from '../store/useProjectStore';
import type { FmvNodeType } from '../types/project';
import ConnectionPicker, { type ConnectionPickerState } from './ConnectionPicker';
import EditorContextMenu, { type EditorContextMenuItem, type EditorContextMenuState } from './EditorContextMenu';
import CommentNode from './nodes/CommentNode';
import FmvNode from './nodes/FmvNode';
import ImageContextNode from './nodes/ImageContextNode';
import VideoContextNode from './nodes/VideoContextNode';

const nodeTypes: NodeTypes = {
  Start: FmvNode,
  End: FmvNode,
  Failed: FmvNode,
  Video: FmvNode,
  VideoContext: VideoContextNode,
  Image: FmvNode,
  ImageContext: ImageContextNode,
  VideoBlock: FmvNode,
  ImageBlock: FmvNode,
  TextBlock: FmvNode,
  HotspotBlock: FmvNode,
  MediaToggleBlock: FmvNode,
  Comment: CommentNode,
  LiveAnalytics: FmvNode,
};

function FlowMiniMap() {
  const { setCenter, getZoom } = useReactFlow();

  const onMinimapClick = useCallback(
    (_event: React.MouseEvent, position: { x: number; y: number }) => {
      void setCenter(position.x, position.y, { zoom: getZoom(), duration: 200 });
    },
    [setCenter, getZoom],
  );

  return (
    <MiniMap
      pannable
      onClick={onMinimapClick}
      nodeColor={(node) => getNodeColor(node.type as string)}
      nodeStrokeColor="#0f172a"
      maskColor="rgba(15, 20, 25, 0.75)"
      ariaLabel="画布缩略图：点击或拖动可移动视口"
    />
  );
}

const NODE_BUTTONS: { type: FmvNodeType; label: string }[] = [
  { type: 'Start', label: 'Start' },
  { type: 'End', label: 'End' },
  { type: 'Failed', label: 'Failed' },
  { type: 'Video', label: 'Video' },
  { type: 'Image', label: 'Image' },
  { type: 'VideoContext', label: 'Context' },
  { type: 'ImageContext', label: 'ImgCtx' },
  { type: 'LiveAnalytics', label: '统计' },
];

function getPointer(event: MouseEvent | TouchEvent): { x: number; y: number } {
  if ('clientX' in event) {
    return { x: event.clientX, y: event.clientY };
  }
  const touch = event.changedTouches[0] ?? event.touches[0];
  return { x: touch?.clientX ?? 0, y: touch?.clientY ?? 0 };
}

export default function FlowEditor() {
  const nodes = useProjectStore((s) => s.nodes);
  const edges = useProjectStore((s) => s.edges);
  const setNodes = useProjectStore((s) => s.setNodes);
  const setEdges = useProjectStore((s) => s.setEdges);
  const selectNode = useProjectStore((s) => s.selectNode);
  const addNode = useProjectStore((s) => s.addNode);
  const selectedNodeId = useProjectStore((s) => s.selectedNodeId);
  const commitHistory = useProjectStore((s) => s.commitHistory);
  const disconnectSelected = useProjectStore((s) => s.disconnectSelected);
  const cutSelected = useProjectStore((s) => s.cutSelected);
  const copySelected = useProjectStore((s) => s.copySelected);
  const pasteFromClipboard = useProjectStore((s) => s.pasteFromClipboard);
  const duplicateSelected = useProjectStore((s) => s.duplicateSelected);
  const deleteSelected = useProjectStore((s) => s.deleteSelected);
  const deleteSelectedWithReconnect = useProjectStore((s) => s.deleteSelectedWithReconnect);
  const undo = useProjectStore((s) => s.undo);
  const redo = useProjectStore((s) => s.redo);
  const selectAllNodesAction = useProjectStore((s) => s.selectAllNodesAction);
  const addCommentAroundSelection = useProjectStore((s) => s.addCommentAroundSelection);
  const alignSelectedTop = useProjectStore((s) => s.alignSelectedTop);
  const beginNodeRename = useProjectStore((s) => s.beginNodeRename);
  const setPasteAnchor = useProjectStore((s) => s.setPasteAnchor);
  const getProjectJson = useProjectStore((s) => s.getProjectJson);
  const startPreviewFromNode = useProjectStore((s) => s.startPreviewFromNode);
  const convertContextNode = useProjectStore((s) => s.convertContextNode);
  const clipboard = useProjectStore((s) => s.clipboard);
  const pastLength = useProjectStore((s) => s.past.length);
  const futureLength = useProjectStore((s) => s.future.length);
  const viewportEpoch = useProjectStore((s) => s.viewportEpoch);

  const [connectionPicker, setConnectionPicker] = useState<ConnectionPickerState | null>(null);
  const [contextMenu, setContextMenu] = useState<EditorContextMenuState | null>(null);
  const rfInstance = useRef<ReactFlowInstance | null>(null);
  const suppressPaneClickRef = useRef(false);

  useFlowEditorKeyboard(true);

  const appendConnection = useCallback(
    (connection: Connection) => {
      if (!isValidConnection(connection, nodes)) return false;
      if (edgeExists(edges, connection)) return true;
      setEdges(addEdge({ ...connection, id: `edge_${crypto.randomUUID().slice(0, 8)}` }, edges));
      return true;
    },
    [nodes, edges, setEdges],
  );

  const onNodesChange = useCallback(
    (changes: Parameters<typeof applyNodeChanges>[0]) => {
      const next = applyNodeChanges(changes, nodes);
      setNodes(next);

      if (changes.some((c) => c.type === 'select' || c.type === 'remove')) {
        const selected = next.filter((n) => n.selected);
        const primary = selected.length > 0 ? selected[selected.length - 1].id : null;
        useProjectStore.setState({
          selectedNodeId: primary,
          selectedContextBlockId: primary ? useProjectStore.getState().selectedContextBlockId : null,
          selectedAudioBlockId: primary ? useProjectStore.getState().selectedAudioBlockId : null,
        });
      }
    },
    [nodes, setNodes],
  );

  const onEdgesChange = useCallback(
    (changes: Parameters<typeof applyEdgeChanges>[0]) => {
      if (changes.some((c) => c.type === 'remove')) {
        commitHistory();
      }
      setEdges(applyEdgeChanges(changes, edges));
    },
    [edges, setEdges, commitHistory],
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      commitHistory();
      appendConnection(connection);
    },
    [appendConnection, commitHistory],
  );

  const onConnectEnd = useCallback(
    (event: MouseEvent | TouchEvent, state: FinalConnectionState) => {
      if (!shouldOpenConnectionPicker(state)) return;

      const handleId = getConnectHandleId(state);
      if (!handleId || !state.fromNode) return;

      const rf = rfInstance.current;
      if (!rf) return;

      const pointer = getPointer(event);
      const flowPosition = rf.screenToFlowPosition(pointer);

      suppressPaneClickRef.current = true;
      setConnectionPicker({
        sourceNodeId: state.fromNode.id,
        sourceHandleId: handleId,
        screenX: pointer.x,
        screenY: pointer.y,
        flowX: flowPosition.x - NEW_NODE_DROP_OFFSET.x,
        flowY: flowPosition.y - NEW_NODE_DROP_OFFSET.y,
      });
    },
    [],
  );

  const onNodeClick = useCallback((_: React.MouseEvent) => {
    setConnectionPicker(null);
    setContextMenu(null);
  }, []);

  const onPaneClick = useCallback(() => {
    if (suppressPaneClickRef.current) {
      suppressPaneClickRef.current = false;
      return;
    }
    setConnectionPicker(null);
    setContextMenu(null);
    selectNode(null);
  }, [selectNode]);

  const onNodeDragStart = useCallback(() => {
    commitHistory();
  }, [commitHistory]);

  const openContextMenu = useCallback(
    (event: React.MouseEvent, nodeId: string | null) => {
      event.preventDefault();
      setConnectionPicker(null);
      suppressPaneClickRef.current = true;

      if (nodeId) {
        const node = nodes.find((n) => n.id === nodeId);
        if (node && !node.selected) {
          selectNode(nodeId);
        }
      }

      const rf = rfInstance.current;
      if (rf) {
        const flowPos = rf.screenToFlowPosition({ x: event.clientX, y: event.clientY });
        setPasteAnchor(flowPos);
      }

      setContextMenu({ screenX: event.clientX, screenY: event.clientY, nodeId });
    },
    [nodes, selectNode, setPasteAnchor],
  );

  const onNodeContextMenu = useCallback(
    (event: React.MouseEvent, node: Node) => {
      openContextMenu(event, node.id);
    },
    [openContextMenu],
  );

  const onPaneContextMenu = useCallback(
    (event: React.MouseEvent) => {
      openContextMenu(event, null);
    },
    [openContextMenu],
  );

  const onSelectionEnd = useCallback(() => {
    suppressPaneClickRef.current = true;
  }, []);

  const handlePickTarget = useCallback(
    (targetNodeId: string) => {
      if (!connectionPicker) return;
      const connection = buildFlowConnection(
        connectionPicker.sourceNodeId,
        connectionPicker.sourceHandleId,
        targetNodeId,
      );
      if (connection) appendConnection(connection);
      setConnectionPicker(null);
    },
    [connectionPicker, appendConnection],
  );

  const handleCreateAndConnect = useCallback(
    (type: FmvNodeType) => {
      if (!connectionPicker) return;

      const picker = connectionPicker;
      const newNodeId = addNode(type, { x: picker.flowX, y: picker.flowY });
      const connection = buildFlowConnection(picker.sourceNodeId, picker.sourceHandleId, newNodeId);
      if (!connection) {
        setConnectionPicker(null);
        return;
      }

      const latestNodes = useProjectStore.getState().nodes;
      if (!isValidConnection(connection, latestNodes)) {
        setConnectionPicker(null);
        return;
      }

      const latestEdges = useProjectStore.getState().edges;
      if (!edgeExists(latestEdges, connection)) {
        setEdges(addEdge({ ...connection, id: `edge_${crypto.randomUUID().slice(0, 8)}` }, latestEdges));
      }

      setConnectionPicker(null);
    },
    [connectionPicker, addNode, setEdges],
  );

  useEffect(() => {
    if (!connectionPicker) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setConnectionPicker(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [connectionPicker]);

  // 整盘载入项目后把视图挪到节点上：否则打开课程会停在画布原点，看到的是空白
  useEffect(() => {
    if (!viewportEpoch) return;
    const timer = window.setTimeout(() => {
      rfInstance.current?.fitView({ padding: 0.18, duration: 300 });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [viewportEpoch]);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId],
  );

  const pickerSourceNode = useMemo(
    () => (connectionPicker ? nodes.find((n) => n.id === connectionPicker.sourceNodeId) ?? null : null),
    [connectionPicker, nodes],
  );

  const pickerTargets = useMemo(() => {
    if (!connectionPicker) return [];
    return getValidTargetNodes(nodes, connectionPicker.sourceNodeId, connectionPicker.sourceHandleId);
  }, [connectionPicker, nodes]);

  const pickerCreatableTypes = useMemo(() => {
    if (!connectionPicker) return [];
    return getCreatableNodeTypes(nodes, connectionPicker.sourceNodeId, connectionPicker.sourceHandleId);
  }, [connectionPicker, nodes]);

  const contextMenuItems = useMemo((): EditorContextMenuItem[] => {
    const primaryId = contextMenu?.nodeId ?? selectedNodeId;
    const targets = getTargetNodes(nodes, primaryId);
    const hasSelection = targets.length > 0;
    const hasConnections =
      hasSelection && targets.some((n) => nodeHasConnections(n.id, edges));

    const items: EditorContextMenuItem[] = [];

    if (contextMenu?.nodeId) {
      items.push({
        id: 'disconnect',
        label: '断开当前节点',
        disabled: !hasConnections,
        onClick: () => disconnectSelected(primaryId),
      });
      const renameTarget = nodes.find((n) => n.id === primaryId);
      items.push({
        id: 'rename',
        label: '重命名',
        shortcut: 'F2',
        disabled: !renameTarget || !canRenameNode(renameTarget.type as FmvNodeType, renameTarget.data as Record<string, unknown>),
        onClick: () => beginNodeRename(primaryId),
      });
      items.push({
        id: 'preview-from-here',
        label: '从当前预览',
        onClick: () => startPreviewFromNode(primaryId),
        disabled: !canPreviewFromNode(getProjectJson(), primaryId),
      });
      const renameTargetType = renameTarget?.type;
      if (canConvertContextNode(renameTargetType)) {
        const targetType = getContextConversionTarget(renameTargetType)!;
        items.push({
          id: 'convert-context',
          label: `节点转换 → ${getContextConversionLabel(targetType)}`,
          onClick: () => convertContextNode(primaryId),
        });
      }
      items.push({ id: 'sep1', label: '', separator: true, onClick: () => {} });
    }

    items.push(
      { id: 'cut', label: '剪切', shortcut: 'Ctrl+X', disabled: !hasSelection, onClick: () => cutSelected(primaryId) },
      { id: 'copy', label: '复制', shortcut: 'Ctrl+C', disabled: !hasSelection, onClick: () => copySelected(primaryId) },
      {
        id: 'paste',
        label: '粘贴',
        shortcut: 'Ctrl+V',
        disabled: !clipboard,
        onClick: () => pasteFromClipboard(),
      },
      {
        id: 'duplicate',
        label: '复制（原地）',
        shortcut: 'Ctrl+D',
        disabled: !hasSelection,
        onClick: () => duplicateSelected(primaryId),
      },
      { id: 'sep2', label: '', separator: true, onClick: () => {} },
      {
        id: 'delete',
        label: '删除',
        shortcut: 'Delete',
        disabled: !hasSelection,
        danger: true,
        onClick: () => deleteSelected(primaryId),
      },
      {
        id: 'delete-reconnect',
        label: '删除并自动重连',
        shortcut: 'Shift+Delete',
        disabled: !hasSelection,
        danger: true,
        onClick: () => deleteSelectedWithReconnect(primaryId),
      },
      { id: 'sep3', label: '', separator: true, onClick: () => {} },
      { id: 'undo', label: '撤销', shortcut: 'Ctrl+Z', disabled: pastLength === 0, onClick: () => undo() },
      { id: 'redo', label: '重做', shortcut: 'Ctrl+Y', disabled: futureLength === 0, onClick: () => redo() },
      { id: 'select-all', label: '全选', shortcut: 'Ctrl+A', onClick: () => selectAllNodesAction() },
      { id: 'sep4', label: '', separator: true, onClick: () => {} },
      {
        id: 'comment',
        label: '添加注释（包围选区）',
        shortcut: 'C',
        disabled: !hasSelection,
        onClick: () => addCommentAroundSelection(primaryId),
      },
      {
        id: 'align-top',
        label: '自动对齐 / 排版',
        shortcut: 'Q',
        disabled: targets.filter((n) => n.type !== 'Comment').length < 2,
        onClick: () => alignSelectedTop(primaryId),
      },
    );

    return items;
  }, [
    contextMenu,
    selectedNodeId,
    nodes,
    edges,
    clipboard,
    pastLength,
    futureLength,
    disconnectSelected,
    cutSelected,
    copySelected,
    pasteFromClipboard,
    duplicateSelected,
    deleteSelected,
    deleteSelectedWithReconnect,
    undo,
    redo,
    selectAllNodesAction,
    addCommentAroundSelection,
    alignSelectedTop,
    beginNodeRename,
    getProjectJson,
    startPreviewFromNode,
    convertContextNode,
  ]);

  return (
    <div className="flow-editor">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onInit={(instance) => {
          rfInstance.current = instance;
        }}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onConnectEnd={onConnectEnd}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        onNodeContextMenu={onNodeContextMenu}
        onPaneContextMenu={onPaneContextMenu}
        onNodeDragStart={onNodeDragStart}
        onSelectionEnd={onSelectionEnd}
        fitView
        deleteKeyCode={null}
        selectionOnDrag
        selectionMode={SelectionMode.Partial}
        panOnDrag={[1, 2]}
        panActivationKeyCode="Space"
        multiSelectionKeyCode={['Shift', 'Meta', 'Control']}
        elementsSelectable
        connectionRadius={28}
        nodesConnectable
        isValidConnection={(c) => isValidConnection(c as Connection, nodes)}
      >
        <Background gap={16} />
        <Controls />
        <FlowMiniMap />
        <Panel position="top-left" className="node-toolbar">
          <div className="node-toolbar-title">添加节点</div>
          {NODE_BUTTONS.map(({ type, label }) => (
            <button
              key={type}
              type="button"
              className="btn btn-sm"
              onClick={() => addNode(type, { x: 120 + Math.random() * 200, y: 120 + Math.random() * 200 })}
            >
              + {label}
            </button>
          ))}
          <p className="hint node-toolbar-hint">
            左键拖拽框选 · 空格+拖拽平移 · 右下角缩略图点击/拖动平移 · 框选后 C 添加注释 · 多选后 Q 顶部对齐
          </p>
          <p className="hint node-toolbar-hint">也可从节点右侧拖线，松手后选择连接目标</p>
        </Panel>
        {selectedNode && (
          <Panel position="top-right" className="selection-toolbar">
            <button type="button" className="btn btn-sm" onClick={() => duplicateSelected(selectedNode.id)}>
              复制
            </button>
            <button type="button" className="btn btn-sm btn-danger" onClick={() => deleteSelected(selectedNode.id)}>
              删除
            </button>
          </Panel>
        )}
      </ReactFlow>

      {contextMenu && (
        <EditorContextMenu
          menu={contextMenu}
          items={contextMenuItems}
          onClose={() => setContextMenu(null)}
        />
      )}

      {connectionPicker && pickerSourceNode && (
        <ConnectionPicker
          picker={connectionPicker}
          sourceNode={pickerSourceNode}
          targets={pickerTargets}
          creatableTypes={pickerCreatableTypes}
          onPickTarget={handlePickTarget}
          onCreateNode={handleCreateAndConnect}
          onClose={() => setConnectionPicker(null)}
        />
      )}
    </div>
  );
}
