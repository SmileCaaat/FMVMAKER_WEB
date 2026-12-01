#!/usr/bin/env node
/**
 * 赤心画布 · MCP Server（Streamable HTTP）v2
 *
 * 让 WorkBuddy / Claude Desktop 等 AI 客户端通过 MCP 接入，
 * 直接读取、生成、编辑 aibox 上的课程。
 *
 * 能力分组：
 *   课程    list_courses / create_course / read_course / course_summary / validate_course
 *   节点    list_nodes / get_node / add_node / update_node_text / batch_update_nodes / delete_node
 *   连线    connect_nodes / disconnect_nodes / set_entry_node
 *   AI 创作 script_to_nodes / import_media / list_media / describe_node_types
 *
 * 端点：
 *   POST /mcp               MCP JSON-RPC
 *   GET  /mcp               SSE 保活流
 *   GET  /api/mcp/status    连接状态（前端 Socket 面板）
 *   GET  /api/mcp/tools     工具清单（含 inputSchema）
 *   POST /api/mcp/call      直接调用工具（前端工具台）
 *   GET  /api/health
 */
'use strict';

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT || 3002);
const COURSES_DIR = process.env.COURSES_DIR || '/courses';
const PROTOCOL_VERSION = '2025-03-26';
const MAX_BODY = 300 * 1024 * 1024;

const sessions = new Map();

function sendJson(res, code, obj, headers = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body), ...headers });
  res.end(body);
}
function rpcResult(id, result) { return { jsonrpc: '2.0', id, result }; }
function rpcError(id, code, message) { return { jsonrpc: '2.0', id, error: { code, message } }; }
function rand() { return crypto.randomBytes(4).toString('hex'); }

function safeJoin(base, target) {
  const p = path.resolve(base, target || '');
  return (p === base || p.startsWith(base + path.sep)) ? p : null;
}
function courseDir(name) {
  if (!name || typeof name !== 'string' || name.includes('..') || name.includes('/') || name.includes('\\')) {
    throw new Error('非法课程名');
  }
  const dir = safeJoin(COURSES_DIR, name);
  if (!dir) throw new Error('非法课程名');
  return dir;
}
function projectFile(name) { return path.join(courseDir(name), 'project.fmvmaker.json'); }

