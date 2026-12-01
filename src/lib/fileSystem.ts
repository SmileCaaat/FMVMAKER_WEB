import type { AssetIndex, FmvProject } from '../types/project';
import {
  ASSET_FOLDERS,
  ASSETS_ROOT,
  PROJECT_FILE,
  createEmptyProject,
} from '../types/project';

/** Minimal handle type for File System Access API (Chrome/Edge) */
export interface ProjectDirHandle {
  name: string;
  kind: 'directory';
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<ProjectDirHandle>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<ProjectFileHandle>;
  removeEntry(name: string, options?: { recursive?: boolean }): Promise<void>;
  move?: (newName: string) => Promise<void>;
  values(): AsyncIterable<{ kind: 'file' | 'directory'; name: string }>;
}

export interface ProjectFileHandle {
  kind: 'file';
  getFile(): Promise<File>;
  createWritable(): Promise<{ write(data: Blob | BufferSource | string): Promise<void>; close(): Promise<void> }>;
  move?: (newName: string) => Promise<void>;
}

const VIDEO_EXT = new Set(['.mp4', '.webm', '.ogg', '.mov']);
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg']);
const TEXT_EXT = new Set(['.txt', '.md', '.json']);
const AUDIO_EXT = new Set(['.wav', '.mp3', '.ogg', '.m4a']);

function ext(name: string): string {
  const i = name.lastIndexOf('.');
  return i >= 0 ? name.slice(i).toLowerCase() : '';
}

function mergeUnique(...lists: string[][]): string[] {
  return [...new Set(lists.flat())].sort();
}

function emptyAssetIndex(): AssetIndex {
  return { videos: [], images: [], texts: [], audio: [] };
}

async function scanFolderRecursive(
  dir: ProjectDirHandle,
  prefix: string,
  exts: Set<string>,
): Promise<string[]> {
  const results: string[] = [];
  for await (const entry of dir.values()) {
    if (entry.kind === 'directory') {
      const sub = await dir.getDirectoryHandle(entry.name);
      results.push(...(await scanFolderRecursive(sub, `${prefix}/${entry.name}`, exts)));
      continue;
    }
    if (entry.kind === 'file' && exts.has(ext(entry.name))) {
      results.push(`${prefix}/${entry.name}`);
    }
  }
  return results.sort();
}

async function scanDirectoryLegacy(dir: ProjectDirHandle, prefix = ''): Promise<AssetIndex> {
  const index = emptyAssetIndex();

  for await (const entry of dir.values()) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.kind === 'directory') {
      if (path === ASSETS_ROOT || path.startsWith(`${ASSETS_ROOT}/`)) continue;
      const sub = await scanDirectoryLegacy(await dir.getDirectoryHandle(entry.name), path);
      index.videos.push(...sub.videos);
      index.images.push(...sub.images);
      index.texts.push(...sub.texts);
      index.audio.push(...sub.audio);
      continue;
    }
    const e = ext(entry.name);
    if (VIDEO_EXT.has(e)) index.videos.push(path);
    else if (IMAGE_EXT.has(e)) index.images.push(path);
    else if (TEXT_EXT.has(e)) index.texts.push(path);
    else if (AUDIO_EXT.has(e)) index.audio.push(path);
  }

  index.videos.sort();
  index.images.sort();
  index.texts.sort();
  index.audio.sort();
  return index;
}

async function scanStructuredAssets(root: ProjectDirHandle): Promise<AssetIndex> {
  const index = emptyAssetIndex();
  try {
    const assets = await root.getDirectoryHandle(ASSETS_ROOT);
    try {
      index.videos = await scanFolderRecursive(
        await assets.getDirectoryHandle('video'),
        ASSET_FOLDERS.video,
        VIDEO_EXT,
      );
    } catch {
      /* folder may not exist yet */
    }
    try {
      index.images = await scanFolderRecursive(
        await assets.getDirectoryHandle('image'),
        ASSET_FOLDERS.image,
        IMAGE_EXT,
      );
    } catch {
      /* folder may not exist yet */
    }
    try {
      index.texts = await scanFolderRecursive(
        await assets.getDirectoryHandle('text'),
        ASSET_FOLDERS.text,
        TEXT_EXT,
      );
    } catch {
      /* folder may not exist yet */
    }
    try {
      index.audio = await scanFolderRecursive(
        await assets.getDirectoryHandle('audio'),
        ASSET_FOLDERS.audio,
        AUDIO_EXT,
      );
    } catch {
      /* folder may not exist yet */
    }
  } catch {
    /* Assets root may not exist yet */
  }
  return index;
}

export async function scanProjectAssets(root: ProjectDirHandle): Promise<AssetIndex> {
  const structured = await scanStructuredAssets(root);
  const legacy = await scanDirectoryLegacy(root);
  return {
    videos: mergeUnique(structured.videos, legacy.videos),
    images: mergeUnique(structured.images, legacy.images),
    texts: mergeUnique(structured.texts, legacy.texts),
    audio: mergeUnique(structured.audio, legacy.audio),
  };
}

