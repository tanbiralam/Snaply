import { useEffect, useState } from "react";

/** Loads an image URL; null while loading, on error, or when src is null. */
export function useLoadedImage(src: string | null): HTMLImageElement | null {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!src) {
      setImg(null);
      return;
    }
    const im = new window.Image();
    im.onload = () => setImg(im);
    im.onerror = () => setImg(null);
    im.src = src;
    return () => {
      im.onload = null;
    };
  }, [src]);
  return img;
}
