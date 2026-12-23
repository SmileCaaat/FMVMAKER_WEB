/**
 * 赤心画布 · 本地课程 API（Vite 插件）
 *
 * 把仓库内的 Project 目录当作课程库，供编排端「本地课程」按钮直接读取。
 * 与服务器课程（/api/courses）接口形状完全一致，前端只换 API 前缀即可复用。
 *
 * 路由：
 *   GET  /api/local-courses                        课程列表
 *   GET  /api/local-courses/:name/tree             目录树（递归）
 *   GET  /api/local-courses/:name/info             课程摘要
 *   GET  /api/local-courses/:name/list?path=xxx    列目录（非递归）
 *   GET  /api/local-courses/:name/file?path=xxx    读文本文件
 *   PUT  /api/local-courses/:name/file?path=xxx    写文本文件
 *   POST /api/local-courses/:name/mkdir?path=xxx   建目录
 *   DELETE /api/local-courses/:name/remove?path=xxx 删除文件/目录
 *   POST /api/local-courses/:name/rename?path=&to= 重命名/移动
 *   GET  /api/local-courses/:name/media/<rel>      媒体静态（支持 Range，视频可拖动）
 */
import fs from 'node:fs';
import path from 'node:path';
import { createFlowService } from '../public/pack-launcher/flow-server.mjs';

const VIDEO_EXT = new Set(['.mp4', '.webm', '.ogg', '.mov', '.m4v']);
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp']);
const AUDIO_EXT = new Set(['.mp3', '.wav', '.m4a', '.aac', '.ogg']);
const TEXT_EXT = new Set(['.json', '.txt', '.md']);

const MIME = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'video/ogg',
  '.mov': 'video/quicktime',
  '.m4v': 'video/x-m4v',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

function extOf(name) {
  const i = name.lastIndexOf('.');
  return i >= 0 ? name.slice(i).toLowerCase() : '';
}

function kindOf(name) {
  const e = extOf(name);
  if (VIDEO_EXT.has(e)) return 'video';
  if (IMAGE_EXT.has(e)) return 'image';
  if (AUDIO_EXT.has(e)) return 'audio';
  if (TEXT_EXT.has(e)) return 'text';
  return 'other';
}

/** 拼接并校验路径，防止 ../ 越界 */
function safeJoin(base, target) {
  const resolved = path.resolve(base, target || '');
  if (resolved !== base && !resolved.startsWith(base + path.sep)) return null;
  return resolved;
}

function sendJson(res, code, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 64 * 1024 * 1024) {
        reject(new Error('body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function walk(dir, rel, depth, maxDepth) {
  const out = [];
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const p = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) {
      out.push({ kind: 'directory', name: e.name, path: p });
      if (depth < maxDepth) out.push(...walk(path.join(dir, e.name), p, depth + 1, maxDepth));
    } else if (e.isFile()) {
      out.push({ kind: 'file', name: e.name, path: p, type: kindOf(e.name), size: fs.statSync(path.join(dir, e.name)).size });
    }
  }
  return out;
}

function courseInfo(dir, name) {
  let projectName = name;
  let nodes = 0;
  let version = '';
  try {
    const data = JSON.parse(fs.readFileSync(path.join(dir, 'project.fmvmaker.json'), 'utf8'));
    projectName = data.projectName || name;
    nodes = Array.isArray(data.nodes) ? data.nodes.length : 0;
    version = data.version || '';
  } catch {
    /* 无 project.fmvmaker.json 时仍列出目录，交由前端提示 */
  }
  const entries = walk(dir, '', 0, 2);
  const counts = { video: 0, image: 0, audio: 0, text: 0, other: 0 };
  for (const e of entries) if (e.kind === 'file') counts[e.type]++;
  return {
    name,
    projectName,
    nodes,
    version,
    counts,
    fileCount: entries.filter((e) => e.kind === 'file').length,
  };
}

/** 媒体静态服务，支持 Range 以便视频拖动进度条 */
function serveMedia(req, res, file) {
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return sendJson(res, 404, { error: 'file not found' });
  }
  if (!stat.isFile()) return sendJson(res, 404, { error: 'not a file' });

  const total = stat.size;
  const headers = {
    'Content-Type': MIME[extOf(file)] || 'application/octet-stream',
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-cache',
    'Access-Control-Allow-Origin': '*',
  };

  const range = req.headers.range;
  const m = range && /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (m && (m[1] || m[2])) {
    let start = m[1] ? Number(m[1]) : 0;
    let end = m[2] ? Number(m[2]) : total - 1;
    if (!m[1] && m[2]) {
      // bytes=-500 表示末尾 500 字节
      start = Math.max(0, total - Number(m[2]));
      end = total - 1;
    }
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
      res.writeHead(416, { ...headers, 'Content-Range': `bytes */${total}` });
      return res.end();
    }
    end = Math.min(end, total - 1);
    res.writeHead(206, {
      ...headers,
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Content-Length': end - start + 1,
    });
    return fs.createReadStream(file, { start, end }).pipe(res);
  }

  res.writeHead(200, { ...headers, 'Content-Length': total });
  return fs.createReadStream(file).pipe(res);
}

/**
 * @param {{ rootDir: string, apiPrefix?: string }} options
 */
