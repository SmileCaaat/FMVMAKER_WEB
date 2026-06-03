/** 将 CloudBase / fetch 底层错误转成可操作的说明 */
export function explainCloudbaseNetworkError(err: unknown, action?: string): string {
  const raw = err instanceof Error ? err.message : String(err);
  const prefix = action ? `${action}失败：` : '';

  if (raw === 'Failed to fetch' || /failed to fetch/i.test(raw)) {
    const lines = [
      `${prefix}浏览器无法连接腾讯云 CloudBase（Failed to fetch）。`,
      '常见原因：',
      '① 本机未联网，或公司网络/防火墙/代理拦截了腾讯云域名；',
      '② 打包时 CloudBase 环境 ID 或 Publishable Key 填错、未写入 ZIP（需重新打包）；',
      '③ 控制台未开启「匿名登录」，或 API Key 填成了 Secret Key（应使用发布密钥 Publishable Key）。',
    ];
    if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
      lines.push(
        '④ 当前是直接双击 index.html 打开的，现场互动可能无法联网。请关闭页面，改用启动脚本：Windows「启动播放器.bat」、Mac「启动播放器.command」、Linux「启动播放器.sh」，等浏览器自动打开后再试。',
      );
    }
    return lines.join('\n');
  }

  return prefix ? `${prefix}${raw}` : raw;
}
