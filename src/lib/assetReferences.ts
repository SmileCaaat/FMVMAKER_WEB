import type { FmvProject } from '../types/project';
import { ASSETS_ROOT } from '../types/project';

export function normalizeAssetPath(path: string): string {
  return path.trim().replace(/\\/g, '/');
}

function isAssetPath(value: string): boolean {
  const normalized = normalizeAssetPath(value);
  return normalized.startsWith(`${ASSETS_ROOT}/`) && !normalized.includes('..');
}

function walkValue(value: unknown, out: Set<string>): void {
  if (value == null) return;
  if (typeof value === 'string') {
    if (isAssetPath(value)) out.add(normalizeAssetPath(value));
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) walkValue(item, out);
    return;
  }
  if (typeof value === 'object') {
    for (const nested of Object.values(value as Record<string, unknown>)) {
      walkValue(nested, out);
    }
  }
}

/** 从项目 JSON 中收集所有 Assets/ 相对路径引用 */
export function collectReferencedAssetPaths(project: FmvProject): Set<string> {
  const paths = new Set<string>();
  walkValue(project, paths);
  return paths;
}

export function formatPackBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface PackAssetAnalysis {
  referenced: string[];
  unreferenced: string[];
  /** 项目里写了路径但磁盘上不存在 */
  missing: string[];
  totalCount: number;
  referencedBytes: number;
  unreferencedBytes: number;
}

export function analyzePackAssets(
  project: FmvProject,
  diskFiles: Map<string, File>,
): PackAssetAnalysis {
  const referencedSet = collectReferencedAssetPaths(project);
  const diskPaths = [...diskFiles.keys()].map(normalizeAssetPath).sort();
  const referenced: string[] = [];
  const unreferenced: string[] = [];
  let referencedBytes = 0;
  let unreferencedBytes = 0;

  for (const path of diskPaths) {
    const file = diskFiles.get(path);
    const size = file?.size ?? 0;
    if (referencedSet.has(path)) {
      referenced.push(path);
      referencedBytes += size;
    } else {
      unreferenced.push(path);
      unreferencedBytes += size;
    }
  }

  const missing = [...referencedSet]
    .filter((path) => !diskPaths.includes(path))
    .sort();

  return {
    referenced,
    unreferenced,
    missing,
    totalCount: diskPaths.length,
    referencedBytes,
    unreferencedBytes,
  };
}

export function filterAssetFilesByReference(
  diskFiles: Map<string, File>,
  referenced: Set<string>,
): Map<string, File> {
  const out = new Map<string, File>();
  for (const [path, file] of diskFiles) {
    if (referenced.has(normalizeAssetPath(path))) {
      out.set(path, file);
    }
  }
  return out;
}
