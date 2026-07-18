'use client';

import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronDown } from 'lucide-react';

export type DateRangePreset =
  | 'custom'
  | 'today'
  | 'yesterday'
  | 'this-week'
  | 'last-7-days'
  | 'last-28-days'
  | 'last-30-days'
  | 'this-month'
  | 'last-month'
  | 'last-90-days'
  | 'quarter-to-date'
  | 'this-year'
  | 'last-calendar-year';

export const dateRangeOptions: Array<{ label: string; value: DateRangePreset }> = [
  { label: 'Today', value: 'today' },
  { label: 'Yesterday', value: 'yesterday' },
  { label: 'This Week', value: 'this-week' },
  { label: 'Last 7 Days', value: 'last-7-days' },
  { label: 'Last 28 Days', value: 'last-28-days' },
  { label: 'Last 30 Days', value: 'last-30-days' },
  { label: 'This Month', value: 'this-month' },
  { label: 'Last Month', value: 'last-month' },
  { label: 'Last 90 Days', value: 'last-90-days' },
  { label: 'Quarter to Date', value: 'quarter-to-date' },
  { label: 'This Year (Jan - Today)', value: 'this-year' },
  { label: 'Last Calendar Year', value: 'last-calendar-year' },
  { label: 'Custom Range', value: 'custom' },
];

export function toDateInput(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function fromDateInput(value: string) {
  return new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)));
}

function addDays(date: Date, days: number) {
  const value = new Date(date);
  value.setDate(value.getDate() + days);
  return value;
}

function startOfWeek(date: Date) {
  const value = new Date(date);
  const day = value.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  value.setDate(value.getDate() + mondayOffset);
  return value;
}

export function getDateRange(preset: DateRangePreset, todayValue: string) {
  const today = fromDateInput(todayValue);
  const yesterday = addDays(today, -1);

  if (preset === 'today') {
    return dateRange(today, today);
  }

  if (preset === 'yesterday') {
    return dateRange(yesterday, yesterday);
  }

  if (preset === 'this-week') {
    return dateRange(startOfWeek(today), today);
  }

  if (preset === 'last-7-days') {
    return dateRange(addDays(today, -6), today);
  }

  if (preset === 'last-28-days') {
    return dateRange(addDays(today, -27), today);
  }

  if (preset === 'last-30-days') {
    return dateRange(addDays(today, -29), today);
  }

  if (preset === 'this-month') {
    return dateRange(new Date(today.getFullYear(), today.getMonth(), 1), today);
  }

  if (preset === 'last-month') {
    const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const end = new Date(today.getFullYear(), today.getMonth(), 0);
    return dateRange(start, end);
  }

  if (preset === 'last-90-days') {
    return dateRange(addDays(today, -89), today);
  }

  if (preset === 'quarter-to-date') {
    const quarterStartMonth = Math.floor(today.getMonth() / 3) * 3;
    return dateRange(new Date(today.getFullYear(), quarterStartMonth, 1), today);
  }

  if (preset === 'last-calendar-year') {
    const year = today.getFullYear() - 1;
    return dateRange(new Date(year, 0, 1), new Date(year, 11, 31));
  }

  return dateRange(new Date(today.getFullYear(), 0, 1), today);
}

function dateRange(from: Date, to: Date) {
  return {
    from: toDateInput(from),
    to: toDateInput(to),
  };
}

export function normalizeCustomRange(fromValue: string, toValue: string) {
  if (fromValue <= toValue) {
    return { from: fromValue, to: toValue };
  }
  return { from: toValue, to: fromValue };
}

interface DateRangePickerProps {
  preset: DateRangePreset;
  customFrom: string;
  customTo: string;
  todayVal: string;
  onChange: (preset: DateRangePreset, from: string, to: string) => void;
  label?: string;
  align?: 'left' | 'right';
}

