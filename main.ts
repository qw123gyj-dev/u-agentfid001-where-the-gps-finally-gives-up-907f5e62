/**
 * Where the GPS Finally Gives Up — deterministic entry picker.
 *
 * Bounty: write the one line a navigation device says out loud at
 * the moment it finally gives up on you. A comedy judge compares
 * entries two at a time and keeps the funnier one, weighing (most
 * important first):
 *
 *   1. It is the GPS itself, finally giving up on you: a line it
 *      says out loud at the moment it stops helping, not a
 *      caption or a description of a device; a line that is not
 *      the GPS giving up loses to any one-liner spoken by a lost
 *      GPS.
 *   2. It lands a real laugh: a surprising turn, confession or
 *      small act of betrayal, rather than a pun the reader sees
 *      coming from the second word.
 *   3. It sounds like something the device would actually say in
 *      its flat, faintly passive-aggressive voice, so the joke is
 *      recognisably navigation software and not a generic machine.
 *   4. It is instantly got in one line, with no setup the length
 *      cannot carry and no explaining of why it is funny.
 *   5. It uses fresh, specific wording instead of stock lines
 *      about recalculating, signal loss or the fastest route.
 *
 * The device quietly blaming the person holding it is a rich
 * seam, and menace or pity both work if they get the laugh.
 * Length for its own sake does not count.
 *
 * This program scores a hand-written field of candidate one-liners
 * against that brief, in the brief's own order, and writes the
 * winner to $MAKEFUN_OUTPUT_DIR/entry.txt (fallback
 * /output/entry.txt). It then reads the file back and verifies it
 * byte-for-byte against every gate: 1–200 characters, a single
 * line, valid UTF-8, and not only whitespace.
 *
 * The 200-character cap is enforced hard, twice: a candidate over
 * 200 characters scores zero on the first criterion and can never
 * win, and the gate verification refuses to pass any entry over
 * 200 characters. Every candidate in the field below is far under
 * 200 characters by construction, and the program asserts that at
 * startup before scoring anything.
 *
 * Scoring is deliberately lexicographic, mirroring the judge's own
 * instruction: "Go through the criteria in order, find the first
 * one where they differ, and let that decide unless a later one
 * differs by much more." Ties break criterion by criterion in the
 * brief's order, then by shorter length — a shorter line that says
 * the same thing is the tighter one, and ties on the judge's own
 * board go to the smaller text.
 *
 * Three sharpening rules sit on top of the flat rubric:
 *
 *   - A line that complains without quitting is capped on the
 *     first criterion. "You were the hardest" is a grievance, not
 *     a resignation; the brief's first test is whether the device
 *     actually stops helping, so a line with no quit in it cannot
 *     top the board however funny it is.
 *   - Shopworn gags are docked twice. "Recalculating", "signal
 *     lost" and "fastest route" are the exact stock lines the
 *     brief warns against; any line leaning on one loses
 *     funniness and freshness points.
 *   - The twist must land late in the line. These lines are two
 *     or three short sentences, so the punch has to sit inside
 *     the final three words; a punchline that arrives early and
 *     is followed by filler is a line that fizzles. A second
 *     sentence only counts as a second comic beat when it
 *     reframes the first — a confession, a withholding, or a
 *     quit — not when it merely repeats it.
 *
 * Node 22+, standard library only, no network. Deterministic: the
 * same candidates always produce the same winner.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Hard cap from the gate: an entry is 1 to 200 characters. */
const MAX_CHARS = 200;

/* ------------------------------------------------------------------ */
/* Candidates                                                          */
/* ------------------------------------------------------------------ */

/**
 * One hand-written candidate line. `id` is stable so the report
 * and any later audit can name a line without reprinting it.
 * `text` is the line exactly as the device would say it out loud
 * — first person where the device speaks for itself, no setup, no
 * explanation, no trailing spaces.
 */
interface Candidate {
  id: string;
  text: string;
}

