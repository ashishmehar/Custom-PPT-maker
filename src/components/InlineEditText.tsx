import { useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

interface InlineEditTextProps {
  value: string;
  onChange?: (next: string) => void;
  editable?: boolean;
  multiline?: boolean;
  placeholder?: string;
  className?: string;
  style?: CSSProperties;
  as?: 'div' | 'span' | 'p' | 'h2' | 'h3' | 'h4' | 'blockquote';
  ariaLabel?: string;
}

const MARGIN_TOKEN_RE = /^-?(?:m|mt|mr|mb|ml|mx|my|flex-1|min-w-0|max-w-[^\s]+)$/;

function splitOuterClasses(className: string): { outer: string; inner: string } {
  const outerTokens: string[] = [];
  const innerTokens: string[] = [];
  for (const token of className.split(/\s+/).filter(Boolean)) {
    if (MARGIN_TOKEN_RE.test(token)) {
      outerTokens.push(token);
    } else {
      innerTokens.push(token);
    }
  }
  return {
    outer: outerTokens.join(' '),
    inner: innerTokens.join(' '),
  };
}

/**
 * MS PowerPoint-style direct on-canvas text editor.
 * Always uses an auto-sizing textarea during editing so wrapped multi-line
 * bullets, titles, and options keep exact line wrapping and never collapse
 * into a single horizontally scrolling input line.
 */
export default function InlineEditText({
  value,
  onChange,
  editable = false,
  multiline = false,
  placeholder = 'Click to add text',
  className = '',
  style,
  as: Tag = 'div',
  ariaLabel,
}: InlineEditTextProps) {
  const [editing, setEditing] = useState(false);
  const minHeightRef = useRef<number>(20);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const syncHeight = (el: HTMLTextAreaElement) => {
    el.style.height = '0px';
    const nextH = Math.max(el.scrollHeight, minHeightRef.current, 18);
    el.style.height = `${nextH}px`;
  };

  useLayoutEffect(() => {
    if (!editing) return;
    const el = textareaRef.current;
    if (!el) return;
    syncHeight(el);
    el.focus({ preventScroll: true });
    const len = el.value.length;
    try {
      el.setSelectionRange(len, len);
    } catch {
      // ignore
    }
  }, [editing]);

  useLayoutEffect(() => {
    if (!editing) return;
    const el = textareaRef.current;
    if (el) syncHeight(el);
  }, [value, editing]);

  const canEdit = Boolean(editable && onChange);

  if (!canEdit) {
    return (
      <Tag className={className} style={style}>
        {value}
      </Tag>
    );
  }

  if (editing) {
    const { outer, inner } = splitOuterClasses(className);
    const hasFlex1 = outer.includes('flex-1');
    return (
      <span
        className={`relative block ${hasFlex1 ? '' : 'w-full'} ${outer}`}
        style={{ zIndex: 30 }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-1.5 -inset-y-1 rounded-[3px] border-[1.5px] border-[#3B82F6] shadow-[0_0_0_2px_rgba(59,130,246,0.18)]"
        >
          <span className="absolute -top-1 -left-1 h-2 w-2 rounded-full bg-white border-[1.5px] border-[#3B82F6]" />
          <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-white border-[1.5px] border-[#3B82F6]" />
          <span className="absolute -bottom-1 -left-1 h-2 w-2 rounded-full bg-white border-[1.5px] border-[#3B82F6]" />
          <span className="absolute -bottom-1 -right-1 h-2 w-2 rounded-full bg-white border-[1.5px] border-[#3B82F6]" />
        </span>
        <textarea
          ref={textareaRef}
          value={value}
          rows={1}
          aria-label={ariaLabel || placeholder}
          placeholder={placeholder}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            onChange?.(e.target.value);
            syncHeight(e.target);
          }}
          onBlur={() => setEditing(false)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') {
              setEditing(false);
              return;
            }
            if (e.key === 'Enter') {
              if (e.metaKey || e.ctrlKey || (!multiline && !e.shiftKey)) {
                e.preventDefault();
                setEditing(false);
              }
            }
          }}
          className={`${inner} block w-full bg-transparent outline-none resize-none overflow-hidden m-0 p-0 border-0 whitespace-pre-wrap break-words`}
          style={{
            ...style,
            caretColor: style?.color || 'currentColor',
          }}
        />
      </span>
    );
  }

  const isEmpty = !value || !value.trim();

  const beginEdit = (target: HTMLElement) => {
    const rect = target.getBoundingClientRect();
    minHeightRef.current = Math.max(18, Math.round(rect.height));
    setEditing(true);
  };

  return (
    <Tag
      role="button"
      tabIndex={0}
      title="Click to edit text"
      aria-label={ariaLabel || placeholder}
      onClick={(e) => {
        e.stopPropagation();
        beginEdit(e.currentTarget);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          beginEdit(e.currentTarget);
        }
      }}
      className={`${className} cursor-text rounded-[3px] transition-shadow hover:outline hover:outline-[1.5px] hover:outline-dashed hover:outline-[#3B82F6]/70 hover:outline-offset-2 focus:outline focus:outline-[1.5px] focus:outline-[#3B82F6] ${
        isEmpty ? 'opacity-45 italic' : ''
      }`}
      style={style}
    >
      {isEmpty ? placeholder : value}
    </Tag>
  );
}
