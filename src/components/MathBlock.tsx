import katex from 'katex';
import { useMemo } from 'react';

interface MathBlockProps {
  latex: string;
  displayMode?: boolean;
  className?: string;
}

export default function MathBlock({ latex, displayMode = true, className = '' }: MathBlockProps) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(latex, {
        displayMode,
        throwOnError: false,
        strict: false,
        trust: false,
        output: 'html',
      });
    } catch {
      return null;
    }
  }, [latex, displayMode]);

  if (!html) {
    return <span className={`font-mono ${className}`}>{latex}</span>;
  }

  return (
    <span
      className={`slide-math ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
