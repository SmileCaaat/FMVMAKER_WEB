import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildAssetTree,
  classifyAssetFile,
  copyAssetEntry,
  createAssetFolder,
  deleteAssetEntry,
  getAssetEntryKind,
  importFilesToAssetFolder,
  listAssetDirectory,
  moveAssetEntry,
  renameAssetEntry,
  resolveImportTargetFolder,
  assetsPathUnderRoot,
  type AssetClipboardPayload,
  type AssetEntry,
  type AssetTreeNode,
} from '../lib/assetBrowser';
import { ASSETS_ROOT } from '../types/project';
import { useAssetBrowserKeyboard } from '../hooks/useAssetBrowserKeyboard';
import { useAssetPreviewUrl } from '../hooks/useAssetPreviewUrl';
import { useProjectStore } from '../store/useProjectStore';

interface AssetUndoEntry {
  undo: () => Promise<void>;
}

const VISIBILITY_KEY = 'fmvmaker.assetBrowserVisible';
const HEIGHT_KEY = 'fmvmaker.assetBrowserHeight';
const DEFAULT_HEIGHT = 220;
const MIN_HEIGHT = 120;
const MAX_HEIGHT = 480;

function readVisibility(): boolean {
  try {
    const v = localStorage.getItem(VISIBILITY_KEY);
    return v === null ? true : v === '1';
  } catch {
    return true;
  }
}

function readHeight(): number {
  try {
    const v = localStorage.getItem(HEIGHT_KEY);
    const n = v ? Number(v) : DEFAULT_HEIGHT;
    return Number.isFinite(n) ? Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, n)) : DEFAULT_HEIGHT;
  } catch {
    return DEFAULT_HEIGHT;
  }
}

function mediaIcon(kind: AssetEntry['mediaKind'], isDir: boolean): string {
  if (isDir) return '📁';
  switch (kind) {
    case 'video':
      return '🎬';
    case 'image':
      return '🖼';
    case 'audio':
      return '🔊';
    case 'text':
      return '📄';
    default:
      return '📎';
  }
}

function AssetPreview({ path, mediaKind }: { path: string; mediaKind: AssetEntry['mediaKind'] }) {
  const url = useAssetPreviewUrl(path);
  const [textPreview, setTextPreview] = useState<string | null>(null);
  const dirHandle = useProjectStore((s) => s.dirHandle);

  useEffect(() => {
    setTextPreview(null);
    if (mediaKind !== 'text' || !dirHandle || !path) return;
    let cancelled = false;
    void (async () => {
      const { getFileFromProject } = await import('../lib/fileSystem');
      const file = await getFileFromProject(dirHandle, path);
      if (!file || cancelled) return;
      const content = await file.text();
      if (!cancelled) setTextPreview(content.slice(0, 2000));
    })();
    return () => {
      cancelled = true;
    };
  }, [path, mediaKind, dirHandle]);

  if (!url && mediaKind !== 'text') {
    return <div className="asset-preview-empty">无法预览</div>;
  }

  if (mediaKind === 'video' && url) {
    return <video className="asset-preview-media" src={url} controls playsInline preload="metadata" />;
  }
  if (mediaKind === 'image' && url) {
    return <img className="asset-preview-media" src={url} alt="" draggable={false} />;
  }
  if (mediaKind === 'audio' && url) {
    return <audio className="asset-preview-audio" src={url} controls preload="metadata" />;
  }
  if (mediaKind === 'text') {
    return (
      <pre className="asset-preview-text">{textPreview ?? '加载中…'}</pre>
    );
  }

  return <div className="asset-preview-empty">不支持预览此类型</div>;
}

function TreeNode({
  node,
  currentPath,
  onSelect,
}: {
  node: AssetTreeNode;
  currentPath: string;
  onSelect: (path: string) => void;
}) {
  const active = currentPath === node.path;
  return (
    <li className="asset-tree-node">
      <button
        type="button"
        className={`asset-tree-item ${active ? 'is-active' : ''}`}
        onClick={() => onSelect(node.path)}
      >
        📁 {node.name}
      </button>
      {node.children.length > 0 && (
        <ul className="asset-tree-children">
          {node.children.map((child) => (
            <TreeNode key={child.path} node={child} currentPath={currentPath} onSelect={onSelect} />
          ))}
        </ul>
      )}
    </li>
  );
}

