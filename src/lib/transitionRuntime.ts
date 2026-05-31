import type { FmvProject, FmvProjectNode, NodeTransitionOverride, TransitionMode } from '../types/project';
import { hasVisibleStageMedia, type StageMediaSnapshot } from './stageMediaRuntime';

export interface ResolvedTransition {
  mode: TransitionMode;
  durationMs: number;
}

export interface TransitionPlan {
  mode: TransitionMode;
  exitDurationMs: number;
  enterDurationMs: number;
}

export type TransitionRole = 'enter' | 'exit' | 'internal';

const DEFAULT_TRANSITION_MODE: TransitionMode = 'fadeBlack';
const DEFAULT_TRANSITION_MS = 400;
const DEFAULT_INTERNAL_MODE: TransitionMode = 'crossfade';
const DEFAULT_INTERNAL_MS = 300;

function clampMs(value: number | undefined, fallback: number): number {
  if (value === undefined || Number.isNaN(value)) return fallback;
  return Math.max(0, Math.min(5000, Math.round(value)));
}

function nodeTransitionData(node: FmvProjectNode | null): NodeTransitionOverride {
  if (!node) return {};
  return node.data as NodeTransitionOverride;
}

function resolveModeOverride(
  override: TransitionMode | 'inherit' | undefined,
  projectDefault: TransitionMode,
): TransitionMode {
  if (!override || override === 'inherit') return projectDefault;
  return override;
}

export function getProjectTransitionDefaults(project: FmvProject): {
  mode: TransitionMode;
  durationMs: number;
  internalMode: TransitionMode;
  internalDurationMs: number;
} {
  return {
    mode: project.transitionMode ?? DEFAULT_TRANSITION_MODE,
    durationMs: clampMs(project.transitionDurationMs, DEFAULT_TRANSITION_MS),
    internalMode: project.internalTransitionMode ?? DEFAULT_INTERNAL_MODE,
    internalDurationMs: clampMs(project.internalTransitionDurationMs, DEFAULT_INTERNAL_MS),
  };
}

export function resolveTransition(
  project: FmvProject,
  node: FmvProjectNode | null,
  role: TransitionRole,
): ResolvedTransition {
  const defaults = getProjectTransitionDefaults(project);
  const data = nodeTransitionData(node);

  if (role === 'internal') {
    return {
      mode: defaults.internalMode,
      durationMs: defaults.internalDurationMs,
    };
  }

  const projectMode = defaults.mode;
  const projectMs = defaults.durationMs;

  if (role === 'enter') {
    return {
      mode: resolveModeOverride(data.enterTransitionMode, projectMode),
      durationMs: clampMs(data.enterTransitionMs, projectMs),
    };
  }

  return {
    mode: resolveModeOverride(data.exitTransitionMode, projectMode),
    durationMs: clampMs(data.exitTransitionMs, projectMs),
  };
}

export function buildTransitionPlan(
  exit: ResolvedTransition,
  enter: ResolvedTransition,
  fromMedia: StageMediaSnapshot | null | undefined,
  toMedia: StageMediaSnapshot | null | undefined,
): TransitionPlan {
  const hasFrom = hasVisibleStageMedia(fromMedia ?? undefined);
  const hasTo = hasVisibleStageMedia(toMedia ?? undefined);

  if (!hasFrom && !hasTo) {
    return { mode: 'none', exitDurationMs: 0, enterDurationMs: 0 };
  }

  if (!hasFrom) {
    return {
      mode: enter.mode,
      exitDurationMs: 0,
      enterDurationMs: enter.mode === 'none' ? 0 : enter.durationMs,
    };
  }

  if (!hasTo) {
    return {
      mode: exit.mode,
      exitDurationMs: exit.mode === 'none' ? 0 : exit.durationMs,
      enterDurationMs: 0,
    };
  }

  if (exit.mode === 'fadeBlack' || enter.mode === 'fadeBlack') {
    return {
      mode: 'fadeBlack',
      exitDurationMs: exit.mode === 'none' ? 0 : exit.durationMs,
      enterDurationMs: enter.mode === 'none' ? 0 : enter.durationMs,
    };
  }

  if (exit.mode === 'crossfade' || enter.mode === 'crossfade') {
    const durationMs = Math.max(
      exit.mode === 'crossfade' ? exit.durationMs : 0,
      enter.mode === 'crossfade' ? enter.durationMs : 0,
    );
    return {
      mode: durationMs > 0 ? 'crossfade' : 'none',
      exitDurationMs: durationMs,
      enterDurationMs: durationMs,
    };
  }

  return { mode: 'none', exitDurationMs: 0, enterDurationMs: 0 };
}

export function animateNumber(
  from: number,
  to: number,
  durationMs: number,
  onUpdate: (value: number) => void,
): Promise<void> {
  if (durationMs <= 0 || from === to) {
    onUpdate(to);
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      onUpdate(from + (to - from) * eased);
      if (t < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}

export async function runTransitionPlan(
  plan: TransitionPlan,
  handlers: {
    fadeBlackToFull: (ms: number) => Promise<void>;
    fadeBlackToClear: (ms: number) => Promise<void>;
    crossfade: (ms: number) => Promise<void>;
    swapImmediate: () => void;
  },
): Promise<void> {
  if (plan.mode === 'none') {
    handlers.swapImmediate();
    return;
  }

  if (plan.mode === 'fadeBlack') {
    if (plan.exitDurationMs > 0) await handlers.fadeBlackToFull(plan.exitDurationMs);
    handlers.swapImmediate();
    if (plan.enterDurationMs > 0) await handlers.fadeBlackToClear(plan.enterDurationMs);
    return;
  }

  await handlers.crossfade(plan.enterDurationMs || plan.exitDurationMs);
}
