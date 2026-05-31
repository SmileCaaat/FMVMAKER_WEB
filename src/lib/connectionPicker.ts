import type { FinalConnectionState } from '@xyflow/react';

export function getConnectHandleId(state: FinalConnectionState): string | null {
  const handle = state.fromHandle;
  if (!handle) return null;
  if (handle.id === 'flow-out' || handle.id === 'flow-in') return handle.id;
  if (handle.type === 'source') return 'flow-out';
  if (handle.type === 'target') return 'flow-in';
  return null;
}

export function shouldOpenConnectionPicker(state: FinalConnectionState): boolean {
  if (state.isValid === true) return false;
  if (!state.fromNode || !state.fromHandle) return false;
  const handleId = getConnectHandleId(state);
  return handleId === 'flow-out' || handleId === 'flow-in';
}
