import type { ProjectDirHandle, ProjectFileHandle } from './fileSystem';
import { ASSETS_ROOT } from '../types/project';

export type AssetMediaKind = 'video' | 'image' | 'text' | 'audio' | 'unknown';

export interface AssetEntry {
  name: string;
  path: string;
  kind: 'file' | 'directory';
  mediaKind?: AssetMediaKind;
}

const VIDEO_EXT = new Set(['.mp4', '.webm', '.ogg', '.mov']);
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg']);
const TEXT_EXT = new Set(['.txt', '.md', '.json']);
const AUDIO_EXT = new Set(['.wav', '.mp3', '.ogg', '.m4a']);

function fileExt(name: string): string {
  const i = name.lastIndexOf('.');
  return i >= 0 ? name.slice(i).toLowerCase() : '';
}

export function classifyAssetFile(name: string): AssetMediaKind {
  const e = fileExt(name);
  if (VIDEO_EXT.has(e)) return 'video';
  if (IMAGE_EXT.has(e)) return 'image';
  if (TEXT_EXT.has(e)) return 'text';
  if (AUDIO_EXT.has(e)) return 'audio';
  return 'unknown';
}

export function isValidEntryName(name: string): boolean {
  const trimmed = name.trim();
  return trimmed.length > 0 && !trimmed.includes('/') && !trimmed.includes('\\') && trimmed !== '.' && trimmed !== '..';
}

export function assetsPathUnderRoot(relativePath: string): boolean {
  const normalized = relativePath.replace(/\\/g, '/').replace(/\/+$/, '');
  return normalized === ASSETS_ROOT || normalized.startsWith(`${ASSETS_ROOT}/`);
}

export async function getDirectoryHandleAtPath(
  root: ProjectDirHandle,
  relativePath: string,
): Promise<ProjectDirHandle | null> {
  if (!relativePath) return root;
  const parts = relativePath.split('/').filter(Boolean);
  let dir = root;
  try {
    for (const part of parts) {
      dir = await dir.getDirectoryHandle(part);
    }
    return dir;
  } catch {
    return null;
  }
}

export async function listAssetDirectory(root: ProjectDirHandle, relativePath: string): Promise<AssetEntry[]> {
  const dir = await getDirectoryHandleAtPath(root, relativePath);
  if (!dir) return [];

  const entries: AssetEntry[] = [];
  for await (const entry of dir.values()) {
    const path = relativePath ? `${relativePath}/${entry.name}` : entry.name;
    if (entry.kind === 'directory') {
      entries.push({ name: entry.name, path, kind: 'directory' });
      continue;
    }
    entries.push({
      name: entry.name,
      path,
      kind: 'file',
      mediaKind: classifyAssetFile(entry.name),
    });
  }

  entries.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'directory' ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  });
  return entries;
}

export interface AssetClipboardPayload {
  sourcePath: string;
  kind: 'file' | 'directory';
  mode: 'copy' | 'cut';
}

export interface AssetTreeNode {
  name: string;
  path: string;
  children: AssetTreeNode[];
}

export async function getAssetEntryKind(
  root: ProjectDirHandle,
  relativePath: string,
): Promise<'file' | 'directory' | null> {
  if (!assetsPathUnderRoot(relativePath) || relativePath === ASSETS_ROOT) {
    return relativePath === ASSETS_ROOT ? 'directory' : null;
  }
  const parts = relativePath.split('/').filter(Boolean);
  const name = parts.pop();
  if (!name) return null;
  const parentPath = parts.join('/');
  const parent = await getDirectoryHandleAtPath(root, parentPath);
  if (!parent) return null;
  try {
    await parent.getDirectoryHandle(name);
    return 'directory';
  } catch {
    try {
      await parent.getFileHandle(name);
      return 'file';
    } catch {
      return null;
    }
  }
}

