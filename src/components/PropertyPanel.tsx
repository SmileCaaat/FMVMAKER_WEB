import type { Node } from '@xyflow/react';
import LiveAnalyticsForm from './property/LiveAnalyticsForm';
import HotspotStyleEditor from './HotspotStyleEditor';
import HotspotShapeEditor from './HotspotShapeEditor';
import ButtonStyleEditor from './ButtonStyleEditor';
import InspectorStagePreview from './InspectorStagePreview';
import LessonFields from './lesson/LessonFields';
import type { Lesson } from '../types/lesson';
import { ProjectVariablesEditor, VariableConditionsEditor, VariableEffectsEditor } from './VariableFieldsEditor';
import { NodeTransitionFieldsEditor, ProjectTransitionEditor } from './TransitionFieldsEditor';
import { useAssetPreviewUrl } from '../hooks/useAssetPreviewUrl';
import { useProjectStore } from '../store/useProjectStore';
import type { FmvNodeType, KenBurnsSettings } from '../types/project';
import { DEFAULT_HOTSPOT_RECT } from '../types/project';

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
    </label>
  );
}

function ParticipateInVoteField({
  value,
  onChange,
}: {
  value?: boolean;
  onChange: (participateInVote: boolean) => void;
}) {
  return (
    <Field label="参与投票">
      <label className="checkbox-inline">
        <input
          type="checkbox"
          checked={value !== false}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span>在现场投票中作为可选项（票数仅供参考）</span>
      </label>
    </Field>
  );
}

function VideoSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const videos = useProjectStore((s) => s.assets.videos);
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">— 未选择 —</option>
      {videos.map((v) => (
        <option key={v} value={v}>
          {v}
        </option>
      ))}
    </select>
  );
}

function ImageSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const images = useProjectStore((s) => s.assets.images);
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">— 未选择 —</option>
      {images.map((v) => (
        <option key={v} value={v}>
          {v}
        </option>
      ))}
    </select>
  );
}

function AudioSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const audioFiles = useProjectStore((s) => s.assets.audio);
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">— 未选择 —</option>
      {audioFiles.map((v) => (
        <option key={v} value={v}>
          {v}
        </option>
      ))}
    </select>
  );
}

function NodeIdSelect({
  value,
  onChange,
  excludeId,
  forRetry,
  forReplay,
}: {
  value: string;
  onChange: (v: string) => void;
  excludeId?: string;
  /** 重试目标：排除终态节点 */
  forRetry?: boolean;
  /** 跳转目标：排除终态节点（重试 / 再看一遍） */
  forReplay?: boolean;
}) {
  const nodes = useProjectStore((s) => s.nodes);
  const options = nodes.filter((n) => {
    if (n.id === excludeId) return false;
    if (n.type === 'Start' || n.type === 'Comment' || String(n.type).endsWith('Block')) return false;
    if ((forRetry || forReplay) && (n.type === 'End' || n.type === 'Failed')) return false;
    return true;
  });
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">— 未选择 —</option>
      {options.map((n) => (
        <option key={n.id} value={n.id}>
          {(n.data.label as string) ?? n.type} ({n.id})
        </option>
      ))}
    </select>
  );
}

function RectEditor({
  rect,
  onChange,
}: {
  rect: { x: number; y: number; width: number; height: number };
  onChange: (r: { x: number; y: number; width: number; height: number }) => void;
}) {
  const keys = ['x', 'y', 'width', 'height'] as const;
  const labels = ['X (0-1)', 'Y (0-1)', '宽 (0-1)', '高 (0-1)'];
  return (
    <div className="rect-grid">
      {keys.map((k, i) => (
        <label key={k} className="field-inline">
          <span>{labels[i]}</span>
          <input
            type="number"
            min={0}
            max={1}
            step={0.01}
            value={rect[k]}
            onChange={(e) => onChange({ ...rect, [k]: parseFloat(e.target.value) || 0 })}
          />
        </label>
      ))}
    </div>
  );
}

function StartForm({ node, update }: { node: Node; update: (d: Record<string, unknown>) => void }) {
  const d = node.data as { entryNodeId?: string; title?: string };
  const buttonClickSound = useProjectStore((s) => s.buttonClickSound);
  const buttonClickSoundVolume = useProjectStore((s) => s.buttonClickSoundVolume);
  const updateProjectClickSound = useProjectStore((s) => s.updateProjectClickSound);
  const updateProjectTransition = useProjectStore((s) => s.updateProjectTransition);
  const transitionMode = useProjectStore((s) => s.transitionMode);
  const transitionDurationMs = useProjectStore((s) => s.transitionDurationMs);
  const internalTransitionMode = useProjectStore((s) => s.internalTransitionMode);
  const internalTransitionDurationMs = useProjectStore((s) => s.internalTransitionDurationMs);

  return (
    <>
      <Field label="标题">
        <input value={d.title ?? ''} onChange={(e) => update({ title: e.target.value })} />
      </Field>
      <Field label="entryNodeId">
        <NodeIdSelect value={d.entryNodeId ?? ''} onChange={(v) => update({ entryNodeId: v })} excludeId={node.id} />
      </Field>
      <Field label="默认按钮点击音效">
        <AudioSelect
          value={buttonClickSound}
          onChange={(v) => updateProjectClickSound({ buttonClickSound: v })}
        />
      </Field>
      {buttonClickSound && (
        <Field label={`默认点击音量 (${Math.round(buttonClickSoundVolume * 100)}%)`}>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={buttonClickSoundVolume}
            onChange={(e) => updateProjectClickSound({ buttonClickSoundVolume: parseFloat(e.target.value) })}
          />
        </Field>
      )}
      <p className="hint">VideoBlock 未单独配置点击音效时，预览与打包播放器将使用此默认音效</p>
      <ProjectTransitionEditor
        transitionMode={transitionMode}
        transitionDurationMs={transitionDurationMs}
        internalTransitionMode={internalTransitionMode}
        internalTransitionDurationMs={internalTransitionDurationMs}
        onChange={(patch) => updateProjectTransition(patch)}
      />
      <ProjectVariablesEditor />
    </>
  );
}

