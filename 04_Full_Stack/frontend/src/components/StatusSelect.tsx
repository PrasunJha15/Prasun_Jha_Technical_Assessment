import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import type { TaskStatus } from '../types';

const STATUS_OPTIONS: TaskStatus[] = ['Pending', 'In Progress', 'Completed'];

const STATUS_TRIGGER_CLASS: Record<TaskStatus, string> = {
  Pending: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100/80', // unslop-ignore: semantic amber badge for Pending task status
  'In Progress': 'bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100/80',
  Completed: 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100/80',
};

const STATUS_DOT_CLASS: Record<TaskStatus, string> = {
  Pending: 'bg-amber-500',
  'In Progress': 'bg-blue-600',
  Completed: 'bg-emerald-600',
};

interface StatusSelectProps {
  value: TaskStatus;
  disabled?: boolean;
  label: string;
  onChange: (next: TaskStatus) => void;
}

export function StatusSelect({ value, disabled = false, label, onChange }: StatusSelectProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 152 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function updatePosition() {
      const el = triggerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const menuHeight = 132;
      const openAbove = window.innerHeight - rect.bottom < menuHeight + 12;
      setCoords({
        top: openAbove ? rect.top - menuHeight - 6 : rect.bottom + 6,
        left: Math.min(rect.left, window.innerWidth - 168),
        width: Math.max(rect.width, 152),
      });
    }

    updatePosition();

    function handlePointerDown(e: MouseEvent) {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]') ?? []);
        if (items.length === 0) return;
        const idx = items.indexOf(document.activeElement as HTMLButtonElement);
        const nextIdx =
          e.key === 'ArrowDown'
            ? (idx + 1) % items.length
            : (idx - 1 + items.length) % items.length;
        items[nextIdx]?.focus();
      }
    }

    function handleViewportChange() {
      setOpen(false);
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center justify-between gap-2 min-w-[126px] px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors disabled:opacity-60 ${STATUS_TRIGGER_CLASS[value]}`}
      >
        <span className="inline-flex items-center gap-1.5">
          <span className={`w-1.5 h-1.5 rounded-sm ${STATUS_DOT_CLASS[value]}`} aria-hidden="true" />
          <span>{value}</span>
        </span>
        <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-150 ${open ? 'rotate-180' : ''}`} />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={label}
            style={{ top: coords.top, left: coords.left, minWidth: coords.width }}
            className="fixed z-50 bg-surface border border-border rounded-xl shadow-lg p-1.5 space-y-0.5"
          >
            {STATUS_OPTIONS.map((option) => {
              const selected = option === value;
              return (
                <button
                  key={option}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    setOpen(false);
                    if (option !== value) onChange(option);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs font-medium rounded-lg text-left transition-colors ${
                    selected
                      ? 'bg-slate-100 text-ink'
                      : 'text-muted hover:bg-slate-50 hover:text-ink'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <span className={`w-1.5 h-1.5 rounded-sm ${STATUS_DOT_CLASS[option]}`} aria-hidden="true" />
                    <span>{option}</span>
                  </span>
                  {selected && <Check className="w-3.5 h-3.5 text-primary" />}
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </>
  );
}
