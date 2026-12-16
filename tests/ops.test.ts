import { describe, it, expect } from 'vitest';
import { computeDiff, mapInputType, applyOp, reconstructText } from '../src/ops';
import { EditorRecorder } from '../src/editor';
import type { DraftEvent } from '../src/types';

describe('ops diffing and mapping', () => {
  it('computes diff for appending, inserting in middle, deleting, and replacing', () => {
    expect(computeDiff('', 'hello')).toEqual({ pos: 0, del: '', ins: 'hello' });
    expect(computeDiff('hello', 'hello world')).toEqual({ pos: 5, del: '', ins: ' world' });
    expect(computeDiff('hello world', 'hello big world')).toEqual({
      pos: 6,
      del: '',
      ins: 'big ',
    });
    expect(computeDiff('hello big world', 'hello world')).toEqual({
      pos: 6,
      del: 'big ',
      ins: '',
    });
    expect(computeDiff('hello world', 'hello earth')).toEqual({
      pos: 6,
      del: 'world',
      ins: 'earth',
    });
  });

  it('does not split UTF-16 surrogate pairs when diffing', () => {
    const prev = 'hi 👋!';
    const next = 'hi 👋👋!';
    const diff = computeDiff(prev, next);
    expect(applyOp(prev, diff)).toBe(next);
    expect(diff.ins).toBe('👋');
  });

  it('maps inputType strings to expected OpKinds', () => {
    expect(mapInputType('insertText', '', 'a')).toBe('typed');
    expect(mapInputType('insertLineBreak', '', '\n')).toBe('typed');
    expect(mapInputType('insertFromPaste', '', 'pasted text')).toBe('pasted');
    expect(mapInputType('insertFromDrop', '', 'dropped')).toBe('dropped');
    expect(mapInputType('deleteContentBackward', 'a', '')).toBe('deleted');
    expect(mapInputType('deleteWordBackward', 'word', '')).toBe('deleted');
    expect(mapInputType('deleteByCut', 'cut', '')).toBe('cut');
    expect(mapInputType('historyUndo', 'a', '')).toBe('undo');
    expect(mapInputType('historyRedo', '', 'a')).toBe('redo');
    expect(mapInputType('insertReplacementText', 'teh', 'the')).toBe('assisted');
  });
});

describe('EditorRecorder DOM capture', () => {
  function setup() {
    const textarea = document.createElement('textarea');
    document.body.appendChild(textarea);
    const events: DraftEvent[] = [];
    let now = 100;
    const recorder = new EditorRecorder({
      textarea,
      getNowMs: () => now,
      onEvent: (ev) => events.push(ev),
    });
    const setTime = (ms: number) => {
      now = ms;
    };
    return { textarea, events, recorder, setTime };
  }

  function dispatchInput(
    textarea: HTMLTextAreaElement,
    nextValue: string,
    inputType: string
  ) {
    textarea.dispatchEvent(new InputEvent('beforeinput', { inputType, bubbles: true }));
    textarea.value = nextValue;
    textarea.dispatchEvent(new InputEvent('input', { inputType, bubbles: true }));
  }

  it('captures typing, paste, delete, cut, undo, and replacement sequences', () => {
    const { textarea, events, recorder, setTime } = setup();

    dispatchInput(textarea, 'Hello ', 'insertText');
    setTime(250);
    dispatchInput(textarea, 'Hello pasted world', 'insertFromPaste');
    setTime(400);
    dispatchInput(textarea, 'Hello pasted', 'deleteContentBackward');
    setTime(500);
    dispatchInput(textarea, 'Hello ', 'deleteByCut');
    setTime(600);
    dispatchInput(textarea, 'Hello pasted', 'historyUndo');
    setTime(700);
    dispatchInput(textarea, 'Hello pasted!', 'historyRedo');
    setTime(800);
    dispatchInput(textarea, 'Hello pasted?', 'insertReplacementText');

    expect(events.map((e) => e.kind)).toEqual([
      'typed',
      'pasted',
      'deleted',
      'cut',
      'undo',
      'redo',
      'assisted',
    ]);
    expect(reconstructText(events)).toBe('Hello pasted?');
    recorder.destroy();
    textarea.remove();
  });

  it('ignores intermediate IME composition events and commits at compositionend', () => {
    const { textarea, events, recorder, setTime } = setup();

    textarea.dispatchEvent(new CompositionEvent('compositionstart'));
    setTime(120);
    textarea.value = 'n';
    textarea.dispatchEvent(new InputEvent('input', { inputType: 'insertCompositionText' }));
    setTime(140);
    textarea.value = 'ni';
    textarea.dispatchEvent(new InputEvent('input', { inputType: 'insertCompositionText' }));
    setTime(200);
    textarea.value = '你';
    textarea.dispatchEvent(new CompositionEvent('compositionend'));

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      i: 0,
      t: 200,
      kind: 'typed',
      pos: 0,
      del: '',
      ins: '你',
    });
    expect(reconstructText(events)).toBe('你');
    recorder.destroy();
    textarea.remove();
  });

  it('records external-declared text with optional note', () => {
    const { textarea, events, recorder } = setup();
    textarea.value = 'Intro: ';
    recorder.reset(0);
    textarea.setSelectionRange(7, 7);

    const ev = recorder.insertDeclaredExternal('from notes app', 'Apple Notes draft');
    expect(ev).not.toBeNull();
    expect(events).toHaveLength(1);
    expect(ev?.kind).toBe('external-declared');
    expect(ev?.note).toBe('Apple Notes draft');
    expect(textarea.value).toBe('Intro: from notes app');
    recorder.destroy();
    textarea.remove();
  });
});
