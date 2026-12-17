/**
 * Real, transparent, finance-tuned lexicon sentiment scorer.
 *
 * Why lexicon (and not a black box): every score shown on the platform must
 * be traceable and explainable (MRD §5, §12). This scorer is deterministic —
 * the same headline always produces the same score — and its full vocabulary
 * is published on the methodology page. Known limitation, stated to users:
 * it can misread sarcasm and complex clause structures. Scores are computed
 * ONLY from real fetched headline text; they are never generated otherwise.
 */

export type SentimentLabel = "bullish" | "bearish" | "neutral";

/** term → weight. Positive = bullish, negative = bearish. */
const TERMS: Array<[string, number]> = [
  // strong bullish
  ["surge", 3], ["surges", 3], ["surged", 3], ["soar", 3], ["soars", 3], ["soared", 3],
  ["record high", 3], ["all-time high", 3], ["all time high", 3], ["52-week high", 2.5],
  ["rallies", 3], ["rally", 2.5], ["rallied", 3], ["jump", 2], ["jumps", 2], ["jumped", 2],
  ["zooms", 2.5], ["zoom", 2.5], ["skyrocket", 3], ["rebound", 2], ["rebounds", 2],
  ["breakout", 2.5], ["multibagger", 3],
  // moderate bullish
  ["gain", 1.5], ["gains", 1.5], ["gained", 1.5], ["rise", 1.5], ["rises", 1.5], ["rose", 1.5],
  ["up", 0.8], ["higher", 1], ["advance", 1.2], ["advances", 1.2], ["climb", 1.5], ["climbs", 1.5],
  ["beat", 2], ["beats", 2], ["beaten", 1.5], ["tops", 1.5], ["exceeds", 2], ["outperform", 2.5],
  ["upgrade", 2.5], ["upgraded", 2.5], ["upgrades", 2.5], ["buy", 1.5], ["overweight", 2],
  ["bullish", 2.5], ["profit", 1.2], ["profits", 1.2], ["profitable", 1.5], ["growth", 1.2],
  ["grows", 1.2], ["expand", 1.2], ["expands", 1.2], ["expansion", 1.2], ["strong", 1.2],
  ["robust", 1.5], ["stellar", 2], ["solid", 1.2], ["positive", 1], ["boost", 1.5], ["boosts", 1.5],
  ["dividend", 1], ["buyback", 2], ["order win", 2], ["wins order", 2], ["bagged", 1.5],
  ["net profit rises", 2.5], ["q1 profit", 1], ["q2 profit", 1], ["q3 profit", 1], ["q4 profit", 1],
  ["double-digit", 1.5], ["green", 0.8], ["recovery", 1.5], ["recovers", 1.5], ["optimism", 1.5],
  ["cheer", 1.5], ["confidence", 1], ["milestone", 1.5], ["approval", 1.2], ["approves", 1.2],
  ["inked", 1], ["partnership", 1], ["stake buy", 1.5], ["accumulate", 1.5], ["target raised", 2.5],
  ["price target", 0.8], ["new high", 2.5], ["lifelong", 0], ["deal", 0.8], ["wins", 1.2],
  // strong bearish
  ["crash", -3.2], ["crashes", -3.2], ["crashed", -3.2], ["plunge", -3], ["plunges", -3], ["plunged", -3],
  ["tank", -2.5], ["tanks", -2.5], ["tanked", -2.5], ["slump", -2.5], ["slumps", -2.5], ["slumped", -2.5],
  ["tumble", -2.5], ["tumbles", -2.5], ["tumbled", -2.5], ["nosedive", -3], ["rout", -3], ["selloff", -2.5],
  ["sell-off", -2.5], ["bloodbath", -3], ["52-week low", -2.5], ["record low", -2.5], ["collapse", -3],
  // moderate bearish
  ["fall", -1.5], ["falls", -1.5], ["fell", -1.5], ["drop", -1.5], ["drops", -1.5], ["dropped", -1.5],
  ["decline", -1.5], ["declines", -1.5], ["declined", -1.5], ["down", -0.8], ["lower", -1], ["dip", -1],
  ["dips", -1], ["slip", -1.2], ["slips", -1.2], ["slipped", -1.2], ["slide", -1.5], ["slides", -1.5],
  ["miss", -1.8], ["misses", -1.8], ["missed", -1.8], ["below estimates", -2], ["downgrade", -2.5],
  ["downgraded", -2.5], ["downgrades", -2.5], ["sell", -1.5], ["underperform", -2], ["reduce", -1.2],
  ["bearish", -2.5], ["loss", -1.8], ["losses", -1.8], ["weak", -1.5], ["weaker", -1.5], ["weakness", -1.5],
  ["concern", -1.2], ["concerns", -1.2], ["worry", -1.5], ["fear", -1.5], ["fears", -1.5], ["risk", -1],
  ["risks", -1], ["warning", -2], ["warns", -2], ["warned", -2], ["caution", -1.2], ["cut", -1.2],
  ["cuts", -1.2], ["layoffs", -2.5], ["layoff", -2.5], ["fired", -1.5], ["probe", -2.5], ["fraud", -3],
  ["scam", -3], ["lawsuit", -2.5], ["sues", -2], ["sued", -2], ["penalty", -2], ["fine", -1.8],
  ["fined", -1.8], ["raid", -2], ["raids", -2], ["default", -2.5], ["debt", -1], ["crisis", -2.5],
  ["red", -0.8], ["negative", -1], ["pressure", -1.2], ["erodes", -2], ["erosion", -2], ["wipe", -2],
  ["wipes", -2], ["wiped", -2], ["offload", -1.8], ["offloads", -1.8], ["stake sale", -1.2],
  ["target cut", -2.5], ["resigns", -2], ["resignation", -2], ["exit", -1.2], ["ban", -2], ["banned", -2],
  ["recall", -2], ["setback", -2], ["delay", -1.2], ["delays", -1.2], ["delayed", -1.2],
  ["disappoints", -2], ["disappointing", -2], ["disappointment", -2], ["slowdown", -2], ["slows", -1.5],
  ["volatile", -1], ["volatility", -1], ["uncertainty", -1.2], ["headwinds", -2], ["woes", -2],
];

