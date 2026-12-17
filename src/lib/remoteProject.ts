/**
 * 赤心画布 · 服务器端课程目录句柄
 *
 * 底层走课程 API（/api/courses，由 course-api + nginx 提供），
 * 让编排端的 loadProjectState / saveProject / 媒体预览等逻辑零改动。
 *
 * 媒体文件不下载到本地：句柄带 baseUrl 属性，fileSystem.createObjectUrl
 * 检测到后直接返回 HTTP URL（nginx 静态服务，支持 Range 流式播放）。
 */
import type { AssetIndex, FmvProject } from '../types/project';
import type { ProjectDirHandle } from './fileSystem';
import { listCourses, openCourse, type HttpCourseSource, type HttpCourseSummary } from './httpCourseProject';

export type ServerCourse = HttpCourseSummary;

const SERVER_SOURCE: HttpCourseSource = {
  apiBase: '/api/courses',
  mediaBase: (name) => `/courses/${encodeURIComponent(name)}`,
  readOnly: true,
};

/** 列出服务器上的课程 */
export function listServerCourses(): Promise<ServerCourse[]> {
  return listCourses(SERVER_SOURCE);
}

/** 打开服务器课程，返回与 openProjectDirectory 完全相同的结果 */
export function openServerCourse(courseName: string): Promise<{
  handle: ProjectDirHandle;
  project: FmvProject;
  assets: AssetIndex;
}> {
  return openCourse(SERVER_SOURCE, courseName);
}