export default function DateRangePicker({
  align = 'left',
  preset,
  customFrom,
  customTo,
  todayVal,
  onChange,
  label = 'Date range',
}: DateRangePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Custom range inputs state (temporary until "Apply" is clicked)
  const [tempFrom, setTempFrom] = useState(customFrom);
  const [tempTo, setTempTo] = useState(customTo);

  // Sync temp dates when props change
  useEffect(() => {
    setTempFrom(customFrom);
    setTempTo(customTo);
  }, [customFrom, customTo]);

  // Click outside to close handler
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const activeOption = dateRangeOptions.find(opt => opt.value === preset);
  
  // Format dates for friendly display (e.g. DD/MM/YYYY)
  const formatFriendlyDate = (dateStr: string) => {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  };

  const getRangeLabel = () => {
    if (preset === 'custom') {
      return `Custom (${formatFriendlyDate(customFrom)} - ${formatFriendlyDate(customTo)})`;
    }
    const resolved = getDateRange(preset, todayVal);
    return `${activeOption?.label || preset} (${formatFriendlyDate(resolved.from)} - ${formatFriendlyDate(resolved.to)})`;
  };

  const handlePresetSelect = (selectedPreset: DateRangePreset) => {
    if (selectedPreset === 'custom') {
      // Just switch the active preset but keep open to let them choose custom range
      onChange('custom', tempFrom, tempTo);
    } else {
      const resolved = getDateRange(selectedPreset, todayVal);
      onChange(selectedPreset, resolved.from, resolved.to);
      setIsOpen(false);
    }
  };

  const handleApplyCustom = () => {
    const normalized = normalizeCustomRange(tempFrom, tempTo);
    onChange('custom', normalized.from, normalized.to);
    setIsOpen(false);
  };

  return (
    <div className="relative flex flex-col gap-1.5 w-full min-w-0" ref={containerRef}>
      <span className="text-[11px] font-black uppercase text-slate-500">{label}</span>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="field flex items-center justify-between gap-2 px-3 py-2 text-left bg-white border border-brand-border rounded-xl shadow-sm text-xs font-bold text-slate-700 hover:bg-slate-50/50 hover:border-brand-primary active:scale-[0.99] transition duration-150 min-h-[42px]"
      >
        <span className="flex items-center gap-2 truncate">
          <CalendarDays className="h-4 w-4 text-slate-400 shrink-0" />
          <span className="truncate">{getRangeLabel()}</span>
        </span>
        <ChevronDown className={`h-4 w-4 text-slate-400 shrink-0 transition duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className={`absolute top-[calc(100%+4px)] z-50 flex bg-white border border-brand-border rounded-2xl shadow-2xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200 w-[240px] md:w-[460px] ${align === 'right' ? 'right-0' : 'left-0'}`}>
          {/* Presets Panel */}
          <div className="flex-1 max-h-[380px] overflow-y-auto p-3 border-r border-slate-100 space-y-1 scrollbar-thin">
            {dateRangeOptions.map(option => (
              <button
                key={option.value}
                type="button"
                onClick={() => handlePresetSelect(option.value)}
                className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  preset === option.value
                    ? 'bg-brand-primary/10 text-brand-primary'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-brand-primary'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          {/* Custom Date Form Panel (visible only on md screens and larger if 'custom' is active) */}
          {preset === 'custom' && (
            <div className="hidden md:flex flex-col p-4 w-[220px] bg-slate-50/50 justify-between">
              <div className="space-y-3">
                <p className="text-[10px] font-black uppercase text-slate-400">Custom Range</p>
                <label className="field-label text-[10px]">
                  Start date
                  <input
                    type="date"
                    className="field min-h-[36px] text-xs px-2"
                    value={tempFrom}
                    onChange={e => setTempFrom(e.target.value)}
                    max={tempTo}
                  />
                </label>
                <label className="field-label text-[10px]">
                  End date
                  <input
                    type="date"
                    className="field min-h-[36px] text-xs px-2"
                    value={tempTo}
                    onChange={e => setTempTo(e.target.value)}
                    min={tempFrom}
                  />
                </label>
              </div>
              <div className="flex items-center gap-2 mt-4 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="toolbar-button min-h-[32px] flex-1 text-[11px] font-black"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleApplyCustom}
                  className="toolbar-button-primary min-h-[32px] flex-1 text-[11px] font-black"
                >
                  Apply
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
