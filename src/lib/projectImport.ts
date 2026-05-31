import type { FmvProject, FmvProjectEdge, FmvProjectNode } from '../types/project';

export function pickProjectJsonFile(): Promise<File> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.display = 'none';
    document.body.appendChild(input);

    const cleanup = () => input.remove();

    input.addEventListener('change', () => {
      const file = input.files?.[0];
      cleanup();
      if (file) {
        resolve(file);
        return;
      }
      const error = new Error('已取消选择文件');
      error.name = 'AbortError';
      reject(error);
    });

    input.click();
  });
}

export function parseProjectJson(text: string, fallbackName?: string): FmvProject {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('JSON 格式无效');
  }
  return normalizeProject(raw, fallbackName);
}

function normalizeProject(raw: unknown, fallbackName?: string): FmvProject {
  if (!raw || typeof raw !== 'object') {
    throw new Error('项目数据无效');
  }

  const data = raw as Record<string, unknown>;
  if (!Array.isArray(data.nodes)) {
    throw new Error('缺少 nodes 数组');
  }
  if (!Array.isArray(data.edges)) {
    throw new Error('缺少 edges 数组');
  }

  const nodes = data.nodes as FmvProjectNode[];
  for (const node of nodes) {
    if (!node?.id || !node?.type) {
      throw new Error('节点缺少 id 或 type');
    }
    if (!node.position || typeof node.position.x !== 'number' || typeof node.position.y !== 'number') {
      throw new Error(`节点 ${node.id} 缺少有效的 position`);
    }
    if (!node.data || typeof node.data !== 'object') {
      node.data = {};
    }
  }

  const nodeIds = new Set(nodes.map((n) => n.id));
  const edges = data.edges as FmvProjectEdge[];
  for (const edge of edges) {
    if (!edge?.id || !edge?.source || !edge?.target) {
      throw new Error('连线缺少 id、source 或 target');
    }
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
      throw new Error(`连线 ${edge.id} 引用了不存在的节点`);
    }
  }

  const fallbackProjectName = fallbackName?.replace(/\.(json|fmvmaker\.json)$/i, '') || '导入的项目';

  return {
    version: typeof data.version === 'string' ? data.version : '0.1.0',
    projectName:
      typeof data.projectName === 'string' && data.projectName.trim()
        ? data.projectName.trim()
        : fallbackProjectName,
    entryNodeId: typeof data.entryNodeId === 'string' ? data.entryNodeId : '',
    nodes,
    edges,
    inventory: Array.isArray(data.inventory) ? data.inventory : [],
    variables: Array.isArray(data.variables) ? data.variables : [],
    buttonStylePresets: Array.isArray(data.buttonStylePresets) ? data.buttonStylePresets : undefined,
    buttonClickSound: typeof data.buttonClickSound === 'string' ? data.buttonClickSound : undefined,
    buttonClickSoundVolume:
      typeof data.buttonClickSoundVolume === 'number' ? data.buttonClickSoundVolume : undefined,
    transitionMode:
      data.transitionMode === 'none' || data.transitionMode === 'fadeBlack' || data.transitionMode === 'crossfade'
        ? data.transitionMode
        : undefined,
    transitionDurationMs: typeof data.transitionDurationMs === 'number' ? data.transitionDurationMs : undefined,
    internalTransitionMode:
      data.internalTransitionMode === 'none' ||
      data.internalTransitionMode === 'fadeBlack' ||
      data.internalTransitionMode === 'crossfade'
        ? data.internalTransitionMode
        : undefined,
    internalTransitionDurationMs:
      typeof data.internalTransitionDurationMs === 'number' ? data.internalTransitionDurationMs : undefined,
  };
}
