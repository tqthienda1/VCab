import React from 'react';

/**
 * Escape special regex characters in a string
 */
function escapeRegExp(string: string): string {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Render an example sentence with the target keyword (and its common grammatical inflections)
 * highlighted in bold with an accent tint badge.
 *
 * Supported inflections and plurals:
 * - Base form (e.g., spring, articulate)
 * - -s / -es (e.g., springs, articulates)
 * - -ed / -d (e.g., articulated)
 * - -ing (e.g., springing, articulating)
 * - -er / -est (e.g., faster, fastest)
 */
export const HighlightedWordText: React.FC<{
  text: string;
  word?: string;
  className?: string;
}> = ({ text, word, className }) => {
  if (!text) return null;
  if (!word || !word.trim()) {
    return <span className={className}>{text}</span>;
  }

  const base = word.trim().toLowerCase();
  // For words ending in 'e' (e.g., articulate -> articulat(e|ing|ed|es))
  const stem = base.endsWith('e') ? base.slice(0, -1) : base;

  // Pattern matching the primary keyword or its inflected stem forms
  const patternString = `\\b(${escapeRegExp(base)}(?:s|es|ed|d|ing|er|est)?|${escapeRegExp(stem)}(?:e|ed|d|es|ing|er|est)?)\\b`;
  const splitPattern = new RegExp(patternString, 'gi');
  // Use testPattern WITHOUT 'g' flag to avoid stateful RegExp.lastIndex bugs in JS
  const testPattern = new RegExp(`^${patternString}$`, 'i');

  const parts = text.split(splitPattern);

  return (
    <span className={className}>
      {parts.map((part, i) => {
        // Check if this segment matches the target keyword
        if (part && testPattern.test(part)) {
          return (
            <span
              key={i}
              className="font-bold text-sky-600 dark:text-sky-400 bg-sky-500/15 dark:bg-sky-400/20 px-1 py-0.5 rounded border border-sky-500/30 dark:border-sky-400/30 shadow-2xs"
            >
              {part}
            </span>
          );
        }
        return <React.Fragment key={i}>{part}</React.Fragment>;
      })}
    </span>
  );
};
