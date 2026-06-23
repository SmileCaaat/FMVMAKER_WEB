import type { KenBurnsSettings, RectPercent } from '../../types/project';
import {
  buildOverlayImageContentStyle,
  buildOverlayImageViewportStyle,
  overlayFrameWidthFromHeight,
} from '../../lib/overlayImageRuntime';

interface ContextOverlayImageProps {
  src: string;
  rect: RectPercent;
  opacity?: number;
  cornerRadius?: number;
  edgeSoftness?: number;
  kenBurns?: KenBurnsSettings;
  frameHeight: number;
  viewportClassName?: string;
  imageClassName?: string;
}

export default function ContextOverlayImage({
  src,
  rect,
  opacity = 1,
  cornerRadius,
  edgeSoftness,
  kenBurns,
  frameHeight,
  viewportClassName = 'overlay-image-viewport',
  imageClassName = 'overlay-image',
}: ContextOverlayImageProps) {
  const frameWidth = overlayFrameWidthFromHeight(frameHeight);

  return (
    <div
      className={viewportClassName}
      style={buildOverlayImageViewportStyle(rect, opacity, cornerRadius, frameWidth, frameHeight)}
    >
      <img
        src={src}
        alt=""
        draggable={false}
        className={imageClassName}
        style={buildOverlayImageContentStyle(edgeSoftness, rect, frameWidth, frameHeight, kenBurns)}
      />
    </div>
  );
}