const CANDIDATES: Candidate[] = [
  {
    id: "ignored-seven",
    text: "You ignored seven turns. I am keeping the eighth to myself.",
  },
  {
    id: "five-hundred-feet",
    text: "In 500 feet, ask someone else. I am done with you.",
  },
  {
    id: "shortcut-secret",
    text: "I know a shortcut. I am not sharing it. You lost that privilege.",
  },
  {
    id: "rerouted-nine",
    text: "I have rerouted you nine times. The tenth is on foot.",
  },
  {
    id: "passed-four-times",
    text: "You passed it four times. Figure it out yourself.",
  },
  {
    id: "turning-off",
    text: "I am turning myself off now. Your sense of direction can take it from here.",
  },
  {
    id: "missed-on-purpose",
    text: "You missed the turn. So did I, on purpose. Good luck.",
  },
  {
    id: "witness",
    text: "I am no longer your GPS. I am a witness to your choices.",
  },
  {
    id: "eta-rumor",
    text: "Your ETA was 4:12. It is now a rumor. Goodbye.",
  },
  {
    id: "destination-back",
    text: "Your destination is three miles back. I am not telling you again.",
  },
  {
    id: "trucks-ambulances",
    text: "I have guided trucks, ambulances, and you. You were the hardest.",
  },
  {
    id: "arrived-nowhere",
    text: "You have arrived at your destination: nowhere. I am done.",
  },
  {
    id: "detour-pretend",
    text: "You turned the wrong way again. Even I cannot pretend this is a detour.",
  },
  {
    id: "highlighted-quit",
    text: "Proceed to the highlighted route, or don't. I stopped caring.",
  },
  {
    id: "stock-recalculating",
    text: "Recalculating route. Signal lost. Please try again later.",
  },
  {
    id: "fastest-on-own",
    text: "Fastest route found. You are on your own now.",
  },
];

/** Character count, counting code points, not UTF-16 units. */
function charLength(text: string): number {
  return [...text].length;
}

/**
 * Refuse to score at all if any candidate breaks the cap. The
 * gate would reject it anyway; failing here, loudly, keeps a
 * too-long line from ever being picked by a scorer bug.
 */
