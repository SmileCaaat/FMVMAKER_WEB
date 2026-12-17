import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useEditorAutoSave } from '../hooks/useEditorAutoSave';
import type { PackAssetAnalysis } from '../lib/assetReferences';
import { isFileSystemAccessSupported } from '../lib/fileSystem';
import { listLocalCourses } from '../lib/localProject';
import { listServerCourses } from '../lib/remoteProject';
import { useProjectStore } from '../store/useProjectStore';
import FlowEditor from './FlowEditor';
import AssetBrowser from './AssetBrowser';
import PackAssetCheckDialog from './PackAssetCheckDialog';
import ProjectNameDialog from './ProjectNameDialog';
import LiveSessionConfigDialog from './LiveSessionConfigDialog';
import PropertyPanel from './PropertyPanel';

interface McpToolInfo {
  name: string;
  description: string;
  category?: string;
  inputSchema?: { properties?: Record<string, { type?: string; description?: string; default?: unknown }> };
}
interface McpStatus {
  enabled: boolean;
  connections: Array<{ sessionId: string; client: string; version: string; connectedAt: number; calls: number }>;
  totalTools: number;
}

const SAMPLE_SCRIPT = '## 场景一：课程导入\n旁白：同学们，今天我们走进这段历史。\n画面：使用课程封面视频作为背景。\n提问：你知道故事发生在哪一年吗？\n\n## 场景二：关键时刻\n视频：Assets/video/课程封面.mp4\n旁白：转折就在这里发生。';

function sampleArgs(schema?: McpToolInfo['inputSchema']): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const props = schema?.properties || {};
  for (const [key, value] of Object.entries(props)) {
    if (key === 'script') out[key] = SAMPLE_SCRIPT;
    else if (value.type === 'string') out[key] = '';
    else if (value.type === 'number') out[key] = 0;
    else if (value.type === 'boolean') out[key] = Boolean(value.default);
    else if (value.type === 'array') out[key] = [];
    else if (value.type === 'object') out[key] = {};
  }
  if ('course' in out) out.course = '';
  return out;
}

