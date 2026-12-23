import { useCallback, useEffect, useMemo, useState } from 'react';
import { useProjectStore } from '../../store/useProjectStore';
import { createObjectUrl } from '../../lib/fileSystem';
import { useAssetPreviewUrl } from '../../hooks/useAssetPreviewUrl';
import type { FlowLesson, Lesson } from '../../types/lesson';
import LessonStage from './LessonStage';

function TextField({ label, text, change, rows }: {
  label: string; text: string; change: (value: string) => void; rows?: number;
}) {
  return <label className="field">
    <span className="field-label">{label}</span>
    {rows ? <textarea value={text} rows={rows} onChange={e => change(e.target.value)} />
      : <input value={text} onChange={e => change(e.target.value)} />}
  </label>;
}

const names = { question: '提问', sequence: '逐条揭晓', discussion: '分组讨论', routes: '路线演示',
  campaign: 'MapStage 战局推演', flowBoard: '湾区路线点选', bayAtlas: '湾区互动案例', bayVoyage:'湾区全程课堂' };

function RouteFields({ task, change }: {task:FlowLesson; change:(task:FlowLesson)=>void}) {
  const discussion=task.discussion;
  const edit=(delta:Partial<NonNullable<FlowLesson['discussion']>>)=>{
    if (discussion) change({...task,discussion:{...discussion,...delta}});
  };
  return <>
    <TextField label="学生手机上的选填问题" text={task.prompt} change={prompt=>change({...task,prompt})}/>
    {task.columns.map((col,c)=>{
      const patch=(delta:Partial<typeof col>)=>change({...task,columns:task.columns.map((v,i)=>i===c?{...v,...delta}:v)});
      return <details key={c}>
        <summary>{c+1}&emsp;{col.label}</summary>
        <TextField label="步骤名" text={col.label} change={label=>patch({label})}/>
        {col.items.map((text,k)=><TextField key={k} label={'选项 '+(k+1)} text={text} rows={c===1?2:undefined}
          change={value=>patch({items:col.items.map((v,i)=>i===k?value:v)})}/>)}
        <label className="field"><span className="field-label">示例选项</span>
          <select value={task.example[c]} onChange={e=>change({...task,example:task.example.map((v,i)=>i===c?Number(e.target.value):v)})}>
            {col.items.map((v,i)=><option key={i} value={i}>{v.replace('\n',' · ')}</option>)}
          </select>
        </label>
      </details>;
    })}
    {task.scenarios?.map((row,r)=><details key={r}>
      <summary>{task.columns[0].items[r]}的协作情境</summary>
      {row.map((item,c)=>{
        const patch=(delta:Partial<typeof item>)=>change({...task,scenarios:task.scenarios?.map((group,i)=>
          i!==r ? group : group.map((v,j)=>j===c?{...v,...delta}:v))});
        return <details key={c}>
          <summary>{task.columns[1].items[c].replace('\n',' · ')}</summary>
          <TextField label="怎样协作" text={item.action} change={action=>patch({action})}/>
          {item.inputs&&<>
            <TextField label="协作条件一" text={item.inputs[0]} change={value=>patch({inputs:[value,item.inputs![1]]})}/>
            <TextField label="协作条件二" text={item.inputs[1]} change={value=>patch({inputs:[item.inputs![0],value]})}/>
          </>}
          <TextField label="形成什么" text={item.product} change={product=>patch({product})}/>
          <TextField label="服务对象" text={item.audience} change={audience=>patch({audience})}/>
          {item.questions?.map((text,i)=><TextField key={i} label={discussion?.obstacles[i]+'追问'} rows={2} text={text}
            change={value=>patch({questions:item.questions?.map((v,j)=>j===i?value:v)})}/>)}
        </details>;
      })}
    </details>)}
    {discussion&&<>
      <details>
        <summary>熔炉与堵点</summary>
        <TextField label="湾区汇流入口" text={discussion.hub} change={hub=>edit({hub})}/>
        <TextField label="提出问题" text={discussion.question} change={question=>edit({question})}/>
        {discussion.obstacles.map((text,i)=><TextField key={i} label={'堵点 '+(i+1)} text={text}
          change={value=>edit({obstacles:discussion.obstacles.map((v,j)=>i===j?value:v)})}/>)}
        <TextField label="追问" text={discussion.challenge} change={challenge=>edit({challenge})}/>
        {discussion.questions?.map((row,c)=><details key={c}>
          <summary>{task.columns[1].items[c].split('\n')[0]}的默认追问</summary>
          {row.map((text,i)=><TextField key={i} label={discussion.obstacles[i]} text={text} rows={2}
            change={value=>edit({questions:discussion.questions?.map((q,r)=>r===c?q.map((v,j)=>i===j?value:v):q)})}/>)}
        </details>)}
      </details>
      <details>
        <summary>引文与三次高亮</summary>
        {discussion.quote.map((text,i)=><TextField key={i} label={i%2?'高亮 '+(i+1)/2:'正文'} text={text}
          change={value=>{const quote=discussion.quote.slice() as typeof discussion.quote;quote[i]=value;edit({quote});}}/>)}
        <TextField label="落款" text={discussion.speaker} rows={2} change={speaker=>edit({speaker})}/>
      </details>
    </>}
  </>;
}

