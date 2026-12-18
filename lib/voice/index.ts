// Public API of the HisabFlow voice engine (offline, pure parser + one DB writer).
//
//   const plan = parseVoice(transcript, ctx);          // pure, < 1 ms typical
//   // show plan.intents as an editable confirm card
//   const { summary, undo } = await applyVoicePlan(plan, edits);
//
//   const h = startListening({ onInterim, onFinal, onError }); h.stop();
export type { ApplyResult, DraftEntry, VoiceContext, VoiceIntent, VoicePlan } from './types';
export { parseVoice, describePlan } from './parse.ts';
export { applyVoicePlan, type VoiceApplyEdits } from './execute.ts';
export { startListening, isSpeechSupported, speechErrorMessage, type ListenHandle, type ListenOptions, type SpeechErrorCode } from './speech.ts';
export { lexiconSize } from './lexicon.ts';
export { tokenize, normalizeText } from './normalize.ts';
export { findNumbers, parseNumberPhrase } from './numbers.ts';
export { findDates } from './dates.ts';
