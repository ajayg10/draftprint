export type OpKind =
  | 'typed'
  | 'pasted'
  | 'dropped'
  | 'deleted'
  | 'cut'
  | 'undo'
  | 'redo'
  | 'assisted'
  | 'external-declared'
  | 'session-resumed';

export type ProvenanceOrigin =
  | 'typed'
  | 'pasted'
  | 'dropped'
  | 'assisted'
  | 'restored-by-undo'
  | 'declared-external';

export interface DraftEvent {
  i: number;
  t: number;
  kind: OpKind;
  pos: number;
  del: string;
  ins: string;
  note?: string;
}

export interface SessionMeta {
  version: string;
  sessionId: string;
  startTimeIso: string;
  simulated?: boolean;
}
