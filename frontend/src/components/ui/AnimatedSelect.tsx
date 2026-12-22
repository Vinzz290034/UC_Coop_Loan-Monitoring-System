'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Check, Search, X } from 'lucide-react';

export interface AnimatedSelectOption {
  value: string;
  label: string;
}

export default function AnimatedSelect({
  value,
  options,
  onChange,
  placeholder = 'Select...',
  className = '',
  menuClassName = '',
  openUpwards = false,
  searchable = false,
  searchPlaceholder = 'Search...',
}: {
  value: string;
  options: AnimatedSelectOption[];
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
  menuClassName?: string;
  openUpwards?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  useEffect(() => {
    if (!searchable) return;
    if (open) {
      const timer = setTimeout(() => searchInputRef.current?.focus(), 20);
      return () => clearTimeout(timer);
    } else {
      setSearchQuery('');
    }
  }, [open, searchable]);

  const activeLabel = options.find((o) => o.value === value)?.label || placeholder;
  const filteredOptions = searchable && searchQuery.trim()
    ? options.filter((opt) =>
        opt.label.toLowerCase().includes(searchQuery.trim().toLowerCase())
      )
    : options;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full px-3 py-1.5 text-xs border border-outline-variant/60 rounded-xl bg-white dark:bg-surface-container-high text-on-surface dark:text-white font-bold flex items-center justify-between gap-2 cursor-pointer transition-all focus:outline-none focus:ring-1 focus:ring-primary ${className}`}
      >
        <span className="truncate">{activeLabel}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-primary dark:text-secondary shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180' : 'rotate-0'
          }`}
        />
      </button>

      <div
        className={`absolute left-0 right-0 z-40 rounded-xl border border-outline-variant/60 bg-white dark:bg-surface-container-high shadow-xl overflow-hidden transition-all duration-200 ease-out ${
          openUpwards ? 'bottom-full mb-1.5 origin-bottom' : 'top-full mt-1.5 origin-top'
        } ${
          open
            ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
            : `opacity-0 scale-95 ${openUpwards ? 'translate-y-1.5' : '-translate-y-1.5'} pointer-events-none`
        } ${menuClassName}`}
      >
        {searchable && (
          <div className="p-2 border-b border-outline-variant/40 bg-neutral-50/70 dark:bg-neutral-900/60">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                placeholder={searchPlaceholder}
                className="w-full pl-8 pr-7 py-1.5 rounded-lg border border-outline-variant/50 bg-white dark:bg-neutral-900 text-xs text-on-surface dark:text-white outline-none focus:border-emerald-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSearchQuery('');
                    searchInputRef.current?.focus();
                  }}
                  className="absolute right-2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        )}
        <div className="max-h-56 overflow-y-auto custom-scrollbar">
          {filteredOptions.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-neutral-400">
              No matching items found.
            </div>
          ) : (
            filteredOptions.map((opt) => {
              const selected = value === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full px-3 py-2 text-left text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    selected
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-bold'
                      : 'text-on-surface dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-white/5'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {selected && <Check className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
