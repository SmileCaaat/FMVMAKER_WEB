export class BoardError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function inkRequest<T>(path: string, key?: string, data?: object): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch('/api/ink' + path, {
      method: data ? 'POST' : 'GET',
      cache: 'no-store',
      headers: {
        ...(key ? { Authorization: 'Bearer ' + key } : {}),
        ...(data ? { 'Content-Type': 'application/json' } : {}),
      },
      body: data ? JSON.stringify(data) : undefined,
      signal: controller.signal,
      keepalive: path.endsWith('/end'),
    });
    if (!response.headers.get('content-type')?.includes('application/json')) {
      throw new BoardError('请在本机赤心画布或通过「启动互动课堂」打开', 503);
    }
    const result = await response.json();
    if (!response.ok) throw new BoardError(result.error || '请重新扫码', response.status);
    return result;
  } catch (error) {
    if (error instanceof BoardError) throw error;
    throw new BoardError('连接中断，请检查课堂网络或重新扫码', 0);
  } finally {
    window.clearTimeout(timeout);
  }
}

export const boardMessage = (error: unknown) => error instanceof Error ? error.message : '操作失败，请重试';
