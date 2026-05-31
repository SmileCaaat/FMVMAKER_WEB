import { useAssetPreviewUrl } from '../../hooks/useAssetPreviewUrl';
import { useProjectStore } from '../../store/useProjectStore';

interface NodeMediaPreviewProps {
  path?: string;
  kind: 'video' | 'image';
  compact?: boolean;
  className?: string;
}

export default function NodeMediaPreview({ path, kind, compact = false, className = '' }: NodeMediaPreviewProps) {
  const dirHandle = useProjectStore((s) => s.dirHandle);
  const url = useAssetPreviewUrl(path);
  const sizeClass = compact ? 'node-preview-compact' : 'node-preview-normal';

  if (!path?.trim()) {
    return <div className={`node-preview node-preview-empty ${sizeClass} ${className}`.trim()}>未选择</div>;
  }

  if (!dirHandle) {
    return <div className={`node-preview node-preview-empty ${sizeClass} ${className}`.trim()}>未关联目录</div>;
  }

  if (!url) {
    return <div className={`node-preview node-preview-empty ${sizeClass} ${className}`.trim()}>加载中…</div>;
  }

  if (kind === 'video') {
    return (
      <video
        className={`node-preview node-preview-video ${sizeClass} ${className}`.trim()}
        src={url}
        muted
        playsInline
        preload="metadata"
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (el.currentTime === 0) el.currentTime = 0.05;
        }}
      />
    );
  }

  return <img className={`node-preview node-preview-image ${sizeClass} ${className}`.trim()} src={url} alt="" draggable={false} />;
}
