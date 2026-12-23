/**
 * 赤心画布的局域网互动。Node 20+，仅用内置模块。
 * 教师在本机开课后才监听手机端口。手机端没有课程文件、编辑器 API 或云配置。
 */
import { randomBytes, randomInt } from 'node:crypto'
import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import { readFileSync, createReadStream, statSync } from 'node:fs'
import { dirname, extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { spawn } from 'node:child_process'

const token = () => randomBytes(24).toString('hex')
const ownerIdle = 90 * 60 * 1000
const maxParticipants = 500
const lobby = { round:'__lobby', title:'课堂弹幕', prompt:'', columns:[] }

function check(test, message, status = 400) {
  if (!test) throw Object.assign(new Error(message), { status })
}

function send(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(data))
}

async function readJSON(req) {
  check(req.headers['content-type']?.split(';')[0] === 'application/json', '只接受 JSON', 415)
  const parts = []
  let size = 0
  for await (const part of req) {
    size += part.length
    check(size <= 65536, '消息过长，请精简文字', 413)
    parts.push(part)
  }
  let data
  try { data = JSON.parse(Buffer.concat(parts).toString()) } catch { /* invalid */ }
  check(data && typeof data === 'object' && !Array.isArray(data), '无法读取请求')
  return data
}

function short(value, max) {
  check(typeof value === 'string' && value.length <= max, '请检查文字长度')
  return value.trim()
}

function readBoard(body) {
  const round=body.round
  if (round !== undefined) check(typeof round==='string' && /^[a-z0-9-]{1,48}$/.test(round), '题目编号无效')
  check(Array.isArray(body.columns) && body.columns.length<=3 && body.columns.length>=(round?1:3), '互动选项数量有误')
  const columns = body.columns.map(col => {
    check(col && Array.isArray(col.items) && col.items.length > 0 && col.items.length <= 5, '每列需 1 到 5 项')
    return { label: short(col.label, 12), items: col.items.map(text => short(text, 22)) }
  })
  const board={ round, title: short(body.title, 80), prompt: short(body.prompt, 160), columns }
  if (body.inquiries !== undefined) {
    check(Array.isArray(body.inquiries)&&body.inquiries.length===columns[0].items.length,'请检查探究题与选项的对应关系')
    board.inquiries=body.inquiries.map(text=>short(text,640))
  }
  return board
}

// A route is a complete choice from each column plus an optional plain-text note.
function readChoice(body, board) {
  const { route } = body
  check(Array.isArray(route) && route.length === board.columns.length &&
    route.every((n,i) => Number.isInteger(n) && n >= 0 && n < board.columns[i].items.length), '请在每组选一项')
  return { route, note: short(body.note ?? '',64) }
}

// Teacher phone controls are positions in a short, local list, never arbitrary commands.
function readCue(body) {
  check(Number.isSafeInteger(body.id) && body.id>0, '请刷新教师提示')
  check(Array.isArray(body.actions) && body.actions.length<=16, '本幕操作过多')
  return {
    id:body.id, pages:short(body.pages,32), title:short(body.title,160),
    label:short(body.label,80), guide:short(body.guide,1600),
    round:body.round ? short(body.round,48) : undefined,
    actions:body.actions.map(item=>{
      check(item && ['back','next','tool'].includes(item.role),'操作类型有误')
      return {label:short(item.label,80), role:item.role, active:!!item.active}
    }),
  }
}

function localHosts() {
  const addresses = []
  for (const [name, records] of Object.entries(networkInterfaces())) {
    for (const { address, family, internal } of records ?? []) {
      if (internal || family !== 'IPv4' || !/^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(address)) continue
      const priority = /wlan|wi-?fi|无线/i.test(name) ? 0 : /virtual|vmware|wsl|vpn|vgate|vEthernet|docker|tun/i.test(name) ? 2 : 1
      addresses.push({ address, priority })
    }
  }
  return [...new Set([...addresses.sort((a,b) => a.priority - b.priority).map(a => a.address), '127.0.0.1'])]
}

function listen(server, host) {
  return new Promise((ok, fail) => {
    server.once('error', fail)
    server.listen(0, host, () => {
      server.off('error', fail)
      ok(server.address().port)
    })
  })
}

