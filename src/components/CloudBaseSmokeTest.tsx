import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ensureCloudbaseAuth,
  getCloudbaseDb,
  isCloudbaseConfigured,
} from '../lib/cloudbase'

type DanmakuDoc = {
  _id: string
  roomId?: string
  text?: string
  createdAt?: number
}

const TEST_ROOM_ID = 'fmv-smoke-test'

export default function CloudBaseSmokeTest() {
  const [status, setStatus] = useState('准备中…')
  const [rooms, setRooms] = useState<unknown[]>([])
  const [danmaku, setDanmaku] = useState<DanmakuDoc[]>([])
  const [text, setText] = useState('测试弹幕')
  const watcherRef = useRef<{ close: () => void } | null>(null)

  const refreshRooms = useCallback(async () => {
    await ensureCloudbaseAuth()
    const db = getCloudbaseDb()
    const res = await db.collection('live_rooms').limit(10).get()
    setRooms(res.data ?? [])
  }, [])

  useEffect(() => {
    if (!isCloudbaseConfigured()) {
      setStatus('未配置：请创建 .env.local（见 .env.example）')
      return
    }

    let cancelled = false

    ;(async () => {
      try {
        await ensureCloudbaseAuth()
        if (cancelled) return
        setStatus('已匿名登录')

        await refreshRooms()

        const db = getCloudbaseDb()
        const watcher = db
          .collection('live_danmaku')
          .where({ roomId: TEST_ROOM_ID })
          .watch({
            onChange(snapshot) {
              const list = (snapshot.docs ?? []) as DanmakuDoc[]
              setDanmaku(list.sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0)))
            },
            onError(err) {
              console.error(err)
              setStatus(`监听失败: ${String(err)}`)
            },
          })
        watcherRef.current = watcher
      } catch (e) {
        setStatus(`错误: ${e instanceof Error ? e.message : String(e)}`)
      }
    })()

    return () => {
      cancelled = true
      watcherRef.current?.close()
      watcherRef.current = null
    }
  }, [refreshRooms])

  const sendDanmaku = async () => {
    await ensureCloudbaseAuth()
    const db = getCloudbaseDb()
    await db.collection('live_danmaku').add({
      roomId: TEST_ROOM_ID,
      text: text.trim() || '空',
      createdAt: Date.now(),
    })
    setStatus('已发送弹幕')
  }

  const createTestRoom = async () => {
    await ensureCloudbaseAuth()
    const db = getCloudbaseDb()
    await db.collection('live_rooms').add({
      status: 'waiting',
      currentQuestionId: '',
      createdAt: Date.now(),
    })
    setStatus('已创建 live_rooms 文档')
    await refreshRooms()
  }

  if (!isCloudbaseConfigured()) {
    return (
      <div className="cloudbase-smoke-test">
        <h1>CloudBase 联调</h1>
        <p>{status}</p>
        <pre>
          {`复制 .env.example → .env.local\n填写 VITE_CLOUDBASE_ENV_ID\n填写 VITE_CLOUDBASE_ACCESS_KEY（Publishable Key）\n重启 npm run dev`}
        </pre>
      </div>
    )
  }

  return (
    <div className="cloudbase-smoke-test">
      <h1>CloudBase 联调</h1>
      <p className="cloudbase-smoke-status">{status}</p>
      <p>
        房间 <code>{TEST_ROOM_ID}</code> 的弹幕会实时同步；可开两个浏览器窗口对比。
      </p>

      <section>
        <h2>live_rooms</h2>
        <button type="button" onClick={() => void createTestRoom()}>
          创建一条测试房间
        </button>
        <button type="button" onClick={() => void refreshRooms()}>
          刷新列表
        </button>
        <pre>{JSON.stringify(rooms, null, 2)}</pre>
      </section>

      <section>
        <h2>live_danmaku（实时）</h2>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="弹幕内容"
        />
        <button type="button" onClick={() => void sendDanmaku()}>
          发送
        </button>
        <ul>
          {danmaku.map((d) => (
            <li key={d._id}>
              {d.text} <small>{d.createdAt}</small>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
