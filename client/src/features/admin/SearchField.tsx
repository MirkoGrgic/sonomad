import { IconSearch } from '@tabler/icons-react';
import { useEffect, useEffectEvent, useState } from 'react';

interface SearchFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

/** Searches shortly after the last letter. */
export function SearchField({ label, value, onChange, className = 'w-105' }: SearchFieldProps) {
  const [text, setText] = useState(value);
  const send = useEffectEvent(() => {
    if (text.trim() !== value) onChange(text.trim());
  });
  useEffect(() => {
    const timer = setTimeout(send, 300);
    return () => clearTimeout(timer);
  }, [text]);
  return (
    <label className={`flex h-11 items-center gap-2 border-2 border-current px-2 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-current ${className}`}>
      <IconSearch size={20} className="shrink-0" aria-hidden />
      <input
        type="text"
        aria-label={label}
        placeholder={label}
        autoComplete="off"
        value={text}
        onChange={(event) => setText(event.target.value)}
        className="h-full w-full min-w-0 outline-none placeholder:text-stripe-1"
      />
    </label>
  );
}
