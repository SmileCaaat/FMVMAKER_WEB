/**
 * 赤心画布 · 本地课程目录句柄
 *
 * 读取仓库 Project 目录下的课程（由 Vite 插件 scripts/local-courses-plugin.mjs 提供，
 * 开发与 preview 服务器均可）。接口形状与服务器课程完全一致，
 * 只是媒体走 /api/local-courses/<课程>/media 静态服务。
 */
import type { AssetIndex, FmvProject } from '../types/project';
import type { ProjectDirHandle } from './fileSystem';
import { listCourses, openCourse, type HttpCourseSource, type HttpCourseSummary } from './httpCourseProject';

export type LocalCourse = HttpCourseSummary;

const LOCAL_SOURCE: HttpCourseSource = {
  apiBase: '/api/local-courses',
  mediaBase: (name) => `/api/local-courses/${encodeURIComponent(name)}/media`,
};

/** 列出 Project 目录下的课程 */
export function listLocalCourses(): Promise<LocalCourse[]> {
  return listCourses(LOCAL_SOURCE);
}

/** 打开本地课程，返回与 openProjectDirectory 完全相同的结果 */
export function openLocalCourse(courseName: string): Promise<{
  handle: ProjectDirHandle;
  project: FmvProject;
  assets: AssetIndex;
}> {
  return openCourse(LOCAL_SOURCE, courseName);
}