function listCourses() {
  let names = [];
  try { names = fs.readdirSync(COURSES_DIR, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch {}
  return names.map((name) => {
    const f = path.join(COURSES_DIR, name, 'project.fmvmaker.json');
    let projectName = name, nodeCount = 0;
    try { const d = JSON.parse(fs.readFileSync(f, 'utf8')); projectName = d.projectName || name; nodeCount = (d.nodes || []).length; } catch {}
    return { name, projectName, nodeCount };
  });
}
function readCourse(name) {
  const f = projectFile(name);
  if (!fs.existsSync(f)) throw new Error('课程不存在: ' + name);
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}
function writeCourse(name, data) {
  const f = projectFile(name);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = f + '.tmp-' + rand();
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, f);
}
function ensureArrays(d) {
  d.nodes = Array.isArray(d.nodes) ? d.nodes : [];
  d.edges = Array.isArray(d.edges) ? d.edges : [];
  d.variables = Array.isArray(d.variables) ? d.variables : [];
  return d;
}
function findNode(d, id) { return (d.nodes || []).find((n) => n.id === id); }

function linkNodes(d, fromId, toId) {
  const from = findNode(d, fromId);
  const to = findNode(d, toId);
  if (!from || !to) throw new Error(`连线失败：节点不存在 ${fromId} -> ${toId}`);
  if (from.data && Object.prototype.hasOwnProperty.call(from.data, 'nextNodeId')) from.data.nextNodeId = toId;
  if (from.type === 'Start' && from.data) from.data.entryNodeId = toId;
  if (from.type === 'Start' || from.type === 'VideoContext' || from.type === 'ImageContext') {
    d.edges.push({ id: 'edge_' + rand(), source: fromId, target: toId, sourceHandle: 'flow-out', targetHandle: 'flow-in' });
  } else {
    d.edges.push({ id: 'edge_' + rand(), source: fromId, target: toId });
  }
  if (!d.entryNodeId) d.entryNodeId = toId;
}

const VALID_TYPES = ['Start', 'VideoContext', 'ImageContext', 'Video', 'Image', 'Comment', 'LiveAnalytics'];
const MEDIA_EXT = {
  image: ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp'],
  video: ['.mp4', '.webm', '.ogg', '.mov', '.m4v'],
  audio: ['.mp3', '.wav', '.m4a', '.aac'],
};
function typeOfMedia(name, explicit) {
  if (explicit && ['image', 'video', 'audio'].includes(explicit)) return explicit;
  const e = path.extname(String(name || '')).toLowerCase().split('?')[0];
  for (const [t, exts] of Object.entries(MEDIA_EXT)) if (exts.includes(e)) return t;
  return 'image';
}
function safeFileName(name) {
  return String(name || 'media')
    .split('/').pop().split('\\').pop()
    .replace(/[<>:"|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 120) || 'media';
}
function nodeDefaults(type, title, extra = {}) {
  const data = Object.assign({ title: title || '' }, extra);
  if (type === 'Start') { data.title = title || '开始'; data.entryNodeId = extra.entryNodeId || ''; }
  else if (type === 'VideoContext' || type === 'ImageContext') {
    Object.assign(data, {
      enterTransitionMode: 'none', exitTransitionMode: 'none', audioBlocks: [],
      ...(type === 'VideoContext' ? { video: '', idleLoopVideo: '', isLooping: false } : { image: '', fit: 'contain', backgroundColor: '#000000', advanceMode: 'click', autoAdvanceSeconds: 3 }),
    }, extra);
  } else if (type === 'Video') {
    Object.assign(data, { title: title || '视频', video: '', idleLoopVideo: '', isLooping: false, nextNodeId: '' }, extra);
  } else if (type === 'Image') {
    Object.assign(data, { title: title || '图片', image: '', fit: 'contain', backgroundColor: '#000000', advanceMode: 'click', autoAdvanceSeconds: 3, kenBurns: { enabled: false }, nextNodeId: '' }, extra);
  } else if (type === 'Comment') {
    Object.assign(data, { text: extra.text || '' }, extra);
  }
  return data;
}
const VALID_TYPES_SET = new Set(VALID_TYPES);

/** 把剧本文本解析为场景数组 */
function parseScript(script) {
  const scenes = [];
  let cur = null;
  const heading = /^(?:#{1,4}\s*|场景\s*\d+\s*[:：.、\-]?\s*|第[一二三四五六七八九十百\d]+场\s*[:：.、\-]?\s*|Scene\s*\d+\s*[:：.\-]?\s*)(.+)$/i;
  for (const raw of String(script || '').replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(heading);
    if (m) {
      cur = { title: m[1].trim(), lines: [] };
      scenes.push(cur);
      continue;
    }
    if (!cur) { cur = { title: '场景 1', lines: [] }; scenes.push(cur); }
    cur.lines.push(line);
  }
  return scenes.map((s) => {
    const out = { title: s.title, narration: [], questions: [], media: [], hints: [] };
    for (const l of s.lines) {
      let m;
      if ((m = l.match(/^(?:旁白|解说|讲述|台词|Narration)\s*[:：]\s*(.+)$/i))) out.narration.push(m[1]);
      else if ((m = l.match(/^(?:提问|互动|问题|Question)\s*[:：]\s*(.+)$/i))) out.questions.push(m[1]);
      else if ((m = l.match(/^(?:图片|图像|Image)\s*[:：]\s*(.+)$/i))) out.media.push({ type: 'image', path: m[1].trim() });
      else if ((m = l.match(/^(?:视频|影片|Video)\s*[:：]\s*(.+)$/i))) out.media.push({ type: 'video', path: m[1].trim() });
      else if ((m = l.match(/^(?:音频|Audio)\s*[:：]\s*(.+)$/i))) out.media.push({ type: 'audio', path: m[1].trim() });
      else if ((m = l.match(/^(?:画面|视觉|Visual)\s*[:：]\s*(.+)$/i))) out.hints.push(m[1]);
      else out.narration.push(l);
    }
    return out;
  });
}
function sceneToNode(s, idx, opt) {
  let type = opt.defaultType || 'VideoContext';
  const img = s.media.find((m) => m.type === 'image');
  const vid = s.media.find((m) => m.type === 'video');
  if (opt.detectMedia !== false) {
    if (img && !vid) type = 'Image';
    else if (vid && !img) type = 'Video';
  }
  if (!VALID_TYPES_SET.has(type)) type = 'VideoContext';
  const extra = {};
  if (type === 'VideoContext' || type === 'ImageContext') {
    if (vid) extra.video = vid.path;
    if (img) extra.image = img.path;
    if (s.narration.length) extra.text = s.narration.join('\n');
    if (s.questions.length) extra.question = s.questions.join('\n');
  } else if (type === 'Video') {
    extra.video = vid ? vid.path : '';
    if (s.narration.length) extra.text = s.narration.join('\n');
  } else if (type === 'Image') {
    extra.image = img ? img.path : '';
    if (s.narration.length) extra.text = s.narration.join('\n');
  } else if (type === 'Comment') {
    extra.text = [s.narration.join('\n'), s.questions.map((q) => '提问：' + q).join('\n')].filter(Boolean).join('\n');
  }
  return {
    id: 'node_' + type.toLowerCase() + '_' + rand(),
    type,
    position: { x: (opt.startX || 0) + idx * (opt.spacing || 460), y: opt.startY || 0 },
    data: nodeDefaults(type, s.title, extra),
  };
}

function downloadBuffer(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https:') ? https : http;
    const req = mod.get(url, { rejectUnauthorized: false, timeout: 60000, headers: { 'User-Agent': 'chixin-mcp/2.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects < 5) {
        res.resume();
        return resolve(downloadBuffer(new URL(res.headers.location, url).toString(), redirects + 1));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('下载失败 HTTP ' + res.statusCode)); }
      const chunks = [];
      let size = 0;
      res.on('data', (c) => {
        size += c.length;
        if (size > MAX_BODY) { reject(new Error('文件超过 300MB')); req.destroy(); return; }
        chunks.push(c);
      });
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('下载超时')));
    req.on('error', reject);
  });
}
function decodeBase64(input) {
  const s = String(input || '');
  const m = s.match(/^data:([^;,]+);base64,(.*)$/s);
  return { mime: m ? m[1] : '', buffer: Buffer.from(m ? m[2] : s, 'base64') };
}

const TOOLS = [
  // 课程
  { name: 'list_courses', category: '课程', description: '列出 aibox 上所有可用课程', inputSchema: { type: 'object', properties: {} } },
  { name: 'create_course', category: '课程', description: '新建空白课程（含 Start 节点）。名称重复时默认报错，可设 overwrite 覆盖', inputSchema: { type: 'object', properties: { name: { type: 'string', description: '课程目录名' }, projectName: { type: 'string', description: '显示名称' }, overwrite: { type: 'boolean' } }, required: ['name'] } },
  { name: 'read_course', category: '课程', description: '读取课程完整 JSON（节点/连线/变量）', inputSchema: { type: 'object', properties: { course: { type: 'string', description: '课程目录名' } }, required: ['course'] } },
  { name: 'course_summary', category: '课程', description: '课程摘要：名称、节点数、类型分布、连线数、变量数', inputSchema: { type: 'object', properties: { course: { type: 'string' } }, required: ['course'] } },
  { name: 'validate_course', category: '课程', description: '校验课程结构：悬空连线、缺失入口、重复 id', inputSchema: { type: 'object', properties: { course: { type: 'string' } }, required: ['course'] } },
  // 节点
  { name: 'list_nodes', category: '节点', description: '列出课程所有节点（id/类型/标题/关键字段）', inputSchema: { type: 'object', properties: { course: { type: 'string' } }, required: ['course'] } },
  { name: 'get_node', category: '节点', description: '按 id 读取单个节点完整数据', inputSchema: { type: 'object', properties: { course: { type: 'string' }, nodeId: { type: 'string' } }, required: ['course', 'nodeId'] } },
  { name: 'add_node', category: '节点', description: '新增节点；可指定类型、标题、data 字段、位置，并可从某节点自动连线', inputSchema: { type: 'object', properties: { course: { type: 'string' }, type: { type: 'string', enum: VALID_TYPES }, title: { type: 'string' }, data: { type: 'object' }, position: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } } }, linkFrom: { type: 'string', description: '从该节点连过来' }, autoPosition: { type: 'boolean' } }, required: ['course', 'type'] } },
  { name: 'update_node_text', category: '节点', description: '修改节点的标题/讲解词/提问文案（只改文本字段，不动结构）', inputSchema: { type: 'object', properties: { course: { type: 'string' }, nodeId: { type: 'string' }, title: { type: 'string' }, text: { type: 'string' }, question: { type: 'string' } }, required: ['course', 'nodeId'] } },
  { name: 'batch_update_nodes', category: '节点', description: '一次修改多个节点的 data/title/position', inputSchema: { type: 'object', properties: { course: { type: 'string' }, updates: { type: 'array', items: { type: 'object', properties: { nodeId: { type: 'string' }, title: { type: 'string' }, data: { type: 'object' }, position: { type: 'object' } }, required: ['nodeId'] } } }, required: ['course', 'updates'] } },
  { name: 'delete_node', category: '节点', description: '删除节点并清理相关连线与 nextNodeId 引用', inputSchema: { type: 'object', properties: { course: { type: 'string' }, nodeId: { type: 'string' } }, required: ['course', 'nodeId'] } },
  // 连线
  { name: 'connect_nodes', category: '连线', description: '把两个节点连起来，并同步 nextNodeId / Start.entryNodeId', inputSchema: { type: 'object', properties: { course: { type: 'string' }, source: { type: 'string' }, target: { type: 'string' } }, required: ['course', 'source', 'target'] } },
  { name: 'disconnect_nodes', category: '连线', description: '删除两节点之间的连线并清空 nextNodeId', inputSchema: { type: 'object', properties: { course: { type: 'string' }, source: { type: 'string' }, target: { type: 'string' } }, required: ['course', 'source', 'target'] } },
  { name: 'set_entry_node', category: '连线', description: '设置课程入口节点，同步 Start 节点', inputSchema: { type: 'object', properties: { course: { type: 'string' }, nodeId: { type: 'string' } }, required: ['course', 'nodeId'] } },
  // AI 创作
  { name: 'script_to_nodes', category: 'AI 创作', description: '把课程剧本拆解为节点并自动连线。支持“## 标题 / 场景N / 第N场”分场，行内“旁白/提问/图片/视频/音频/画面”标注', inputSchema: { type: 'object', properties: { course: { type: 'string' }, script: { type: 'string', description: '剧本文本' }, mode: { type: 'string', enum: ['append', 'replace'], description: 'append 追加 / replace 清空重建', default: 'append' }, defaultType: { type: 'string', enum: VALID_TYPES, description: '未标注媒体时创建的节点类型', default: 'VideoContext' }, detectMedia: { type: 'boolean', description: '按图片/视频标注自动选节点类型', default: true }, autoLink: { type: 'boolean', default: true }, startX: { type: 'number', default: 0 }, startY: { type: 'number', default: 0 }, spacing: { type: 'number', default: 460 } }, required: ['course', 'script'] } },
  { name: 'import_media', category: 'AI 创作', description: '把 AI 生成的图片/视频/音频导入课程 Assets（支持 URL 或 base64），可同时创建对应媒体节点', inputSchema: { type: 'object', properties: { course: { type: 'string' }, items: { type: 'array', description: '媒体列表', items: { type: 'object', properties: { name: { type: 'string' }, url: { type: 'string' }, base64: { type: 'string' }, type: { type: 'string', enum: ['image', 'video', 'audio'] }, title: { type: 'string' }, createNode: { type: 'boolean' } } } }, autoLink: { type: 'boolean', default: true } }, required: ['course', 'items'] } },
  { name: 'list_media', category: 'AI 创作', description: '列出课程 Assets 中的图片/视频/音频及大小、访问 URL', inputSchema: { type: 'object', properties: { course: { type: 'string' } }, required: ['course'] } },
  { name: 'describe_node_types', category: 'AI 创作', description: '返回所有节点类型及其关键 data 字段说明，供 AI 生成节点前参考', inputSchema: { type: 'object', properties: {} } },
];

