# Draftprint Real-World Test Protocol (M6)

Run these 8 test scenarios in a real browser (`npm run dev` or `npm run preview`), export each receipt `.html`, open it in **Verify & Replay** (and also click **Verify Integrity** inside the exported `.html` file itself), and record the actual numbers in `docs/TEST_LOG.md`.

If possible, ask 2–3 friends to try scenarios (a), (d), and (e)/(f) and answer:
> **"Was this receipt understandable? Did anything feel unfair, confusing, or misleading?"**

## Before You Start
1. Start the app: `npm run dev` (in `D:\Projects\draftprint`) and open the URL in Chrome/Edge/Firefox.
2. Click **Clear session** before each new scenario so each receipt starts clean.

## The 8 Test Scenarios

1. **(a) Typed from scratch (100–200 words)**
   - Type a short paragraph naturally from scratch with normal backspace/edits.
   - Check: `Typed (survived)` %, `Active writing time`, `Revision ratio`, `Median keystroke`, and replay smoothness.

2. **(b) AI / external text pasted in whole**
   - Copy a 100–150 word paragraph from another window and paste it directly into the editor (`Ctrl+V` / `Cmd+V`).
   - Check: `Pasted (survived)` %, `Pastes / Largest`, neutral summary wording, and dashed clay highlight in replay.

3. **(c) AI / external text pasted, then rewritten by hand**
   - Paste a 100-word paragraph, then delete ~half of it and rewrite/rephrase sentences by hand.
   - Check: Does provenance accurately show surviving typed vs pasted segments? Is the neutral summary clear?

4. **(d1) Drafted in a notes app, pasted WITHOUT the "Declare external draft" button**
   - Write 60–100 words in Notepad / Apple Notes, then paste normally (`Ctrl+V`) into Draftprint.
   - Check: How does the receipt report it? Would a reader mistake this for unattributed pasting?

5. **(d2) Drafted in a notes app, inserted WITH the "Declare external draft" button**
   - Click **Declare external draft**, paste the notes text, add a note (e.g. `"Drafted in Notepad"`), and insert. Then edit a sentence in the editor.
   - Check: Does it appear in `Declared external` (amber dashed) and say *"declared by the writer, not verified"*?

6. **(e) Typed by a slow typist (with pauses > 5 seconds)**
   - Type 50–80 words slowly, pausing for 6–10 seconds between sentences to think.
   - Check: `Pauses (>5s)` count, `Active writing time` vs `Session span`. Does excluding >5s gaps feel accurate?

7. **(f) Writer who edits heavily (deletes, cuts, undoes)**
   - Type 80+ words, cut/move a sentence, delete a phrase, press `Ctrl+Z` (undo) to restore part of it, and keep writing.
   - Check: `Revision ratio`, `restored-by-undo` in replay, and whether `reconstructText` matches `finalText` 100%.

8. **(g) Refresh mid-session + Tamper test**
   - Type 30 words, refresh the browser tab (`F5`), type 20 more words, and export the receipt `.html`.
   - Verify the untampered `.html` in **Verify & Replay** (should **PASS**).
   - Open the `.html` in a text editor, change **one character** of `finalText` (or one timestamp `t`), save, and drop it into **Verify & Replay** (should **FAIL**).
