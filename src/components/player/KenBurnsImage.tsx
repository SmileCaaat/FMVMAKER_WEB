import type { CSSProperties } from 'react';
import { cssObjectFit } from '../../lib/imagePageRuntime';
import { getKenBurnsCss } from '../../lib/kenBurns';
import type { ImageFit, KenBurnsSettings } from '../../types/project';

interface KenBurnsImageProps {
  src: string;
  fit?: ImageFit;
  backgroundColor?: string;
  kenBurns?: KenBurnsSettings;
  className?: string;
}

export default function KenBurnsImage({
  src,
  fit = 'cover',
  backgroundColor = '#000000',
  kenBurns,
  className = 'player-page-image',
}: KenBurnsImageProps) {
  const imgStyle: CSSProperties = {
    objectFit: cssObjectFit(fit),
    ...getKenBurnsCss(kenBurns),
  };

  return (
    <div className="ken-burns-viewport" style={{ backgroundColor, width: '100%', height: '100%' }}>
      <img src={src} alt="" className={className} style={imgStyle} />
    </div>
  );
}
