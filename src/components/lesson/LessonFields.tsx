import { useCallback, useEffect, useState } from 'react';
import { useProjectStore } from '../../store/useProjectStore';
import { createObjectUrl } from '../../lib/fileSystem';
import { useAssetPreviewUrl } from '../../hooks/useAssetPreviewUrl';
import type { Lesson } from '../../types/lesson';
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

const names = { question: '提问', sequence: '逐条揭晓', discussion: '分组讨论', routes: '路线演示', campaign: 'MapStage 战局推演' };

export default function LessonFields({ lesson, image, change }: {
  lesson: Lesson; image?: string; change: (value: Lesson) => void;
}) {
  const src = useAssetPreviewUrl(image);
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
      <LessonStage key={replay} lesson={lesson} feed={[]} rounds={[]} preview resolveAsset={resolveAsset}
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
    <TextField label="下一页按钮" text={lesson.next} change={next => change({ ...lesson, next })} />
  </section>;
}
