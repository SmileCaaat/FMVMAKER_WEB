// Standalone CloudBase audience. This entry has no editor, host controls or course assets.
import { createRoot } from 'react-dom/client'
import '../styles/global.css'
import LiveAudienceView from '../components/live/LiveAudienceView'

const params=new URLSearchParams(location.search)
const id=params.get('room')?.trim()
createRoot(document.getElementById('root')!).render(
  id&&id.length<=96&&!/[/?#\s]/.test(id)
    ?<LiveAudienceView roomId={id}/>
    :<main style={{maxWidth:480,margin:'15vh auto',background:'#fffcf1',padding:28,color:'#094649',borderRadius:14}}>
      <h1>加入课堂</h1>
      <p>请扫描老师大屏上的学生码。进入后保留页面，弹幕和课堂题目都在这里。</p>
    </main>,
)
