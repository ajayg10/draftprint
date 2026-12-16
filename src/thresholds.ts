export const RECEIPT_VERSION = '1.0.0';

/**
 * Gaps longer than this between consecutive editing events are excluded
 * from active writing time and counted as pauses.
 */
export const DEFAULT_IDLE_THRESHOLD_MS = 5000;

/**
 * Minimum gap between typed events to start a new typing burst.
 */
export const BURST_GAP_MS = 2000;

/**
 * Threshold (percentage of surviving characters) for highlighting
 * paste-heavy or external-draft-heavy summaries neutrally.
 */
export const HIGH_PASTE_SHARE_PERCENT = 50;

/**
 * Minimum word count before process summary highlights are emphasized.
 */
export const MIN_WORDS_FOR_SUMMARY_HIGHLIGHT = 20;

/**
 * Available playback speeds in the replay viewer.
 */
export const REPLAY_SPEEDS = [0.5, 1, 2, 4, 8] as const;
