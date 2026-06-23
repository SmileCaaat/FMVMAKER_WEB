import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { hasAudiencePublicUrl } from '../../lib/audienceJoinUrl';
import type { RequiredLiveSessionSettings } from '../../lib/liveSessionConfig';
import type { LiveChoiceOption } from '../../lib/liveSessionTypes';

interface LiveSessionHostPanelProps {
  joinUrl: string | null;
  localJoinUrl: string | null;
  roomId: string | null;
  voteCount: number;
  currentChoices: LiveChoiceOption[];
  voteCountsByChoice: Map<string, number>;
  votingOpen: boolean;
  settings: RequiredLiveSessionSettings;
  error: string | null;
  onHidePanel: () => void;
  onEndSession: () => void;
  /** 嵌入教师控制侧栏（非浮动面板） */
  embedded?: boolean;
}

const QR_PREVIEW_WIDTH = 180;
const QR_EXPANDED_WIDTH = 750;

export default function LiveSessionHostPanel({
  joinUrl,
  localJoinUrl,
  roomId,
  voteCount,
  currentChoices,
  voteCountsByChoice,
  votingOpen,
  settings,
  error,
  onHidePanel,
  onEndSession,
  embedded = false,
}: LiveSessionHostPanelProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrExpandedDataUrl, setQrExpandedDataUrl] = useState<string | null>(null);
  const [qrExpanded, setQrExpanded] = useState(false);
  const [copyHint, setCopyHint] = useState<string | null>(null);
  const needsDeploy = !hasAudiencePublicUrl();

  useEffect(() => {
    if (!joinUrl || needsDeploy) {
      setQrDataUrl(null);
      return;
    }
    void QRCode.toDataURL(joinUrl, { width: QR_PREVIEW_WIDTH, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(null));
  }, [joinUrl, needsDeploy]);

  useEffect(() => {
    if (!qrExpanded || !joinUrl || needsDeploy) {
      setQrExpandedDataUrl(null);
      return;
    }
    void QRCode.toDataURL(joinUrl, { width: QR_EXPANDED_WIDTH, margin: 2 })
      .then(setQrExpandedDataUrl)
      .catch(() => setQrExpandedDataUrl(null));
  }, [qrExpanded, joinUrl, needsDeploy]);

  useEffect(() => {
    if (!qrExpanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setQrExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [qrExpanded]);

  const copyUrl = (url: string | null) => {
    if (!url) return;
    const done = () => {
      setCopyHint('已复制');
      window.setTimeout(() => setCopyHint(null), 2000);
    };
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(url).then(done).catch(() => {
        fallbackCopy(url, done);
      });
      return;
    }
    fallbackCopy(url, done);
  };

  const isFileOrigin = window.location.protocol === 'file:';

  return (
    <aside
      className={`live-host-panel${embedded ? ' live-host-panel--embedded' : ''}`}
      aria-label="现场互动"
    >
      <div className="live-host-panel-header">
        {!embedded ? <strong>现场互动</strong> : <span className="live-host-panel-embedded-label">已开启</span>}
        <div className="live-host-panel-actions">
          <button type="button" className="btn btn-sm" onClick={onHidePanel} title="隐藏面板">
            {embedded ? '收起' : '隐藏'}
          </button>
          <button type="button" className="btn btn-sm" onClick={onEndSession}>
            结束
          </button>
        </div>
      </div>
      {error && <p className="live-host-error">{error}</p>}
      {copyHint && <p className="live-host-copy-hint">{copyHint}</p>}
      {roomId && <p className="live-host-room">房间：{roomId}</p>}

      {needsDeploy ? (
        <div className="live-host-warn-box">
          <p className="live-host-warn">
            {isFileOrigin
              ? '独立包以本地文件打开时，必须配置观众页公网地址（打包前在编辑器 .env.local 填写 VITE_AUDIENCE_PUBLIC_URL 并重新打包），学生才能扫码加入。'
              : '请部署静态托管并配置 VITE_AUDIENCE_PUBLIC_URL，详见 docs/观众页部署.md'}
          </p>
        </div>
      ) : (
        <>
          {qrDataUrl && (
            <div className="live-host-qr-wrap">
              <button
                type="button"
                className="live-host-qr-thumb-btn"
                onClick={() => setQrExpanded(true)}
                title="放大二维码"
              >
                <img className="live-host-qr" src={qrDataUrl} alt="观众扫码加入" />
              </button>
              <button
                type="button"
                className="btn btn-sm live-host-qr-expand-btn"
                onClick={() => setQrExpanded(true)}
              >
                放大二维码
              </button>
            </div>
          )}
          <p className="live-host-hint">学生任意网络扫码；投票不限时，仅供参考。</p>
          {joinUrl && (
            <p className="live-host-url">
              <span className="live-host-url-label">观众：</span>
              <a href={joinUrl} target="_blank" rel="noreferrer">
                {joinUrl}
              </a>
              <button type="button" className="btn btn-sm" onClick={() => copyUrl(joinUrl)}>
                复制
              </button>
            </p>
          )}
        </>
      )}

      {localJoinUrl && localJoinUrl !== joinUrl && (
        <p className="live-host-url">
          <span className="live-host-url-label">本机调试：</span>
          <a href={localJoinUrl} target="_blank" rel="noreferrer">
            {localJoinUrl}
          </a>
          <button type="button" className="btn btn-sm" onClick={() => copyUrl(localJoinUrl)}>
            复制
          </button>
        </p>
      )}

      {votingOpen && settings.showVoteTallyInPanel ? (
        <>
          <p className="live-host-vote-status">投票进行中 · 共 {voteCount} 票（不限时）</p>
          <ul className="live-host-vote-list live-host-vote-list-readonly">
            {currentChoices.map((c) => {
              const n = voteCountsByChoice.get(c.blockId) ?? 0;
              return (
                <li key={c.blockId}>
                  <span className="live-host-vote-label">
                    {c.label} <em>{n} 票</em>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="live-host-hint live-host-hint-emphasis">
            票数不决定剧情。请在画面上点击选项推进。
          </p>
        </>
      ) : votingOpen ? (
        <p className="live-host-vote-status">投票进行中 · 共 {voteCount} 票</p>
      ) : (
        <p className="live-host-hint">出现选项时开放观众投票；弹幕叠在画面上。</p>
      )}

      {qrExpanded &&
        qrDataUrl &&
        createPortal(
          <div
            className="live-host-qr-lightbox"
            role="dialog"
            aria-modal="true"
            aria-label="放大二维码"
            onClick={() => setQrExpanded(false)}
          >
            <div className="live-host-qr-lightbox-card" onClick={(e) => e.stopPropagation()}>
              <div className="live-host-qr-lightbox-header">
                <strong>观众扫码加入</strong>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setQrExpanded(false)}
                  autoFocus
                >
                  关闭
                </button>
              </div>
              <img
                className="live-host-qr-large"
                src={qrExpandedDataUrl ?? qrDataUrl}
                alt="观众扫码加入"
              />
              <p className="live-host-qr-lightbox-hint">请使用手机相机或微信扫一扫</p>
            </div>
          </div>,
          document.body,
        )}
    </aside>
  );
}

function fallbackCopy(text: string, onDone: () => void) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    onDone();
  } catch {
    /* ignore */
  }
}
