/**
 * 赤心画布 · 服务器端课程目录句柄
 *
 * 实现 ProjectDirHandle 接口，底层走课程 API（/api/courses），
 * 让编排端的 loadProjectState / saveProject / 媒体预览等逻辑零改动。
 *
 * 媒体文件不下载到本地：句柄带 baseUrl 属性，fileSystem.createObjectUrl
 * 检测到后直接返回 HTTP URL（nginx 静态服务，支持 Range 流式播放）。
 */
import type { AssetIndex, FmvProject } from '../types/project';
import type { ProjectDirHandle, ProjectFileHandle } from './fileSystem';
import { ASSETS_ROOT, PROJECT_FILE } from '../types/project';

async function apiGet(path: string): Promise<unknown> {
  const res = await fetch(path, { cache: 'no-store' });
  if (!res.ok) throw new Error(`课程服务错误 ${res.status}: ${path}`);
  return res.json();
}

export interface ServerCourse {
  name: string;
  projectName: string;
  nodes: number;
  version: string;
  counts: { video: number; image: number; audio: number; text: number; other: number };
  fileCount: number;
}

/** 列出服务器上的课程 */
export async function listServerCourses(): Promise<ServerCourse[]> {
  const r = (await apiGet('/api/courses')) as { data: ServerCourse[] };
  return r.data ?? [];
}

interface RemoteFileHandle extends ProjectFileHandle {
  baseUrl?: string;
  remotePath?: string;
}

interface RemoteDirHandle extends ProjectDirHandle {
  baseUrl?: string;
  remotePath?: string;
}

function makeFileHandle(name: string, remotePath: string, baseUrl: string): RemoteFileHandle {
  return {
    kind: 'file',
    name,
    baseUrl,
    remotePath,
    getFile: async () => {
      // 对媒体文件：不下载内容，返回带 url 的占位 File，createObjectUrl 会优先用 baseUrl
      const res = await fetch(`${baseUrl}/${encodeURI(remotePath)}`, { cache: 'no-store' });
      const buf = await res.arrayBuffer();
      return new File([buf], name);
    },
    createWritable: async () => {
      const chunks: (Blob | BufferSource | string)[] = [];
      return {
        write: async (data: Blob | BufferSource | string) => { chunks.push(data); },
        close: async () => {
          let body = '';
          for (const c of chunks) {
            if (typeof c === 'string') body += c;
            else body += await new Blob([c as BlobPart]).text();
          }
          const res = await fetch(
            `/api/courses/${encodeURIComponent(courseNameOf(baseUrl))}/file?path=${encodeURIComponent(remotePath)}`,
            { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body },
          );
          if (!res.ok) throw new Error(`保存失败 ${res.status}`);
        },
      };
    },
  } as RemoteFileHandle;
}

/** 从 baseUrl 反解课程名：/courses/<name> */
function courseNameOf(baseUrl: string): string {
  const parts = baseUrl.split('/courses/');
  return parts[1] ? decodeURIComponent(parts[1].split('/')[0]) : '';
}

async function listDir(courseName: string, rel: string): Promise<Array<{ kind: string; name: string; path: string }>> {
  const url = `/api/courses/${encodeURIComponent(courseName)}/list?path=${encodeURIComponent(rel)}`;
  const r = (await apiGet(url)) as { data: Array<{ kind: string; name: string; path: string }> };
  return r.data ?? [];
}

function makeDirHandle(courseName: string, name: string, rel: string, baseUrl: string): RemoteDirHandle {
  const handle: RemoteDirHandle = {
    name,
    kind: 'directory',
    baseUrl,
    remotePath: rel,
    getDirectoryHandle: async (subName: string) => {
      const subRel = rel ? `${rel}/${subName}` : subName;
      return makeDirHandle(courseName, subName, subRel, baseUrl);
    },
    getFileHandle: async (fileName: string) => {
      const fileRel = rel ? `${rel}/${fileName}` : fileName;
      return makeFileHandle(fileName, fileRel, baseUrl);
    },
    removeEntry: async () => { throw new Error('服务器课程为只读，不支持删除'); },
    values: async function* () {
      const entries = await listDir(courseName, rel);
      for (const e of entries) {
        yield { kind: e.kind as 'file' | 'directory', name: e.name };
      }
    },
  };
  return handle;
}

/** 扫描 Assets 目录生成 AssetIndex（结构与 fileSystem.scanProjectAssets 一致） */
function toAssetIndex(courseName: string): Promise<AssetIndex> {
  // 复用 tree 接口一次拿全量，避免多次请求
  return apiGet(`/api/courses/${encodeURIComponent(courseName)}/tree`).then((raw) => {
    const list = (raw as { data: Array<{ kind: string; path: string; type: string }> }).data ?? [];
    const index: AssetIndex = { videos: [], images: [], texts: [], audio: [] };
    for (const e of list) {
      if (e.kind !== 'file') continue;
      if (!e.path.startsWith(`${ASSETS_ROOT}/`)) continue;
      const p = e.path.replace(/^\/+/, '');
      if (e.type === 'video') index.videos.push(p);
      else if (e.type === 'image') index.images.push(p);
      else if (e.type === 'text') index.texts.push(p);
      else if (e.type === 'audio') index.audio.push(p);
    }
    for (const k of Object.keys(index) as (keyof AssetIndex)[]) index[k].sort();
    return index;
  });
}

/** 打开服务器课程，返回与 openProjectDirectory 完全相同的结果 */
export async function openServerCourse(courseName: string): Promise<{
  handle: ProjectDirHandle;
  project: FmvProject;
  assets: AssetIndex;
}> {
  const baseUrl = `/courses/${encodeURIComponent(courseName)}`;
  const handle = makeDirHandle(courseName, courseName, '', baseUrl);

  // 读 project.fmvmaker.json
  const r = (await apiGet(
    `/api/courses/${encodeURIComponent(courseName)}/file?path=${encodeURIComponent(PROJECT_FILE)}`,
  )) as { data: string };
  const project = JSON.parse(r.data) as FmvProject;
  if (!project.projectName) project.projectName = courseName;

  const assets = await toAssetIndex(courseName);
  return { handle, project, assets };
}
