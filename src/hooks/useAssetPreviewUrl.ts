import { useEffect, useState } from 'react';
import { createObjectUrl } from '../lib/fileSystem';
import { useProjectStore } from '../store/useProjectStore';

export function useAssetPreviewUrl(path: string | undefined): string | null {
  const dirHandle = useProjectStore((s) => s.dirHandle);
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    setUrl(null);

    if (!path?.trim() || !dirHandle) {
      return;
    }

    createObjectUrl(dirHandle, path).then((next) => {
      if (!active) {
        if (next) URL.revokeObjectURL(next);
        return;
      }
      objectUrl = next;
      setUrl(next);
    });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path, dirHandle]);

  return url;
}