export default function EditorLayout() {
  const projectName = useProjectStore((s) => s.projectName);
  const projectPath = useProjectStore((s) => s.projectPath);
  const dirHandle = useProjectStore((s) => s.dirHandle);
  const statusMessage = useProjectStore((s) => s.statusMessage);
  const saveProject = useProjectStore((s) => s.saveProject);
  const exportProject = useProjectStore((s) => s.exportProject);
  const importProjectFromJson = useProjectStore((s) => s.importProjectFromJson);
  const previewPackAssets = useProjectStore((s) => s.previewPackAssets);
  const packProject = useProjectStore((s) => s.packProject);
  const createProject = useProjectStore((s) => s.createProject);
  const openProjectFromDisk = useProjectStore((s) => s.openProjectFromDisk);
  const openServerCourse = useProjectStore((s) => s.openServerCourse);
  const openLocalCourse = useProjectStore((s) => s.openLocalCourse);
  const refreshAssets = useProjectStore((s) => s.refreshAssets);
  const resetToUntitled = useProjectStore((s) => s.resetToUntitled);
  const startPreview = useProjectStore((s) => s.startPreview);
  const startClassroomMode = useProjectStore((s) => s.startClassroomMode);
  const setStatus = useProjectStore((s) => s.setStatus);
  const liveSession = useProjectStore((s) => s.liveSession);
  const updateLiveSessionSettings = useProjectStore((s) => s.updateLiveSessionSettings);

  const [showNewDialog, setShowNewDialog] = useState(false);
  const [showLiveConfig, setShowLiveConfig] = useState(false);
  const [packAnalysis, setPackAnalysis] = useState<PackAssetAnalysis | null>(null);
  const fsSupported = isFileSystemAccessSupported();

  // Socket 浮层
  const [socketOpen, setSocketOpen] = useState(false);
  const [socketTab, setSocketTab] = useState<'local' | 'courses' | 'mcp'>('local');
  const [socketPos, setSocketPos] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; x: number; y: number } | null>(null);
  const [serverCourses, setServerCourses] = useState<Array<{ name: string; projectName: string; nodes: number }>>([]);
  const [localCourses, setLocalCourses] = useState<Array<{ name: string; projectName: string; nodes: number }>>([]);
  const [localCourseError, setLocalCourseError] = useState('');
  const [mcpStatus, setMcpStatus] = useState<McpStatus | null>(null);
  const [mcpTools, setMcpTools] = useState<McpToolInfo[]>([]);
  const [mcpToolName, setMcpToolName] = useState('');
  const [mcpArgs, setMcpArgs] = useState('{}');
  const [mcpResult, setMcpResult] = useState('');
  const [mcpRunning, setMcpRunning] = useState(false);

  useEditorAutoSave();

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const x = Math.max(8, Math.min(window.innerWidth - 460, d.x + e.clientX - d.startX));
      const y = Math.max(8, Math.min(window.innerHeight - 120, d.y + e.clientY - d.startY));
      setSocketPos({ x, y });
    };
    const up = () => { dragRef.current = null; };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, []);

  const handleDragStart = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const panel = e.currentTarget.parentElement as HTMLElement | null;
    if (!panel) return;
    const rect = panel.getBoundingClientRect();
    dragRef.current = { startX: e.clientX, startY: e.clientY, x: rect.left, y: rect.top };
    e.preventDefault();
  };

  const runFsAction = useCallback(
    async (action: () => Promise<void>) => {
      if (!fsSupported) {
        setStatus('当前浏览器不支持本地文件夹访问，请使用 Chrome 或 Edge 桌面版');
        return;
      }
      try {
        await action();
      } catch (e) {
        if ((e as Error).name !== 'AbortError') {
          setStatus(`操作失败: ${(e as Error).message}`);
        }
      }
    },
    [fsSupported, setStatus],
  );

  const handleNewProject = () => setShowNewDialog(true);
  const handleConfirmNew = async (name: string) => {
    setShowNewDialog(false);
    await runFsAction(async () => { await createProject(name); });
  };
  const handleOpenProject = () => runFsAction(openProjectFromDisk);

  const loadServerCourses = async () => {
    try {
      setServerCourses(await listServerCourses());
    } catch (e) {
      setStatus(`读取服务器课程失败: ${(e as Error).message}`);
    }
  };

  const loadLocalCourses = async () => {
    try {
      setLocalCourses(await listLocalCourses());
      setLocalCourseError('');
    } catch (e) {
      setLocalCourses([]);
      setLocalCourseError((e as Error).message);
    }
  };

  const selectMcpTool = (name: string, source?: McpToolInfo[]) => {
    const tool = (source || mcpTools).find((t) => t.name === name);
    setMcpToolName(name);
    setMcpArgs(JSON.stringify(sampleArgs(tool?.inputSchema), null, 2));
    setMcpResult('');
  };

  const loadMcpStatus = async () => {
    try {
      const [st, tl] = await Promise.all([
        fetch('/api/mcp/status').then((r) => r.json()),
        fetch('/api/mcp/tools').then((r) => r.json()),
      ]);
      setMcpStatus(st);
      const tools: McpToolInfo[] = tl.tools || [];
      setMcpTools(tools);
      if (tools.length && !tools.some((t) => t.name === mcpToolName)) selectMcpTool(tools[0].name, tools);
    } catch (e) {
      setStatus(`读取 MCP 状态失败: ${(e as Error).message}`);
    }
  };

  const openSocket = (tab: 'local' | 'courses' | 'mcp') => {
    setSocketTab(tab);
    setSocketOpen(true);
    if (tab === 'courses') void loadServerCourses();
    else if (tab === 'local') void loadLocalCourses();
    else void loadMcpStatus();
  };

  const handleSelectServerCourse = async (name: string) => {
    setSocketOpen(false);
    try {
      await openServerCourse(name);
    } catch (e) {
      setStatus(`打开课程失败: ${(e as Error).message}`);
    }
  };

  const handleSelectLocalCourse = async (name: string) => {
    setSocketOpen(false);
    try {
      await openLocalCourse(name);
    } catch (e) {
      setStatus(`打开本地课程失败: ${(e as Error).message}`);
    }
  };

  const runMcpTool = async () => {
    if (!mcpToolName) return;
    setMcpRunning(true);
    setMcpResult('执行中…');
    try {
      const parsed = JSON.parse(mcpArgs || '{}');
      const res = await fetch('/api/mcp/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: mcpToolName, arguments: parsed }),
      });
      const data = await res.json();
      setMcpResult(JSON.stringify(data, null, 2));
    } catch (e) {
      setMcpResult(`错误: ${(e as Error).message}`);
    } finally {
      setMcpRunning(false);
    }
  };

  const handleSaveProject = () => runFsAction(saveProject);
  const handleRefreshAssets = () => runFsAction(refreshAssets);
  const handleStartPreview = () => {
    if (!dirHandle) setStatus('已进入预览（未关联本地目录，无法加载 Assets 媒体）');
    startPreview();
  };
  const handleResetUntitled = () => {
    if (window.confirm('将清空当前编辑内容并回到未命名项目，未保存的更改会丢失。继续？')) resetToUntitled();
  };
  const handleImportJson = () => {
    if (!window.confirm('导入 JSON 将替换当前画布上的节点与连线（未保存的更改会丢失）。\n\n若已关联本地目录，目录不会被替换，媒体资源仍从该目录读取。继续？')) return;
    void importProjectFromJson();
  };

  const pathLabel = projectPath ? `${projectPath}/` : '未关联本地目录';
  const categories = Array.from(new Set(mcpTools.map((t) => t.category || '其他')));

  return (
    <div className="editor-layout">
      <header className="app-header">
        <div className="header-left">
          <strong>赤心画布</strong>
          <span className="project-name">{projectName}</span>
          <span className="project-path">{pathLabel}</span>
          {dirHandle && (
            <span className="project-autosave-hint" title="已关联本地目录时每 5 分钟自动保存">
              自动保存 5min
            </span>
          )}
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-sm" onClick={() => openSocket('local')}>本地课程</button>
          <button type="button" className="btn btn-sm" onClick={() => openSocket('courses')}>服务器课程</button>
          <button type="button" className="btn btn-sm" onClick={handleNewProject}>新建项目</button>
          <button type="button" className="btn btn-sm" onClick={handleOpenProject}>打开项目</button>
          <button type="button" className="btn btn-sm" onClick={handleSaveProject}>保存项目</button>
          <button type="button" className="btn btn-sm" onClick={handleRefreshAssets} disabled={!dirHandle}>刷新资源</button>
          <button type="button" className="btn btn-sm" onClick={handleResetUntitled}>空白项目</button>
          <button type="button" className="btn btn-sm" onClick={handleImportJson}>导入 JSON</button>
          <button type="button" className="btn btn-sm" onClick={() => exportProject()}>导出 JSON</button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => runFsAction(async () => {
              const analysis = await previewPackAssets();
              if (analysis) setPackAnalysis(analysis);
            })}
            disabled={!dirHandle}
          >
            打包项目
          </button>
          <button type="button" className="btn btn-primary" onClick={handleStartPreview}>启动预览</button>
          <button type="button" className="btn btn-primary" onClick={() => startClassroomMode()}>课堂模式</button>
          <button type="button" className="btn btn-primary" onClick={() => setShowLiveConfig(true)}>现场配置</button>
        </div>
      </header>

      {statusMessage && <div className="status-bar">{statusMessage}</div>}
      <div className="editor-body">
        <div className="editor-main-column">
          <FlowEditor />
          <AssetBrowser />
        </div>
        <PropertyPanel />
      </div>

      {showLiveConfig && (
        <LiveSessionConfigDialog
          settings={liveSession}
          onConfirm={(next) => { updateLiveSessionSettings(next); setShowLiveConfig(false); }}
          onCancel={() => setShowLiveConfig(false)}
        />
      )}
      {packAnalysis && (
        <PackAssetCheckDialog
          analysis={packAnalysis}
          onCancel={() => setPackAnalysis(null)}
          onConfirm={(onlyReferenced) => {
            setPackAnalysis(null);
            void runFsAction(() => packProject({ onlyReferenced }));
          }}
        />
      )}
      {showNewDialog && (
        <ProjectNameDialog
          title="新建项目"
          defaultName="未命名项目"
          confirmLabel="选择文件夹并创建"
          onConfirm={handleConfirmNew}
          onCancel={() => setShowNewDialog(false)}
        />
      )}

      {/* Socket：独立弹出浮层 */}
      {!socketOpen && (
        <button type="button" className="socket-launcher" onClick={() => openSocket('mcp')} title="打开 MCP 工具台">
          <span className="socket-launcher-mark">⚡</span>
          <span>MCP</span>
          {mcpTools.length > 0 && <span className="socket-launcher-badge">{mcpTools.length}</span>}
        </button>
      )}

      {socketOpen && (
        <div
          className="socket-panel"
          style={socketPos ? { left: socketPos.x, top: socketPos.y, right: 'auto', bottom: 'auto' } : undefined}
        >
          <div className="socket-header" onPointerDown={handleDragStart}>
            <span className="socket-grip">⠿</span>
            <strong>Socket 工具台</strong>
            <span className="socket-header-hint">拖动标题栏可移动</span>
            <button type="button" className="socket-close" onClick={() => setSocketOpen(false)} title="关闭">×</button>
          </div>

          <div className="socket-tabs">
            <button type="button" className={socketTab === 'local' ? 'active' : ''} onClick={() => { setSocketTab('local'); void loadLocalCourses(); }}>本地课程</button>
            <button type="button" className={socketTab === 'courses' ? 'active' : ''} onClick={() => { setSocketTab('courses'); void loadServerCourses(); }}>服务器课程</button>
            <button type="button" className={socketTab === 'mcp' ? 'active' : ''} onClick={() => { setSocketTab('mcp'); void loadMcpStatus(); }}>MCP · {mcpTools.length || '-'} 工具</button>
          </div>

          <div className="socket-body">
            {socketTab === 'local' ? (
              <div className="socket-section">
                <div className="socket-section-title">
                  <span>Project 目录</span>
                  <button type="button" className="btn btn-sm" onClick={() => void loadLocalCourses()}>刷新</button>
                </div>
                <p className="socket-hint">
                  读取仓库 <code>Project</code> 目录下的课程，打开后可直接编辑并保存回本地。
                </p>
                {localCourseError && <p className="socket-hint socket-error">读取失败：{localCourseError}</p>}
                <div className="socket-course-list">
                  {!localCourseError && localCourses.length === 0 && (
                    <p className="socket-empty">暂无课程（Project 目录下需有 project.fmvmaker.json）</p>
                  )}
                  {localCourses.map((c) => (
                    <button key={c.name} type="button" className="socket-course-item" onClick={() => void handleSelectLocalCourse(c.name)}>
                      <strong>{c.projectName}</strong>
                      <span>{c.nodes} 节点 · {c.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : socketTab === 'courses' ? (
              <div className="socket-section">
                <div className="socket-section-title">
                  <span>aibox 课程</span>
                  <button type="button" className="btn btn-sm" onClick={() => void loadServerCourses()}>刷新</button>
                </div>
                <p className="socket-hint">选择服务器上的课程直接打开，媒体从 aibox 流式加载。</p>
                <div className="socket-course-list">
                  {serverCourses.length === 0 && <p className="socket-empty">暂无课程</p>}
                  {serverCourses.map((c) => (
                    <button key={c.name} type="button" className="socket-course-item" onClick={() => void handleSelectServerCourse(c.name)}>
                      <strong>{c.projectName}</strong>
                      <span>{c.nodes} 节点 · {c.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="socket-section">
                <div className="socket-section-title">
                  <span>MCP 连接状态</span>
                  <button type="button" className="btn btn-sm" onClick={() => void loadMcpStatus()}>刷新</button>
                </div>
                <div className="socket-status">
                  <strong>MCP Server：</strong>
                  {mcpStatus?.enabled ? <span className="socket-online">● 运行中</span> : <span className="socket-offline">○ 未连接</span>}
                  <span className="socket-status-extra">工具 {mcpStatus?.totalTools ?? mcpTools.length} 个 · 客户端 {mcpStatus?.connections?.length ?? 0} 个</span>
                </div>

                <h4>已连接客户端</h4>
                {(!mcpStatus?.connections || mcpStatus.connections.length === 0) ? (
                  <p className="socket-hint">暂无 AI 客户端连接。在 WorkBuddy 的 MCP 配置中添加 chixin-canvas 即可接入。</p>
                ) : (
                  <ul className="socket-client-list">
                    {mcpStatus.connections.map((c) => (
                      <li key={c.sessionId}>
                        <strong>{c.client}</strong> v{c.version || '-'} · 调用 {c.calls} 次 · {new Date(c.connectedAt).toLocaleString()}
                      </li>
                    ))}
                  </ul>
                )}

                <details style={{ margin: '4px 0' }}>
                  <summary style={{ cursor: 'pointer', color: '#c4b5fd', fontSize: 12, fontWeight: 600 }}>WorkBuddy 配置（点击展开）</summary>
                  <pre className="socket-code" style={{ marginTop: 6 }}>{JSON.stringify({ mcpServers: { chixin: { url: 'https://192.168.3.78:8443/mcp' } } }, null, 2)}</pre>
                </details>

                <h4>可用工具（点击填入参数）</h4>
                <div className="socket-tool-groups">
                  {categories.map((cat) => (
                    <div key={cat} className="socket-tool-group">
                      <div className="socket-tool-cat">{cat}</div>
                      <div className="socket-tool-chips">
                        {mcpTools.filter((t) => (t.category || '其他') === cat).map((t) => (
                          <button
                            key={t.name}
                            type="button"
                            className={mcpToolName === t.name ? 'socket-chip active' : 'socket-chip'}
                            title={t.description}
                            onClick={() => selectMcpTool(t.name)}
                          >
                            {t.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                  {mcpTools.length === 0 && <p className="socket-hint">工具列表加载中…</p>}
                </div>

                <h4>工具调用台</h4>
                <div className="socket-console">
                  <div className="socket-console-row">
                    <select value={mcpToolName} onChange={(e) => selectMcpTool(e.target.value)}>
                      {mcpTools.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
                    </select>
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => void runMcpTool()} disabled={mcpRunning || !mcpToolName}>执行</button>
                  </div>
                  <textarea
                    className="socket-args"
                    value={mcpArgs}
                    onChange={(e) => setMcpArgs(e.target.value)}
                    rows={5}
                    spellCheck={false}
                    aria-label="工具参数 JSON"
                  />
                  <pre className="socket-result">{mcpResult || '执行结果将显示在这里'}</pre>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