export default function LessonFields({ lesson, image, change }: {
  lesson: Lesson; image?: string; change: (value: Lesson) => void;
}) {
  const src = useAssetPreviewUrl(image);
  const nodes = useProjectStore(s => lesson.voyage ? s.nodes : undefined);
  const course = useMemo(()=>nodes ? useProjectStore.getState().getProjectJson() : undefined,[nodes]);
  const dir = useProjectStore(s => s.dirHandle);
  const [urlBag] = useState(() => new Set<string>());
  useEffect(() => () => { urlBag.forEach(url => URL.revokeObjectURL(url)); urlBag.clear(); }, [urlBag]);
  const resolveAsset = useCallback(async (path:string) => {
    if (!dir) return null;
    const result = await createObjectUrl(dir,path);
    if (result?.startsWith('blob:')) urlBag.add(result);
    return result;
  }, [dir,urlBag]);
  const [replay, setReplay] = useState(0);
  return <section className="lesson-fields">
    <strong>课堂互动 · {names[lesson.kind]}</strong>
    <div className="lesson-mini">
      {src && <img src={src} alt="" />}
      <LessonStage key={replay} lesson={lesson} course={course??undefined} feed={[]} rounds={[]} preview resolveAsset={resolveAsset}
        onContinue={() => setReplay(replay + 1)} />
    </div>
    <p className="hint">可点击小样预演。最后一步会回到本页开头。</p>
    <TextField label="章节" text={lesson.chapter} change={chapter => change({ ...lesson, chapter })} />
    <TextField label={lesson.kind === 'question' ? '题干（回车分行）' : '画面标题'}
      rows={lesson.kind === 'question' ? 3 : 1} text={lesson.title} change={title => change({ ...lesson, title })} />
    {lesson.kind === 'question' && <>
      <TextField label="互动方式" text={lesson.mode} change={mode => change({ ...lesson, mode })} />
      <TextField label="提示语" rows={2} text={lesson.hint} change={hint => change({ ...lesson, hint })} />
      <label className="field-inline">
        <input type="checkbox" checked={!!lesson.responses}
          onChange={e => change({ ...lesson, responses: e.target.checked })} /> 显示“本题回应”
      </label>
    </>}
    {lesson.kind === 'sequence' && lesson.items.map((item, i) => (
      <details key={i}>
        <summary>{i + 1}&emsp;{item.title}</summary>
        <TextField label="小标题" text={item.title} change={title => change({
          ...lesson, items: lesson.items.map((it, j) => j === i ? { ...it, title } : it),
        })} />
        <TextField label="讲解" text={item.detail} rows={3} change={detail => change({
          ...lesson, items: lesson.items.map((it, j) => j === i ? { ...it, detail } : it),
        })} />
      </details>
    ))}
    {lesson.kind === 'routes' && <>
      {lesson.routes.map((route, i) => {
        const patch = (value: Partial<typeof route>) => change({
          ...lesson, routes: lesson.routes.map((it, j) => j === i ? { ...it, ...value } : it),
        });
        return <details key={i}>
          <summary>{i + 1}&emsp;{route.title}</summary>
          <TextField label="路线名" text={route.title} change={title => patch({ title })} />
          <TextField label="时间与地点" text={route.caption} change={caption => patch({ caption })} />
          <TextField label="讲解" rows={4} text={route.detail} change={detail => patch({ detail })} />
          <label className="field">
            <span className="field-label">线条颜色</span>
            <input type="color" value={route.color} onChange={e => patch({ color: e.target.value })} />
          </label>
        </details>;
      })}
      <TextField label="总览按钮" text={lesson.overview} change={overview => change({ ...lesson, overview })} />
      <TextField label="合看说明" rows={3} text={lesson.summary} change={summary => change({ ...lesson, summary })} />
    </>}
    {lesson.kind === 'campaign' && lesson.stages.map((s,i) => {
      const patch = (value: Partial<typeof s>) => change({
        ...lesson, stages: lesson.stages.map((it,j) => j===i ? { ...it, ...value } : it),
      });
      return <details key={i}>
        <summary>{i+1}&emsp;{s.title}</summary>
        {s.prediction && <>
          <TextField label="推测标题" text={s.prediction.title} change={title=>patch({prediction:{...s.prediction!,title}})} />
          <TextField label="推测前提" text={s.prediction.prompt} rows={3} change={prompt=>patch({prediction:{...s.prediction!,prompt}})} />
        </>}
        <TextField label="场景标题" text={s.headline} change={headline=>patch({ headline })} />
        <TextField label="课上提问" text={s.prompt} rows={3} change={prompt=>patch({ prompt })} />
        <TextField label="讲解标题" text={s.caption} change={caption=>patch({ caption })} />
        <TextField label="讲解要点" text={s.fact} rows={4} change={fact=>patch({ fact })} />
        <TextField label="出处" text={s.evidence} change={evidence=>patch({ evidence })} />
      </details>;
    })}
    {lesson.kind === 'discussion' && <>
      <TextField label="分组提示" rows={3} text={lesson.prompt} change={prompt => change({ ...lesson, prompt })} />
      <label className="field">
        <span className="field-label">讨论时长（秒）</span>
        <input type="number" min={1} max={3599} key={lesson.seconds} defaultValue={lesson.seconds}
          onBlur={e => {
            const seconds = Math.max(1, Math.min(3599, Math.floor(e.target.valueAsNumber || lesson.seconds)));
            e.target.value = String(seconds);
            change({ ...lesson, seconds });
            setReplay(replay + 1);
          }} />
      </label>
      <TextField label="点评标题" text={lesson.reviewTitle} change={reviewTitle => change({ ...lesson, reviewTitle })} />
      <TextField label="点评引导" rows={2} text={lesson.reviewPrompt} change={reviewPrompt => change({ ...lesson, reviewPrompt })} />
      {lesson.groups.map((group, i) => {
        const patch = (value: Partial<typeof group>) => change({
          ...lesson, groups: lesson.groups.map((g, j) => j === i ? { ...g, ...value } : g),
        });
        return <details key={group.blockId}>
          <summary>{String.fromCharCode(65+i)}&emsp;{group.title}</summary>
          <TextField label="组名" text={group.title} change={title => patch({ title })} />
          <TextField label="立场" rows={3} text={group.statement} change={statement => patch({ statement })} />
          <TextField label="点评" rows={3} text={group.review} change={review => patch({ review })} />
        </details>;
      })}
    </>}
    {lesson.voyage&&<>
      <TextField label="教师讲课提示" text={lesson.voyage.guide} rows={4}
        change={guide=>change({...lesson,voyage:{...lesson.voyage!,guide}})}/>
      {lesson.voyage.film&&<details><summary>影片《{lesson.voyage.film.title}》</summary>
        <TextField label="视频文件路径" text={lesson.voyage.film.path}
          change={path=>change({...lesson,voyage:{...lesson.voyage!,film:{...lesson.voyage!.film!,path}}})}/>
      </details>}
      {lesson.voyage.activity&&<details><summary>学生手机题目</summary>
        <TextField label="问题" text={lesson.voyage.activity.title} rows={2}
          change={title=>change({...lesson,voyage:{...lesson.voyage!,activity:{...lesson.voyage!.activity!,title}}})}/>
        <TextField label="留言提示" text={lesson.voyage.activity.prompt} rows={2}
          change={prompt=>change({...lesson,voyage:{...lesson.voyage!,activity:{...lesson.voyage!.activity!,prompt}}})}/>
        {lesson.voyage.activity.columns.map((col,c)=>col.items.map((option,k)=><TextField key={c+'-'+k} label={col.label+' '+(k+1)} text={option}
          change={value=>change({...lesson,voyage:{...lesson.voyage!,activity:{...lesson.voyage!.activity!,
            columns:lesson.voyage!.activity!.columns.map((v,i)=>i===c?{...v,items:v.items.map((t,j)=>j===k?value:t)}:v)}}})}/>))}
      </details>}
    </>}
    {lesson.kind==='bayVoyage'&&lesson.mode==='original'&&<>
      <details><summary>原稿第 {lesson.voyage.pages} 页 · {lesson.items.length} 幅画面</summary>
        {lesson.items.map((item,i)=><TextField key={i} label={item.label} text={item.image||''}
          change={image=>change({...lesson,items:lesson.items.map((v,j)=>j===i?{...v,image}:v)})}/>)}
      </details>
    </>}
    {lesson.kind==='bayVoyage'&&lesson.mode!=='original'&&<>
      <TextField label="课堂引导" rows={2} text={lesson.prompt} change={prompt=>change({...lesson,prompt})}/>
      {lesson.items.map((item,i)=>{
        const patch=(delta:Partial<typeof item>)=>change({...lesson,items:lesson.items.map((v,j)=>j===i?{...item,...delta}:v)});
        return <details key={i}><summary>{i+1}&emsp;{item.label}</summary>
          <TextField label="名称" text={item.label} change={label=>patch({label})}/>
          <TextField label="小标题" text={item.heading} change={heading=>patch({heading})}/>
          <TextField label="内容" rows={3} text={item.detail} change={detail=>patch({detail})}/>
          {item.aside&&<TextField label="追问或提示" rows={2} text={item.aside} change={aside=>patch({aside})}/>}
          {item.plan?.map((line,k)=><TextField key={k} label={['项目构想','本城分工','搭档分工','待解难题'][k]}
            text={line} rows={2} change={value=>patch({plan:item.plan?.map((s,j)=>j===k?value:s)})}/>)}
          {item.image&&<TextField label="图片文件" text={item.image} change={image=>patch({image})}/>}
          {item.pair&&<TextField label="选项或搭档" text={item.pair} change={pair=>patch({pair})}/>}
          {item.values?.map((v,k)=><label className="field" key={k}>
            <span className="field-label">{['粤港澳','东京','纽约','旧金山'][k]}</span>
            <input type="number" min={0} step="any" value={v}
              onChange={e=>patch({values:item.values!.map((n,j)=>k===j?Math.max(0,Number(e.target.value)):n)})}/>
          </label>)}
        </details>;
      })}
    </>}
    {lesson.kind==='flowBoard'&&<RouteFields task={lesson} change={change}/>}
    {lesson.kind==='bayAtlas'&&<>
      <TextField label="导航短标题" text={lesson.short} change={short=>change({...lesson,short})}/>
      <TextField label="课堂追问" rows={2} text={lesson.prompt} change={prompt=>change({...lesson,prompt})}/>
      {lesson.cases.map((item,i)=>{
        const patch=(delta:Partial<typeof item>)=>change({...lesson,cases:lesson.cases.map((v,j)=>i===j?{...v,...delta}:v)});
        return <details key={i}>
          <summary>{i+1}&emsp;{item.label}</summary>
          <TextField label="名称" text={item.label} change={label=>patch({label})}/>
          {item.context!==undefined&&<TextField label="情境" text={item.context} change={context=>patch({context})}/>}
          {lesson.mode!=='transit'&&<TextField label="小标题" text={item.heading} change={heading=>patch({heading})}/>}
          {item.figure!==undefined&&<TextField label="数值" text={item.figure} change={figure=>patch({figure})}/>}
          {item.unit!==undefined&&<TextField label="单位" text={item.unit} change={unit=>patch({unit})}/>}
          {item.match!==undefined&&<TextField label="配对答案" text={item.match} change={match=>patch({match})}/>}
          <TextField label="讲解" text={item.detail} rows={3} change={detail=>patch({detail})}/>
        </details>;
      })}
      {lesson.photo&&<TextField label="资料图说明" text={lesson.caption||''} change={caption=>change({...lesson,caption})}/>}
      <TextField label="资料来源（仅编辑器）" rows={2} text={lesson.credit} change={credit=>change({...lesson,credit})}/>
    </>}
    <TextField label="下一页按钮" text={lesson.next} change={next => change({ ...lesson, next })} />
  </section>;
}
