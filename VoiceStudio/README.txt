PAID LEAVE PD   /   VOICE STUDIO FOR WINDOWS

Open Start.cmd. Pick 1 to audition six Market Square voices, then 2 to listen again.
Use 3 for every reference, 7 for the production queue, or 9 to include draft dialogue.
Close GPU-heavy games before generating. Do not run the original batch at the same time.
Ctrl+C pauses. Repeat your choice to resume. Keep the folder and its Output directory together.

This uses your existing offline D:\PaidLeaveVoices\Vox2 installation, model cache,
env and GameBatch\references. The download contains no model weights or original WAVs.
If the installation moves, set PD_VOX to the new Vox2 root before starting.
PowerShell examples from this folder
  .\Run.cmd status
  .\Run.cmd pilot
  .\Run.cmd listen
  .\Run.cmd market --limit 10
  .\Run.cmd production
  .\Run.cmd all

Casting
The six original references are read-only. The 42 proposed new voices include four
reserves for alternate dispatch and medical staff. The casting sheet covers 178 roles
and performance variations. Audition for voice similarity, spoken directions, accents
and timing before committing to long batches. Synthesis is not guaranteed to match a prompt.
To recast, move a new reference WAV out of Output\References, edit its description
in voices.json if desired, then rerun preview. Changed audio or spoken text invalidates
associated takes on the next run. Previous takes are retained in Output\Previous.
Changing roles.json alone does not alter casting. Each jobs.json actor field controls
its recording. Keep the bank, text and key fields intact. Adjust pronunciation in spoken.

What goes where
Output\mine holds 106 Market Square cues, 99 more core cues and up to 863 conditional
radio variants. Some variants may rarely fire. Output\Drafts holds 516 writing proposals
that still need gameplay triggers. No prior GameBatch clips are regenerated.
The game looks up a bank and line key. A character's unique lines can have a dedicated
voice, while shared lines still use one performance across characters. Existing clips
may sound different. This is a recording kit, not a runtime character system.

After reviewing the recordings, export only into a local checkout with Market Square installed.
  .\Run.cmd export --game "C:\path\to\game"
This copies ready production WAVs into packages\client\public\voice\mine, skips
existing overrides and leaves the old GameBatch alone. Check disk space before copying.
In the game root run npm run voices -- --index then npm run line-lengths.
Test the two calls in game before publishing. The export does not commit or upload files.
Studio additions
----------------
Use the Python executable under the existing Vox2 env/Scripts directory.
Work.py runs the original 1,505-take batch. Keep the same Output folder for resume.
From the game root, run npx tsx tools/voice-map.ts VoiceStudio/voice-map.json
then python VoiceStudio/catalog.py to refresh the catalog from the game and Studio.
Use --observed with a JSON array of game speech ledger entries to include extra lines.
The supplemental queue covers cast-specific variants, reactions, and dispatch updates.
Run Supplement.py --status then Supplement.py after the main batch finishes.
Use Supplement.py --export PATH_TO_GAME to copy completed variants into the game.
Do not publish drafts or private voice references.
For offline quality review install pocketsphinx==5.1.1 in the Vox2 environment
or the local Output/asr directory. Run quality.py for Output/Quality.csv.
Flags are review hints from phrase alignment, silence, pitch and spectral comparison.
A flagged recording may be fine. Check names and addresses by ear.
