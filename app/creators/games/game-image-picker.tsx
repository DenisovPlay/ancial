'use client';

import { usePreviewUrl } from '../../lib/use-preview-url';
import { useState } from 'react';
import AppImage from '../../components/app-image';
import Icon from '../../components/svg-icon';
import { useAuth } from '../../context/AuthContext';

export const publishClass = 'flex w-full cursor-pointer items-center justify-center rounded-full bg-white px-4 py-2.5 text-base font-semibold text-black shadow transition-[background-color,opacity,scale,transform] ease-[ease] duration-300 hover:bg-zinc-200 active:scale-95 disabled:opacity-50';

type PickerProps = {
  name: string;
  label: string;
  src?: string | null;
  shape: 'game' | 'logo' | 'banner';
  required?: boolean;
};

// The native input covers the entire tile, keeping keyboard and form validation intact.
export default function GameImagePicker({ name, label, src, shape, required }: PickerProps) {
  const { lang } = useAuth();
  const [preview, setPreview] = useState('');
  const objectUrl = usePreviewUrl();
  const image = preview || src;
  const shapeClass = {
    game: 'w-44 sm:w-56 aspect-[7/9] rounded-3xl',
    logo: 'size-36 rounded-full',
    banner: 'h-36 w-full rounded-3xl',
  }[shape];
  return (
    <label className={`group relative flex shrink-0 cursor-pointer flex-col items-center justify-center overflow-hidden border border-zinc-600/30 bg-zinc-800/70 shadow duration-300 hover:bg-zinc-700/70 focus-within:ring-2 focus-within:ring-purple-400 active:scale-95 ${shapeClass}`}>
      <input type="file" name={name} required={required} aria-label={label}
        accept={shape === 'game' ? 'image/*' : 'image/jpeg,image/png,image/webp'}
        className="absolute inset-0 z-10 size-full cursor-pointer opacity-0 file:cursor-pointer"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          setPreview(objectUrl.replace(file));
        }}
      />
      {image ? (
        <>
          <AppImage src={image} alt="" width={shape === 'banner' ? 768 : 224} height={shape === 'game' ? 288 : 224} className="size-full object-cover" />
          <span className="glass-panel absolute inset-0 flex items-center justify-center opacity-0 transition-[var(--glass-filter-transition,backdrop-filter),background-color,opacity] ease-[ease] duration-300 [--glass-alpha:0.6] [--glass-blur:4px] [--glass-tint:var(--color-black)] group-focus-within:opacity-100 group-hover:opacity-100">
            <span className="rounded-full border border-zinc-600/30 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-white">
              {shape === 'logo' ? label : lang?.replacetrackcover}
            </span>
          </span>
        </>
      ) : (
        <span className="flex flex-col items-center justify-center gap-3 p-3 text-center">
          <span className="rounded-full bg-zinc-700/60 p-3 text-zinc-300"><Icon name="IC-plus" className="inline size-8 fill-current" /></span>
          <span className="text-sm font-semibold text-zinc-200">{shape === 'game' ? lang?.creators_cover_drop_title : label}</span>
        </span>
      )}
    </label>
  );
}