async function callTool(name, args) {
  switch (name) {
    case 'list_courses': return listCourses();
    case 'create_course': {
      const dir = courseDir(args.name);
      if (fs.existsSync(path.join(dir, 'project.fmvmaker.json')) && !args.overwrite) throw new Error('课程已存在: ' + args.name);
      fs.mkdirSync(dir, { recursive: true });
      for (const sub of ['image', 'video', 'audio', 'text']) fs.mkdirSync(path.join(dir, 'Assets', sub), { recursive: true });
      const d = {
        version: '1.0.0', projectName: args.projectName || args.name, entryNodeId: 'node_start',
        nodes: [{ id: 'node_start', type: 'Start', position: { x: 0, y: 0 }, data: { title: '开始', entryNodeId: '' } }],
        edges: [], inventory: [], variables: [], buttonStylePresets: [], transitionMode: 'none',
        transitionDurationMs: 500, internalTransitionMode: 'none', internalTransitionDurationMs: 300, liveSession: {},
      };
      writeCourse(args.name, d);
      return { ok: true, name: args.name, projectName: d.projectName };
    }
    case 'read_course': return readCourse(args.course);
    case 'course_summary': {
      const d = readCourse(args.course);
      const types = {};
      for (const n of (d.nodes || [])) types[n.type || n.nodeType || 'unknown'] = (types[n.type || n.nodeType || 'unknown'] || 0) + 1;
      return { projectName: d.projectName, nodes: (d.nodes || []).length, edges: (d.edges || []).length, variables: (d.variables || []).length, types };
    }
    case 'list_nodes': {
      const d = readCourse(args.course);
      return (d.nodes || []).map((n) => ({
        id: n.id, type: n.type || n.nodeType, title: n.title || (n.data && n.data.title) || n.name || '',
        text: n.data && n.data.text ? String(n.data.text).slice(0, 80) : '',
        media: n.data && (n.data.video || n.data.image) ? (n.data.video || n.data.image) : '',
      }));
    }
    case 'get_node': {
      const d = readCourse(args.course);
      const n = findNode(d, args.nodeId);
      if (!n) throw new Error('节点不存在: ' + args.nodeId);
      return n;
    }
    case 'add_node': {
      const d = ensureArrays(readCourse(args.course));
      if (!VALID_TYPES_SET.has(args.type)) throw new Error('未知节点类型: ' + args.type + '，可用: ' + VALID_TYPES.join(', '));
      let position = args.position;
      if (!position || args.autoPosition) {
        const maxX = d.nodes.reduce((m, n) => Math.max(m, (n.position && n.position.x) || 0), 0);
        position = { x: maxX + 460, y: 0 };
      }
      const node = { id: 'node_' + args.type.toLowerCase() + '_' + rand(), type: args.type, position, data: nodeDefaults(args.type, args.title, args.data || {}) };
      d.nodes.push(node);
      if (args.linkFrom) linkNodes(d, args.linkFrom, node.id);
      writeCourse(args.course, d);
      return { ok: true, node, linkedFrom: args.linkFrom || null };
    }
    case 'update_node_text': {
      const d = readCourse(args.course);
      const n = findNode(d, args.nodeId);
      if (!n) throw new Error('节点不存在: ' + args.nodeId);
      const data = n.data || {};
      if (args.title !== undefined) { n.title = args.title; data.title = args.title; }
      if (args.text !== undefined) data.text = args.text;
      if (args.question !== undefined) data.question = args.question;
      n.data = data;
      writeCourse(args.course, d);
      return { ok: true, nodeId: args.nodeId };
    }
    case 'batch_update_nodes': {
      const d = readCourse(args.course);
      const done = [];
      for (const u of (args.updates || [])) {
        const n = findNode(d, u.nodeId);
        if (!n) { done.push({ nodeId: u.nodeId, ok: false, error: '节点不存在' }); continue; }
        if (u.title !== undefined) { n.title = u.title; n.data = Object.assign({}, n.data, { title: u.title }); }
        if (u.data) n.data = Object.assign({}, n.data, u.data);
        if (u.position) n.position = Object.assign({}, n.position, u.position);
        done.push({ nodeId: u.nodeId, ok: true });
      }
      writeCourse(args.course, d);
      return { ok: true, updated: done };
    }
    case 'delete_node': {
      const d = ensureArrays(readCourse(args.course));
      if (!findNode(d, args.nodeId)) throw new Error('节点不存在: ' + args.nodeId);
      d.nodes = d.nodes.filter((n) => n.id !== args.nodeId);
      d.edges = d.edges.filter((e) => e.source !== args.nodeId && e.target !== args.nodeId);
      for (const n of d.nodes) if (n.data && n.data.nextNodeId === args.nodeId) n.data.nextNodeId = '';
      if (d.entryNodeId === args.nodeId) d.entryNodeId = '';
      writeCourse(args.course, d);
      return { ok: true, nodeId: args.nodeId };
    }
    case 'connect_nodes': {
      const d = ensureArrays(readCourse(args.course));
      linkNodes(d, args.source, args.target);
      writeCourse(args.course, d);
      return { ok: true, source: args.source, target: args.target };
    }
    case 'disconnect_nodes': {
      const d = ensureArrays(readCourse(args.course));
      d.edges = d.edges.filter((e) => !(e.source === args.source && e.target === args.target));
      const from = findNode(d, args.source);
      if (from && from.data && from.data.nextNodeId === args.target) from.data.nextNodeId = '';
      writeCourse(args.course, d);
      return { ok: true, source: args.source, target: args.target };
    }
    case 'set_entry_node': {
      const d = ensureArrays(readCourse(args.course));
      if (!findNode(d, args.nodeId)) throw new Error('节点不存在: ' + args.nodeId);
      d.entryNodeId = args.nodeId;
      for (const n of d.nodes) if (n.type === 'Start' && n.data) n.data.entryNodeId = args.nodeId;
      writeCourse(args.course, d);
      return { ok: true, entryNodeId: args.nodeId };
    }
    case 'script_to_nodes': {
      const d = ensureArrays(readCourse(args.course));
      const scenes = parseScript(args.script);
      if (scenes.length === 0) throw new Error('剧本为空或无法识别场景');
      const opt = {
        defaultType: args.defaultType || 'VideoContext',
        detectMedia: args.detectMedia !== false,
        startX: Number(args.startX) || 0,
        startY: Number(args.startY) || 0,
        spacing: Number(args.spacing) || 460,
      };
      const created = scenes.map((s, i) => sceneToNode(s, i, opt));
      if (args.mode === 'replace') {
        const start = d.nodes.find((n) => n.type === 'Start') || { id: 'node_start', type: 'Start', position: { x: opt.startX - 460, y: opt.startY }, data: { title: '开始', entryNodeId: '' } };
        d.nodes = [start, ...created];
        d.edges = [];
        d.entryNodeId = created[0].id;
        created.forEach((n, i) => linkNodes(d, i === 0 ? start.id : created[i - 1].id, n.id));
      } else {
        d.nodes.push(...created);
        if (args.autoLink !== false) {
          const last = d.nodes.filter((n) => !created.includes(n)).slice(-1)[0];
          if (last) linkNodes(d, last.id, created[0].id);
          created.forEach((n, i) => { if (i > 0) linkNodes(d, created[i - 1].id, n.id); });
        }
      }
      writeCourse(args.course, d);
      return {
        ok: true, mode: args.mode || 'append', scenes: scenes.map((s) => s.title),
        created: created.map((n) => ({ id: n.id, type: n.type, title: n.data.title, position: n.position })),
        totalNodes: d.nodes.length, totalEdges: d.edges.length,
      };
    }
    case 'import_media': {
      const d = ensureArrays(readCourse(args.course));
      const base = courseDir(args.course);
      const imported = [];
      const createdNodes = [];
      let lastId = null;
      for (const item of (args.items || [])) {
        let buf = null;
        if (item.base64) buf = decodeBase64(item.base64).buffer;
        else if (item.url) buf = await downloadBuffer(item.url);
        if (!buf || !buf.length) throw new Error('媒体没有内容: ' + (item.name || item.url || ''));
        const type = typeOfMedia(item.name || item.url || '', item.type);
        let fileName = safeFileName(item.name || path.basename((item.url || 'media').split('?')[0]));
        if (!path.extname(fileName)) fileName += MEDIA_EXT[type][0];
        const rel = `Assets/${type}/${fileName}`;
        const target = safeJoin(base, rel);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, buf);
        imported.push({ name: fileName, type, path: rel, size: buf.length, url: `/courses/${encodeURIComponent(args.course)}/${rel}` });
        if (item.createNode) {
          const t = type === 'video' ? 'Video' : type === 'image' ? 'Image' : 'Comment';
          const extra = type === 'video' ? { video: rel } : type === 'image' ? { image: rel } : { text: '音频：' + rel };
          const maxX = d.nodes.reduce((m, n) => Math.max(m, (n.position && n.position.x) || 0), 0);
          const node = { id: 'node_' + t.toLowerCase() + '_' + rand(), type: t, position: { x: maxX + 460, y: 0 }, data: nodeDefaults(t, item.title || fileName, extra) };
          d.nodes.push(node);
          if (lastId && args.autoLink !== false) linkNodes(d, lastId, node.id);
          lastId = node.id;
          createdNodes.push({ id: node.id, type: t, path: rel });
        }
      }
      writeCourse(args.course, d);
      return { ok: true, imported, createdNodes };
    }
    case 'list_media': {
      const base = courseDir(args.course);
      const assets = path.join(base, 'Assets');
      const out = [];
      function walk(dir, rel) {
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
          const p = rel ? `${rel}/${e.name}` : e.name;
          if (e.isDirectory()) walk(path.join(dir, e.name), p);
          else if (e.isFile()) {
            const st = fs.statSync(path.join(dir, e.name));
            out.push({ path: `Assets/${p}`, type: typeOfMedia(e.name), size: st.size, url: `/courses/${encodeURIComponent(args.course)}/Assets/${p}` });
          }
        }
      }
      if (fs.existsSync(assets)) walk(assets, '');
      return { count: out.length, items: out };
    }
    case 'describe_node_types':
      return {
        Start: { purpose: '课程入口', fields: ['title', 'entryNodeId'] },
        VideoContext: { purpose: '带互动块的视频场景', fields: ['title', 'video', 'idleLoopVideo', 'isLooping', 'audioBlocks', 'text', 'question', 'enterTransitionMode', 'exitTransitionMode'] },
        ImageContext: { purpose: '带互动块的图片场景', fields: ['title', 'image', 'fit', 'backgroundColor', 'advanceMode', 'autoAdvanceSeconds', 'text', 'question'] },
        Video: { purpose: '线性播放视频', fields: ['title', 'video', 'idleLoopVideo', 'isLooping', 'nextNodeId', 'text'] },
        Image: { purpose: '线性展示图片', fields: ['title', 'image', 'fit', 'backgroundColor', 'advanceMode', 'autoAdvanceSeconds', 'kenBurns', 'nextNodeId', 'text'] },
        Comment: { purpose: '编辑器注释，不参与播放', fields: ['text'] },
        LiveAnalytics: { purpose: '现场统计', fields: ['title', 'themePreset', 'wordCloudLayout', 'voteStatBlocks', 'advanceMode', 'nextNodeId'] },
        mediaPathRule: '图片 Assets/image/xxx.png，视频 Assets/video/xxx.mp4，音频 Assets/audio/xxx.mp3',
        scriptFormat: '## 场景标题 / 场景1：标题 / 第1场：标题；行内标注：旁白： 提问： 图片： 视频： 音频： 画面：',
      };
    case 'validate_course': {
      const d = readCourse(args.course);
      const ids = new Set((d.nodes || []).map((n) => n.id));
      const problems = [];
      for (const e of (d.edges || [])) {
        if (!ids.has(e.source)) problems.push({ type: 'dangling_edge', detail: `source ${e.source} 不存在` });
        if (!ids.has(e.target)) problems.push({ type: 'dangling_edge', detail: `target ${e.target} 不存在` });
      }
      if (d.entryNodeId && !ids.has(d.entryNodeId)) problems.push({ type: 'bad_entry', detail: `入口 ${d.entryNodeId} 不存在` });
      const seen = new Set();
      for (const n of (d.nodes || [])) { if (seen.has(n.id)) problems.push({ type: 'duplicate_id', detail: n.id }); seen.add(n.id); }
      return { ok: problems.length === 0, problems };
    }
    default: throw new Error('未知工具: ' + name);
  }
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY) throw new Error('body too large (300MB)');
    chunks.push(c);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const p = url.pathname;

    if (p === '/api/mcp/status' && req.method === 'GET') {
      const list = [...sessions.entries()].map(([id, s]) => ({
        sessionId: id.slice(0, 8), client: s.clientInfo?.name || 'unknown', version: s.clientInfo?.version || '',
        connectedAt: s.connectedAt, lastSeen: s.lastSeen, calls: s.calls, protocol: s.protocolVersion,
      }));
      return sendJson(res, 200, { ok: true, enabled: true, connections: list, totalTools: TOOLS.length });
    }
    if (p === '/api/mcp/tools' && req.method === 'GET') return sendJson(res, 200, { tools: TOOLS });
    if (p === '/api/mcp/call') {
      if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' }); return res.end(); }
      if (req.method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' });
      const body = await readBody(req);
      try {
        const result = await callTool(body.name, body.arguments || {});
        return sendJson(res, 200, { ok: true, result });
      } catch (e) {
        return sendJson(res, 200, { ok: false, error: e.message || String(e) });
      }
    }
    if (p === '/api/health') return sendJson(res, 200, { ok: true });

    if (p !== '/mcp') return sendJson(res, 404, { error: 'not found' });

    if (req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      res.write(': chixin-mcp alive\n\n');
      const h = setInterval(() => res.write(': ping\n\n'), 25000);
      req.on('close', () => clearInterval(h));
      return;
    }
    if (req.method !== 'POST') return sendJson(res, 405, { error: 'method not allowed' });
    const body = await readBody(req);
    const sid = req.headers['mcp-session-id'] || crypto.randomBytes(16).toString('hex');
    const msgs = Array.isArray(body) ? body : [body];
    const out = [];

    for (const msg of msgs) {
      const { id, method, params } = msg;
      if (method === 'initialize') {
        const clientInfo = params?.clientInfo || {};
        sessions.set(sid, { clientInfo, connectedAt: Date.now(), lastSeen: Date.now(), calls: 0, protocolVersion: params?.protocolVersion || PROTOCOL_VERSION });
        out.push(rpcResult(id, {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'chixin-canvas-mcp', version: '2.0.0' },
        }));
      } else if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
        const s = sessions.get(sid); if (s) s.lastSeen = Date.now();
      } else if (method === 'ping') {
        out.push(rpcResult(id, {}));
      } else if (method === 'tools/list') {
        const s = sessions.get(sid); if (s) { s.calls++; s.lastSeen = Date.now(); }
        out.push(rpcResult(id, { tools: TOOLS }));
      } else if (method === 'tools/call') {
        const s = sessions.get(sid); if (s) { s.calls++; s.lastSeen = Date.now(); }
        try {
          const result = await callTool(params?.name, params?.arguments || {});
          out.push(rpcResult(id, { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }], isError: false }));
        } catch (e) {
          out.push(rpcResult(id, { content: [{ type: 'text', text: '错误: ' + e.message }], isError: true }));
        }
      } else {
        out.push(rpcError(id, -32601, 'method not found: ' + method));
      }
    }

    const headers = { 'Mcp-Session-Id': sid };
    if (out.length === 0) { res.writeHead(202, headers); return res.end(); }
    return sendJson(res, 200, Array.isArray(body) ? out : out[0], headers);
  } catch (e) {
    return sendJson(res, 500, { jsonrpc: '2.0', id: null, error: { code: -32603, message: e.message } });
  }
});

server.listen(PORT, '0.0.0.0', () => console.log(`chixin-mcp v2 on ${PORT}, courses=${COURSES_DIR}`));
