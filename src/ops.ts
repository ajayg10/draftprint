import type { DraftEvent, OpKind } from './types';

export interface TextDiff {
  pos: number;
  del: string;
  ins: string;
}

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogate(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff;
}

/**
 * Computes a minimal single-span diff { pos, del, ins } between prev and next
 * using common prefix and suffix matching, respecting UTF-16 surrogate pairs.
 */
export function computeDiff(prev: string, next: string): TextDiff {
  if (prev === next) {
    return { pos: 0, del: '', ins: '' };
  }

  let prefix = 0;
  const minLen = Math.min(prev.length, next.length);
  while (prefix < minLen && prev.charCodeAt(prefix) === next.charCodeAt(prefix)) {
    prefix++;
  }

  // Avoid splitting a UTF-16 surrogate pair at the prefix boundary
  if (
    prefix > 0 &&
    prefix < prev.length &&
    prefix < next.length &&
    isHighSurrogate(prev.charCodeAt(prefix - 1)) &&
    (isLowSurrogate(prev.charCodeAt(prefix)) || isLowSurrogate(next.charCodeAt(prefix)))
  ) {
    prefix--;
  }

  let prevEnd = prev.length;
  let nextEnd = next.length;
  while (
    prevEnd > prefix &&
    nextEnd > prefix &&
    prev.charCodeAt(prevEnd - 1) === next.charCodeAt(nextEnd - 1)
  ) {
    prevEnd--;
    nextEnd--;
  }

  // Avoid splitting a UTF-16 surrogate pair at the suffix boundary
  if (
    prevEnd < prev.length &&
    prevEnd > prefix &&
    isLowSurrogate(prev.charCodeAt(prevEnd)) &&
    isHighSurrogate(prev.charCodeAt(prevEnd - 1))
  ) {
    prevEnd++;
    nextEnd++;
  }

  return {
    pos: prefix,
    del: prev.slice(prefix, prevEnd),
    ins: next.slice(prefix, nextEnd),
  };
}

/**
 * Maps a DOM InputEvent.inputType string to a Draftprint OpKind.
 */
export function mapInputType(
  inputType: string | undefined,
  del: string,
  ins: string
): OpKind {
  switch (inputType) {
    case 'insertText':
    case 'insertLineBreak':
    case 'insertParagraph':
    case 'insertCompositionText':
    case 'insertFromComposition':
      return 'typed';

    case 'insertFromPaste':
    case 'insertFromPasteAsQuotation':
      return 'pasted';

    case 'insertFromDrop':
      return 'dropped';

    case 'deleteByCut':
      return 'cut';

    case 'historyUndo':
      return 'undo';

    case 'historyRedo':
      return 'redo';

    case 'insertReplacementText':
    case 'insertFromYank':
      return 'assisted';

    default:
      if (inputType && inputType.startsWith('delete')) {
        return 'deleted';
      }
      if (ins.length === 0 && del.length > 0) {
        return 'deleted';
      }
      if (ins.length > 0 && del.length > 0) {
        return 'assisted';
      }
      return 'typed';
  }
}

/**
 * Applies a single DraftEvent to a text string.
 */
export function applyOp(text: string, op: Pick<DraftEvent, 'pos' | 'del' | 'ins'>): string {
  if (op.del.length === 0 && op.ins.length === 0) {
    return text;
  }
  const before = text.slice(0, op.pos);
  const after = text.slice(op.pos + op.del.length);
  return before + op.ins + after;
}

/**
 * Reconstructs text by applying a sequence of DraftEvents from an empty string.
 */
export function reconstructText(events: readonly DraftEvent[]): string {
  let text = '';
  for (const ev of events) {
    text = applyOp(text, ev);
  }
  return text;
}
