import { useCallback, useState } from 'react';
import { useEditorAutoSave } from '../hooks/useEditorAutoSave';
import type { PackAssetAnalysis } from '../lib/assetReferences';
import { isFileSystemAccessSupported } from '../lib/fileSystem';
import { useProjectStore } from '../store/useProjectStore';
import FlowEditor from './FlowEditor';
import AssetBrowser from './AssetBrowser';
import PackAssetCheckDialog from './PackAssetCheckDialog';
import ProjectNameDialog from './ProjectNameDialog';
import LiveSessionConfigDialog from './LiveSessionConfigDialog';
import PropertyPanel from './PropertyPanel';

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

  useEditorAutoSave();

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
    await runFsAction(async () => {
      await createProject(name);
    });
  };

  const handleOpenProject = () => runFsAction(openProjectFromDisk);

  const handleSaveProject = () => runFsAction(saveProject);

  const handleRefreshAssets = () => runFsAction(refreshAssets);

  const handleStartPreview = () => {
    if (!dirHandle) {
      setStatus('已进入预览（未关联本地目录，无法加载 Assets 媒体）');
    }
    startPreview();
  };

  const handleResetUntitled = () => {
    if (window.confirm('将清空当前编辑内容并回到未命名项目，未保存的更改会丢失。继续？')) {
      resetToUntitled();
    }
  };

  const handleImportJson = () => {
    if (
      !window.confirm(
        '导入 JSON 将替换当前画布上的节点与连线（未保存的更改会丢失）。\n\n若已关联本地目录，目录不会被替换，媒体资源仍从该目录读取。继续？',
      )
    ) {
      return;
    }
    void importProjectFromJson();
  };

  const pathLabel = projectPath ? `${projectPath}/` : '未关联本地目录';

  return (
    <div className="editor-layout">
      <header className="app-header">
        <div className="header-left">
          <strong>FmvMaker Web</strong>
          <span className="project-name">{projectName}</span>
          <span className="project-path">{pathLabel}</span>
          {dirHandle && (
            <span className="project-autosave-hint" title="已关联本地目录时每 5 分钟自动保存">
              自动保存 5min
            </span>
          )}
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-sm" onClick={handleNewProject}>
            新建项目
          </button>
          <button type="button" className="btn btn-sm" onClick={handleOpenProject}>
            打开项目
          </button>
          <button type="button" className="btn btn-sm" onClick={handleSaveProject}>
            保存项目
          </button>
          <button type="button" className="btn btn-sm" onClick={handleRefreshAssets} disabled={!dirHandle}>
            刷新资源
          </button>
          <button type="button" className="btn btn-sm" onClick={handleResetUntitled}>
            空白项目
          </button>
          <button type="button" className="btn btn-sm" onClick={handleImportJson}>
            导入 JSON
          </button>
          <button type="button" className="btn btn-sm" onClick={() => exportProject()}>
            导出 JSON
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() =>
              runFsAction(async () => {
                const analysis = await previewPackAssets();
                if (analysis) setPackAnalysis(analysis);
              })
            }
            disabled={!dirHandle}
          >
            打包项目
          </button>
          <button type="button" className="btn btn-primary" onClick={handleStartPreview}>
            启动预览
          </button>
          <button type="button" className="btn btn-primary" onClick={() => startClassroomMode()}>
            课堂模式
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setShowLiveConfig(true)}>
            现场配置
          </button>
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
          onConfirm={(next) => {
            updateLiveSessionSettings(next);
            setShowLiveConfig(false);
          }}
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
    </div>
  );
}
