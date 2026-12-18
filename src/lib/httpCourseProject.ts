/**
 * 赤心画布 · HTTP 课程目录句柄（服务器课程 / 本地课程共用）
 *
 * 把「课程 API + 媒体静态服务」抽象成 ProjectDirHandle，
 * 让编排端的 loadProjectState / saveProject / 媒体预览等逻辑零改动。
 *
 * 媒体文件不下载到内存：句柄带 baseUrl，fileSystem.createObjectUrl
 * 检测到后直接返回 HTTP URL（支持 Range 流式播放）。
 */
import type { AssetIndex, FmvProject } from '../types/project';
import type { ProjectDirHandle, ProjectFileHandle } from './fileSystem';
import { ASSETS_ROOT, PROJECT_FILE } from '../types/project';

export interface HttpCourseSummary {
  name: string;
  projectName: string;
  nodes: number;
  version?: string;
  counts?: { video: number; image: number; audio: number; text: number; other: number };
  fileCount?: number;
}

export interface HttpCourseSource {
  /** 列表 / 读写 API 前缀，如 /api/courses、/api/local-courses */
  apiBase: string;
  /** 媒体静态前缀（视频走 HTTP，支持 Range） */
  mediaBase: (courseName: string) => string;
  /** 只读课程（服务器课程）不允许删除 */
  readOnly?: boolean;
}

async function apiGet(path: string): Promise<unknown> {
  const res = await fetch(path, { cache: 'no-store' });
  if (!res.ok) throw new Error(`课程服务错误 ${res.status}: ${path}`);
  return res.json();
}

function courseApi(source: HttpCourseSource, name: string, action: string, query?: string): string {
  const base = `${source.apiBase}/${encodeURIComponent(name)}/${action}`;
  return query ? `${base}?${query}` : base;
}

async function apiWrite(path: string, method: string): Promise<void> {
  const res = await fetch(path, { method });
  if (!res.ok) throw new Error(`操作失败 ${res.status}`);
}

/** 列出课程 */
export async function listCourses(source: HttpCourseSource): Promise<HttpCourseSummary[]> {
  const r = (await apiGet(source.apiBase)) as { data?: HttpCourseSummary[]; error?: string };
  if (r.error) throw new Error(r.error);
  return r.data ?? [];
}

interface RemoteFileHandle extends ProjectFileHandle {
  baseUrl?: string;
  remotePath?: string;
}

