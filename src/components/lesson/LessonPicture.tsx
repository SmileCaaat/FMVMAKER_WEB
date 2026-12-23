import { useEffect, useState } from 'react';
import type { LessonAsset } from '../../types/lesson';

export default function LessonPicture({ path, resolve, alt = '', className }: {
  path: string; resolve: LessonAsset; alt?: string; className?: string;
}) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let active = true;
    if (path) void Promise.resolve(resolve(path)).then(src => {
      if (active) setUrl(src || undefined);
    }).catch(() => { if (active) setUrl(undefined); });
    return () => { active = false; };
  }, [path, resolve]);
  return url ? <img src={url} alt={alt} className={className} draggable={false}/> : null;
}
