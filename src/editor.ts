import { computeDiff, mapInputType } from './ops';
import type { DraftEvent, OpKind } from './types';

export interface EditorRecorderOptions {
  textarea: HTMLTextAreaElement;
  getNowMs: () => number;
  initialEvents?: DraftEvent[];
  onEvent: (event: DraftEvent) => void;
}

export class EditorRecorder {
  private readonly textarea: HTMLTextAreaElement;
  private readonly getNowMs: () => number;
  private readonly onEvent: (event: DraftEvent) => void;
  private lastValue: string;
  private nextIndex: number;
  private pendingInputType: string | undefined;
  private isComposing = false;

  private readonly handleBeforeInput: (e: Event) => void;
  private readonly handleInput: (e: Event) => void;
  private readonly handleCompositionStart: () => void;
  private readonly handleCompositionEnd: () => void;

  constructor(options: EditorRecorderOptions) {
    this.textarea = options.textarea;
    this.getNowMs = options.getNowMs;
    this.onEvent = options.onEvent;
    this.lastValue = this.textarea.value;
    this.nextIndex = options.initialEvents ? options.initialEvents.length : 0;

    this.handleBeforeInput = (e: Event) => {
      if (this.isComposing) return;
      const ie = e as InputEvent;
      if (ie.inputType) {
        this.pendingInputType = ie.inputType;
      }
    };

    this.handleInput = (e: Event) => {
      if (this.isComposing) return;
      const ie = e as InputEvent;
      const inputType = ie.inputType || this.pendingInputType;
      this.pendingInputType = undefined;
      this.commitDiff(inputType);
    };

    this.handleCompositionStart = () => {
      this.isComposing = true;
      this.pendingInputType = undefined;
    };

    this.handleCompositionEnd = () => {
      this.isComposing = false;
      this.pendingInputType = undefined;
      this.commitDiff('insertFromComposition');
    };

    this.textarea.addEventListener('beforeinput', this.handleBeforeInput);
    this.textarea.addEventListener('input', this.handleInput);
    this.textarea.addEventListener('compositionstart', this.handleCompositionStart);
    this.textarea.addEventListener('compositionend', this.handleCompositionEnd);
  }

  private commitDiff(inputType: string | undefined): void {
    const nextValue = this.textarea.value;
    if (nextValue === this.lastValue) return;

    const diff = computeDiff(this.lastValue, nextValue);
    if (diff.del.length === 0 && diff.ins.length === 0) return;

    const kind = mapInputType(inputType, diff.del, diff.ins);
    this.emit(kind, diff.pos, diff.del, diff.ins);
    this.lastValue = nextValue;
  }

  private emit(
    kind: OpKind,
    pos: number,
    del: string,
    ins: string,
    note?: string
  ): DraftEvent {
    const event: DraftEvent = {
      i: this.nextIndex++,
      t: Math.max(0, Math.round(this.getNowMs())),
      kind,
      pos,
      del,
      ins,
      ...(note ? { note } : {}),
    };
    this.onEvent(event);
    return event;
  }

  /**
   * Inserts declared external text (e.g., drafted in a notes app) at the
   * current cursor/selection and records an 'external-declared' event.
   */
  public insertDeclaredExternal(text: string, note?: string): DraftEvent | null {
    if (!text) return null;
    const start = this.textarea.selectionStart ?? this.lastValue.length;
    const end = this.textarea.selectionEnd ?? start;
    const current = this.textarea.value;
    const nextValue = current.slice(0, start) + text + current.slice(end);
    this.textarea.value = nextValue;
    const cursorPos = start + text.length;
    this.textarea.setSelectionRange(cursorPos, cursorPos);

    const diff = computeDiff(this.lastValue, nextValue);
    if (diff.del.length === 0 && diff.ins.length === 0) return null;

    const trimmedNote = note?.trim() ? note.trim() : undefined;
    const event = this.emit('external-declared', diff.pos, diff.del, diff.ins, trimmedNote);
    this.lastValue = nextValue;
    return event;
  }

  /**
   * Logs a synthetic session-resumed marker when restoring from localStorage.
   */
  public recordSessionResumed(): DraftEvent {
    return this.emit('session-resumed', 0, '', '');
  }

  /**
   * Syncs internal state if textarea.value is reset externally (e.g. clear session).
   */
  public reset(nextInitialIndex = 0): void {
    this.lastValue = this.textarea.value;
    this.nextIndex = nextInitialIndex;
    this.pendingInputType = undefined;
    this.isComposing = false;
  }

  public destroy(): void {
    this.textarea.removeEventListener('beforeinput', this.handleBeforeInput);
    this.textarea.removeEventListener('input', this.handleInput);
    this.textarea.removeEventListener('compositionstart', this.handleCompositionStart);
    this.textarea.removeEventListener('compositionend', this.handleCompositionEnd);
  }
}