function makeFileHandle(
  source: HttpCourseSource,
  courseName: string,
  fileName: string,
  remotePath: string,
  baseUrl: string,
): RemoteFileHandle {
  return {
    kind: 'file',
    name: fileName,
    baseUrl,
    remotePath,
    getFile: async () => {
      if (remotePath === PROJECT_FILE) {
        const r = await apiGet(courseApi(source, courseName, 'file', `path=${encodeURIComponent(remotePath)}`)) as { data:string };
        return new File([r.data], fileName, { type:'application/json' });
      }
      // 对媒体文件：不下载内容，返回带 url 的占位 File，createObjectUrl 会优先用 baseUrl
      const res = await fetch(`${baseUrl}/${encodeURI(remotePath)}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`读取失败 ${res.status} · ${remotePath}`);
      const buf = await res.arrayBuffer();
      return new File([buf], fileName);
    },
    createWritable: async () => {
      const chunks: (Blob | BufferSource | string)[] = [];
      return {
        write: async (data: Blob | BufferSource | string) => {
          chunks.push(data);
        },
        close: async () => {
          let body = '';
          for (const c of chunks) {
            if (typeof c === 'string') body += c;
            else body += await new Blob([c as BlobPart]).text();
          }
          const res = await fetch(courseApi(source, courseName, 'file', `path=${encodeURIComponent(remotePath)}`), {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body,
          });
          if (!res.ok) throw new Error(`保存失败 ${res.status}`);
        },
      };
    },
    move: source.readOnly
      ? undefined
      : async (newName: string) => {
          const parent = remotePath.includes('/') ? remotePath.slice(0, remotePath.lastIndexOf('/')) : '';
          const to = parent ? `${parent}/${newName}` : newName;
          await apiWrite(
            courseApi(source, courseName, 'rename', `path=${encodeURIComponent(remotePath)}&to=${encodeURIComponent(to)}`),
            'POST',
          );
        },
  } as RemoteFileHandle;
}

async function listDir(
  source: HttpCourseSource,
  courseName: string,
  rel: string,
): Promise<Array<{ kind: string; name: string; path: string }>> {
  const r = (await apiGet(courseApi(source, courseName, 'list', `path=${encodeURIComponent(rel)}`))) as {
    data?: Array<{ kind: string; name: string; path: string }>;
  };
  return r.data ?? [];
}

function makeDirHandle(
  source: HttpCourseSource,
  courseName: string,
  name: string,
  rel: string,
  baseUrl: string,
): ProjectDirHandle {
  return {
    name,
    kind: 'directory',
    baseUrl,
    remotePath: rel,
    getDirectoryHandle: async (subName: string, options?: { create?: boolean }) => {
      const subRel = rel ? `${rel}/${subName}` : subName;
      if (options?.create && !source.readOnly) {
        await apiWrite(courseApi(source, courseName, 'mkdir', `path=${encodeURIComponent(subRel)}`), 'POST');
      }
      return makeDirHandle(source, courseName, subName, subRel, baseUrl);
    },
    getFileHandle: async (fileName: string) => {
      const fileRel = rel ? `${rel}/${fileName}` : fileName;
      return makeFileHandle(source, courseName, fileName, fileRel, baseUrl);
    },
    removeEntry: async (entryName: string) => {
      if (source.readOnly) throw new Error('服务器课程为只读，不支持删除');
      const target = rel ? `${rel}/${entryName}` : entryName;
      await apiWrite(courseApi(source, courseName, 'remove', `path=${encodeURIComponent(target)}`), 'DELETE');
    },
    move: source.readOnly
      ? undefined
      : async (newName: string) => {
          const from = rel;
          const to = rel.includes('/') ? `${rel.slice(0, rel.lastIndexOf('/'))}/${newName}` : newName;
          await apiWrite(
            courseApi(source, courseName, 'rename', `path=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
            'POST',
          );
        },
    values: async function* () {
      const entries = await listDir(source, courseName, rel);
      for (const e of entries) {
        yield { kind: e.kind as 'file' | 'directory', name: e.name };
      }
    },
  } as ProjectDirHandle & { baseUrl?: string; remotePath?: string };
}

/** 扫描 Assets 目录生成 AssetIndex（结构与 fileSystem.scanProjectAssets 一致） */
async function toAssetIndex(source: HttpCourseSource, courseName: string): Promise<AssetIndex> {
  // 复用 tree 接口一次拿全量，避免多次请求
  const raw = await apiGet(courseApi(source, courseName, 'tree'));
  const list = (raw as { data?: Array<{ kind: string; path: string; type: string }> }).data ?? [];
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
}

/** 打开课程，返回与 openProjectDirectory 完全相同的结果 */
export async function openCourse(
  source: HttpCourseSource,
  courseName: string,
): Promise<{ handle: ProjectDirHandle; project: FmvProject; assets: AssetIndex }> {
  const baseUrl = source.mediaBase(courseName);
  const handle = makeDirHandle(source, courseName, courseName, '', baseUrl);

  const r = (await apiGet(courseApi(source, courseName, 'file', `path=${encodeURIComponent(PROJECT_FILE)}`))) as {
    data: string;
  };
  const project = JSON.parse(r.data) as FmvProject;
  if (!project.projectName) project.projectName = courseName;

  const assets = await toAssetIndex(source, courseName);
  return { handle, project, assets };
}
