'use client';

import { useAuth } from '../context/AuthContext';
import AppImage from './app-image';

interface CommentPhotoProps {
  src: string;
  width?: number | null;
  height?: number | null;
  onOpen: () => void;
}

export default function CommentPhoto({ src, width, height, onOpen }: CommentPhotoProps) {
  const { lang } = useAuth();
  // Reserve the same box for the skeleton, decoded image and error. Older comments
  // lack dimensions: fit the entire photo inside the preview instead of resizing it.
  const known = width && height && width > 0 && height > 0 && Number.isFinite(width) && Number.isFinite(height);
  const w = known ? width : 600;
  const h = known ? height : 400;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="relative mt-3 block max-h-96 max-w-full shrink-0 cursor-zoom-in overflow-hidden rounded-3xl border border-zinc-600/30 bg-zinc-800/50"
      style={{ width: Math.min(w, 384 * w / h), aspectRatio: `${w} / ${h}` }}
    >
      <AppImage
        width={w}
        height={h}
        src={src}
        alt=""
        className="peer absolute inset-0 h-full w-full object-contain"
      />
      <span className="sr-only hidden peer-[.img-skeleton]:inline">{lang?.loading} </span>
      <span className="sr-only hidden peer-[.img-error]:inline">{lang?.error}</span>
      <span className="sr-only">{lang?.photo}</span>
    </button>
  );
}