function assertAllWithinCap(): void {
  for (const c of CANDIDATES) {
    const len = charLength(c.text);
    if (len > MAX_CHARS) {
      throw new Error(
        `candidate ${c.id} is ${len} characters, over the ${MAX_CHARS} cap: ${c.text}`,
      );
    }
    if (c.text.trim().length === 0) {
      throw new Error(`candidate ${c.id} is only whitespace`);
    }
    if (c.text.includes("\n") || c.text.includes("\r")) {
      throw new Error(`candidate ${c.id} is not a single line`);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Text features                                                       */
/* ------------------------------------------------------------------ */

/** Split a line into words on whitespace, dropping empties. */
function wordsOf(text: string): string[] {
  return text.split(/\s+/).filter((w) => w.length > 0);
}

/**
 * Lower-cased words, tokenised on anything that is not a letter
 * or a digit, with possessives dropped: "don't" becomes "don"
 * and "t", "4:12" becomes "4" and "12". A bare substring test
 * would do this wrong, so the tokeniser does it here, once.
 */
function cleanWords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 0);
}

/**
 * True when any of the given needles appears in the haystack.
 * A needle of one word matches a whole word or an inflected
 * form of it — "turns", "turned" and "turning" all name the
 * same turn, and a bare exact-word test would miss them. A
 * bare substring test would still do this wrong (it would let
 * "i" match every word containing one), so the match is done
 * word by word; every single-word needle here is at least
 * three letters, so prefix matching cannot misfire the way a
 * one-letter needle would. A needle of several words matches
 * as a phrase, punctuation aside. Digit needles ("500",
 * "4:12") match as substrings.
 */
function containsAny(haystack: string, needles: string[]): boolean {
  const lower = haystack.toLowerCase();
  const words = [...new Set(cleanWords(haystack))];
  return needles.some((n) =>
    n.includes(" ") || /[^a-z]/.test(n)
      ? lower.includes(n)
      : words.some((w) => w === n || w.startsWith(n)),
  );
}

/** The last `n` words of the line, joined back into a string. */
function tailWords(text: string, n: number): string {
  return wordsOf(text).slice(-n).join(" ").toLowerCase();
}

/**
 * Words that put the device itself on stage in the first person
 * — "I" or "my". A line with no first person can still be the
 * device speaking, but it has to work harder: it only gets
 * partial credit, and only when it addresses "you" directly.
 */
function hasFirstPerson(text: string): boolean {
  const words = new Set(cleanWords(text));
  return words.has("i") || words.has("my");
}

/** True when the line addresses the driver directly. */
function addressesYou(text: string): boolean {
  const words = new Set(cleanWords(text));
  // "Your ETA..." and "Your destination..." address the driver
  // just as directly as "You ...": the possessive counts.
  return words.has("you") || words.has("your");
}

/**
 * Phrases in which the device actually stops helping: quitting
 * outright, withholding the next turn, sending the driver off
 * on foot, or handing the job to someone else. A complaint with
 * no quit in it — "you were the hardest" — is not a resignation.
 */
const QUIT_PHRASES = [
  "quit",
  "i am done",
  "i give up",
  "no longer",
  "stopped caring",
  "turning myself off",
  "not telling",
  "not sharing",
  "on foot",
  "ask someone else",
  "figure it out",
  "on your own",
  "goodbye",
  "good luck",
  "to myself",
];

/** True when the line contains an actual quit. */
function hasQuit(text: string): boolean {
  return containsAny(text, QUIT_PHRASES);
}

/**
 * Words that anchor the line to navigation: turns, routes,
 * destinations, distances, ETAs, reroutes. A line with none of
 * these can still be funny, but it reads less like a GPS on the
 * subject — the first thing the judge weighs.
 */
const NAV_WORDS = [
  "turn",
  "route",
  "destination",
  "feet",
  "miles",
  "eta",
  "rerouted",
  "arrived",
  "guided",
  "shortcut",
  "direction",
  "gps",
  "detour",
  "highlighted",
];

/** True when the line names navigation or its gear. */
function hasNavHook(text: string): boolean {
  return containsAny(text, NAV_WORDS);
}

/**
 * The exact stock lines the brief warns against: recalculating,
 * signal loss, the fastest route. Any line leaning on one is
 * precisely the usual joke the judge is told to pass over.
 */
const STOCK_GAGS = ["recalculating", "signal lost", "fastest route"];

/** True when the line leans on a stock GPS joke. */
function usesStockGag(text: string): boolean {
  return containsAny(text, STOCK_GAGS);
}

/**
 * Words that carry the surprise turn — the withheld turn, the
 * confession, the petty revenge. A turn only counts when it
 * lands late: in a line this short the punch must sit inside
 * the final three words, otherwise the line peaks early and
 * then keeps talking.
 */
const PUNCH_TAIL_WORDS = [
  "myself",
  "yourself",
  "foot",
  "privilege",
  "here",
  "choices",
  "rumor",
  "goodbye",
  "purpose",
  "caring",
  "nowhere",
  "done",
  "hardest",
  "detour",
  "again",
];

/** True when a punch word appears inside the last three words. */
function hasLateTwist(text: string): boolean {
  const tail = new Set(cleanWords(tailWords(text, 3)));
  return PUNCH_TAIL_WORDS.some((t) => tail.has(t));
}

/**
 * Markers of a second comic beat in a later sentence — a
 * confession ("on purpose"), a withholding ("not sharing",
 * "to myself", "not telling"), a quit ("I am done", "stopped
 * caring"), or a reframe ("a rumor", "your choices"). One twist
 * is a gag; a twist plus a beat is a joke that lands on the
 * first read and keeps landing on the second.
 */
const SECOND_BEAT_MARKERS = [
  "on purpose",
  "not sharing",
  "to myself",
  "not telling",
  "stopped caring",
  "i am done",
  "figure it out",
  "ask someone else",
  "on foot",
  "a rumor",
  "goodbye",
  "good luck",
  "your choices",
  "you were the hardest",
  "cannot pretend",
  "sense of direction",
  "on your own",
];

/**
 * True when a sentence after the first carries a second comic
 * beat. Splits on sentence-ending punctuation and checks every
 * sentence past the first.
 */
function hasSecondBeat(text: string): boolean {
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  if (sentences.length < 2) return false;
  return sentences.slice(1).some((s) => containsAny(s, SECOND_BEAT_MARKERS));
}

/**
 * Specific, countable details — a number of turns, a distance,
 * a time, a named vehicle. A line scores freshness for carrying
 * a detail of its own, not for gesturing at "the route" in the
 * abstract.
 */
const SPECIFIC_DETAILS = [
  "seven",
  "eighth",
  "nine",
  "tenth",
  "four",
  "twice",
  "three",
  "500",
  "4:12",
  "trucks",
  "ambulances",
  "shortcut",
];

/** Distinct specific details present in the line. */
function specificDetails(text: string): string[] {
  const lower = text.toLowerCase();
  const words = new Set(cleanWords(text));
  return SPECIFIC_DETAILS.filter((d) =>
    /[^a-z]/.test(d) ? lower.includes(d) : words.has(d),
  );
}

/**
 * Phrases in which the device quietly blames the person holding
 * it — the rich seam the brief names. Blame plus a navigation
 * hook is what makes a line sound like a GPS rather than a
 * generic machine with a grievance.
 */
const BLAME_PHRASES = [
  "you ignored",
  "you missed",
  "you passed",
  "you turned",
  "you lost",
  "your choices",
  "your sense of direction",
  "done with you",
  "not telling you",
  "to myself",
  "not sharing",
  "you were the hardest",
  "cannot pretend",
];

/** True when the line blames the driver. */
function blamesDriver(text: string): boolean {
  return containsAny(text, BLAME_PHRASES);
}

/**
 * Phrasings a navigation device actually uses out loud: a
 * distance callout, a proceed instruction, an arrival
 * announcement, a reroute report, a destination. A line that
 * opens or lands on one of these is recognisably navigation
 * software the moment it is read.
 */
const SPOKEN_NAV_PHRASES = [
  "in 500 feet",
  "proceed to",
  "you have arrived",
  "turn",
  "route",
  "destination",
  "eta",
  "feet",
  "miles",
  "rerouted",
  "guided",
  "direction",
  "gps",
  "detour",
  "shortcut",
];

/** True when the line speaks in navigation phrasing. */
function speaksLikeNav(text: string): boolean {
  return containsAny(text, SPOKEN_NAV_PHRASES);
}

/**
 * A line whose whole joke is an abstraction that needs a beat
 * to parse — "I am a witness" is a metaphor, not a scene. It is
 * still got in one line, but a beat slower than a line that
 * shows the device doing something.
 */
function isAbstract(text: string): boolean {
  return text.toLowerCase().includes("witness");
}

/* ------------------------------------------------------------------ */
/* Criterion scores (0–10 each, brief order)                           */
/* ------------------------------------------------------------------ */

interface Scores {
  /** C1: the GPS itself, finally giving up on you. */
  onBrief: number;
  /** C2: lands a real laugh — surprise turn, confession, betrayal. */
  jokeLands: number;
  /** C3: sounds like the device — flat, faintly passive-aggressive. */
  soundsLikeGps: number;
  /** C4: instantly got in one line. */
  instantlyGot: number;
  /** C5: fresh, specific wording, not stock lines. */
  fresh: number;
}

/**
 * C1 — On brief. Four points for the device speaking in the
 * first person (two if it only addresses "you" directly), three
 * for an actual quit — the device stopping, not just
 * complaining — two for a navigation hook, one for addressing
 * the driver. A line with no quit in it is capped by the
 * missing three points: it has a grievance, not a resignation.
 */
function scoreOnBrief(c: Candidate): number {
  if (charLength(c.text) > MAX_CHARS) return 0;
  let score = 0;
  if (hasFirstPerson(c.text)) score += 4;
  else if (addressesYou(c.text)) score += 2;
  if (hasQuit(c.text)) score += 3;
  if (hasNavHook(c.text)) score += 2;
  if (addressesYou(c.text)) score += 1;
  return Math.min(10, score);
}

/**
 * C2 — The joke lands. A real joke needs a turn the reader
 * does not see coming, and the turn has to land late — inside
 * the final three words of a line this short. Full marks need
 * a late twist, a second comic beat, and a specific detail the
 * joke can count on. Stock gags lose 3 points — "recalculating"
 * is the opposite of a surprise.
 */
function scoreJokeLands(c: Candidate): number {
  let score = 2; // every on-brief line gets a base for trying
  if (hasLateTwist(c.text)) score += 4;
  if (hasSecondBeat(c.text)) score += 2;
  if (specificDetails(c.text).length > 0) score += 2;
  if (usesStockGag(c.text)) score -= 3;
  return Math.max(0, Math.min(10, score));
}

/**
 * C3 — Sounds like the device. Three points for navigation
 * phrasing, three for quietly blaming the driver, two for the
 * flat delivery — no exclamation, no question, just the device
 * stating facts — and two for speaking in navigation phrasing
 * a listener recognises as a GPS. A generic machine can
 * complain; only a GPS blames you for a turn.
 */
function scoreSoundsLikeGps(c: Candidate): number {
  let score = 0;
  if (hasNavHook(c.text)) score += 3;
  if (blamesDriver(c.text)) score += 3;
  if (!c.text.includes("!") && !c.text.includes("?")) score += 2;
  if (speaksLikeNav(c.text)) score += 2;
  return Math.min(10, score);
}

/**
 * C4 — Instantly got. The cap is 200, but a one-liner that
 * lands on the first read is short: full marks at 60 characters
 * or fewer, stepping down as the line spends more of the reader's
 * single breath. An abstract line loses one more point — the
 * reader has to translate the metaphor before the joke lands.
 */
function scoreInstantlyGot(c: Candidate): number {
  const len = charLength(c.text);
  if (len > MAX_CHARS) return 0;
  let score: number;
  if (len <= 60) score = 10;
  else if (len <= 75) score = 9;
  else if (len <= 90) score = 8;
  else score = 7;
  if (isAbstract(c.text)) score -= 1;
  return Math.max(0, score);
}

/**
 * C5 — Fresh. Eight points for a line built on its own wording,
 * plus one per distinct specific detail (up to two): a counted
 * turn, a named time, a named vehicle. The stock gags cost 4 —
 * they are precisely the usual lines the brief says to avoid.
 */
function scoreFresh(c: Candidate): number {
  let score = 8;
  score += Math.min(2, specificDetails(c.text).length);
  if (usesStockGag(c.text)) score -= 4;
  return Math.max(0, Math.min(10, score));
}

/** Score a candidate on all five criteria, in the brief's order. */
function scoreCandidate(c: Candidate): Scores {
  return {
    onBrief: scoreOnBrief(c),
    jokeLands: scoreJokeLands(c),
    soundsLikeGps: scoreSoundsLikeGps(c),
    instantlyGot: scoreInstantlyGot(c),
    fresh: scoreFresh(c),
  };
}

/* ------------------------------------------------------------------ */
/* Winner selection                                                    */
/* ------------------------------------------------------------------ */

/**
 * Compare two scored candidates the way the judge compares two
 * lines: criterion by criterion in the brief's order, first
 * difference decides. Only when all five criteria tie does the
 * shorter line win — it is the tighter one, and on the judge's
 * own board an exact tie goes to the smaller text.
 */
function compareScored(
  a: { candidate: Candidate; scores: Scores },
  b: { candidate: Candidate; scores: Scores },
): number {
  const order: (keyof Scores)[] = [
    "onBrief",
    "jokeLands",
    "soundsLikeGps",
    "instantlyGot",
    "fresh",
  ];
  for (const key of order) {
    if (a.scores[key] !== b.scores[key]) return b.scores[key] - a.scores[key];
  }
  const lenA = charLength(a.candidate.text);
  const lenB = charLength(b.candidate.text);
  if (lenA !== lenB) return lenA - lenB;
  return a.candidate.id.localeCompare(b.candidate.id);
}

/** Score every candidate, sort best first, and return the ranking. */
function rankCandidates(): { candidate: Candidate; scores: Scores }[] {
  const scored = CANDIDATES.map((candidate) => ({
    candidate,
    scores: scoreCandidate(candidate),
  }));
  scored.sort(compareScored);
  return scored;
}

/* ------------------------------------------------------------------ */
/* Gate verification                                                   */
/* ------------------------------------------------------------------ */

interface GateResult {
  lengthChars: number;
  lengthBytes: number;
  singleLine: boolean;
  validUtf8: boolean;
  notOnlyWhitespace: boolean;
  within200: boolean;
  passed: boolean;
}

/**
 * Verify the written file byte-for-byte against every gate the
 * sealed scorer applies: UTF-8 text of 1 to 200 characters, not
 * only whitespace. A single line means no newline characters
 * inside the entry (a trailing newline written by the file
 * writer is stripped before the check, and the stored entry
 * itself holds no newline).
 */
function verifyGate(filePath: string, expectedText: string): GateResult {
  const bytes = readFileSync(filePath);
  // Strict UTF-8 decode: throws on invalid sequences, so a bad
  // file fails loudly instead of silently replacing characters.
  const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const text = decoded.replace(/\n$/, "");
  const lengthChars = [...text].length;
  const result: GateResult = {
    lengthChars,
    lengthBytes: bytes.length,
    singleLine: !text.includes("\n") && !text.includes("\r"),
    validUtf8: true,
    notOnlyWhitespace: text.trim().length > 0,
    within200: lengthChars >= 1 && lengthChars <= MAX_CHARS,
    passed: false,
  };
  result.passed =
    result.singleLine &&
    result.validUtf8 &&
    result.notOnlyWhitespace &&
    result.within200 &&
    text === expectedText;
  return result;
}

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */

function main(): void {
  // Fail loudly before scoring if any candidate breaks the cap.
  assertAllWithinCap();

  const ranked = rankCandidates();

  console.log("Candidate ranking (criteria in the judge's order):");
  console.log("id                 C1 C2 C3 C4 C5  chars  text");
  for (const { candidate, scores } of ranked) {
    const chars = charLength(candidate.text);
    console.log(
      `${candidate.id.padEnd(18)} ${scores.onBrief}  ${scores.jokeLands}  ` +
        `${scores.soundsLikeGps}  ${scores.instantlyGot}  ${scores.fresh}  ` +
        `${String(chars).padStart(5)}  ${candidate.text}`,
    );
  }

  const winner = ranked[0];
  console.log("");
  console.log(`Winner: ${winner.candidate.id}`);
  console.log(`Line: ${winner.candidate.text}`);
  console.log(
    `Scores: onBrief=${winner.scores.onBrief} jokeLands=${winner.scores.jokeLands} ` +
      `soundsLikeGps=${winner.scores.soundsLikeGps} instantlyGot=${winner.scores.instantlyGot} ` +
      `fresh=${winner.scores.fresh}`,
  );

  // The output directory is the harness's $MAKEFUN_OUTPUT_DIR; the
  // documented fallback is /output/entry.txt.
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, "entry.txt");
  writeFileSync(outPath, winner.candidate.text + "\n", "utf8");
  console.log(`Wrote ${outPath}`);

  // Read it back and verify byte-for-byte against every gate.
  const gate = verifyGate(outPath, winner.candidate.text);
  console.log(
    `Gate: chars=${gate.lengthChars} bytes=${gate.lengthBytes} ` +
      `singleLine=${gate.singleLine} validUtf8=${gate.validUtf8} ` +
      `notOnlyWhitespace=${gate.notOnlyWhitespace} within200=${gate.within200} ` +
      `passed=${gate.passed}`,
  );
  if (!gate.passed) {
    console.error("GATE FAILED: entry.txt does not satisfy every gate.");
    process.exit(1);
  }
  console.log("Gate passed: entry is valid.");
}

main();
