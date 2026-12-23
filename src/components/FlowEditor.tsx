import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  MarkerType,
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
import { voyageSections, type Lesson } from '../types/lesson';
import './nodes/bayGraph.css';

const bayFit = {
  minZoom: .15, maxZoom: 1.45,
  padding: {top:'67px', bottom:'18px', left:'18px', right:'42px'},
} as const;
const bayEdges = {
  type: 'smoothstep',
  style: { stroke: '#946534', strokeWidth: 2.2 },
  markerEnd: { type: MarkerType.ArrowClosed, color: '#946534', width: 15, height: 15 },
};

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

function FlowMiniMap({ compact }: { compact?:boolean }) {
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
      position={compact?'bottom-left':'bottom-right'}
      style={compact?{width:106,height:70}:undefined}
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
  const bay = nodes.some(n => {
    const lesson = n.data.lesson as Lesson | undefined;
    return lesson?.kind === 'flowBoard' || lesson?.kind === 'bayAtlas' || lesson?.kind==='bayVoyage';
  });

  const [connectionPicker, setConnectionPicker] = useState<ConnectionPickerState | null>(null);
  const [contextMenu, setContextMenu] = useState<EditorContextMenuState | null>(null);
  const rfInstance = useRef<ReactFlowInstance | null>(null);
  const surface = useRef<HTMLDivElement>(null);
  const followViewport = useRef(true);
  const storyNodes=useMemo(()=>nodes.filter(n=>(n.data.lesson as Lesson | undefined)?.voyage),[nodes]);
  const voyage=storyNodes.length>0;
  const [section,markSection]=useState(-1);
  const [editing,edit]=useState(false);
  const focusedIds=useMemo(()=>section<0||!voyage?undefined:
    new Set(storyNodes.slice(section*5,section*5+5).map(n=>n.id)),[section,storyNodes,voyage]);
  const displayedNodes=useMemo(()=>focusedIds?.size?nodes.map(n=>focusedIds.has(n.id)?n:
    {...n,className:(n.className||'')+' voyage-outside'}):nodes,[nodes,focusedIds]);
  const displayedEdges=useMemo(()=>focusedIds?.size?edges.map(e=>focusedIds.has(e.source)&&focusedIds.has(e.target)?e:
    {...e,className:(e.className||'')+' voyage-outside'}):edges,[edges,focusedIds]);
  const focusSection=(index:number)=>{
    const group=index<0?undefined:storyNodes.slice(index*5,index*5+5);
    if(group&&nodes.some(n=>n.selected&&!group.includes(n)))selectNode(null);
    markSection(index);
    followViewport.current=index<0;
    void rfInstance.current?.fitView({...bayFit,nodes:group,duration:320,
      padding:group?{top:'70px',bottom:'48px',left:'22px',right:'22px'}:bayFit.padding});
  };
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

  const onNodeClick = useCallback(() => {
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
    followViewport.current = true;
    markSection(-1);edit(false);
    const timer = window.setTimeout(() => {
      rfInstance.current?.fitView(bay ? { ...bayFit, duration: 0 } : { padding: 0.18, duration: 300 });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [viewportEpoch, bay]);

  // Refit a newly opened lesson if the editor pane is resized, while
  // respecting a view that the author deliberately zoomed or panned.
  useEffect(() => {
    if (!bay || !surface.current) return;
    let timer = 0;
    const observer = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (followViewport.current) void rfInstance.current?.fitView(bayFit);
      }, 120);
    });
    observer.observe(surface.current);
    return () => { observer.disconnect(); window.clearTimeout(timer); };
  }, [bay]);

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
    <div ref={surface} className={'flow-editor'+(bay?' bay-graph':'')+(voyage?' voyage-graph':'')+(focusedIds?.size?' voyage-focused':'')}>
      <ReactFlow
        nodes={displayedNodes}
        edges={displayedEdges}
        nodeTypes={nodeTypes}
        onInit={(instance) => {
          rfInstance.current = instance;
        }}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onConnectEnd={onConnectEnd}
        onNodeClick={onNodeClick}
        onMoveStart={event => { if (event) {followViewport.current = false; markSection(-2);} }}
        onPaneClick={onPaneClick}
        onNodeContextMenu={onNodeContextMenu}
        onPaneContextMenu={onPaneContextMenu}
        onNodeDragStart={onNodeDragStart}
        onSelectionEnd={onSelectionEnd}
        fitView
        minZoom={bay ? .15 : .5}
        fitViewOptions={bay ? bayFit : undefined}
        defaultEdgeOptions={bay ? bayEdges : undefined}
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
        <Controls orientation={bay?'horizontal':'vertical'} fitViewOptions={bay?bayFit:undefined}
          onFitView={voyage?()=>{followViewport.current=true;markSection(-1);}:undefined}/>
        <FlowMiniMap compact={bay} />
        <Panel position="top-left" className="node-toolbar">
          {voyage&&!editing?<div className="voyage-group-bar" role="group" aria-label="定位课程段落">
            <button type="button" aria-pressed={section===-1} onClick={()=>focusSection(-1)}>全课</button>
            {Array.from({length:Math.ceil(storyNodes.length/5)},(_,i)=><button type="button" key={i}
              title={storyNodes.slice(i*5,i*5+5).map(n=>String(n.data.title)).join(' · ')}
              onClick={()=>focusSection(i)} aria-pressed={section===i}>
              <b>{i+1}</b>{(storyNodes[i*5].data.lesson as Lesson).voyage?.section||voyageSections[i]||'更多活动'}</button>)}
            <button type="button" onClick={()=>{edit(true);if(section>=0)focusSection(-1);}}>＋ 节点</button>
          </div>:<>
          {voyage&&<button type="button" className="btn btn-sm" onClick={()=>edit(false)}>← 段落</button>}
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
          </>}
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
