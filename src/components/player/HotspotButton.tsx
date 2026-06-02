import { useCallback, useRef } from 'react';
import { playOneShotSound } from '../../lib/buttonClickRuntime';
import {
  buildBackgroundPopOutImageStyle,
  buildBackgroundPopOutLayerStyle,
  buildHotspotInlineMediaStyle,
  buildPopOutCssVariables,
  type HotspotPopOutContent,
  usesPopOutEffect,
} from '../../lib/hotspotPopOutRuntime';
import {
  buildHotspotButtonStyle,
  getHotspotButtonClassName,
  resolveHotspotHoverSound,
  resolveHotspotStyle,
  setHotspotRippleOrigin,
} from '../../lib/hotspotStyleRuntime';
import { pointInHotspotShape, resolveHotspotShape } from '../../lib/hotspotShapeRuntime';
import type { HotspotPoint, HotspotShape, HotspotStyle, RectPercent } from '../../types/project';

interface HotspotButtonProps {
  label?: string;
  hotspotStyle?: HotspotStyle;
  shape?: HotspotShape;
  hotspotPath?: HotspotPoint[];
  hitMaskUrl?: string | null;
  rect: RectPercent;
  frameWidth: number;
  frameHeight: number;
  /** 悬停时在热区形状内浮起并播放的媒体 */
  popOutContent?: HotspotPopOutContent | null;
  resolveAudioUrl: (path: string) => Promise<string | null> | string | null;
  onClick: () => void;
}

export default function HotspotButton({
  label = '热区',
  hotspotStyle,
  shape,
  hotspotPath,
  hitMaskUrl,
  rect,
  frameWidth,
  frameHeight,
  popOutContent,
  resolveAudioUrl,
  onClick,
}: HotspotButtonProps) {
  const resolved = resolveHotspotStyle(hotspotStyle);
  const hoverSound = resolveHotspotHoverSound(hotspotStyle);
  const popOutActive = usesPopOutEffect(hotspotStyle);
  const showPopOutLayer = popOutActive && popOutContent?.url;
  const videoRef = useRef<HTMLVideoElement>(null);

  const handleMouseEnter = useCallback(() => {
    if (hoverSound) {
      void playOneShotSound(hoverSound.path, hoverSound.volume, resolveAudioUrl);
    }
    if (popOutContent?.kind === 'video' && videoRef.current) {
      void videoRef.current.play().catch(() => {});
    }
  }, [hoverSound, resolveAudioUrl, popOutContent?.kind]);

  const handleMouseLeave = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    video.currentTime = 0;
  }, []);

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      if (!resolved.clickRipple) return;
      setHotspotRippleOrigin(event.currentTarget, event.nativeEvent);
    },
    [resolved.clickRipple],
  );

  const handleClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const bounds = event.currentTarget.getBoundingClientRect();
      if (bounds.width <= 0 || bounds.height <= 0) return;
      const localX = (event.clientX - bounds.left) / bounds.width;
      const localY = (event.clientY - bounds.top) / bounds.height;
      const shapeResolved = resolveHotspotShape(shape);
      if (
        (shapeResolved === 'path' || shapeResolved === 'ellipse') &&
        !pointInHotspotShape(localX, localY, shape, hotspotPath)
      ) {
        return;
      }
      onClick();
    },
    [onClick, shape, hotspotPath],
  );

  const buttonStyle = buildHotspotButtonStyle(
    hotspotStyle,
    rect,
    frameWidth,
    frameHeight,
    shape,
    hotspotPath,
    hitMaskUrl,
  );

  const layerStyle = buildBackgroundPopOutLayerStyle(hotspotStyle, shape, hotspotPath, hitMaskUrl);

  return (
    <div
      className="hotspot-button-wrap"
      style={{
        position: 'absolute',
        left: `${rect.x * 100}%`,
        top: `${rect.y * 100}%`,
        width: `${rect.width * 100}%`,
        height: `${rect.height * 100}%`,
        ...buildPopOutCssVariables(hotspotStyle),
      }}
      onMouseLeave={popOutContent?.kind === 'video' ? handleMouseLeave : undefined}
    >
      {showPopOutLayer && (
        <div className="hotspot-pop-out-layer" style={layerStyle}>
          {popOutContent!.kind === 'background' && (
            <img
              src={popOutContent!.url}
              alt=""
              className="hotspot-pop-out-image"
              style={buildBackgroundPopOutImageStyle(rect, popOutContent!.fit ?? 'cover')}
              draggable={false}
            />
          )}
          {popOutContent!.kind === 'image' && (
            <img
              src={popOutContent!.url}
              alt=""
              className="hotspot-pop-out-image hotspot-pop-out-inline-media"
              style={buildHotspotInlineMediaStyle(popOutContent!.fit ?? 'contain')}
              draggable={false}
            />
          )}
          {popOutContent!.kind === 'video' && (
            <video
              ref={videoRef}
              src={popOutContent!.url}
              className="hotspot-pop-out-video hotspot-pop-out-inline-media"
              style={buildHotspotInlineMediaStyle('cover')}
              muted
              loop
              playsInline
              preload="metadata"
            />
          )}
        </div>
      )}
      <button
        type="button"
        className={getHotspotButtonClassName(hotspotStyle)}
        title={label}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          ...buttonStyle,
        }}
        onClick={handleClick}
        onMouseEnter={handleMouseEnter}
        onPointerDown={handlePointerDown}
      >
        {resolved.showLabelOnHover && <span className="hotspot-button-label">{label}</span>}
      </button>
    </div>
  );
}