export async function buildAssetTree(root: ProjectDirHandle): Promise<AssetTreeNode[]> {
  const assetsDir = await getDirectoryHandleAtPath(root, ASSETS_ROOT);
  if (!assetsDir) return [];

  async function walkDir(relativePath: string, name: string): Promise<AssetTreeNode> {
    const dir = await getDirectoryHandleAtPath(root, relativePath);
    const children: AssetTreeNode[] = [];
    if (dir) {
      for await (const entry of dir.values()) {
        if (entry.kind !== 'directory') continue;
        if (entry.name === ASSETS_ROOT) continue;
        const childPath = `${relativePath}/${entry.name}`;
        children.push(await walkDir(childPath, entry.name));
      }
      children.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    }
    return { name, path: relativePath, children };
  }

  const nodes: AssetTreeNode[] = [];
  for await (const entry of assetsDir.values()) {
    if (entry.kind !== 'directory') continue;
    if (entry.name === ASSETS_ROOT) continue;
    nodes.push(await walkDir(`${ASSETS_ROOT}/${entry.name}`, entry.name));
  }
  return nodes.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

function uniqueImportName(existing: Set<string>, fileName: string): string {
  if (!existing.has(fileName)) return fileName;
  const dot = fileName.lastIndexOf('.');
  const base = dot >= 0 ? fileName.slice(0, dot) : fileName;
  const ext = dot >= 0 ? fileName.slice(dot) : '';
  let i = 1;
  while (existing.has(`${base}_${i}${ext}`)) i += 1;
  return `${base}_${i}${ext}`;
}

async function writeFileAtPath(root: ProjectDirHandle, relativePath: string, file: File | Blob): Promise<void> {
  const parts = relativePath.split('/').filter(Boolean);
  let dir = root;
  for (let i = 0; i < parts.length - 1; i++) {
    dir = await dir.getDirectoryHandle(parts[i], { create: true });
  }
  const fileHandle = await dir.getFileHandle(parts[parts.length - 1], { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(file);
  await writable.close();
}

export function resolveImportTargetFolder(currentPath: string, fileName: string): string {
  if (currentPath !== ASSETS_ROOT) return currentPath;
  const kind = classifyAssetFile(fileName);
  switch (kind) {
    case 'video':
      return `${ASSETS_ROOT}/video`;
    case 'image':
      return `${ASSETS_ROOT}/image`;
    case 'text':
      return `${ASSETS_ROOT}/text`;
    case 'audio':
      return `${ASSETS_ROOT}/audio`;
    default:
      return `${ASSETS_ROOT}/image`;
  }
}

export async function importFilesToAssetFolder(
  root: ProjectDirHandle,
  targetFolderPath: string,
  files: File[],
): Promise<string[]> {
  if (!assetsPathUnderRoot(targetFolderPath)) {
    throw new Error('只能导入到 Assets 目录下');
  }

  const dir = await getDirectoryHandleAtPath(root, targetFolderPath);
  if (!dir) throw new Error('目标文件夹不存在');

  const existing = new Set<string>();
  for await (const entry of dir.values()) {
    if (entry.kind === 'file') existing.add(entry.name);
  }

  const imported: string[] = [];
  for (const file of files) {
    const name = uniqueImportName(existing, file.name);
    existing.add(name);
    const path = `${targetFolderPath}/${name}`;
    await writeFileAtPath(root, path, file);
    imported.push(path);
  }
  return imported;
}

export async function createAssetFolder(
  root: ProjectDirHandle,
  parentPath: string,
  folderName: string,
): Promise<string> {
  const trimmed = folderName.trim();
  if (!isValidEntryName(trimmed)) throw new Error('文件夹名称无效');
  if (!assetsPathUnderRoot(parentPath)) throw new Error('只能在 Assets 下创建文件夹');

  const parent = await getDirectoryHandleAtPath(root, parentPath);
  if (!parent) throw new Error('父文件夹不存在');

  await parent.getDirectoryHandle(trimmed, { create: true });
  return `${parentPath}/${trimmed}`;
}

export async function deleteAssetEntry(root: ProjectDirHandle, relativePath: string): Promise<void> {
  if (relativePath === ASSETS_ROOT) throw new Error('不能删除 Assets 根目录');
  if (!assetsPathUnderRoot(relativePath)) throw new Error('路径无效');

  const parts = relativePath.split('/').filter(Boolean);
  const name = parts.pop();
  if (!name) throw new Error('路径无效');
  const parentPath = parts.join('/');
  const parent = await getDirectoryHandleAtPath(root, parentPath);
  if (!parent) throw new Error('父文件夹不存在');

  await parent.removeEntry(name, { recursive: true });
}

export async function renameAssetEntry(
  root: ProjectDirHandle,
  relativePath: string,
  newName: string,
): Promise<string> {
  const trimmed = newName.trim();
  if (!isValidEntryName(trimmed)) throw new Error('名称无效');
  if (relativePath === ASSETS_ROOT) throw new Error('不能重命名 Assets 根目录');
  if (!assetsPathUnderRoot(relativePath)) throw new Error('路径无效');

  const parts = relativePath.split('/').filter(Boolean);
  const oldName = parts.pop();
  if (!oldName) throw new Error('路径无效');
  const parentPath = parts.join('/');
  const parent = await getDirectoryHandleAtPath(root, parentPath);
  if (!parent) throw new Error('父文件夹不存在');

  let entryHandle: ProjectDirHandle | ProjectFileHandle;
  try {
    entryHandle = await parent.getDirectoryHandle(oldName);
  } catch {
    entryHandle = await parent.getFileHandle(oldName);
  }

  if ('move' in entryHandle && typeof entryHandle.move === 'function') {
    await entryHandle.move(trimmed);
  } else if ('getFile' in entryHandle) {
    const file = await entryHandle.getFile();
    await writeFileAtPath(root, parentPath ? `${parentPath}/${trimmed}` : trimmed, file);
    await parent.removeEntry(oldName);
  } else {
    throw new Error('当前浏览器不支持重命名该文件夹，请手动在资源管理器中操作');
  }

  return parentPath ? `${parentPath}/${trimmed}` : trimmed;
}

async function copyFileEntry(root: ProjectDirHandle, sourcePath: string, targetFolderPath: string): Promise<string> {
  const { getFileFromProject } = await import('./fileSystem');
  const file = await getFileFromProject(root, sourcePath);
  if (!file) throw new Error('源文件不存在');

  const dir = await getDirectoryHandleAtPath(root, targetFolderPath);
  if (!dir) throw new Error('目标文件夹不存在');

  const existing = new Set<string>();
  for await (const entry of dir.values()) {
    existing.add(entry.name);
  }
  const name = uniqueImportName(existing, sourcePath.split('/').pop() ?? file.name);
  const destPath = `${targetFolderPath}/${name}`;
  await writeFileAtPath(root, destPath, file);
  return destPath;
}

async function copyDirectoryEntry(
  root: ProjectDirHandle,
  sourcePath: string,
  targetFolderPath: string,
): Promise<string> {
  const folderName = sourcePath.split('/').pop() ?? 'folder';
  const parent = await getDirectoryHandleAtPath(root, targetFolderPath);
  if (!parent) throw new Error('目标文件夹不存在');

  const existing = new Set<string>();
  for await (const entry of parent.values()) {
    existing.add(entry.name);
  }
  const name = uniqueImportName(existing, folderName);
  const destPath = `${targetFolderPath}/${name}`;
  await createAssetFolder(root, targetFolderPath, name);

  const children = await listAssetDirectory(root, sourcePath);
  for (const child of children) {
    if (child.kind === 'directory') {
      await copyDirectoryEntry(root, child.path, destPath);
    } else {
      await copyFileEntry(root, child.path, destPath);
    }
  }
  return destPath;
}

export async function copyAssetEntry(
  root: ProjectDirHandle,
  sourcePath: string,
  targetFolderPath: string,
): Promise<string> {
  if (sourcePath === ASSETS_ROOT) throw new Error('不能复制 Assets 根目录');
  if (!assetsPathUnderRoot(targetFolderPath)) throw new Error('只能粘贴到 Assets 目录下');

  const kind = await getAssetEntryKind(root, sourcePath);
  if (kind === 'directory') return copyDirectoryEntry(root, sourcePath, targetFolderPath);
  if (kind === 'file') return copyFileEntry(root, sourcePath, targetFolderPath);
  throw new Error('源资源不存在');
}

export async function moveAssetEntry(
  root: ProjectDirHandle,
  sourcePath: string,
  targetFolderPath: string,
): Promise<string> {
  if (targetFolderPath === sourcePath || targetFolderPath.startsWith(`${sourcePath}/`)) {
    throw new Error('不能移动到自身或子文件夹内');
  }
  const newPath = await copyAssetEntry(root, sourcePath, targetFolderPath);
  await deleteAssetEntry(root, sourcePath);
  return newPath;
}