function onlyLocal(req) {
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) &&
    /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? '')
}

const html = '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>互动课堂 · 赤心画布</title><link rel="stylesheet" href="/board.css"><div id="root"></div><script src="/board.js"></script></html>'

// A separate, short-lived HTTP listener per room keeps LAN students off the teacher host.
export function createFlowService(mobileDir) {
  const rooms = new Map()
  const close = room => {
    rooms.delete(room.id)
    clearInterval(room.sweep)
    room.receiver?.()
    room.server.close()
    room.entries.clear()
    room.rounds.clear()
    room.projected = []
    room.pending.clear()
    room.chat?.last.clear()
    if (room.chat) room.chat.messages.length=0
  }

  async function create(body) {
    const board=body.lobby===true ? lobby : readBoard(body)
    let chat
    if (body.danmaku!==undefined) {
      check(board.round && Array.isArray(body.danmaku) && body.danmaku.length<=12, '请检查弹幕设置')
      chat={phrases:body.danmaku.map(v=>short(v,50)),last:new Map(),messages:[],cursor:0}
    }
    const cloud=body.cloud===true
    check(board!==lobby||chat||cloud, '请先开启课堂弹幕')
    check(rooms.size < 8, '本机课堂已满，请先结束其他互动', 429)
    const files = new Map()
    for (const name of ['board.js', 'board.css']) {
      const bytes = readFileSync(join(mobileDir, name))
      files.set('/' + name, { bytes, zipped: gzipSync(bytes), type: name.endsWith('.css') ? 'text/css' : 'text/javascript' })
    }
    const room = {
      id: randomBytes(8).toString('hex'), owner: token(), desk: token(), phone: null, board,
      chat, cloud, waiting:board===lobby, accepting: board!==lobby, revision: 0, entries: new Map(), projected: [], pending: new Map(),
      activeAt: Date.now(), hosts: localHosts(), rounds:new Map(),
    }
    room.server = createServer((req, res) => {
      res.setHeader('Referrer-Policy', 'no-referrer')
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
      if (!room.hosts.includes(req.headers.host?.split(':')[0])) return send(res, 403, { error: '请使用课堂二维码进入' })
      const url = new URL(req.url, 'http://localhost')
      if (url.pathname === '/' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
        return res.end(html)
      }
      const file = files.get(url.pathname)
      if (file && req.method === 'GET') {
        const gzip = /\bgzip\b/.test(req.headers['accept-encoding'])
        res.writeHead(200, {
          'Content-Type': file.type + '; charset=utf-8', Vary: 'Accept-Encoding',
          ...(gzip ? { 'Content-Encoding': 'gzip' } : {}),
        })
        return res.end(gzip ? file.zipped : file.bytes)
      }
      void handle(req, res, room)
    })
    const port = await listen(room.server, room.hosts.length > 1 ? '0.0.0.0' : '127.0.0.1')
    rooms.set(room.id, room)
    room.sweep = setInterval(() => {
      const now = Date.now()
      if (now - room.activeAt > ownerIdle) close(room)
      for (const [code, p] of room.pending) if (p.expires <= now) room.pending.delete(code)
    }, 30000)
    room.sweep.unref()
    return { id: room.id, owner: room.owner, desk: room.desk,
      links: room.hosts.map(ip => 'http://' + ip + ':' + port + '/?board=' + room.id) }
  }

  async function handle(req, res, mobileRoom) {
    try {
      if (!mobileRoom) check(onlyLocal(req), '请在授课电脑上用 localhost 打开课堂', 403)
      if (req.headers.origin) check(new URL(req.headers.origin).host === req.headers.host, '请通过本机课堂页面操作', 403)
      const url = new URL(req.url, 'http://localhost')
      const post = req.method === 'POST'
      if (!mobileRoom && url.pathname === '/api/ink' && post) {
        return send(res, 201, await create(await readJSON(req)))
      }
      const match = /^\/api\/ink\/([a-f0-9]{16})\/([a-z]+)$/.exec(url.pathname)
      const room = match && rooms.get(match[1])
      check(room && (!mobileRoom || room === mobileRoom), '本轮互动已结束，请重新扫码', 410)
      const action = match[2]
      const key = req.headers.authorization?.match(/^Bearer ([a-f0-9]{48})$/)?.[1]
      const owner = !mobileRoom && key === room.owner
      const teacher = owner || (key && (room.desk === key || room.phone === key))
      if (owner) room.activeAt = Date.now()
      const reply = data => send(res, 200, data)
      const tally = ({board,entries}) => ({
        round:board.round, count:entries.size, title:board.title, columns:board.columns,
        counts:board.columns.map((c,i)=>{
          const totals=c.items.map(()=>0)
          for(const item of entries.values()) totals[item.choice.route[i]]++
          return totals
        }),
      })
      const state = () => ({
        accepting: room.accepting, count: room.entries.size, revision: room.revision,
        projected: room.projected,
        ...(room.board.round ? {round:room.board.round, counts:tally(room).counts} : {}),
      })
      if (!post) {
        check(req.method === 'GET', '请求方式错误', 405)
        if (action === 'task' && room.cloud) return reply({pairOnly:true})
        if (action === 'task') return reply({
          board: room.waiting ? null : room.board, accepting: room.accepting, danmaku:room.chat?.phrases,
          ...(room.waiting && room.board!==lobby ? {paused:true} : {}),
        })
        if (action === 'access') {
          if (key && room.phone === key) return reply({ ready: true })
          check(key && [...room.pending.values()].some(p => p.key === key && p.expires > Date.now()), '配对码已失效，请重新申请', 403)
          return reply({ ready: false })
        }
        check(teacher, '请先在授课电脑上完成教师配对', 403)
        // Separate sequence for public comments. Never send answers or the teacher feed to students.
        if (action==='danmaku' && owner && room.chat) {
          const after=Number(url.searchParams.get('after')||0)
          check(Number.isSafeInteger(after)&&after>=0,'弹幕序号无效')
          const {cursor,messages}=room.chat
          return reply({cursor,messages:cursor>after?messages.slice(-Math.min(cursor-after,messages.length)):[]})
        }
        if (action === 'summary' && owner && room.board.round) {
          return reply(Object.fromEntries([...room.rounds.values(),room].filter(r=>r.board!==lobby).map(r=>[r.board.round,tally(r)])))
        }
        const since = Number(url.searchParams.get('since') || -1)
        if (action === 'screen' && owner) {
          return reply(since === room.revision ? { unchanged: true } : state())
        }
        if (action === 'desk') {
          const changed=room.board.round && room.board.round!==url.searchParams.get('round')
          if (!changed && since === room.revision) return reply({ unchanged: true })
          return reply({ ...state(), board: room.board, cue: room.cue,
            entries: [...room.entries.values()].filter(e => changed || e.revision > since) })
        }
        check(false, '没有此项操作', 404)
      }

      const body = await readJSON(req)
      check(rooms.has(room.id), '本轮互动已结束', 410)
      // A single outstanding request on the teacher laptop. New slides cancel
      // the previous listener, so a delayed tap cannot advance another slide.
      if (action==='cue' && owner && room.board.round) {
        const cue=readCue(body)
        check(!room.cue || cue.id>=room.cue.id, '画面已更新',409)
        room.receiver?.()
        if (room.cue?.id!==cue.id) {
          room.cue=cue
          room.revision++
        }
        const finish = index => {
          if (room.receiver!==finish) return
          clearTimeout(timer)
          room.receiver=undefined
          if (!res.destroyed && !res.writableEnded) reply(rooms.has(room.id)?{index}:{closed:true})
        }
        const timer=setTimeout(finish,5000)
        room.receiver=finish
        res.once('close',()=>finish())
        return
      }
      if (action==='tap' && teacher && room.board.round) {
        const {id,index}=body
        check(room.cue && id===room.cue.id && id!==room.lastTap,'画面已更新，请稍后再点',409)
        check(Number.isInteger(index)&&room.cue.actions[index], '本幕没有这个操作')
        check(room.receiver,'大屏正在切换，请稍后再点',409)
        room.lastTap=id
        room.receiver(index)
        return reply({ok:true})
      }
      if(action === 'switch' && owner) {
        const board=readBoard(body)
        check(room.board.round && board.round, '本次互动不能切换题目')
        const previous=room.board===lobby?undefined:tally(room)
        if (board.round !== room.board.round) {
          const saved=room.rounds.get(board.round)
          check(saved || room.rounds.size < 32, '本节课题目已满')
          check(!saved || JSON.stringify(saved.board.columns)===JSON.stringify(board.columns),'本题选项已修改，请重新开课')
          if(room.board!==lobby)room.rounds.set(room.board.round,{board:room.board,entries:room.entries,projected:room.projected})
          room.rounds.delete(board.round)
          room.board=board
          room.entries=saved?.entries ?? new Map()
          room.projected=saved?.projected ?? []
        }
        room.accepting=true
        room.waiting=false
        room.revision++
        return reply({...state(),previous})
      }
      if (['pause','submit','project'].includes(action) && room.board.round) {
        check(body.round === room.board.round, '老师已切换题目，请稍后再试', 409)
      }
      if (action === 'request') {
        check(room.pending.size < 32, '申请过多，请稍后重试', 429)
        let code
        do { code = String(randomInt(100000, 1000000)) } while (room.pending.has(code))
        const pending = { key: token(), expires: Date.now() + 120000 }
        room.pending.set(code, pending)
        return reply({ code, key: pending.key })
      }
      if (action==='danmaku' && room.chat) {
        const {author}=body
        check(typeof author==='string' && /^[a-f0-9]{32}$/.test(author), '请重新扫码')
        const text=short(body.text,64).replace(/[\s\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]+/gu,' ').trim()
        check(text && !/[\u0000-\u001f\u007f]/u.test(text), '请输入弹幕内容')
        const chat=room.chat
        const now=Date.now()
        const last=chat.last.get(author)
        check(last||chat.last.size<maxParticipants,'课堂人数已满',429)
        check(!last || now-last>=1500,'发送太快了，请稍等一下',429)
        chat.last.set(author,now)
        chat.messages.push({_id:String(++chat.cursor),roomId:room.id,userId:author,text,createdAt:now})
        if(chat.messages.length>256) chat.messages.shift()
        return reply({ok:true})
      }
      if (action === 'submit') {
        check(!room.cloud,'请回到开课时的互动页面提交',403)
        check(room.accepting, '老师已暂停提交，作品仍保留在本机', 409)
        check(/^[a-f0-9]{32}$/.test(body.author ?? '') && typeof body.author === 'string', '请重新扫码')
        const entry = room.entries.get(body.author)
        check(entry || room.entries.size < maxParticipants, '本轮提交数量已达上限', 429)
        const choice = readChoice(body, room.board)
        const item = { number: entry?.number ?? room.entries.size + 1, revision: ++room.revision, choice }
        room.entries.set(body.author, item)
        return reply({ number: item.number, revision: item.revision })
      }
      check(teacher, '需要教师授权', 403)
      if (action === 'pair' && owner) {
        const pair = room.pending.get(body.code)
        check(pair && pair.expires > Date.now(), '配对码有误或已过期，请核对教师手机')
        room.pending.delete(body.code)
        room.phone = pair.key
        return reply({ ok: true })
      }
      if (action === 'end' && owner) {
        close(room)
        return reply({ ok: true })
      }
      if (action === 'pause') {
        check(typeof body.accepting === 'boolean', '请选择提交状态')
        check(!body.accepting||(!room.waiting&&room.board!==lobby),'请先回到互动页面',409)
        if (owner && (room.chat||room.cloud) && !body.accepting && body.waiting===true) room.waiting=true
        room.accepting = body.accepting
      } else if (action === 'collect' && owner && room.cloud) {
        // Only the authenticated projector mirrors complete CloudBase votes.
        // Prior projections remain immutable after a student changes their answer.
        check(body.round===room.board.round && room.accepting && !room.waiting,'该题目前未在收稿',409)
        check(Array.isArray(body.entries)&&body.entries.length<=64,'请分批同步回答')
        const items=body.entries.map(value=>{
          check(value&&typeof value.author==='string'&&value.author.length>0&&value.author.length<=96,'回答编号无效')
          return {author:value.author,choice:readChoice(value,room.board)}
        })
        const newUsers=new Set(items.filter(item=>!room.entries.has(item.author)).map(item=>item.author))
        check(room.entries.size+newUsers.size<=maxParticipants,'本轮提交数量已达上限',429)
        for(const {author,choice} of items){
          const before=room.entries.get(author)
          if(before&&before.choice.note===choice.note&&before.choice.route.join('.')===choice.route.join('.'))continue
          room.entries.set(author,{number:before?.number??room.entries.size+1,choice,revision:++room.revision})
        }
      } else if (action === 'project') {
        check(Array.isArray(body.picks) && body.picks.length <= 2, '最多选两份回答')
        const items = [...room.entries.values()]
        const selected = body.picks.map(pick => {
          const item = items[pick?.number - 1]
          check(item && item.number === pick.number && item.revision === pick.revision,
            '学生更新了作品，请重新查看后再选', 409)
          return item
        })
        check(new Set(selected).size === selected.length, '请选不同的作品')
        // Submissions replace immutable entries. A student's later edits cannot change this selection.
        room.projected = selected
      } else {
        check(false, '没有此项操作', 404)
      }
      room.revision++
      reply(state())
    } catch (error) {
      send(res, error.status ?? 500, { error: error.status ? error.message : '互动服务暂不可用，请检查播放器文件或重新启动' })
    }
  }

  return {
    middleware(req, res, next) {
      if (!/^\/api\/ink(?:\/|$|\?)/.test(req.url ?? '')) return next()
      void handle(req, res)
    },
    dispose() { for (const room of rooms.values()) close(room) },
  }
}