export default function AssetBrowser() {
  const dirHandle = useProjectStore((s) => s.dirHandle);
  const refreshAssets = useProjectStore((s) => s.refreshAssets);
  const deleteUnreferencedAssets = useProjectStore((s) => s.deleteUnreferencedAssets);
  const setStatus = useProjectStore((s) => s.setStatus);

  const [visible, setVisible] = useState(readVisibility);
  const [panelHeight, setPanelHeight] = useState(readHeight);
  const [currentPath, setCurrentPath] = useState(ASSETS_ROOT);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [entries, setEntries] = useState<AssetEntry[]>([]);
  const [tree, setTree] = useState<AssetTreeNode[]>([]);
  const [clipboard, setClipboard] = useState<AssetClipboardPayload | null>(null);
  const [undoStack, setUndoStack] = useState<AssetUndoEntry[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [loading, setLoading] = useState(false);

  const bodyRef = useRef<HTMLDivElement>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const resizeRef = useRef<{ startY: number; startH: number } | null>(null);

  const reload = useCallback(async () => {
    if (!dirHandle) {
      setEntries([]);
      setTree([]);
      return;
    }
    setLoading(true);
    try {
      const [list, assetTree] = await Promise.all([
        listAssetDirectory(dirHandle, currentPath),
        buildAssetTree(dirHandle),
      ]);
      setEntries(list);
      setTree(assetTree);
    } catch (e) {
      setStatus(`读取资源失败: ${(e as Error).message}`);
    } finally {
      setLoading(false);
    }
  }, [dirHandle, currentPath, setStatus]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    localStorage.setItem(VISIBILITY_KEY, visible ? '1' : '0');
  }, [visible]);

  useEffect(() => {
    localStorage.setItem(HEIGHT_KEY, String(panelHeight));
  }, [panelHeight]);

  const afterMutation = useCallback(async () => {
    await refreshAssets();
    await reload();
  }, [refreshAssets, reload]);

  const pushUndo = useCallback((entry: AssetUndoEntry) => {
    setUndoStack((stack) => [...stack, entry].slice(-40));
  }, []);

  const handleUndo = useCallback(async () => {
    const entry = undoStack[undoStack.length - 1];
    if (!entry) return;
    try {
      await entry.undo();
      setUndoStack((stack) => stack.slice(0, -1));
      await afterMutation();
      setStatus('已撤销资源操作');
    } catch (e) {
      setStatus(`撤销失败: ${(e as Error).message}`);
    }
  }, [undoStack, afterMutation, setStatus]);

  const handleCopy = useCallback(async () => {
    if (!dirHandle || !selectedPath || selectedPath === ASSETS_ROOT) return;
    const kind = await getAssetEntryKind(dirHandle, selectedPath);
    if (!kind) return;
    setClipboard({ sourcePath: selectedPath, kind, mode: 'copy' });
    setStatus('已复制资源');
  }, [dirHandle, selectedPath, setStatus]);

  const handleCut = useCallback(async () => {
    if (!dirHandle || !selectedPath || selectedPath === ASSETS_ROOT) return;
    const kind = await getAssetEntryKind(dirHandle, selectedPath);
    if (!kind) return;
    setClipboard({ sourcePath: selectedPath, kind, mode: 'cut' });
    setStatus('已剪切资源');
  }, [dirHandle, selectedPath, setStatus]);

  const handlePaste = useCallback(async () => {
    if (!dirHandle || !clipboard) return;
    const targetFolder =
      selectedPath && (await getAssetEntryKind(dirHandle, selectedPath)) === 'directory'
        ? selectedPath
        : currentPath;
    if (!assetsPathUnderRoot(targetFolder)) return;

    try {
      if (clipboard.mode === 'copy') {
        const newPath = await copyAssetEntry(dirHandle, clipboard.sourcePath, targetFolder);
        pushUndo({
          undo: async () => {
            if (!dirHandle) return;
            await deleteAssetEntry(dirHandle, newPath);
          },
        });
        await afterMutation();
        setSelectedPath(newPath);
        setStatus('已粘贴资源');
        return;
      }

      const oldPath = clipboard.sourcePath;
      const newPath = await moveAssetEntry(dirHandle, oldPath, targetFolder);
      pushUndo({
        undo: async () => {
          if (!dirHandle) return;
          await moveAssetEntry(dirHandle, newPath, oldPath.split('/').slice(0, -1).join('/') || ASSETS_ROOT);
        },
      });
      setClipboard(null);
      setSelectedPath(newPath);
      if (currentPath === oldPath) setCurrentPath(targetFolder);
      await afterMutation();
      setStatus('已移动资源');
    } catch (e) {
      setStatus(`粘贴失败: ${(e as Error).message}`);
    }
  }, [dirHandle, clipboard, selectedPath, currentPath, afterMutation, pushUndo, setStatus]);

  const handleImportFiles = useCallback(
    async (files: FileList | File[]) => {
      if (!dirHandle) {
        setStatus('请先关联本地项目目录');
        return;
      }
      const list = Array.from(files);
      if (list.length === 0) return;

      try {
        const grouped = new Map<string, File[]>();
        for (const file of list) {
          const folder = resolveImportTargetFolder(currentPath, file.name);
          const arr = grouped.get(folder) ?? [];
          arr.push(file);
          grouped.set(folder, arr);
        }
        const imported: string[] = [];
        for (const [folder, group] of grouped) {
          imported.push(...(await importFilesToAssetFolder(dirHandle, folder, group)));
        }
        for (const path of imported) {
          pushUndo({
            undo: async () => {
              if (!dirHandle) return;
              await deleteAssetEntry(dirHandle, path);
            },
          });
        }
        await afterMutation();
        setStatus(`已导入 ${imported.length} 个文件`);
        if (imported.length === 1) setSelectedPath(imported[0]);
      } catch (e) {
        setStatus(`导入失败: ${(e as Error).message}`);
      }
    },
    [dirHandle, currentPath, afterMutation, pushUndo, setStatus],
  );

  const handleCreateFolder = useCallback(async () => {
    if (!dirHandle) return;
    const name = window.prompt('新建文件夹名称');
    if (!name?.trim()) return;
    try {
      const path = await createAssetFolder(dirHandle, currentPath, name);
      pushUndo({
        undo: async () => {
          if (!dirHandle) return;
          await deleteAssetEntry(dirHandle, path);
        },
      });
      await afterMutation();
      setCurrentPath(path);
      setStatus(`已创建文件夹: ${path}`);
    } catch (e) {
      setStatus(`创建失败: ${(e as Error).message}`);
    }
  }, [dirHandle, currentPath, afterMutation, pushUndo, setStatus]);

  const handleDelete = useCallback(async () => {
    if (!dirHandle || !selectedPath || selectedPath === ASSETS_ROOT) return;
    const entry = entries.find((e) => e.path === selectedPath);
    const kind = entry?.kind ?? (await getAssetEntryKind(dirHandle, selectedPath));
    const label = kind === 'directory' ? '文件夹（含内容）' : '文件';
    if (!window.confirm(`确定删除${label}？\n${selectedPath}`)) return;

    const { getFileFromProject } = await import('../lib/fileSystem');
    const savedFiles = new Map<string, File>();
    if (kind === 'file') {
      const file = await getFileFromProject(dirHandle, selectedPath);
      if (file) savedFiles.set(selectedPath, file);
    } else if (kind === 'directory') {
      const walk = async (folderPath: string) => {
        const items = await listAssetDirectory(dirHandle, folderPath);
        for (const item of items) {
          if (item.kind === 'directory') {
            await walk(item.path);
          } else {
            const file = await getFileFromProject(dirHandle, item.path);
            if (file) savedFiles.set(item.path, file);
          }
        }
      };
      await walk(selectedPath);
    }

    const deletedPath = selectedPath;
    const parentPath = deletedPath.split('/').slice(0, -1).join('/') || ASSETS_ROOT;

    try {
      await deleteAssetEntry(dirHandle, selectedPath);
      pushUndo({
        undo: async () => {
          if (!dirHandle) return;
          for (const [path, file] of savedFiles) {
            const folder = path.split('/').slice(0, -1).join('/');
            await importFilesToAssetFolder(dirHandle, folder, [file]);
          }
          if (kind === 'directory' && savedFiles.size === 0) {
            await createAssetFolder(dirHandle, parentPath, deletedPath.split('/').pop() ?? 'folder');
          }
        },
      });
      setSelectedPath(null);
      await afterMutation();
      setStatus('已删除资源');
    } catch (e) {
      setStatus(`删除失败: ${(e as Error).message}`);
    }
  }, [dirHandle, selectedPath, entries, afterMutation, pushUndo, setStatus]);

  const handleRename = useCallback(async () => {
    if (!dirHandle || !selectedPath) return;
    const currentName = selectedPath.split('/').pop() ?? '';
    const next = window.prompt('重命名为', currentName);
    if (!next?.trim() || next === currentName) return;
    try {
      const newPath = await renameAssetEntry(dirHandle, selectedPath, next);
      const oldPath = selectedPath;
      pushUndo({
        undo: async () => {
          if (!dirHandle) return;
          await renameAssetEntry(dirHandle, newPath, oldPath.split('/').pop() ?? '');
        },
      });
      setSelectedPath(newPath);
      if (currentPath === selectedPath) setCurrentPath(newPath);
      await afterMutation();
      setStatus(`已重命名为 ${newPath}`);
    } catch (e) {
      setStatus(`重命名失败: ${(e as Error).message}`);
    }
  }, [dirHandle, selectedPath, currentPath, afterMutation, pushUndo, setStatus]);

  useAssetBrowserKeyboard(visible && !!dirHandle, {
    onCopy: () => void handleCopy(),
    onCut: () => void handleCut(),
    onPaste: () => void handlePaste(),
    onUndo: () => void handleUndo(),
    onRename: () => void handleRename(),
    onDelete: () => void handleDelete(),
    canPaste: () => !!clipboard,
    canUndo: () => undoStack.length > 0,
  });

  const openEntry = useCallback(
    (entry: AssetEntry) => {
      if (entry.kind === 'directory') {
        setCurrentPath(entry.path);
        setSelectedPath(null);
        return;
      }
      setSelectedPath(entry.path);
    },
    [],
  );

  const breadcrumbs = currentPath.split('/').filter(Boolean);
  const selectedEntry = entries.find((e) => e.path === selectedPath) ?? null;
  const selectedFile =
    selectedEntry?.kind === 'file'
      ? selectedEntry
      : selectedPath && selectedPath !== currentPath
        ? { path: selectedPath, mediaKind: classifyAssetFile(selectedPath.split('/').pop() ?? '') }
        : null;

  const onResizeStart = (event: React.PointerEvent) => {
    event.preventDefault();
    resizeRef.current = { startY: event.clientY, startH: panelHeight };
    const onMove = (e: PointerEvent) => {
      if (!resizeRef.current) return;
      const delta = resizeRef.current.startY - e.clientY;
      setPanelHeight(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, resizeRef.current.startH + delta)));
    };
    const onUp = () => {
      resizeRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <>
      {visible && (
        <div
          className="asset-browser-resizer"
          role="separator"
          aria-orientation="horizontal"
          aria-label="调整资源面板高度"
          onPointerDown={onResizeStart}
        />
      )}
      <section
        className={`asset-browser ${visible ? '' : 'is-collapsed'}`}
        style={visible ? { height: panelHeight } : undefined}
      >
        <header className="asset-browser-toolbar">
          <button
            type="button"
            className="btn btn-sm asset-browser-toggle"
            onClick={() => setVisible((v) => !v)}
            title={visible ? '隐藏资源面板' : '显示资源面板'}
          >
            {visible ? '▾ 资源' : '▸ 资源'}
          </button>
          {visible && (
            <>
              <nav className="asset-breadcrumbs" aria-label="资源路径">
                <button type="button" className="asset-crumb" onClick={() => setCurrentPath(ASSETS_ROOT)}>
                  Assets
                </button>
                {breadcrumbs.slice(1).map((part, index) => {
                  const path = breadcrumbs.slice(0, index + 2).join('/');
                  return (
                    <span key={path} className="asset-crumb-wrap">
                      <span className="asset-crumb-sep">/</span>
                      <button type="button" className="asset-crumb" onClick={() => setCurrentPath(path)}>
                        {part}
                      </button>
                    </span>
                  );
                })}
              </nav>
              <div className="asset-browser-actions">
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={!dirHandle}
                  onClick={() => fileInputRef.current?.click()}
                >
                  导入
                </button>
                <button type="button" className="btn btn-sm" disabled={!dirHandle} onClick={() => void handleCreateFolder()}>
                  新建文件夹
                </button>
                <button type="button" className="btn btn-sm" disabled={!selectedPath} onClick={() => void handleRename()}>
                  重命名
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  disabled={!selectedPath || selectedPath === ASSETS_ROOT}
                  onClick={() => void handleDelete()}
                >
                  删除
                </button>
                <button type="button" className="btn btn-sm" disabled={!dirHandle} onClick={() => void reload()}>
                  刷新
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  disabled={!dirHandle}
                  title="删除项目中未引用的 Assets 文件"
                  onClick={() =>
                    void deleteUnreferencedAssets().then(() => {
                      void reload();
                    })
                  }
                >
                  删除未引用
                </button>
                <span className="asset-browser-hint">Ctrl+Z/C/V/X · F2 重命名 · Del 删除</span>
              </div>
            </>
          )}
        </header>

        {visible && (
          <div
            ref={bodyRef}
            className={`asset-browser-body ${dragOver ? 'is-drag-over' : ''}`}
            tabIndex={0}
            onPointerDown={() => bodyRef.current?.focus()}
            onDragOver={(e) => {
              if (!dirHandle) return;
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (e.dataTransfer.files?.length) void handleImportFiles(e.dataTransfer.files);
            }}
          >
            {!dirHandle ? (
              <div className="asset-browser-empty">请先「新建项目」或「打开项目」以管理 Assets 资源</div>
            ) : (
              <>
                <aside className="asset-tree-panel">
                  <ul className="asset-tree-root">
                    <li className="asset-tree-node">
                      <button
                        type="button"
                        className={`asset-tree-item ${currentPath === ASSETS_ROOT ? 'is-active' : ''}`}
                        onClick={() => setCurrentPath(ASSETS_ROOT)}
                      >
                        📁 Assets
                      </button>
                    </li>
                    {tree.map((node) => (
                      <TreeNode key={node.path} node={node} currentPath={currentPath} onSelect={setCurrentPath} />
                    ))}
                  </ul>
                  {tree.length === 0 && <div className="asset-tree-empty">暂无子文件夹</div>}
                </aside>
                <div className="asset-grid-panel">
                  {loading ? (
                    <div className="asset-browser-empty">加载中…</div>
                  ) : entries.length === 0 ? (
                    <div className="asset-browser-empty">
                      此文件夹为空 · 拖入文件或点击「导入」
                    </div>
                  ) : (
                    <div className="asset-grid">
                      {entries.map((entry) => {
                        const selected = selectedPath === entry.path;
                        return (
                          <button
                            key={entry.path}
                            type="button"
                            className={`asset-grid-item ${selected ? 'is-selected' : ''}`}
                            onClick={() => setSelectedPath(entry.path)}
                            onDoubleClick={() => openEntry(entry)}
                          >
                            <span className="asset-grid-icon">{mediaIcon(entry.mediaKind, entry.kind === 'directory')}</span>
                            <span className="asset-grid-name" title={entry.name}>
                              {entry.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                <aside className="asset-preview-panel">
                  {selectedFile ? (
                    <>
                      <div className="asset-preview-path" title={selectedFile.path}>
                        {selectedFile.path}
                      </div>
                      <AssetPreview path={selectedFile.path} mediaKind={selectedFile.mediaKind} />
                    </>
                  ) : (
                    <div className="asset-preview-empty">选择文件以预览</div>
                  )}
                </aside>
              </>
            )}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) void handleImportFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </section>
    </>
  );
}
