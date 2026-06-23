import { useState } from 'react';
import {
  DEFAULT_DANMAKU_QUICK_PHRASES,
  DEFAULT_LIVE_SESSION_SETTINGS,
  mergeLiveSessionSettings,
  normalizeDanmakuQuickPhrases,
  type DanmakuDensityPreset,
  type DanmakuFontSizePreset,
  type DanmakuFontWeightPreset,
  type DanmakuSpeedPreset,
  type LiveRoomMode,
  type LiveSessionSettings,
} from '../lib/liveSessionConfig';
import { generateLiveRoomId, normalizeLiveRoomId } from '../lib/liveSessionTypes';

interface LiveSessionConfigDialogProps {
  settings: LiveSessionSettings | undefined;
  onConfirm: (settings: LiveSessionSettings) => void;
  onCancel: () => void;
}

const SPEED_OPTIONS: { id: DanmakuSpeedPreset; label: string; hint: string }[] = [
  { id: 'slowest', label: '最慢', hint: '约 18 秒' },
  { id: 'slow', label: '慢', hint: '约 12 秒' },
  { id: 'medium', label: '中', hint: '约 8 秒' },
  { id: 'fast', label: '快', hint: '约 5 秒' },
];

const DENSITY_OPTIONS: { id: DanmakuDensityPreset; label: string }[] = [
  { id: 'low', label: '少' },
  { id: 'medium', label: '中' },
  { id: 'high', label: '多' },
];

const FONT_SIZE_OPTIONS: { id: DanmakuFontSizePreset; label: string }[] = [
  { id: 'medium', label: '中' },
  { id: 'large', label: '大' },
  { id: 'xlarge', label: '特大' },
  { id: 'xxlarge', label: '超大' },
];

const FONT_WEIGHT_OPTIONS: { id: DanmakuFontWeightPreset; label: string }[] = [
  { id: 'normal', label: '标准' },
  { id: 'bold', label: '粗体' },
];

const ROOM_MODE_OPTIONS: { id: LiveRoomMode; label: string; hint: string }[] = [
  { id: 'random', label: '每次新建', hint: '随机编号' },
  { id: 'fixed', label: '固定房间', hint: '复用编号' },
];