export async function ensureProjectStructure(root: ProjectDirHandle): Promise<void> {
  const assets = await root.getDirectoryHandle(ASSETS_ROOT, { create: true });
  await assets.getDirectoryHandle('video', { create: true });
  await assets.getDirectoryHandle('image', { create: true });
  await assets.getDirectoryHandle('text', { create: true });
  await assets.getDirectoryHandle('audio', { create: true });
}

async function pickDirectory(): Promise<ProjectDirHandle> {
  const w = window as Window & {
    showDirectoryPicker?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<ProjectDirHandle>;
  };
  if (!w.showDirectoryPicker) {
    throw new Error('File System Access API 不可用，请使用 Chrome 或 Edge 桌面版');
  }
  return w.showDirectoryPicker({ mode: 'readwrite' });
}

export function isFileSystemAccessSupported(): boolean {
  return 'showDirectoryPicker' in window;
}

async function readOrCreateProject(handle: ProjectDirHandle, projectName?: string): Promise<FmvProject> {
  try {
    const fileHandle = await handle.getFileHandle(PROJECT_FILE);
    const file = await fileHandle.getFile();
    return JSON.parse(await file.text()) as FmvProject;
  } catch {
    return createEmptyProject(projectName?.trim() || handle.name);
  }
}

export async function createNewProjectOnDisk(projectName: string): Promise<{
  handle: ProjectDirHandle;
  project: FmvProject;
  assets: AssetIndex;
}> {
  const handle = await pickDirectory();
  await ensureProjectStructure(handle);
  const project = createEmptyProject(projectName.trim() || handle.name);
  await writeProjectFile(handle, project);
  const assets = await scanProjectAssets(handle);
  return { handle, project, assets };
}

export async function openProjectDirectory(): Promise<{
  handle: ProjectDirHandle;
  project: FmvProject;
  assets: AssetIndex;
}> {
  const handle = await pickDirectory();
  await ensureProjectStructure(handle);
  const project = await readOrCreateProject(handle);
  if (!project.projectName) project.projectName = handle.name;
  const assets = await scanProjectAssets(handle);
  return { handle, project, assets };
}

export async function saveProjectToDirectory(
  handle: ProjectDirHandle,
  project: FmvProject,
): Promise<{ ok: boolean; assets: AssetIndex }> {
  await ensureProjectStructure(handle);
  const ok = await writeProjectFile(handle, project);
  const assets = await scanProjectAssets(handle);
  return { ok, assets };
}

export async function pickProjectDirectory(): Promise<ProjectDirHandle> {
  const handle = await pickDirectory();
  await ensureProjectStructure(handle);
  return handle;
}

export async function writeProjectFile(handle: ProjectDirHandle, project: FmvProject): Promise<boolean> {
  try {
    const fileHandle = await handle.getFileHandle(PROJECT_FILE, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(JSON.stringify(project, null, 2));
    await writable.close();
    return true;
  } catch {
    return false;
  }
}

export function downloadProjectJson(project: FmvProject): void {
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = PROJECT_FILE;
  a.click();
  URL.revokeObjectURL(url);
}

export async function getFileFromProject(
  root: ProjectDirHandle,
  relativePath: string,
): Promise<File | null> {
  try {
    const parts = relativePath.split('/').filter(Boolean);
    let dir = root;
    for (let i = 0; i < parts.length - 1; i++) {
      dir = await dir.getDirectoryHandle(parts[i]);
    }
    const fh = await dir.getFileHandle(parts[parts.length - 1]);
    return fh.getFile();
  } catch {
    return null;
  }
}

export async function createObjectUrl(
  root: ProjectDirHandle,
  relativePath: string,
): Promise<string | null> {
  // 服务器端课程：媒体走 HTTP 静态服务（支持 Range 流式播放），不下载到内存
  const remoteBase = (root as ProjectDirHandle & { baseUrl?: string }).baseUrl;
  if (remoteBase) {
    return `${remoteBase}/${relativePath.split('/').map(encodeURIComponent).join('/')}`;
  }
  const file = await getFileFromProject(root, relativePath);
  if (!file) return null;
  return URL.createObjectURL(file);
}

async function walkDirectoryFiles(
  dir: ProjectDirHandle,
  prefix: string,
  output: Map<string, File>,
): Promise<void> {
  for await (const entry of dir.values()) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.kind === 'directory') {
      await walkDirectoryFiles(await dir.getDirectoryHandle(entry.name), path, output);
      continue;
    }
    const fileHandle = await dir.getFileHandle(entry.name);
    output.set(path, await fileHandle.getFile());
  }
}

/** Collect every file under Assets/ for packaging. */
export async function collectAllAssetFiles(root: ProjectDirHandle): Promise<Map<string, File>> {
  const files = new Map<string, File>();
  try {
    const assets = await root.getDirectoryHandle(ASSETS_ROOT);
    await walkDirectoryFiles(assets, ASSETS_ROOT, files);
  } catch {
    /* Assets folder may be empty */
  }
  return files;
}

export { scanProjectAssets as scanDirectory };
