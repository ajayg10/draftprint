import { reconstructText } from './ops';
import type { DraftEvent, SessionMeta } from './types';

export interface HashChainResult {
  h0: string;
  hashes: string[];
  headHash: string;
  receiptId: string;
}

export interface VerificationResult {
  valid: boolean;
  receiptId: string;
  expectedHeadHash: string;
  actualHeadHash: string;
  textMatches: boolean;
  sequenceValid: boolean;
  errors: string[];
}

/**
 * Deterministic JSON serialization with recursively sorted object keys
 * and NFC-normalized strings.
 */
export function canonicalJSON(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? JSON.stringify(value) : 'null';
  }
  if (typeof value === 'string') {
    return JSON.stringify(value.normalize('NFC'));
  }
  if (Array.isArray(value)) {
    return '[' + value.map((item) => canonicalJSON(item)).join(',') + ']';
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort();
    const entries = keys.map((k) => `${JSON.stringify(k.normalize('NFC'))}:${canonicalJSON(obj[k])}`);
    return '{' + entries.join(',') + '}';
  }
  return 'null';
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  const arr = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < arr.length; i++) {
    hex += arr[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export async function computeGenesisHash(meta: SessionMeta): Promise<string> {
  return sha256Hex(
    `${meta.sessionId.normalize('NFC')}${meta.startTimeIso.normalize('NFC')}${meta.version.normalize('NFC')}`
  );
}

export async function computeEventHash(prevHash: string, event: DraftEvent): Promise<string> {
  return sha256Hex(prevHash + canonicalJSON(event));
}

export async function buildHashChain(
  meta: SessionMeta,
  events: readonly DraftEvent[]
): Promise<HashChainResult> {
  const h0 = await computeGenesisHash(meta);
  const hashes: string[] = [];
  let prev = h0;
  for (const ev of events) {
    prev = await computeEventHash(prev, ev);
    hashes.push(prev);
  }
  const headHash = prev;
  const receiptId = headHash.slice(0, 12);
  return { h0, hashes, headHash, receiptId };
}

export async function verifyReceiptChain(params: {
  meta: SessionMeta;
  h0?: string;
  headHash: string;
  receiptId?: string;
  finalText: string;
  events: readonly DraftEvent[];
}): Promise<VerificationResult> {
  const errors: string[] = [];

  if (!params.meta?.sessionId || !params.meta?.startTimeIso || !params.meta?.version) {
    errors.push('Missing required session metadata (sessionId, startTimeIso, or version).');
  }

  let sequenceValid = true;
  let prevT = -1;
  for (let idx = 0; idx < params.events.length; idx++) {
    const ev = params.events[idx];
    if (ev.i !== idx) {
      sequenceValid = false;
      errors.push(`Event index mismatch at position ${idx}: expected i=${idx}, got i=${ev.i}.`);
      break;
    }
    if (typeof ev.t !== 'number' || ev.t < prevT) {
      sequenceValid = false;
      errors.push(`Non-monotonic timestamp at event i=${ev.i} (t=${ev.t} < ${prevT}).`);
      break;
    }
    prevT = ev.t;
  }

  const chain = await buildHashChain(params.meta, params.events);
  if (params.h0 && params.h0 !== chain.h0) {
    errors.push(`Genesis hash mismatch: expected ${chain.h0}, found ${params.h0}.`);
  }
  if (chain.headHash !== params.headHash) {
    errors.push(`Head hash mismatch: expected ${chain.headHash}, found ${params.headHash}.`);
  }
  if (params.receiptId && params.receiptId !== chain.receiptId) {
    errors.push(`Receipt ID mismatch: expected ${chain.receiptId}, found ${params.receiptId}.`);
  }

  const reconstructed = reconstructText(params.events);
  const textMatches = reconstructed.normalize('NFC') === params.finalText.normalize('NFC');
  if (!textMatches) {
    errors.push('Final text does not match the text reconstructed from the event log.');
  }

  return {
    valid: errors.length === 0,
    receiptId: chain.receiptId,
    expectedHeadHash: chain.headHash,
    actualHeadHash: params.headHash,
    textMatches,
    sequenceValid,
    errors,
  };
}