export default function LiveSessionConfigDialog({
  settings,
  onConfirm,
  onCancel,
}: LiveSessionConfigDialogProps) {
  const [draft, setDraft] = useState(() => mergeLiveSessionSettings(settings));
  const [roomIdError, setRoomIdError] = useState<string | null>(null);

  const setRoomMode = (liveRoomMode: LiveRoomMode) => {
    setRoomIdError(null);
    setDraft((d) => ({ ...d, liveRoomMode }));
  };

  const handleSave = () => {
    if (draft.liveRoomMode === 'fixed') {
      const normalized = normalizeLiveRoomId(draft.fixedLiveRoomId);
      if (!normalized) {
        setRoomIdError('请填写有效房间编号（字母、数字、连字符，可省略 fmv- 前缀）');
        return;
      }
      onConfirm({ ...draft, fixedLiveRoomId: normalized });
      return;
    }
    onConfirm(draft);
  };

  const setSpeed = (danmakuSpeed: DanmakuSpeedPreset) => setDraft((d) => ({ ...d, danmakuSpeed }));
  const setDensity = (danmakuDensity: DanmakuDensityPreset) =>
    setDraft((d) => ({ ...d, danmakuDensity }));
  const setFontSize = (danmakuFontSize: DanmakuFontSizePreset) =>
    setDraft((d) => ({ ...d, danmakuFontSize }));
  const setFontWeight = (danmakuFontWeight: DanmakuFontWeightPreset) =>
    setDraft((d) => ({ ...d, danmakuFontWeight }));

  const handleReset = () => setDraft({ ...DEFAULT_LIVE_SESSION_SETTINGS });

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal-card live-config-dialog" onClick={(e) => e.stopPropagation()}>
        <h3>现场互动配置</h3>
        <p className="hint">保存进当前项目 JSON；预览中「开启现场」时生效。投票不限时，剧情由主持点击选项推进。</p>

        <fieldset className="live-config-fieldset">
          <legend>课堂房间</legend>
          <div className="live-config-segmented">
            {ROOM_MODE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`btn btn-sm${draft.liveRoomMode === opt.id ? ' btn-primary' : ''}`}
                onClick={() => setRoomMode(opt.id)}
              >
                {opt.label}
                <small>{opt.hint}</small>
              </button>
            ))}
          </div>
          {draft.liveRoomMode === 'fixed' && (
            <>
              <p className="hint live-config-phrases-hint">
                固定编号可手动录入或随机生成；多次开课将复用同一房间，观众扫码链接保持不变。CloudBase 上的历史弹幕与投票记录仍会保留。
              </p>
              <div className="live-config-room-row">
                <input
                  type="text"
                  className="live-config-room-input"
                  value={draft.fixedLiveRoomId}
                  placeholder="例如 fmv-class-01"
                  onChange={(e) => {
                    setRoomIdError(null);
                    setDraft((d) => ({ ...d, fixedLiveRoomId: e.target.value }));
                  }}
                />
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setRoomIdError(null);
                    setDraft((d) => ({ ...d, fixedLiveRoomId: generateLiveRoomId() }));
                  }}
                >
                  随机生成
                </button>
              </div>
              {roomIdError && <p className="hint live-config-room-error">{roomIdError}</p>}
            </>
          )}
        </fieldset>

        <fieldset className="live-config-fieldset">
          <legend>弹幕速度</legend>
          <div className="live-config-segmented">
            {SPEED_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`btn btn-sm${draft.danmakuSpeed === opt.id ? ' btn-primary' : ''}`}
                onClick={() => setSpeed(opt.id)}
              >
                {opt.label}
                <small>{opt.hint}</small>
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="live-config-fieldset">
          <legend>同屏弹幕量</legend>
          <div className="live-config-segmented">
            {DENSITY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`btn btn-sm${draft.danmakuDensity === opt.id ? ' btn-primary' : ''}`}
                onClick={() => setDensity(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="live-config-fieldset">
          <legend>弹幕字体大小</legend>
          <div className="live-config-segmented">
            {FONT_SIZE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`btn btn-sm${draft.danmakuFontSize === opt.id ? ' btn-primary' : ''}`}
                onClick={() => setFontSize(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="live-config-fieldset">
          <legend>弹幕字体粗细</legend>
          <div className="live-config-segmented">
            {FONT_WEIGHT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`btn btn-sm${draft.danmakuFontWeight === opt.id ? ' btn-primary' : ''}`}
                onClick={() => setFontWeight(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="live-config-fieldset">
          <legend>弹幕快捷语</legend>
          <p className="hint live-config-phrases-hint">
            观众扫码页可一键发送；每行一条，最多 12 条、每条 50 字。留空则使用默认课堂用语。
          </p>
          <textarea
            className="live-config-phrases-input"
            rows={8}
            value={draft.danmakuQuickPhrases.join('\n')}
            onChange={(e) =>
              setDraft((d) => ({
                ...d,
                danmakuQuickPhrases: normalizeDanmakuQuickPhrases(
                  e.target.value.split('\n'),
                ),
              }))
            }
            placeholder={DEFAULT_DANMAKU_QUICK_PHRASES.join('\n')}
          />
          <button
            type="button"
            className="btn btn-sm"
            onClick={() =>
              setDraft((d) => ({
                ...d,
                danmakuQuickPhrases: [...DEFAULT_DANMAKU_QUICK_PHRASES],
              }))
            }
          >
            恢复默认用语
          </button>
        </fieldset>

        <div className="live-config-checks">
          <label className="live-config-check">
            <input
              type="checkbox"
              checked={draft.danmakuColored}
              onChange={(e) => setDraft((d) => ({ ...d, danmakuColored: e.target.checked }))}
            />
            弹幕染色（按观众区分颜色）
          </label>
          <label className="live-config-check">
            <input
              type="checkbox"
              checked={draft.showDanmaku}
              onChange={(e) => setDraft((d) => ({ ...d, showDanmaku: e.target.checked }))}
            />
            主持画面显示弹幕
          </label>
          <label className="live-config-check">
            <input
              type="checkbox"
              checked={draft.showVoteBadges}
              onChange={(e) => setDraft((d) => ({ ...d, showVoteBadges: e.target.checked }))}
            />
            选项按钮显示票数角标
          </label>
          <label className="live-config-check">
            <input
              type="checkbox"
              checked={draft.showVoteTallyInPanel}
              onChange={(e) => setDraft((d) => ({ ...d, showVoteTallyInPanel: e.target.checked }))}
            />
            右侧面板显示分项票数
          </label>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn" onClick={handleReset}>
            恢复默认
          </button>
          <span className="modal-actions-spacer" />
          <button type="button" className="btn" onClick={onCancel}>
            取消
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSave}
          >
            保存
          </button>
        </div>
      </div>
    </div>
  );
}
