'use client';

import { useAuth } from '../context/AuthContext';
import SelectDropdown from './select-dropdown';

export type CommentSort = 'new' | 'old' | 'discussed' | 'popular';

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
    { value: 'popular', label: lang?.comment_sort_popular || 'Популярные' },
    { value: 'discussed', label: lang?.comment_sort_discussed || 'Обсуждаемые' },
  ];

  return (
    <SelectDropdown
      compact
      fit
      narrowMenu
      allowEmpty={false}
      searchable={false}
      options={options}
      value={value}
      onChange={(next) => onChange(next as CommentSort)}
    />
  );
}
