/**
 * Lingo Buddy grammar accuracy regression: true positives must be caught with the exact
 * corrected sentence, and valid English must produce ZERO actionable mistakes.
 * Run: npx esbuild scripts/buddyAccuracyRegression.ts --bundle --platform=node --outfile=.tmp/acc.cjs && node .tmp/acc.cjs
 */
import { analyzeBuddyGrammarLocally } from '../src/utils/buddyGrammarEngine';

const positives: Array<[string, string]> = [
  ['I can to go there tomorrow.', 'I can go there tomorrow.'],
  ["I couldn't went to the party.", "I couldn't go to the party."],
  ['I use to play cricket when I was young.', 'I used to play cricket when I was young.'],
  ["She doesn't likes spicy food.", "She doesn't like spicy food."],
  ['Everyone are happy today.', 'Everyone is happy today.'],
  ['The news are really bad.', 'The news is really bad.'],
  ['I am living in Colombo since 2019.', 'I have been living in Colombo since 2019.'],
  ['I enjoy to play badminton.', 'I enjoy playing badminton.'],
  ['We arrived to the airport late.', 'We arrived at the airport late.'],
  ['Can you explain me this word?', 'Can you explain to me this word?'],
  ['He said me to come early.', 'He told me to come early.'],
  ['Where you are going?', 'Where are you going?'],
  ['Yesterday I went to the mall and buy some clothes.', 'Yesterday I went to the mall and bought some clothes.'],
  ['I watching a movie yesterday.', 'I watched a movie yesterday.']
];

const negatives: string[] = [
  'I saw you walking yesterday near the station.',
  'I was watching a movie yesterday.',
  'She is watching TV right now.',
  'I know what you mean.',
  'I ought to go now.',
  "I didn't use to like coffee.",
  'Everyone is welcome here.',
  'I have been living here since 2019.',
  'I enjoy playing football with my friends.',
  'We arrived at the hotel at noon.',
  'Can you explain this to me?',
  'He told me the answer.',
  'Where are you going this weekend?',
  'I went to talk to my teacher and see what she thinks.',
  'I am staying in Kandy for two weeks.',
  'I am working for a software company.',
  'The government should invest more in education.'
];

let failed = 0;
for (const [input, expected] of positives) {
  const res = analyzeBuddyGrammarLocally({ originalTranscript: input, intensity: 'balanced' });
  if (res.corrected_sentence !== expected) {
    failed++;
    console.log(`FAIL+  "${input}"\n   got: "${res.corrected_sentence}"\n   exp: "${expected}"`);
  }
}
for (const input of negatives) {
  const res = analyzeBuddyGrammarLocally({ originalTranscript: input, intensity: 'balanced' });
  const actionable = res.mistakes.filter(m => m.severity === 'GRAMMAR_ERROR' || m.severity === 'UNNATURAL');
  if (actionable.length > 0) {
    failed++;
    console.log(`FAIL-  "${input}" -> ${actionable.map(m => `${m.id}: "${m.original}" => "${m.correction}"`).join(' | ')}`);
  }
}
const total = positives.length + negatives.length;
console.log(`ACCURACY: ${total - failed}/${total}`);

// Guard: no regex lookbehind anywhere in shipped buddy patterns (iOS Safari < 16.4 SyntaxError)
import { LOCAL_BUDDY_PATTERNS } from '../src/utils/buddyGrammarPatterns';
const lb = LOCAL_BUDDY_PATTERNS.filter(p => /\(\?<[=!]/.test(p.regex.source)).map(p => p.id);
console.log(lb.length ? `LOOKBEHIND FOUND: ${lb.join(', ')}` : 'LOOKBEHIND: none');
if (failed || lb.length) process.exitCode = 1;
