import React, {useEffect, useId, useRef, useState} from 'react';
import {Info} from 'lucide-react';

interface InfoMicroPopoverProps {
  title?: string;
  body: string;
  className?: string;
}

const POPOVER_EVENT = 'bindexel:info-popover-open';

export const InfoMicroPopover: React.FC<InfoMicroPopoverProps> = ({
  title,
  body,
  className = '',
}) => {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const [openAbove, setOpenAbove] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const hoverTimerRef = useRef<number | null>(null);

  const openSafely = () => {
    window.dispatchEvent(new CustomEvent(POPOVER_EVENT, {detail: id}));
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      setAlignRight(rect.left > window.innerWidth * 0.55);
      setOpenAbove(rect.bottom > window.innerHeight - 130);
    }
    setOpen(true);
  };

  useEffect(() => {
    const onOtherOpen = (ev: Event) => {
      const ce = ev as CustomEvent<string>;
      if (ce.detail !== id) setOpen(false);
    };
    const onEscape = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpen(false);
    };
    const onScrollOrClick = (ev: Event) => {
      if (ev.type === 'scroll') {
        setOpen(false);
        return;
      }
      if (triggerRef.current && !triggerRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener(POPOVER_EVENT, onOtherOpen);
    window.addEventListener('keydown', onEscape);
    window.addEventListener('scroll', onScrollOrClick, true);
    document.addEventListener('pointerdown', onScrollOrClick);
    return () => {
      window.removeEventListener(POPOVER_EVENT, onOtherOpen);
      window.removeEventListener('keydown', onEscape);
      window.removeEventListener('scroll', onScrollOrClick, true);
      document.removeEventListener('pointerdown', onScrollOrClick);
      if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
    };
  }, [id]);

  return (
    <span className={`relative inline-flex items-center ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={title || 'Info singkat'}
        onClick={(e) => {
          e.stopPropagation();
          if (open) setOpen(false);
          else openSafely();
        }}
        onMouseEnter={() => {
          if (window.matchMedia('(hover: hover)').matches) {
            if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
            hoverTimerRef.current = window.setTimeout(openSafely, 180);
          }
        }}
        onMouseLeave={() => {
          if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
          setOpen(false);
        }}
        onFocus={openSafely}
        onBlur={() => setOpen(false)}
        className="p-1 rounded-full text-[var(--text-muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] transition-colors"
      >
        <Info className="w-3.5 h-3.5" />
      </button>
      {open && (
        <span
          role="tooltip"
          className={`absolute z-40 w-56 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] px-3 py-2 text-[11px] leading-relaxed text-[var(--text-main)] shadow-lg pointer-events-none ${
            alignRight ? 'right-0' : 'left-0'
          } ${openAbove ? 'bottom-full mb-1.5' : 'top-full mt-1.5'}`}
        >
          {title && <span className="block font-bold text-[var(--primary)] mb-0.5">{title}</span>}
          {body}
        </span>
      )}
    </span>
  );
};
