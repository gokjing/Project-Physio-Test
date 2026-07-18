'use client';

import { useState, useEffect, useRef } from 'react';
import { ChevronDown } from 'lucide-react';

interface CustomSelectProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ label: string; value: string }>;
  icon?: React.ComponentType<{ className?: string }>;
}

export function CustomSelect({ label, value, onChange, options, icon: Icon }: CustomSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedOption = options.find(opt => opt.value === value) || options[0];

  return (
    <div className="relative flex flex-col gap-1.5 w-full min-w-0" ref={containerRef}>
      <span className="text-[11px] font-black uppercase text-slate-500">{label}</span>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="field flex items-center justify-between gap-2 px-3 py-2 text-left bg-white border border-brand-border rounded-xl shadow-sm text-xs font-bold text-slate-700 hover:bg-slate-50/50 hover:border-brand-primary active:scale-[0.99] transition duration-150 min-h-[42px]"
      >
        <span className="flex items-center gap-2 truncate">
          {Icon && <Icon className="h-4 w-4 text-slate-400 shrink-0" />}
          <span className="truncate">
            {selectedOption?.label}
          </span>
        </span>
        <ChevronDown className={`h-4 w-4 text-slate-400 shrink-0 transition duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute top-[calc(100%+4px)] left-0 z-50 flex flex-col gap-1 p-2 bg-white border border-brand-border rounded-2xl shadow-2xl overflow-hidden w-full min-w-[200px]">
          <div className="flex flex-col gap-0.5 max-h-[240px] overflow-y-auto">
            {options.map(option => (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  onChange(option.value);
                  setIsOpen(false);
                }}
                className={`w-full text-left px-3 py-2 text-xs font-bold rounded-lg transition duration-150 ${
                  value === option.value
                    ? 'bg-brand-primary text-white font-black'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
