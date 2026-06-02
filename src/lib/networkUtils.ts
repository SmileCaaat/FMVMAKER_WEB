/** 是否为仅本机可访问的主机名 */
export function isLocalhostHostname(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

/**
 * 通过 WebRTC 尝试获取本机局域网 IPv4（用于生成手机可扫的链接）。
 * 失败时返回 null，需用户手动填写 IP。
 */
export function detectLanIPv4(timeoutMs = 2500): Promise<string | null> {
  if (typeof window === 'undefined' || !window.RTCPeerConnection) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    const pc = new RTCPeerConnection({ iceServers: [] });
    const privateIp =
      /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)\d{1,3}\.\d{1,3}$/;
    let settled = false;

    const finish = (ip: string | null) => {
      if (settled) return;
      settled = true;
      pc.close();
      resolve(ip);
    };

    pc.createDataChannel('fmv');
    pc.onicecandidate = (event) => {
      if (!event.candidate?.candidate) return;
      const parts = event.candidate.candidate.split(' ');
      for (const part of parts) {
        if (privateIp.test(part)) {
          finish(part);
          return;
        }
      }
    };

    pc.createOffer()
      .then((offer) => pc.setLocalDescription(offer))
      .catch(() => finish(null));

    window.setTimeout(() => finish(null), timeoutMs);
  });
}
