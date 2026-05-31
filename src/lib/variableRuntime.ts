import type {
  FmvProject,
  FmvProjectNode,
  GameVariableDefinition,
  VariableCondition,
  VariableEffect,
  VariableCompareOp,
} from '../types/project';

export function createInitialVariables(project: FmvProject): Map<string, number> {
  const map = new Map<string, number>();
  for (const def of project.variables ?? []) {
    map.set(def.id, def.defaultValue ?? 0);
  }
  return map;
}

export function cloneVariables(source: Map<string, number>): Map<string, number> {
  return new Map(source);
}

export function getNodeVariableEffects(node: FmvProjectNode): VariableEffect[] | undefined {
  return (node.data as { variableEffects?: VariableEffect[] }).variableEffects;
}

export function getBlockVariableConditions(node: FmvProjectNode): VariableCondition[] | undefined {
  return (node.data as { variableConditions?: VariableCondition[] }).variableConditions;
}

export function getBlockVariableEffects(node: FmvProjectNode): VariableEffect[] | undefined {
  return (node.data as { variableEffects?: VariableEffect[] }).variableEffects;
}

export function applyVariableEffects(
  effects: VariableEffect[] | undefined,
  variables: Map<string, number>,
): void {
  if (!effects?.length) return;
  for (const effect of effects) {
    if (!effect.variableId) continue;
    const current = variables.get(effect.variableId) ?? 0;
    if (effect.op === 'set') {
      variables.set(effect.variableId, effect.value);
    } else {
      variables.set(effect.variableId, current + effect.value);
    }
  }
}

function compareVariable(value: number, op: VariableCompareOp, target: number): boolean {
  switch (op) {
    case 'gte':
      return value >= target;
    case 'lte':
      return value <= target;
    case 'gt':
      return value > target;
    case 'lt':
      return value < target;
    case 'eq':
      return value === target;
    default:
      return true;
  }
}

export function satisfiesVariableConditions(
  conditions: VariableCondition[] | undefined,
  variables: Map<string, number>,
): boolean {
  if (!conditions?.length) return true;
  return conditions.every((c) => {
    if (!c.variableId) return true;
    const value = variables.get(c.variableId) ?? 0;
    return compareVariable(value, c.op, c.value);
  });
}

export function getVariableDefinition(
  project: FmvProject,
  variableId: string,
): GameVariableDefinition | undefined {
  return (project.variables ?? []).find((v) => v.id === variableId);
}

export function buildScoreSummaryLines(
  project: FmvProject,
  variables: Map<string, number>,
  filterIds?: string[],
): { id: string; name: string; value: number }[] {
  const defs = project.variables ?? [];
  const allowed = filterIds?.filter(Boolean);
  const list = allowed?.length
    ? defs.filter((d) => allowed.includes(d.id))
    : defs;
  return list.map((def) => ({
    id: def.id,
    name: def.name || def.id,
    value: variables.get(def.id) ?? def.defaultValue ?? 0,
  }));
}

export const VARIABLE_COMPARE_LABELS: Record<VariableCompareOp, string> = {
  gte: '≥',
  lte: '≤',
  gt: '>',
  lt: '<',
  eq: '=',
};
