'use client';

import { useAuth } from '../context/AuthContext';
import Icon from './svg-icon';

export type CommentSort = 'new' | 'old' | 'discussed';

export const DEFAULT_COMMENT_SORT: CommentSort = 'new';

/** Селектор сортировки комментариев (модалка комментариев и страница поста). */
export default function CommentSortSelect({
  onChange,
  value,
}: {
  onChange: (value: CommentSort) => void;
  value: CommentSort;
}) {
  const { lang } = useAuth();
  const options: { value: CommentSort; label: string }[] = [
    { value: 'new', label: lang?.comment_sort_new || 'Новые' },
    { value: 'old', label: lang?.comment_sort_old || 'Старые' },
    { value: 'discussed', label: lang?.comment_sort_discussed || 'Обсуждаемые' },
  ];

  return (
    <div className="relative">
      <select
        aria-label={lang?.comment_sort || 'Сортировка комментариев'}
        value={value}
        onChange={(event) => onChange(event.target.value as CommentSort)}
        className="cursor-pointer appearance-none rounded-full border border-zinc-600/30 bg-zinc-800 py-1.5 pl-3 pr-8 text-sm font-medium text-zinc-200 outline-none duration-300 hover:bg-zinc-700/70 focus:border-zinc-500"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
      <Icon name="IC-chevron-down" className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 fill-zinc-300" />
    </div>
  );
}
