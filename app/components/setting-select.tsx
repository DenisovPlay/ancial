import SelectDropdown from './select-dropdown';

/** Строка настройки как в «Приватности»: название с подсказкой слева, наш дропдаун справа. */
export default function SettingSelect<T extends string | number>({
  label,
  hint,
  options,
  value,
  onChange,
  selectClassName,
  disabled,
}: {
  label: string;
  hint?: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Например, одинаковая ширина у соседних селектов. */
  selectClassName?: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex gap-3 text-zinc-300 items-center justify-between">
      <span className="flex min-w-0 flex-grow flex-col">
        <span>{label}</span>
        {hint ? <span className="text-xs text-zinc-500">{hint}</span> : null}
      </span>
      <SelectDropdown
        compact
        narrowMenu
        allowEmpty={false}
        searchable={false}
        disabled={disabled}
        className={selectClassName ?? 'w-40 max-w-[50vw] shrink-0'}
        value={String(value)}
        onChange={(nextValue) => {
          const picked = options.find((option) => String(option.value) === nextValue);
          if (picked) onChange(picked.value);
        }}
        options={options.map((option) => ({
          value: String(option.value),
          label: option.label,
        }))}
      />
    </div>
  );
}
