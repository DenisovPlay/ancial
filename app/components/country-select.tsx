'use client';

import React, { useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { getCountryOptions } from '../lib/countries';
import { cn } from '../lib/cn';
import Icon from './svg-icon';

interface CountrySelectProps {
  id?: string;
  name?: string;
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
}

export default function CountrySelect({
  id,
  name,
  value,
  onChange,
  disabled = false,
}: CountrySelectProps) {
  const { lang } = useAuth();
  const locale = lang?.langname || 'ru';

  const options = useMemo(() => getCountryOptions(locale), [locale]);
  const trimmed = value.trim();
  const upper = trimmed.toUpperCase();
  const matchedOption = useMemo(
    () => options.find((item) => item.code === upper),
    [options, upper]
  );
  const selectValue = matchedOption ? matchedOption.code : trimmed;

  return (
    <div className="relative flex items-center bg-zinc-800/90 rounded-full w-full p-1 h-12 -mt-3 z-10 border border-zinc-600/30">
      <select
        id={id}
        name={name}
        value={selectValue}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          'w-full h-full appearance-none bg-transparent pl-3 pr-9 focus:ring-0 focus:outline-none cursor-pointer disabled:cursor-not-allowed disabled:opacity-50',
          selectValue ? 'text-white' : 'text-zinc-500'
        )}
      >
        <option value="" className="bg-zinc-900 text-zinc-400">
          {lang?.country_not_selected || 'Не указана'}
        </option>
        {!matchedOption && trimmed ? (
          <option value={trimmed} className="bg-zinc-900 text-white">
            {trimmed}
          </option>
        ) : null}
        {options.map((item) => (
          <option key={item.code} value={item.code} className="bg-zinc-900 text-white">
            {item.name}
          </option>
        ))}
      </select>
      <Icon
        name="IC-chevron-down-stroke"
        className="w-4 h-4 text-zinc-400 pointer-events-none absolute right-4"
      />
    </div>
  );
}