export function localCoursesPlugin(options) {
  const rootDir = path.resolve(options.rootDir);
  const apiPrefix = options.apiPrefix || '/api/local-courses';

  const handle = async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const pathname = decodeURIComponent(url.pathname);

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,PUT,POST,DELETE,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      res.end();
      return;
    }

    // 课程列表
    if (pathname === apiPrefix && req.method === 'GET') {
      let names = [];
      try {
        names = fs
          .readdirSync(rootDir, { withFileTypes: true })
          .filter((e) => e.isDirectory() && !e.name.startsWith('.') && !e.name.startsWith('_'))
          .map((e) => e.name);
      } catch {
        return sendJson(res, 200, { data: [], error: `未找到 Project 目录：${rootDir}` });
      }
      const courses = names
        .map((n) => ({ dir: path.join(rootDir, n), name: n }))
        // 只把含 project.fmvmaker.json 的目录当作课程
        .filter(({ dir }) => fs.existsSync(path.join(dir, 'project.fmvmaker.json')))
        .map(({ dir, name }) => courseInfo(dir, name));
      return sendJson(res, 200, { data: courses });
    }

    // 媒体静态
    const mediaMatch = pathname.match(new RegExp(`^${apiPrefix}/([^/]+)/media/(.+)$`));
    if (mediaMatch && req.method === 'GET') {
      const name = mediaMatch[1];
      const rel = mediaMatch[2];
      const courseDir = safeJoin(rootDir, name);
      if (!courseDir) return sendJson(res, 400, { error: 'invalid course' });
      const file = safeJoin(courseDir, rel);
      if (!file) return sendJson(res, 400, { error: 'invalid path' });
      return serveMedia(req, res, file);
    }

    const m = pathname.match(new RegExp(`^${apiPrefix}/([^/]+)/(tree|info|file|list|mkdir|remove|rename)$`));
    if (!m) return sendJson(res, 404, { error: 'not found' });

    const name = m[1];
    const action = m[2];
    const dir = safeJoin(rootDir, name);
    if (!dir || !fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
      return sendJson(res, 404, { error: 'course not found' });
    }

    if (action === 'info') return sendJson(res, 200, { data: courseInfo(dir, name) });
    if (action === 'tree') return sendJson(res, 200, { data: walk(dir, '', 0, 8) });

    if (action === 'mkdir') {
      if (req.method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' });
      const target = safeJoin(dir, url.searchParams.get('path') || '');
      if (!target) return sendJson(res, 400, { error: 'invalid path' });
      fs.mkdirSync(target, { recursive: true });
      return sendJson(res, 200, { ok: true });
    }

    if (action === 'remove') {
      if (req.method !== 'DELETE') return sendJson(res, 405, { error: 'method not allowed' });
      const target = safeJoin(dir, url.searchParams.get('path') || '');
      if (!target) return sendJson(res, 400, { error: 'invalid path' });
      if (!fs.existsSync(target)) return sendJson(res, 404, { error: 'file not found' });
      fs.rmSync(target, { recursive: true, force: true });
      return sendJson(res, 200, { ok: true });
    }

    if (action === 'rename') {
      if (req.method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' });
      const from = safeJoin(dir, url.searchParams.get('path') || '');
      const to = safeJoin(dir, url.searchParams.get('to') || '');
      if (!from || !to) return sendJson(res, 400, { error: 'invalid path' });
      if (!fs.existsSync(from)) return sendJson(res, 404, { error: 'file not found' });
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.renameSync(from, to);
      return sendJson(res, 200, { ok: true });
    }

    if (action === 'list') {
      const rel = url.searchParams.get('path') || '';
      const target = safeJoin(dir, rel);
      if (!target) return sendJson(res, 400, { error: 'invalid path' });
      let entries = [];
      try {
        entries = fs.readdirSync(target, { withFileTypes: true }).map((e) => ({
          kind: e.isDirectory() ? 'directory' : 'file',
          name: e.name,
          path: rel ? `${rel}/${e.name}` : e.name,
          size: e.isFile() ? fs.statSync(path.join(target, e.name)).size : 0,
        }));
      } catch {
        return sendJson(res, 404, { error: 'dir not found' });
      }
      return sendJson(res, 200, { data: entries });
    }

    if (action === 'file') {
      const rel = url.searchParams.get('path') || '';
      const target = safeJoin(dir, rel);
      if (!target) return sendJson(res, 400, { error: 'invalid path' });

      if (req.method === 'GET') {
        if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
          return sendJson(res, 404, { error: 'file not found' });
        }
        return sendJson(res, 200, { data: fs.readFileSync(target, 'utf8') });
      }
      if (req.method === 'PUT') {
        const body = await readBody(req);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, body, 'utf8');
        return sendJson(res, 200, { ok: true });
      }
    }

    return sendJson(res, 405, { error: 'method not allowed' });
  };

  const middleware = (req, res, next) => {
    let pathname = '';
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch {
      return next();
    }
    if (!pathname.startsWith(apiPrefix)) return next();
    handle(req, res).catch((e) => sendJson(res, 500, { error: e.message || 'internal error' }));
  };

  function configure(server) {
    const service = createFlowService(path.resolve(server.config.root, 'public/pack-template'));
    server.middlewares.use(service.middleware);
    server.middlewares.use(middleware);
    server.httpServer?.once('close', service.dispose);
  }
  return {
    name: 'chixin-local-courses',
    configureServer: configure,
    configurePreviewServer: configure,
  };
}

export default localCoursesPlugin;
