import type { FmvProjectNode } from '../../types/project';
import { cssObjectFit } from '../../lib/imagePageRuntime';
import {
  getMediaToggleFit,
  getMediaToggleMediaRect,
  getMediaToggleOpacity,
} from '../../lib/mediaToggleRuntime';

interface MediaToggleLayersProps {
  blocks: FmvProjectNode[];
  activeIds: Set<string>;
  mediaUrls: Record<string, string>;
}

export default function MediaToggleLayers({ blocks, activeIds, mediaUrls }: MediaToggleLayersProps) {
  return (
    <>
      {blocks.map((block) => {
        if (!activeIds.has(block.id)) return null;
        const url = mediaUrls[block.id];
        if (!url) return null;
        const d = block.data as { mediaType?: 'image' | 'video'; mediaLoop?: boolean };
        const rect = getMediaToggleMediaRect(block);
        const style: React.CSSProperties = {
          position: 'absolute',
          left: `${rect.x * 100}%`,
          top: `${rect.y * 100}%`,
          width: `${rect.width * 100}%`,
          height: `${rect.height * 100}%`,
          opacity: getMediaToggleOpacity(block),
          objectFit: cssObjectFit(getMediaToggleFit(block)),
          pointerEvents: 'none',
        };
        if (d.mediaType === 'video') {
          return (
            <video
              key={block.id}
              className="media-toggle-overlay-video"
              src={url}
              style={style}
              autoPlay
              playsInline
              loop={d.mediaLoop !== false}
              muted
            />
          );
        }
        return <img key={block.id} className="media-toggle-overlay-image" src={url} alt="" style={style} draggable={false} />;
      })}
    </>
  );
}
