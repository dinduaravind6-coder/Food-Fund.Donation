import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { COUNTRY_DIAL_OPTIONS, type CountryDialOption } from '../lib/phone';

interface CountryCodeSelectProps {
  value: string;
  onChange: (code: string) => void;
  ariaLabel?: string;
  accent?: 'green' | 'amber' | 'slate';
  compact?: boolean;
  className?: string;
}

export function CountryCodeSelect({
  value,
  onChange,
  ariaLabel = 'Country code',
  accent = 'green',
  compact = false,
  className = '',
}: CountryCodeSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const selected: CountryDialOption =
    COUNTRY_DIAL_OPTIONS.find((c) => c.code === value) ||
    COUNTRY_DIAL_OPTIONS.find((c) => c.code === 'IN') ||
    COUNTRY_DIAL_OPTIONS[0];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COUNTRY_DIAL_OPTIONS;
    const cleanDigits = q.replace(/^\+/, '');
    return COUNTRY_DIAL_OPTIONS.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.dialCode.includes(q) ||
        (cleanDigits.length > 0 && c.dialCode.slice(1).includes(cleanDigits))
    );
  }, [query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const idx = COUNTRY_DIAL_OPTIONS.findIndex((c) => c.code === selected.code);
    setActiveIndex(idx >= 0 ? idx : 0);
    const frame = requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open, selected.code]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current.children[activeIndex] as HTMLElement | undefined;
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  const handleSelect = (code: string) => {
    onChange(code);
    setOpen(false);
    setQuery('');
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => Math.min(prev + 1, Math.max(0, filtered.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filtered[activeIndex];
      if (target) handleSelect(target.code);
    }
  };

  const focusBorderClass =
    accent === 'slate'
      ? open
        ? 'border-[#0F62FE]'
        : 'focus:border-[#0F62FE]'
      : accent === 'amber'
      ? open
        ? 'border-[#F42E79]'
        : 'focus:border-[#F42E79]'
      : open
      ? 'border-[#0F62FE]'
      : 'focus:border-[#0F62FE]';

  const selectedBgClass =
    accent === 'slate'
      ? 'bg-[#F0F7FF] text-[#0B2545]'
      : accent === 'amber'
      ? 'bg-[#F0F7FF] text-[#0B2545]'
      : 'bg-[#F0F7FF] text-[#0B2545]';
  const checkColorClass =
    accent === 'slate'
      ? 'text-[#0B2545]'
      : accent === 'amber'
      ? 'text-[#F42E79]'
      : 'text-[#0B2545]';

  return (
    <div ref={containerRef} onKeyDown={handleKeyDown} className={`relative min-w-0 ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-2 rounded-lg border border-[#B9D0EC] bg-white px-3 ${
          compact ? 'py-2' : 'py-2.5'
        } text-sm text-[#0B2545] text-left focus:outline-none ${focusBorderClass} cursor-pointer transition-colors`}
      >
        <span className="truncate tabular-nums">
          {selected.name} ({selected.dialCode})
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[#4A6587] shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="absolute left-0 z-50 mt-1.5 w-full min-w-[260px] max-w-[340px] rounded-lg border border-[#B9D0EC] bg-white shadow-lg overflow-hidden">
          <div className="p-2 border-b border-[#B9D0EC] bg-[#F0F7FF]">
            <div className="relative flex items-center">
              <Search
                className="w-3.5 h-3.5 text-[#4A6587] absolute left-2.5 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="text"
                role="searchbox"
                aria-label="Search country or dial code"
                placeholder="Search country or +code..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className={`w-full rounded-md border border-[#B9D0EC] bg-white pl-8 pr-7 py-1.5 text-xs text-[#0B2545] focus:outline-none ${
                  accent === 'slate'
                    ? 'focus:border-[#0F62FE]'
                    : accent === 'amber'
                    ? 'focus:border-[#F42E79]'
                    : 'focus:border-[#0F62FE]'
                }`}
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear country search"
                  onClick={() => {
                    setQuery('');
                    searchInputRef.current?.focus();
                  }}
                  className="absolute right-2 text-[#4A6587] hover:text-[#0B2545] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <ul
            ref={listRef}
            role="listbox"
            aria-label="Countries"
            className="max-h-56 overflow-y-auto py-1 divide-y divide-[#F0F7FF]"
          >
            {filtered.length === 0 ? (
              <li className="px-3 py-4 text-xs text-[#4A6587] text-center">
                No countries match &ldquo;{query}&rdquo;
              </li>
            ) : (
              filtered.map((c, idx) => {
                const isSelected = c.code === selected.code;
                const isActive = idx === activeIndex;
                return (
                  <li
                    key={c.code}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => handleSelect(c.code)}
                    className={`px-3 py-2 text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      isSelected
                        ? `${selectedBgClass} font-semibold`
                        : isActive
                        ? 'bg-[#F0F7FF] text-[#0B2545]'
                        : 'text-[#0B2545] hover:bg-[#ECF4FF]'
                    }`}
                  >
                    <span className="truncate">
                      {c.name}{' '}
                      <span className="text-[#4A6587] font-normal tabular-nums">({c.dialCode})</span>
                    </span>
                    {isSelected && (
                      <Check className={`w-3.5 h-3.5 shrink-0 ${checkColorClass}`} aria-hidden="true" />
                    )}
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
