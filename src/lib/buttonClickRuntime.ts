import type { FmvProject, FmvProjectNode, VideoBlockNodeData } from '../types/project';

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export interface ClickSoundConfig {
  path: string;
  volume: number;
}

export function resolveClickSoundForBlock(
  block: FmvProjectNode,
  project: FmvProject,
): ClickSoundConfig | null {
  const d = block.data as VideoBlockNodeData;
  const blockPath = d.clickSound?.trim();
  const projectPath = project.buttonClickSound?.trim();
  const path = blockPath || projectPath;
  if (!path) return null;

  const volume = blockPath
    ? clamp(d.clickSoundVolume ?? 1, 0, 1)
    : clamp(project.buttonClickSoundVolume ?? 1, 0, 1);

  return { path, volume };
}

export async function playOneShotSound(
  path: string,
  volume: number,
  resolveUrl: (path: string) => Promise<string | null> | string | null,
): Promise<void> {
  const trimmed = path.trim();
  if (!trimmed) return;

  const resolved = await resolveUrl(trimmed);
  if (!resolved) return;

  const audio = new Audio(resolved);
  audio.volume = clamp(volume, 0, 1);

  if (resolved.startsWith('blob:')) {
    audio.addEventListener(
      'ended',
      () => {
        URL.revokeObjectURL(resolved);
      },
      { once: true },
    );
    audio.addEventListener(
      'error',
      () => {
        URL.revokeObjectURL(resolved);
      },
      { once: true },
    );
  }

  try {
    await audio.play();
  } catch {
    if (resolved.startsWith('blob:')) {
      URL.revokeObjectURL(resolved);
    }
  }
}