function EndForm({ node, update }: { node: Node; update: (d: Record<string, unknown>) => void }) {
  const variables = useProjectStore((s) => s.variables);
  const d = node.data as {
    title?: string;
    message?: string;
    subtitle?: string;
    endingCode?: string;
    video?: string;
    videoLoop?: boolean;
    image?: string;
    fit?: string;
    backgroundColor?: string;
    kenBurns?: KenBurnsSettings;
    showReturnToStart?: boolean;
    returnToStartLabel?: string;
    showReplay?: boolean;
    replayNodeId?: string;
    replayLabel?: string;
    resetVariablesOnReturn?: boolean;
    resetVariablesOnReplay?: boolean;
    showScoreSummary?: boolean;
    scoreSummaryVariableIds?: string[];
  };
  const summaryIds = d.scoreSummaryVariableIds ?? [];

  const toggleSummaryVar = (id: string) => {
    const next = summaryIds.includes(id) ? summaryIds.filter((v) => v !== id) : [...summaryIds, id];
    update({ scoreSummaryVariableIds: next });
  };

  return (
    <>
      <Field label="title">
        <input value={d.title ?? ''} onChange={(e) => update({ title: e.target.value })} />
      </Field>
      <Field label="message">
        <textarea value={d.message ?? ''} onChange={(e) => update({ message: e.target.value })} rows={2} />
      </Field>
      <Field label="subtitle">
        <input value={d.subtitle ?? ''} onChange={(e) => update({ subtitle: e.target.value })} />
      </Field>
      <Field label="endingCode">
        <input
          value={d.endingCode ?? ''}
          onChange={(e) => update({ endingCode: e.target.value })}
          placeholder="如 GOOD_01 / NORMAL"
        />
      </Field>
      <Field label="video">
        <VideoSelect value={d.video ?? ''} onChange={(v) => update({ video: v })} />
      </Field>
      {d.video && (
        <Field label="videoLoop">
          <input type="checkbox" checked={d.videoLoop !== false} onChange={(e) => update({ videoLoop: e.target.checked })} />
        </Field>
      )}
      <Field label="image">
        <ImageSelect value={d.image ?? ''} onChange={(v) => update({ image: v })} />
      </Field>
      <Field label="fit">
        <select value={d.fit ?? 'cover'} onChange={(e) => update({ fit: e.target.value })}>
          <option value="cover">cover</option>
          <option value="contain">contain</option>
          <option value="fill">fill</option>
        </select>
      </Field>
      <Field label="backgroundColor">
        <input
          type="color"
          value={d.backgroundColor?.match(/^#[0-9a-f]{6}$/i) ? d.backgroundColor : '#000000'}
          onChange={(e) => update({ backgroundColor: e.target.value })}
        />
      </Field>
      <KenBurnsFields kenBurns={d.kenBurns} onChange={(kenBurns) => update({ kenBurns })} />
      <Field label="showScoreSummary">
        <input type="checkbox" checked={d.showScoreSummary !== false} onChange={(e) => update({ showScoreSummary: e.target.checked })} />
      </Field>
      {d.showScoreSummary !== false && variables.length > 0 && (
        <Field label="结算展示变量（不选=全部）">
          <div className="variable-summary-picks">
            {variables.map((v) => (
              <label key={v.id} className="checkbox-inline">
                <input
                  type="checkbox"
                  checked={summaryIds.includes(v.id)}
                  onChange={() => toggleSummaryVar(v.id)}
                />
                {v.name}
              </label>
            ))}
          </div>
        </Field>
      )}
      <Field label="showReturnToStart">
        <input
          type="checkbox"
          checked={d.showReturnToStart !== false}
          onChange={(e) => update({ showReturnToStart: e.target.checked })}
        />
      </Field>
      {d.showReturnToStart !== false && (
        <>
          <Field label="returnToStartLabel">
            <input
              value={d.returnToStartLabel ?? '返回开始'}
              onChange={(e) => update({ returnToStartLabel: e.target.value })}
            />
          </Field>
          <Field label="resetVariablesOnReturn">
            <input
              type="checkbox"
              checked={d.resetVariablesOnReturn !== false}
              onChange={(e) => update({ resetVariablesOnReturn: e.target.checked })}
            />
          </Field>
        </>
      )}
      <Field label="showReplay">
        <input type="checkbox" checked={!!d.showReplay} onChange={(e) => update({ showReplay: e.target.checked })} />
      </Field>
      {d.showReplay && (
        <>
          <Field label="replayNodeId">
            <NodeIdSelect
              value={d.replayNodeId ?? ''}
              onChange={(v) => update({ replayNodeId: v })}
              excludeId={node.id}
              forReplay
            />
          </Field>
          <Field label="replayLabel">
            <input value={d.replayLabel ?? '再看一遍'} onChange={(e) => update({ replayLabel: e.target.value })} />
          </Field>
          <Field label="resetVariablesOnReplay">
            <input
              type="checkbox"
              checked={!!d.resetVariablesOnReplay}
              onChange={(e) => update({ resetVariablesOnReplay: e.target.checked })}
            />
          </Field>
        </>
      )}
      <p className="hint">多结局：每个结局一个 End 节点，用 endingCode 区分。变量条件在选项上配置。</p>
      <NodeTransitionFieldsEditor data={d} onChange={(patch) => update(patch)} />
    </>
  );
}

function FailedForm({ node, update }: { node: Node; update: (d: Record<string, unknown>) => void }) {
  const d = node.data as {
    title?: string;
    message?: string;
    subtitle?: string;
    failureCode?: string;
    video?: string;
    videoLoop?: boolean;
    image?: string;
    fit?: string;
    backgroundColor?: string;
    kenBurns?: KenBurnsSettings;
    showRetry?: boolean;
    retryNodeId?: string;
    retryLabel?: string;
    showReturnToStart?: boolean;
    returnToStartLabel?: string;
    resetInventoryOnRetry?: boolean;
    resetInventoryOnReturn?: boolean;
  };

  return (
    <>
      <Field label="title">
        <input value={d.title ?? ''} onChange={(e) => update({ title: e.target.value })} />
      </Field>
      <Field label="message">
        <textarea value={d.message ?? ''} onChange={(e) => update({ message: e.target.value })} rows={2} />
      </Field>
      <Field label="subtitle">
        <input value={d.subtitle ?? ''} onChange={(e) => update({ subtitle: e.target.value })} />
      </Field>
      <Field label="failureCode">
        <input
          value={d.failureCode ?? ''}
          onChange={(e) => update({ failureCode: e.target.value })}
          placeholder="可选，用于统计或失败图鉴"
        />
      </Field>
      <Field label="video">
        <VideoSelect value={d.video ?? ''} onChange={(v) => update({ video: v })} />
      </Field>
      {d.video && (
        <Field label="videoLoop">
          <input type="checkbox" checked={d.videoLoop !== false} onChange={(e) => update({ videoLoop: e.target.checked })} />
        </Field>
      )}
      <Field label="image">
        <ImageSelect value={d.image ?? ''} onChange={(v) => update({ image: v })} />
      </Field>
      <p className="hint">有 video 时优先播放视频；否则显示 image 全屏图</p>
      <Field label="fit">
        <select value={d.fit ?? 'cover'} onChange={(e) => update({ fit: e.target.value })}>
          <option value="cover">cover</option>
          <option value="contain">contain</option>
          <option value="fill">fill</option>
        </select>
      </Field>
      <Field label="backgroundColor">
        <input
          type="color"
          value={d.backgroundColor?.match(/^#[0-9a-f]{6}$/i) ? d.backgroundColor : '#000000'}
          onChange={(e) => update({ backgroundColor: e.target.value })}
        />
      </Field>
      <KenBurnsFields kenBurns={d.kenBurns} onChange={(kenBurns) => update({ kenBurns })} />
      <Field label="showRetry">
        <input type="checkbox" checked={!!d.showRetry} onChange={(e) => update({ showRetry: e.target.checked })} />
      </Field>
      {d.showRetry && (
        <>
          <Field label="retryNodeId">
            <NodeIdSelect
              value={d.retryNodeId ?? ''}
              onChange={(v) => update({ retryNodeId: v })}
              excludeId={node.id}
              forRetry
            />
          </Field>
          <Field label="retryLabel">
            <input value={d.retryLabel ?? '再试一次'} onChange={(e) => update({ retryLabel: e.target.value })} />
          </Field>
          <Field label="resetInventoryOnRetry">
            <input
              type="checkbox"
              checked={!!d.resetInventoryOnRetry}
              onChange={(e) => update({ resetInventoryOnRetry: e.target.checked })}
            />
          </Field>
        </>
      )}
      <Field label="showReturnToStart">
        <input
          type="checkbox"
          checked={d.showReturnToStart !== false}
          onChange={(e) => update({ showReturnToStart: e.target.checked })}
        />
      </Field>
      {d.showReturnToStart !== false && (
        <>
          <Field label="returnToStartLabel">
            <input
              value={d.returnToStartLabel ?? '返回开始'}
              onChange={(e) => update({ returnToStartLabel: e.target.value })}
            />
          </Field>
          <Field label="resetInventoryOnReturn">
            <input
              type="checkbox"
              checked={d.resetInventoryOnReturn !== false}
              onChange={(e) => update({ resetInventoryOnReturn: e.target.checked })}
            />
          </Field>
        </>
      )}
      <p className="hint">失败终态节点：无 flow-out。从分支 destination 连入即可。</p>
      <NodeTransitionFieldsEditor data={d} onChange={(patch) => update(patch)} />
    </>
  );
}

function VideoForm({ node, update }: { node: Node; update: (d: Record<string, unknown>) => void }) {
  const d = node.data as {
    title?: string;
    video?: string;
    idleLoopVideo?: string;
    isLooping?: boolean;
    advanceMode?: string;
    autoAdvanceSeconds?: number;
    nextNodeId?: string;
    variableEffects?: import('../types/project').VariableEffect[];
  };
  const showAutoSeconds = d.advanceMode === 'clickOrAuto';
  return (
    <>
      <Field label="title">
        <input value={d.title ?? ''} onChange={(e) => update({ title: e.target.value })} />
      </Field>
      <Field label="video">
        <VideoSelect value={d.video ?? ''} onChange={(v) => update({ video: v })} />
      </Field>
      <Field label="idleLoopVideo">
        <VideoSelect value={d.idleLoopVideo ?? ''} onChange={(v) => update({ idleLoopVideo: v })} />
      </Field>
      <Field label="isLooping">
        <input type="checkbox" checked={!!d.isLooping} onChange={(e) => update({ isLooping: e.target.checked })} />
      </Field>
      <Field label="advanceMode">
        <select value={d.advanceMode ?? 'auto'} onChange={(e) => update({ advanceMode: e.target.value })}>
          <option value="auto">auto — 播完自动跳转</option>
          <option value="click">click — 停在最后一帧，点击跳转</option>
          <option value="clickOrAuto">clickOrAuto — 可点击或等待后跳转</option>
        </select>
      </Field>
      {showAutoSeconds && (
        <Field label="autoAdvanceSeconds">
          <input
            type="number"
            min={0.1}
            step={0.5}
            value={d.autoAdvanceSeconds ?? 3}
            onChange={(e) => update({ autoAdvanceSeconds: parseFloat(e.target.value) || 3 })}
          />
        </Field>
      )}
      <p className="hint">
        click：视频结束后停在最后一帧，点击画面继续；clickOrAuto：结束后可点击，或在下方秒数后自动跳转。播放中点击可跳过。
      </p>
      <Field label="nextNodeId">
        <NodeIdSelect value={d.nextNodeId ?? ''} onChange={(v) => update({ nextNodeId: v })} excludeId={node.id} />
      </Field>
      <VariableEffectsEditor effects={d.variableEffects} onChange={(variableEffects) => update({ variableEffects })} />
      <NodeTransitionFieldsEditor data={d} onChange={(patch) => update(patch)} />
    </>
  );
}

function KenBurnsFields({
  kenBurns,
  onChange,
}: {
  kenBurns?: KenBurnsSettings;
  onChange: (next: KenBurnsSettings) => void;
}) {
  const kb = kenBurns ?? {};
  const patch = (partial: Partial<KenBurnsSettings>) => onChange({ ...kb, ...partial });

  return (
    <>
      <Field label="Ken Burns 动效">
        <input type="checkbox" checked={!!kb.enabled} onChange={(e) => patch({ enabled: e.target.checked })} />
      </Field>
      {kb.enabled && (
        <>
          <Field label="durationSeconds">
            <input
              type="number"
              min={1}
              step={1}
              value={kb.durationSeconds ?? 8}
              onChange={(e) => patch({ durationSeconds: parseFloat(e.target.value) || 8 })}
            />
          </Field>
          <Field label="scaleFrom">
            <input
              type="number"
              min={0.5}
              max={2}
              step={0.01}
              value={kb.scaleFrom ?? 1}
              onChange={(e) => patch({ scaleFrom: parseFloat(e.target.value) || 1 })}
            />
          </Field>
          <Field label="scaleTo">
            <input
              type="number"
              min={0.5}
              max={2}
              step={0.01}
              value={kb.scaleTo ?? 1.12}
              onChange={(e) => patch({ scaleTo: parseFloat(e.target.value) || 1.12 })}
            />
          </Field>
          <Field label="translateX (%)">
            <input
              type="number"
              min={-50}
              max={50}
              step={1}
              value={kb.translateX ?? 0}
              onChange={(e) => patch({ translateX: parseFloat(e.target.value) || 0 })}
            />
          </Field>
          <Field label="translateY (%)">
            <input
              type="number"
              min={-50}
              max={50}
              step={1}
              value={kb.translateY ?? 0}
              onChange={(e) => patch({ translateY: parseFloat(e.target.value) || 0 })}
            />
          </Field>
          <p className="hint">缓慢缩放/平移，营造伪动态 CG 效果</p>
        </>
      )}
    </>
  );
}

function ImageForm({ node, update }: { node: Node; update: (d: Record<string, unknown>) => void }) {
  const d = node.data as {
    lesson?: Lesson;
    title?: string;
    image?: string;
    fit?: string;
    backgroundColor?: string;
    advanceMode?: string;
    autoAdvanceSeconds?: number;
    nextNodeId?: string;
    kenBurns?: KenBurnsSettings;
    variableEffects?: import('../types/project').VariableEffect[];
  };
  const showAutoSeconds = d.advanceMode === 'auto' || d.advanceMode === 'clickOrAuto';

  return (
    <>
      <Field label="title">
        <input value={d.title ?? ''} onChange={(e) => update({ title: e.target.value })} />
      </Field>
      <Field label="image">
        <ImageSelect value={d.image ?? ''} onChange={(v) => update({ image: v })} />
      </Field>
      <Field label="fit">
        <select value={d.fit ?? 'cover'} onChange={(e) => update({ fit: e.target.value })}>
          <option value="cover">cover — 裁切铺满</option>
          <option value="contain">contain — 完整显示</option>
          <option value="fill">fill — 拉伸填满</option>
        </select>
      </Field>
      <Field label="backgroundColor">
        <input
          type="color"
          value={d.backgroundColor?.match(/^#[0-9a-f]{6}$/i) ? d.backgroundColor : '#000000'}
          onChange={(e) => update({ backgroundColor: e.target.value })}
        />
      </Field>
      {d.lesson ? (
        <LessonFields key={node.id} lesson={d.lesson} image={d.image} change={lesson => update({ lesson })} />
      ) : <Field label="advanceMode">
        <select value={d.advanceMode ?? 'click'} onChange={(e) => update({ advanceMode: e.target.value })}>
          <option value="click">click — 点击继续</option>
          <option value="auto">auto — 自动跳转</option>
          <option value="clickOrAuto">clickOrAuto — 可点击或等待</option>
        </select>
      </Field>}
      {!d.lesson && showAutoSeconds && (
        <Field label="autoAdvanceSeconds">
          <input
            type="number"
            min={0.1}
            step={0.5}
            value={d.autoAdvanceSeconds ?? 3}
            onChange={(e) => update({ autoAdvanceSeconds: parseFloat(e.target.value) || 3 })}
          />
        </Field>
      )}
      <Field label="nextNodeId">
        <NodeIdSelect value={d.nextNodeId ?? ''} onChange={(v) => update({ nextNodeId: v })} excludeId={node.id} />
      </Field>
      {!d.lesson && <KenBurnsFields kenBurns={d.kenBurns} onChange={(kenBurns) => update({ kenBurns })} />}
      <VariableEffectsEditor effects={d.variableEffects} onChange={(variableEffects) => update({ variableEffects })} />
      <p className="hint">{d.lesson ? '用画面按钮或方向键逐步讲解，点击空白处会停留。' : '全屏静态图片页，适用于 CG、标题页、过场图'}</p>
      <NodeTransitionFieldsEditor data={d} onChange={(patch) => update(patch)} />
    </>
  );
}

function ImageContextForm({ node, update }: { node: Node; update: (d: Record<string, unknown>) => void }) {
  const d = node.data as {
    title?: string;
    image?: string;
    fit?: string;
    backgroundColor?: string;
    advanceMode?: string;
    autoAdvanceSeconds?: number;
    kenBurns?: KenBurnsSettings;
  };
  const showAutoSeconds = d.advanceMode === 'auto' || d.advanceMode === 'clickOrAuto';

  return (
    <>
      <Field label="title">
        <input value={d.title ?? ''} onChange={(e) => update({ title: e.target.value })} />
      </Field>
      <Field label="image">
        <ImageSelect value={d.image ?? ''} onChange={(v) => update({ image: v })} />
      </Field>
      <Field label="fit">
        <select value={d.fit ?? 'cover'} onChange={(e) => update({ fit: e.target.value })}>
          <option value="cover">cover — 裁切铺满</option>
          <option value="contain">contain — 完整显示</option>
          <option value="fill">fill — 拉伸填满</option>
        </select>
      </Field>
      <Field label="backgroundColor">
        <input
          type="color"
          value={d.backgroundColor?.match(/^#[0-9a-f]{6}$/i) ? d.backgroundColor : '#000000'}
          onChange={(e) => update({ backgroundColor: e.target.value })}
        />
      </Field>
      <KenBurnsFields kenBurns={d.kenBurns} onChange={(kenBurns) => update({ kenBurns })} />
      <Field label="advanceMode">
        <select value={d.advanceMode ?? 'click'} onChange={(e) => update({ advanceMode: e.target.value })}>
          <option value="click">click — 无选项时点击继续</option>
          <option value="auto">auto — 无选项时自动跳转</option>
          <option value="clickOrAuto">clickOrAuto — 可点击或等待</option>
        </select>
      </Field>
      {showAutoSeconds && (
        <Field label="autoAdvanceSeconds">
          <input
            type="number"
            min={0.1}
            step={0.5}
            value={d.autoAdvanceSeconds ?? 3}
            onChange={(e) => update({ autoAdvanceSeconds: parseFloat(e.target.value) || 3 })}
          />
        </Field>
      )}
      <p className="hint">全屏底图 + 选项按钮 / 热区 / 叠加图 / 文字；有交互子块时不走 advanceMode</p>
      <NodeTransitionFieldsEditor data={d} onChange={(patch) => update(patch)} />
    </>
  );
}

function VideoContextForm({ node, update }: { node: Node; update: (d: Record<string, unknown>) => void }) {
  const d = node.data as {
    title?: string;
    video?: string;
    idleLoopVideo?: string;
    idleLoopMode?: string;
    isLooping?: boolean;
  };
  const hasIdle = Boolean(d.idleLoopVideo?.trim());
  const lastFrameMode = (d.idleLoopMode ?? 'loop') === 'lastFrame';
  return (
    <>
      <Field label="title">
        <input value={d.title ?? ''} onChange={(e) => update({ title: e.target.value })} />
      </Field>
      <Field label="video">
        <VideoSelect value={d.video ?? ''} onChange={(v) => update({ video: v })} />
      </Field>
      <Field label="idleLoopVideo">
        <VideoSelect value={d.idleLoopVideo ?? ''} onChange={(v) => update({ idleLoopVideo: v })} />
      </Field>
      <Field label="分支阶段视频">
        <select value={d.idleLoopMode ?? 'loop'} onChange={(e) => update({ idleLoopMode: e.target.value })}>
          <option value="loop">循环播放</option>
          <option value="lastFrame">播一次，停在最后一帧</option>
        </select>
      </Field>
      <Field label="isLooping">
        <input type="checkbox" checked={!!d.isLooping} onChange={(e) => update({ isLooping: e.target.checked })} />
      </Field>
      <p className="hint">
        {hasIdle
          ? '有微动视频时请关闭 isLooping。主视频结束后进入微动阶段；lastFrame 时微动片段只播一遍并停在最后一帧。'
          : lastFrameMode
            ? '未配置微动视频：主视频播完后停在最后一帧再显示选项/热区（请关闭 isLooping）。'
            : '未配置微动视频：主视频播完后直接显示选项/热区；可另选微动视频并在上方切换播放方式。'}
      </p>
      <p className="hint">在节点内点击 + 添加 VideoBlock / ImageBlock / TextBlock 子块</p>
      <NodeTransitionFieldsEditor data={d} onChange={(patch) => update(patch)} />
    </>
  );
}

function VideoBlockForm({
  node,
  update,
  excludeNodeId,
}: {
  node: Node;
  update: (d: Record<string, unknown>) => void;
  excludeNodeId?: string;
}) {
  const d = node.data as {
    decisionText?: string;
    destinationNodeId?: string;
    neededItem?: string;
    givingItem?: string;
    buttonRect?: { x: number; y: number; width: number; height: number };
    buttonStyle?: { backgroundColor?: string; color?: string; borderRadius?: number; fontSize?: number };
    buttonStylePresetId?: string;
    clickSound?: string;
    clickSoundVolume?: number;
    participateInVote?: boolean;
    variableEffects?: import('../types/project').VariableEffect[];
    variableConditions?: import('../types/project').VariableCondition[];
  };
  const rect = d.buttonRect ?? { x: 0.1, y: 0.8, width: 0.25, height: 0.08 };
  const style = d.buttonStyle ?? {};

  return (
    <>
      <InspectorStagePreview
        mode="button"
        rect={rect}
        onRectChange={(buttonRect) => update({ buttonRect })}
        buttonLabel={d.decisionText ?? '选项'}
        buttonStyle={style}
      />
      <Field label="decisionText">
        <input value={d.decisionText ?? ''} onChange={(e) => update({ decisionText: e.target.value })} />
      </Field>
      <Field label="destinationNodeId">
        <NodeIdSelect
          value={d.destinationNodeId ?? ''}
          onChange={(v) => update({ destinationNodeId: v })}
          excludeId={excludeNodeId ?? node.id}
        />
      </Field>
      <Field label="neededItem">
        <input value={d.neededItem ?? ''} onChange={(e) => update({ neededItem: e.target.value })} placeholder="物品 ID，可留空" />
      </Field>
      <Field label="givingItem">
        <input value={d.givingItem ?? ''} onChange={(e) => update({ givingItem: e.target.value })} placeholder="物品 ID，可留空" />
      </Field>
      <Field label="buttonRect">
        <RectEditor rect={rect} onChange={(buttonRect) => update({ buttonRect })} />
      </Field>
      <ButtonStyleEditor
        style={style}
        presetId={d.buttonStylePresetId}
        onChange={(patch) => update(patch)}
      />
      <Field label="点击音效">
        <AudioSelect value={d.clickSound ?? ''} onChange={(v) => update({ clickSound: v })} />
      </Field>
      {d.clickSound && (
        <Field label={`点击音量 (${Math.round((d.clickSoundVolume ?? 1) * 100)}%)`}>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={d.clickSoundVolume ?? 1}
            onChange={(e) => update({ clickSoundVolume: parseFloat(e.target.value) })}
          />
        </Field>
      )}
      <p className="hint">留空则使用 Start 节点中配置的项目默认点击音效</p>
      <ParticipateInVoteField value={d.participateInVote} onChange={(participateInVote) => update({ participateInVote })} />
      <VariableConditionsEditor
        conditions={d.variableConditions}
        onChange={(variableConditions) => update({ variableConditions })}
      />
      <VariableEffectsEditor effects={d.variableEffects} onChange={(variableEffects) => update({ variableEffects })} />
    </>
  );
}

function MediaToggleBlockForm({ node, update }: { node: Node; update: (d: Record<string, unknown>) => void }) {
  const d = node.data as {
    label?: string;
    buttonRect?: { x: number; y: number; width: number; height: number };
    buttonStyle?: { backgroundColor?: string; color?: string; borderRadius?: number; fontSize?: number };
    buttonStylePresetId?: string;
    clickSound?: string;
    clickSoundVolume?: number;
    mediaType?: 'image' | 'video';
    mediaPath?: string;
    exclusiveGroup?: string;
    mediaRect?: { x: number; y: number; width: number; height: number };
    mediaOpacity?: number;
    mediaLoop?: boolean;
    mediaFit?: string;
    showTiming?: string;
    participateInVote?: boolean;
    variableConditions?: import('../types/project').VariableCondition[];
    variableEffects?: import('../types/project').VariableEffect[];
  };
  const buttonRect = d.buttonRect ?? { x: 0.1, y: 0.8, width: 0.25, height: 0.08 };
  const mediaRect = d.mediaRect ?? { x: 0.2, y: 0.15, width: 0.5, height: 0.5 };
  const style = d.buttonStyle ?? {};

  return (
    <>
      <p className="hint">非跳转按钮：点击在当前页播放图片/视频，再次点击关闭。可在预览布局模式中拖放按钮与媒体区域。</p>
      <InspectorStagePreview
        mode="button"
        rect={buttonRect}
        onRectChange={(next) => update({ buttonRect: next })}
        buttonLabel={d.label ?? '播放'}
        buttonStyle={style}
      />
      <Field label="按钮文字">
        <input value={d.label ?? ''} onChange={(e) => update({ label: e.target.value })} />
      </Field>
      <Field label="buttonRect">
        <RectEditor rect={buttonRect} onChange={(buttonRect) => update({ buttonRect })} />
      </Field>
      <ButtonStyleEditor style={style} presetId={d.buttonStylePresetId} onChange={(patch) => update(patch)} />
      <Field label="互斥组（同组只显示一个图层）">
        <input value={d.exclusiveGroup ?? ''} placeholder="留空可叠加" onChange={(e) => update({ exclusiveGroup: e.target.value })} />
      </Field>
      <Field label="媒体类型">
        <select value={d.mediaType ?? 'image'} onChange={(e) => update({ mediaType: e.target.value })}>
          <option value="image">图片</option>
          <option value="video">视频</option>
        </select>
      </Field>
      {d.mediaType === 'video' ? (
        <Field label="媒体视频">
          <VideoSelect value={d.mediaPath ?? ''} onChange={(v) => update({ mediaPath: v })} />
        </Field>
      ) : (
        <Field label="媒体图片">
          <ImageSelect value={d.mediaPath ?? ''} onChange={(v) => update({ mediaPath: v })} />
        </Field>
      )}
      <Field label="mediaRect（播放区域）">
        <RectEditor rect={mediaRect} onChange={(mediaRect) => update({ mediaRect })} />
      </Field>
      <Field label={`mediaOpacity (${Math.round((d.mediaOpacity ?? 1) * 100)}%)`}>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={d.mediaOpacity ?? 1}
          onChange={(e) => update({ mediaOpacity: parseFloat(e.target.value) })}
        />
      </Field>
      <Field label="mediaFit">
        <select value={d.mediaFit ?? 'contain'} onChange={(e) => update({ mediaFit: e.target.value })}>
          <option value="contain">contain</option>
          <option value="cover">cover</option>
          <option value="fill">fill</option>
        </select>
      </Field>
      {d.mediaType === 'video' && (
        <Field label="视频循环">
          <input type="checkbox" checked={d.mediaLoop !== false} onChange={(e) => update({ mediaLoop: e.target.checked })} />
        </Field>
      )}
      <Field label="showTiming">
        <select value={d.showTiming ?? 'onIdle'} onChange={(e) => update({ showTiming: e.target.value })}>
          <option value="onStart">onStart — 主视频阶段</option>
          <option value="onIdle">onIdle — 微动/选项阶段</option>
          <option value="always">always — 始终</option>
        </select>
      </Field>
      <Field label="点击音效">
        <AudioSelect value={d.clickSound ?? ''} onChange={(v) => update({ clickSound: v })} />
      </Field>
      <ParticipateInVoteField
        value={d.participateInVote ?? false}
        onChange={(participateInVote) => update({ participateInVote })}
      />
      <VariableConditionsEditor
        conditions={d.variableConditions}
        onChange={(variableConditions) => update({ variableConditions })}
      />
      <VariableEffectsEditor
        effects={d.variableEffects}
        onChange={(variableEffects) => update({ variableEffects })}
      />
      <p className="hint">变量效果在点击打开媒体时触发（再次点击关闭不会重复触发）。</p>
    </>
  );
}

function HotspotBlockForm({
  node,
  update,
  excludeNodeId,
  showPopOutOptions = false,
  popOutBackgroundSupported = true,
}: {
  node: Node;
  update: (d: Record<string, unknown>) => void;
  excludeNodeId?: string;
  showPopOutOptions?: boolean;
  popOutBackgroundSupported?: boolean;
}) {
  const d = node.data as {
    label?: string;
    destinationNodeId?: string;
    neededItem?: string;
    givingItem?: string;
    hotspotRect?: { x: number; y: number; width: number; height: number };
    hotspotStyle?: import('../types/project').HotspotStyle;
    hotspotStylePresetId?: string;
    shape?: import('../types/project').HotspotShape;
    hotspotPath?: import('../types/project').HotspotPoint[];
    hitMask?: string;
    participateInVote?: boolean;
    variableEffects?: import('../types/project').VariableEffect[];
    variableConditions?: import('../types/project').VariableCondition[];
  };
  const rect = d.hotspotRect ?? DEFAULT_HOTSPOT_RECT;
  const hitMaskUrl = useAssetPreviewUrl(d.hitMask);

  return (
    <>
      <InspectorStagePreview
        mode="hotspot"
        rect={rect}
        onRectChange={(hotspotRect) => update({ hotspotRect })}
        hotspotLabel={d.label ?? '热区'}
        hotspotStyle={d.hotspotStyle}
        shape={d.shape}
        hotspotPath={d.hotspotPath}
        hitMaskUrl={hitMaskUrl}
        onPathChange={(hotspotPath) => update({ hotspotPath })}
      />
      <Field label="label">
        <input value={d.label ?? ''} onChange={(e) => update({ label: e.target.value })} />
      </Field>
      <Field label="destinationNodeId">
        <NodeIdSelect
          value={d.destinationNodeId ?? ''}
          onChange={(v) => update({ destinationNodeId: v })}
          excludeId={excludeNodeId ?? node.id}
        />
      </Field>
      <Field label="neededItem">
        <input value={d.neededItem ?? ''} onChange={(e) => update({ neededItem: e.target.value })} placeholder="物品 ID，可留空" />
      </Field>
      <Field label="givingItem">
        <input value={d.givingItem ?? ''} onChange={(e) => update({ givingItem: e.target.value })} placeholder="物品 ID，可留空" />
      </Field>
      <Field label="hotspotRect">
        <RectEditor rect={rect} onChange={(hotspotRect) => update({ hotspotRect })} />
      </Field>
      <HotspotShapeEditor
        shape={d.shape}
        hotspotPath={d.hotspotPath}
        hitMask={d.hitMask}
        onChange={(patch) => update(patch)}
      />
      <HotspotStyleEditor
        style={d.hotspotStyle}
        presetId={d.hotspotStylePresetId}
        showPopOutOptions={showPopOutOptions}
        popOutBackgroundSupported={popOutBackgroundSupported}
        onChange={(patch) => update(patch)}
      />
      <p className="hint">播放器中默认不可见；悬停时显示反馈。上方预览展示形状、圆角与羽化效果。</p>
      <ParticipateInVoteField value={d.participateInVote} onChange={(participateInVote) => update({ participateInVote })} />
      <VariableConditionsEditor
        conditions={d.variableConditions}
        onChange={(variableConditions) => update({ variableConditions })}
      />
      <VariableEffectsEditor effects={d.variableEffects} onChange={(variableEffects) => update({ variableEffects })} />
    </>
  );
}

function ImageBlockForm({ node, update }: { node: Node; update: (d: Record<string, unknown>) => void }) {
  const d = node.data as {
    image?: string;
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    opacity?: number;
    cornerRadius?: number;
    edgeSoftness?: number;
    kenBurns?: KenBurnsSettings;
    showTiming?: string;
  };
  const rect = { x: d.x ?? 0.1, y: d.y ?? 0.1, width: d.width ?? 0.3, height: d.height ?? 0.3 };
  const imageUrl = useAssetPreviewUrl(d.image);
  const edgeSoftness = d.edgeSoftness ?? 0;
  const cornerRadius = d.cornerRadius ?? 0;

  return (
    <>
      <InspectorStagePreview
        mode="image"
        rect={rect}
        onRectChange={(next) => update({ x: next.x, y: next.y, width: next.width, height: next.height })}
        imageUrl={imageUrl}
        opacity={d.opacity ?? 1}
        cornerRadius={cornerRadius}
        edgeSoftness={edgeSoftness}
        kenBurns={d.kenBurns}
      />
      <Field label="image">
        <ImageSelect value={d.image ?? ''} onChange={(v) => update({ image: v })} />
      </Field>
      <Field label="位置与大小">
        <RectEditor rect={rect} onChange={(r) => update({ x: r.x, y: r.y, width: r.width, height: r.height })} />
      </Field>
      <Field label={`圆角 (${Math.round(cornerRadius * 100)}%)`}>
        <input
          type="range"
          min={0}
          max={50}
          step={1}
          value={Math.round(cornerRadius * 100)}
          onChange={(e) => update({ cornerRadius: parseInt(e.target.value, 10) / 100 })}
        />
      </Field>
      <Field label={`边缘羽化 (${Math.round(edgeSoftness * 100)}%)`}>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={Math.round(edgeSoftness * 100)}
          onChange={(e) => update({ edgeSoftness: parseInt(e.target.value, 10) / 100 })}
        />
      </Field>
      <KenBurnsFields kenBurns={d.kenBurns} onChange={(kenBurns) => update({ kenBurns })} />
      <Field label={`opacity (${Math.round((d.opacity ?? 1) * 100)}%)`}>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={d.opacity ?? 1}
          onChange={(e) => update({ opacity: parseFloat(e.target.value) })}
        />
      </Field>
      <Field label="showTiming">
        <select value={d.showTiming ?? 'onStart'} onChange={(e) => update({ showTiming: e.target.value })}>
          <option value="onStart">onStart</option>
          <option value="onIdle">onIdle</option>
          <option value="always">always</option>
        </select>
      </Field>
    </>
  );
}

function TextBlockForm({ node, update }: { node: Node; update: (d: Record<string, unknown>) => void }) {
  const d = node.data as {
    text?: string;
    x?: number;
    y?: number;
    fontSize?: number;
    color?: string;
    showTiming?: string;
  };
  const rect = { x: d.x ?? 0.1, y: d.y ?? 0.5, width: 0.4, height: 0.08 };

  return (
    <>
      <InspectorStagePreview
        mode="text"
        rect={rect}
        onRectChange={(next) => update({ x: next.x, y: next.y })}
        onTextPositionChange={(x, y) => update({ x, y })}
        text={d.text ?? ''}
        textColor={d.color ?? '#ffffff'}
        fontSize={d.fontSize ?? 24}
      />
      <Field label="text">
        <textarea value={d.text ?? ''} onChange={(e) => update({ text: e.target.value })} rows={3} />
      </Field>
      <Field label="x">
        <input type="number" min={0} max={1} step={0.01} value={d.x ?? 0.1} onChange={(e) => update({ x: parseFloat(e.target.value) })} />
      </Field>
      <Field label="y">
        <input type="number" min={0} max={1} step={0.01} value={d.y ?? 0.5} onChange={(e) => update({ y: parseFloat(e.target.value) })} />
      </Field>
      <Field label={`fontSize (${d.fontSize ?? 24}px)`}>
        <input
          type="range"
          min={12}
          max={72}
          step={1}
          value={d.fontSize ?? 24}
          onChange={(e) => update({ fontSize: parseInt(e.target.value, 10) })}
        />
      </Field>
      <Field label="color">
        <input type="color" value={d.color ?? '#ffffff'} onChange={(e) => update({ color: e.target.value })} />
      </Field>
      <Field label="showTiming">
        <select value={d.showTiming ?? 'onStart'} onChange={(e) => update({ showTiming: e.target.value })}>
          <option value="onStart">onStart</option>
          <option value="onIdle">onIdle</option>
          <option value="always">always</option>
        </select>
      </Field>
    </>
  );
}

function CommentForm({ node, update }: { node: Node; update: (d: Record<string, unknown>) => void }) {
  const d = node.data as { text?: string };
  return (
    <>
      <Field label="注释内容">
        <textarea value={d.text ?? ''} onChange={(e) => update({ text: e.target.value, label: e.target.value.slice(0, 20) || '注释' })} rows={4} />
      </Field>
      <p className="hint">注释仅用于编辑器排版，不影响播放器逻辑</p>
    </>
  );
}

function AudioBlockForm({ node, update }: { node: Node; update: (d: Record<string, unknown>) => void }) {
  const d = node.data as {
    audio?: string;
    volume?: number;
    playbackRate?: number;
    showTiming?: string;
    loop?: boolean;
  };

  return (
    <>
      <Field label="音频文件">
        <AudioSelect value={d.audio ?? ''} onChange={(v) => update({ audio: v })} />
      </Field>
      <Field label={`音量 (${Math.round((d.volume ?? 1) * 100)}%)`}>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={d.volume ?? 1}
          onChange={(e) => update({ volume: parseFloat(e.target.value) })}
        />
      </Field>
      <Field label={`播放速度 (${(d.playbackRate ?? 1).toFixed(2)}x)`}>
        <input
          type="range"
          min={0.25}
          max={4}
          step={0.05}
          value={d.playbackRate ?? 1}
          onChange={(e) => update({ playbackRate: parseFloat(e.target.value) })}
        />
      </Field>
      <Field label="开始播放时机">
        <select value={d.showTiming ?? 'onStart'} onChange={(e) => update({ showTiming: e.target.value })}>
          <option value="onStart">onStart — 主视频阶段</option>
          <option value="onIdle">onIdle — 微动循环阶段</option>
          <option value="always">always — 全程</option>
        </select>
      </Field>
      <Field label="循环播放">
        <input type="checkbox" checked={!!d.loop} onChange={(e) => update({ loop: e.target.checked })} />
      </Field>
      <p className="hint">无视频节点（Start/End）时，onStart 在进入节点时播放</p>
    </>
  );
}

export default function PropertyPanel() {
  const selectedNodeId = useProjectStore((s) => s.selectedNodeId);
  const selectedContextBlockId = useProjectStore((s) => s.selectedContextBlockId);
  const selectedAudioBlockId = useProjectStore((s) => s.selectedAudioBlockId);
  const layoutEditSession = useProjectStore((s) => s.layoutEditSession);
  const nodes = useProjectStore((s) => s.nodes);
  const updateNodeData = useProjectStore((s) => s.updateNodeData);
  const updateContextBlock = useProjectStore((s) => s.updateContextBlock);
  const updateAudioBlock = useProjectStore((s) => s.updateAudioBlock);
  const removeContextBlock = useProjectStore((s) => s.removeContextBlock);
  const removeAudioBlock = useProjectStore((s) => s.removeAudioBlock);
  const selectContextBlock = useProjectStore((s) => s.selectContextBlock);
  const selectAudioBlock = useProjectStore((s) => s.selectAudioBlock);

  const node = nodes.find((n) => n.id === selectedNodeId) ?? null;

  if (!node) {
    return (
      <aside className="property-panel empty">
        <h3>属性面板</h3>
        <p>点击节点以编辑属性</p>
      </aside>
    );
  }

  const type = node.type as FmvNodeType;
  const update = (data: Record<string, unknown>) => updateNodeData(node.id, data);

  if (selectedAudioBlockId) {
    const audioBlocks = (node.data as { audioBlocks?: { id: string; type: string; data: Record<string, unknown> }[] }).audioBlocks ?? [];
    const audioBlock = audioBlocks.find((b) => b.id === selectedAudioBlockId);
    if (audioBlock) {
      const blockUpdate = (data: Record<string, unknown>) => updateAudioBlock(node.id, audioBlock.id, data);
      const blockNode = { id: audioBlock.id, type: 'AudioBlock', data: audioBlock.data, position: { x: 0, y: 0 } } as Node;
      return (
        <aside className="property-panel">
          <button type="button" className="btn btn-sm panel-back" onClick={() => selectAudioBlock(null)}>
            ← {type}
          </button>
          <h3>AudioBlock</h3>
          <p className="node-id">{audioBlock.id}</p>
          <AudioBlockForm node={blockNode} update={blockUpdate} />
          <button
            type="button"
            className="btn btn-sm btn-danger panel-delete-block"
            onClick={() => removeAudioBlock(node.id, audioBlock.id)}
          >
            删除此音频块
          </button>
        </aside>
      );
    }
  }

  if ((type === 'VideoContext' || type === 'ImageContext') && selectedContextBlockId) {
    const nodeBlocks =
      (node.data as { blocks?: { id: string; type: FmvNodeType; data: Record<string, unknown> }[] }).blocks ?? [];
    const blocks =
      layoutEditSession?.contextId === node.id ? layoutEditSession.drafts : nodeBlocks;
    const block = blocks.find((b) => b.id === selectedContextBlockId);
    if (block) {
      const blockUpdate = (data: Record<string, unknown>) => updateContextBlock(node.id, block.id, data);
      const blockNode = { id: block.id, type: block.type, data: block.data, position: { x: 0, y: 0 } } as Node;
      return (
        <aside className="property-panel">
          <button type="button" className="btn btn-sm panel-back" onClick={() => selectContextBlock(null)}>
            ← {type}
          </button>
          <h3>{block.type}</h3>
          <p className="node-id">{block.id}</p>
          {block.type === 'VideoBlock' && (
            <VideoBlockForm node={blockNode} update={blockUpdate} excludeNodeId={node.id} />
          )}
          {block.type === 'HotspotBlock' && (
            <HotspotBlockForm
              node={blockNode}
              update={blockUpdate}
              excludeNodeId={node.id}
              showPopOutOptions={type === 'ImageContext' || type === 'VideoContext'}
              popOutBackgroundSupported={type === 'ImageContext'}
            />
          )}
          {block.type === 'MediaToggleBlock' && <MediaToggleBlockForm node={blockNode} update={blockUpdate} />}
          {block.type === 'ImageBlock' && <ImageBlockForm node={blockNode} update={blockUpdate} />}
          {block.type === 'TextBlock' && <TextBlockForm node={blockNode} update={blockUpdate} />}
          <button
            type="button"
            className="btn btn-sm btn-danger panel-delete-block"
            onClick={() => removeContextBlock(node.id, block.id)}
          >
            删除此子块
          </button>
        </aside>
      );
    }
  }

  const lesson = node.data.lesson as Lesson | undefined;
  const bayTitle = lesson?.kind === 'bayVoyage' ? lesson.voyage.pages + '　' + lesson.voyage.label :
    lesson?.kind === 'flowBoard' ? '湾区路线与讨论' :
    lesson?.kind === 'bayAtlas' ? '第 ' + (lesson.sourcePage ?? lesson.page) + ' 页 · ' + lesson.short : undefined;
  return (
    <aside className="property-panel">
      <h3>{bayTitle ?? type}</h3>
      <p className="node-id">{bayTitle&&'节点 ID　'}{node.id}</p>
      {type === 'Start' && <StartForm node={node} update={update} />}
      {type === 'End' && <EndForm node={node} update={update} />}
      {type === 'Failed' && <FailedForm node={node} update={update} />}
      {type === 'Video' && <VideoForm node={node} update={update} />}
      {type === 'Image' && <ImageForm node={node} update={update} />}
      {type === 'ImageContext' && <ImageContextForm node={node} update={update} />}
      {type === 'VideoContext' && <VideoContextForm node={node} update={update} />}
      {type === 'VideoBlock' && <VideoBlockForm node={node} update={update} />}
      {type === 'HotspotBlock' && <HotspotBlockForm node={node} update={update} />}
      {type === 'MediaToggleBlock' && <MediaToggleBlockForm node={node} update={update} />}
      {type === 'ImageBlock' && <ImageBlockForm node={node} update={update} />}
      {type === 'TextBlock' && <TextBlockForm node={node} update={update} />}
      {type === 'Comment' && <CommentForm node={node} update={update} />}
      {type === 'LiveAnalytics' && <LiveAnalyticsForm node={node} update={update} />}
    </aside>
  );
}