const NEGATORS = new Set([
  "no", "not", "never", "n't", "without", "deny", "denies", "denied",
  "fail", "fails", "failed", "failing", "barely", "hardly", "neither", "nor",
]);

const BULLISH_THRESHOLD = 0.12;
const BEARISH_THRESHOLD = -0.12;

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’]t\b/g, " n't")
    .replace(/[%₹$]/g, " ")
    .replace(/[^a-z0-9'\-\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hasNegatorBefore(tokens: string[], index: number): boolean {
  const from = Math.max(0, index - 3);
  for (let i = from; i < index; i++) {
    if (NEGATORS.has(tokens[i])) return true;
  }
  return false;
}

/**
 * Score a piece of real headline text. Returns a value in [-1, 1].
 * Deterministic: identical input → identical output.
 */
export function scoreText(rawText: string): number {
  const text = normalize(rawText);
  if (!text) return 0;
  const tokens = text.split(" ");
  let raw = 0;
  let hits = 0;

  for (const [term, weight] of TERMS) {
    const isPhrase = term.includes(" ");
    const sign = weight > 0 ? 1 : -1;
    const mag = Math.abs(weight);
    if (isPhrase) {
      let idx = text.indexOf(term);
      while (idx !== -1) {
        const before = text.slice(0, idx);
        const tokenIndex = before === "" ? 0 : before.split(" ").length - 1;
        const negated = hasNegatorBefore(tokens, tokenIndex);
        raw += negated ? -sign * mag * 0.75 : sign * mag;
        hits++;
        idx = text.indexOf(term, idx + term.length);
      }
    } else {
      for (let i = 0; i < tokens.length; i++) {
        if (tokens[i] === term) {
          const negated = hasNegatorBefore(tokens, i);
          raw += negated ? -sign * mag * 0.75 : sign * mag;
          hits++;
        }
      }
    }
  }

  if (hits === 0) return 0;
  // Squash to [-1, 1]; a single moderate term ≈ ±0.4, strong ≈ ±0.65.
  return Math.tanh(raw / 3);
}

export function labelFor(score: number): SentimentLabel {
  if (score > BULLISH_THRESHOLD) return "bullish";
  if (score < BEARISH_THRESHOLD) return "bearish";
  return "neutral";
}

/** Simple mean of real per-item scores. Empty input → null (no fake 0). */
export function aggregateScores(scores: number[]): number | null {
  if (scores.length === 0) return null;
  const sum = scores.reduce((a, b) => a + b, 0);
  return sum / scores.length;
}

/** Threshold for a "sharp sentiment shift" alert (MRD §13 open question). */
export const SHIFT_ALERT_THRESHOLD = 0.3;