const types = {
  '.css': 'text/css', '.js': 'text/javascript', '.html': 'text/html', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.gif': 'image/gif', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
}

// In an extracted pack only the teacher computer can access the full player.
export async function startFlowPlayer(dir) {
  const service = createFlowService(dir)
  const server = createServer((req, res) => service.middleware(req, res, () => {
    try {
      check(onlyLocal(req) && req.method === 'GET', '仅限本机')
      const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).slice(1) || 'index.html'
      if (name === 'favicon.ico') { res.writeHead(204); res.end(); return }
      const file = resolve(dir, name)
      check(['index.html', 'player.js', 'player.css', 'bay-scene.js'].includes(name) ||
        file.startsWith(resolve(dir, 'Assets') + sep), '未找到')
      const type = types[extname(file).toLowerCase()]
      const stat=statSync(file)
      check(type && stat.isFile(), '未找到')
      const headers={ 'Content-Type': type, 'Cache-Control': 'no-cache', 'Accept-Ranges':'bytes' }
      const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
      const start=range?Number(range[1]):0
      const end=range?.[2]?Math.min(Number(range[2]),stat.size-1):stat.size-1
      if(range && (start>end || start>=stat.size)){
        res.writeHead(416,{'Content-Range':'bytes */'+stat.size});res.end();return
      }
      if(range) headers['Content-Range']='bytes '+start+'-'+end+'/'+stat.size
      headers['Content-Length']=end-start+1
      res.writeHead(range?206:200,headers)
      if(!stat.size){res.end();return}
      const stream=createReadStream(file,{start,end})
      res.on('close',()=>stream.destroy())
      stream.on('error', () => res.destroy()).pipe(res)
    } catch { send(res, 404, { error: '未找到' }) }
  }))
  server.once('close', service.dispose)
  const port = await listen(server, '127.0.0.1')
  return { server, url: 'http://127.0.0.1:' + port + '/' }
}

const self = fileURLToPath(import.meta.url)
if (process.argv[1] && resolve(process.argv[1]) === self) {
  const { url } = await startFlowPlayer(dirname(self))
  console.log('Open in Chrome / Edge: ' + url + '\nKeep this window open during the class.')
  if (process.argv.includes('--open')) {
    const program = process.platform === 'win32' ? 'explorer.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open'
    spawn(program, [url], { windowsHide: true, stdio: 'ignore', detached: true }).on('error', () => {}).unref()
  }
}
