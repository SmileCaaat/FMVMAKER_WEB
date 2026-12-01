#!/usr/bin/env node
/**
 * 赤心画布 · 课程文件 API
 *
 * 提供服务器端课程的目录索引与读写，视频等大文件由 nginx 直接 serve（支持 Range）。
 * 路由：
 *   GET  /api/courses                          课程列表
 *   GET  /api/courses/:name/tree              目录树（递归）
 *   GET  /api/courses/:name/info              课程摘要
 *   GET  /api/courses/:name/file?path=xxx     读文本文件（JSON 等）
 *   PUT  /api/courses/:name/file?path=xxx     写文本文件
 *   GET  /api/courses/:name/list?path=xxx     列目录（非递归）
 *   GET  /api/health
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT || 3001);
const COURSES_DIR = process.env.COURSES_DIR || '/courses';

function safeJoin(base, target) {
  const p = path.resolve(base, target || '');
  if (p !== base && !p.startsWith(base + path.sep)) return null;
  return p;
}

function send(res, code, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (c) => {
      raw += c;
      if (raw.length > 8 * 1024 * 1024) { reject(new Error('body too large')); req.destroy(); }
    });
    req.on('end', () => resolve(raw));
    req.on('error', reject);
  });
}

const VIDEO_EXT = new Set(['.mp4', '.webm', '.ogg', '.mov', '.m4v']);
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp']);
const AUDIO_EXT = new Set(['.mp3', '.wav', '.m4a', '.aac']);
const TEXT_EXT = new Set(['.json', '.txt', '.md']);

function kindOf(name) {
  const e = path.extname(name).toLowerCase();
  if (VIDEO_EXT.has(e)) return 'video';
  if (IMAGE_EXT.has(e)) return 'image';
  if (AUDIO_EXT.has(e)) return 'audio';
  if (TEXT_EXT.has(e)) return 'text';
  return 'other';
}

function walk(dir, rel, depth, maxDepth) {
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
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
  const jf = path.join(dir, 'project.fmvmaker.json');
  let projectName = name, nodes = 0, version = '';
  try {
    const d = JSON.parse(fs.readFileSync(jf, 'utf8'));
    projectName = d.projectName || name;
    nodes = Array.isArray(d.nodes) ? d.nodes.length : 0;
    version = d.version || '';
  } catch { /* ignore */ }
  const entries = walk(dir, '', 0, 2);
  const counts = { video: 0, image: 0, audio: 0, text: 0, other: 0 };
  for (const e of entries) if (e.kind === 'file') counts[e.type]++;
  return { name, projectName, nodes, version, counts, fileCount: entries.filter((e) => e.kind === 'file').length };
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const p = url.pathname;

    if (p === '/api/health') return send(res, 200, { ok: true });
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,PUT,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      return res.end();
    }

    if (p === '/api/courses' && req.method === 'GET') {
      let names = [];
      try { names = fs.readdirSync(COURSES_DIR, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch {}
      return send(res, 200, { data: names.map((n) => courseInfo(path.join(COURSES_DIR, n), n)) });
    }

    const m = p.match(/^\/api\/courses\/([^/]+)\/(tree|info|file|list)$/);
    if (!m) return send(res, 404, { error: 'not found' });
    const name = decodeURIComponent(m[1]);
    const action = m[2];
    const dir = safeJoin(COURSES_DIR, name);
    if (!dir || !fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
      return send(res, 404, { error: 'course not found' });
    }

    if (action === 'info') return send(res, 200, { data: courseInfo(dir, name) });
    if (action === 'tree') return send(res, 200, { data: walk(dir, '', 0, 8) });

    if (action === 'list') {
      const rel = url.searchParams.get('path') || '';
      const target = safeJoin(dir, rel);
      if (!target) return send(res, 400, { error: 'invalid path' });
      const entries = [];
      for (const e of fs.readdirSync(target, { withFileTypes: true })) {
        entries.push({
          kind: e.isDirectory() ? 'directory' : 'file',
          name: e.name,
          path: rel ? `${rel}/${e.name}` : e.name,
          size: e.isFile() ? fs.statSync(path.join(target, e.name)).size : 0,
        });
      }
      return send(res, 200, { data: entries });
    }

    if (action === 'file') {
      const rel = url.searchParams.get('path') || '';
      const target = safeJoin(dir, rel);
      if (!target) return send(res, 400, { error: 'invalid path' });
      if (req.method === 'GET') {
        if (!fs.existsSync(target) || !fs.statSync(target).isFile()) return send(res, 404, { error: 'file not found' });
        const content = fs.readFileSync(target, 'utf8');
        return send(res, 200, { data: content });
      }
      if (req.method === 'PUT') {
        const body = await readBody(req);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, body, 'utf8');
        return send(res, 200, { ok: true });
      }
    }

    return send(res, 405, { error: 'method not allowed' });
  } catch (e) {
    return send(res, 500, { error: e.message || 'internal error' });
  }
});

server.listen(PORT, '0.0.0.0', () => console.log(`course-api on ${PORT}, courses=${COURSES_DIR}`));
