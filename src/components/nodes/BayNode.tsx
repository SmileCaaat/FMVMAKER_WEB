import { Handle, Position } from '@xyflow/react';
import { Clapperboard, Play, Smartphone } from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import type { BayLesson, FlowLesson, VoyageLesson } from '../../types/lesson';
import type { AudioEmbeddedBlock } from '../../types/project';
import NodeMediaPreview from './NodeMediaPreview';
import NodeAudioBlocksSection from './NodeAudioBlocksSection';
import NodeInlineTitle from './NodeInlineTitle';

const captions = {
  transit:'三维线路', rules:'规则配对', dragon:'现场观察', games:'志愿服务',
};

// Use stored stills here. Only the selected lesson needs an interactive preview.
export default function BayNode({id,lesson,data,audio,selected}:{
  id:string;lesson:BayLesson | FlowLesson | VoyageLesson;data:Record<string,unknown>;
  audio:AudioEmbeddedBlock[];selected:boolean;
}){
  const play=useProjectStore(s=>s.startPreviewFromNode);
  const board=lesson.kind==='flowBoard';
  const cover=board?lesson.stills?.[1]||lesson.art:lesson.kind==='bayVoyage'?lesson.art:lesson.photo||lesson.art;
  const label=lesson.voyage?.label??(board?'手机点选 · 课堂讨论':lesson.kind==='bayAtlas'?captions[lesson.mode]:lesson.chapter);
  const film=lesson.voyage?.film;
  const mobile=lesson.voyage?.activity||board;
  return <div className={'fmv-node bay-node'+(selected?' selected':'')} data-kind={board?'board':lesson.mode}>
    <Handle type="target" position={Position.Left} id="flow-in" className="handle-flow"/>
    <NodeInlineTitle nodeId={id} nodeType="Image" data={data}/>
    <div className="bay-node-art">
      <NodeMediaPreview path={lesson.voyage?.thumbnail||cover} kind="image"/>
      <span>{label}</span>
      {lesson.voyage&&(film||mobile)&&<i className="bay-node-badges">
        {film&&<Clapperboard size={16} aria-label={film.title}/>}
        {mobile&&<Smartphone size={16} aria-label="手机互动"/>}
      </i>}
    </div>
    <div className="bay-node-actions">
      <button className="nodrag nopan bay-play-node" title="从这里预览" aria-label={'预览'+data.title}
        onClick={e=>{e.stopPropagation();play(id);}}><Play size={14} fill="currentColor"/>预览</button>
      <NodeAudioBlocksSection nodeId={id} blocks={audio} isNodeSelected={selected}/>
    </div>
    <Handle type="source" position={Position.Right} id="flow-out" className="handle-flow"/>
  </div>;
}
