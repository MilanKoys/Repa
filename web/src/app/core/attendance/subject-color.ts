/** Number of colours in the subject palette (--subject-0 … --subject-7 in styles.css). */
export const SUBJECT_COLOR_COUNT = 8;
const SUBJECT_CLASS_PREFIX = 'subject-';

/**
 * Stable colour slot for a class abbreviation: the same subject is the same
 * colour on every screen and for every student. Case and spacing are ignored.
 */
export function subjectColorIndex(subject: string): number | null {
  const key = subject.trim().toUpperCase();
  if (!key) return null;
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % SUBJECT_COLOR_COUNT;
}

/** CSS class that sets --subject for an abbreviation, or '' when it is empty. */
export function subjectClass(subject: string): string {
  const index = subjectColorIndex(subject);
  return index === null ? '' : SUBJECT_CLASS_PREFIX + index;
}
