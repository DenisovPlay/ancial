'use client';

import React, { useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { getCountryOptions } from '../lib/countries';
import SelectDropdown from './select-dropdown';

interface CountrySelectProps {
  id?: string;
  name?: string;
  label?: string;
  ariaLabel?: string;
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
  /** Текст пустого значения (по умолчанию «Не указана»; в фильтрах — «Любая»). */
  placeholder?: string;
}

/** Выбор страны — наш выпадающий список с поиском по названию. */
export default function CountrySelect({ id, label, ariaLabel, value, onChange, disabled = false, placeholder }: CountrySelectProps) {
  const { lang } = useAuth();
  const locale = lang?.langname || 'ru';
  const options = useMemo(() => getCountryOptions(locale), [locale]);
  const trimmed = value.trim();
  const upper = trimmed.toUpperCase();
  const matched = options.find((item) => item.code === upper);

  // Старое значение не кодом (свободный текст) — показываем его отдельным пунктом.
  const list = useMemo(() => {
    const base = options.map((item) => ({ value: item.code, label: item.name }));
    return !matched && trimmed ? [{ value: trimmed, label: trimmed }, ...base] : base;
  }, [options, matched, trimmed]);

  return (
    <SelectDropdown
      id={id}
      label={label}
      ariaLabel={ariaLabel}
      disabled={disabled}
      value={matched ? matched.code : trimmed}
      onChange={onChange}
      options={list}
      placeholder={placeholder || lang?.country_not_selected || 'Не указана'}
      searchable
    />
  );
}
