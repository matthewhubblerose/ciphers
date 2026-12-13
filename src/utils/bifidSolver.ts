import model from "../data/bifidEnglish.json";
import { parsePolybius, SQUARE_ALPHABET, squareLetters, validateSquare } from "./fractionation";

export type SolverConfig = {
  text: string;
  coordinates: boolean;
  minPeriod: number;
  maxPeriod: number;
  square: string;
  seed: number;
  cycleLength?: number;
  temperature?: number;
};
export type Candidate = { square: string; period: number; score: number; text: string };
export type Trial = {
  number: number;
  move: string;
  before: Candidate;
  proposed: Candidate;
  accepted: boolean;
  delta: number;
  temperature: number;
  probability: number;
  draw: number | null;
  reason: string;
};
export type SearchPoint = { guesses: number; current: number; best: number; temperature: number };
export type SolverSnapshot = {
  guesses: number;
  restart: number;
  current: Candidate;
  best: Candidate;
  trial: Trial | null;
  history: SearchPoint[];
  periods: { period: number; score: number }[];
};
export type SolverCommand =
  | { type: "init"; config: SolverConfig; next?: number | "run" }
  | { type: "step"; count: number }
  | { type: "run" }
  | { type: "pause" };
export type SolverReply =
  | { type: "snapshot"; snapshot: SolverSnapshot; running: boolean; busy: boolean }
  | { type: "error"; message: string };

let table: Float32Array | undefined;
function scoreTable() {
  if (!table) {
    const bytes = atob(model.scores);
    table = Float32Array.from(bytes, (c) => c.charCodeAt(0) / model.scale + model.offset);
  }
  return table;
}
export function englishScore(text: string) {
  const clean = squareLetters(text),
    values = [...clean].map((c) => SQUARE_ALPHABET.indexOf(c));
  return scoreNumbers(values, scoreTable());
}
function scoreNumbers(text: ArrayLike<number>, scores: Float32Array) {
  if (text.length < 4) return -30;
  let score = 0;
  for (let i = 0; i < text.length - 3; i++)
    score += scores[((text[i] * 25 + text[i + 1]) * 25 + text[i + 2]) * 25 + text[i + 3]];
  return score / (text.length - 3);
}
export function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let n = Math.imul(state ^ (state >>> 15), 1 | state);
    n ^= n + Math.imul(n ^ (n >>> 7), 61 | n);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}
export function acceptance(delta: number, temperature: number, draw: number) {
  const probability = delta >= 0 ? 1 : Math.exp(delta / Math.max(temperature, 1e-12));
  return { probability, accepted: delta >= 0 || draw < probability };
}

export class BifidSearch {
  private rng: () => number;
  private cipher: Uint8Array;
  private fixed: Uint8Array | null;
  private decoded: Uint8Array;
  private scores = scoreTable();
  private permutation: number[];
  private currentScore: number;
  private period: number;
  private guesses = 0;
  private restart = 0;
  private cycle: number;
  private startTemperature: number;
  private best: Candidate;
  private trial: Trial | null = null;
  private history: SearchPoint[] = [];
  private periodBest = new Map<number, Candidate>();
  constructor(private config: SolverConfig) {
    validateSquare(config.square);
    if (
      ![config.minPeriod, config.maxPeriod].every(
        (n) => Number.isInteger(n) && n >= 2 && n <= 100,
      ) ||
      config.maxPeriod < config.minPeriod
    )
      throw new Error(
        "Use a period range from 2 to 100, with the minimum no greater than the maximum.",
      );
    if (!Number.isInteger(config.seed) || config.seed < 0 || config.seed > 4294967295)
      throw new Error("Use a whole-number seed from 0 to 4294967295.");
    if (
      config.temperature !== undefined &&
      (!Number.isFinite(config.temperature) || config.temperature < 0.001 || config.temperature > 1)
    )
      throw new Error("Choose a starting temperature from 0.001 to 1.");
    if (
      config.cycleLength !== undefined &&
      (!Number.isInteger(config.cycleLength) ||
        config.cycleLength < 100 ||
        config.cycleLength > 1000000)
    )
      throw new Error("Choose a restart interval from 100 to 1000000 guesses.");
    this.rng = seededRandom(config.seed);
    const pairs = config.coordinates ? parsePolybius(config.text) : null;
    this.fixed = pairs ? Uint8Array.from(pairs.join(""), (c) => Number(c) - 1) : null;
    this.cipher = Uint8Array.from(pairs ? pairs.map(() => "A") : squareLetters(config.text), (c) =>
      SQUARE_ALPHABET.indexOf(c),
    );
    if (this.cipher.length < 4)
      throw new Error("Use at least four letters or coordinate pairs for a search.");
    this.decoded = new Uint8Array(this.cipher.length);
    this.permutation = [...config.square].map((c) => SQUARE_ALPHABET.indexOf(c));
    this.period = config.minPeriod;
    this.cycle = Math.max(100, Math.trunc(config.cycleLength ?? 20000));
    this.startTemperature = Math.max(0.001, Math.min(1, config.temperature ?? 0.15));
    this.currentScore = this.evaluate(this.permutation);
    this.best = this.candidate(this.permutation, this.currentScore);
    this.periodBest.set(this.period, this.best);
    this.record();
  }
  private evaluate(square: number[]) {
    const inverse = new Uint8Array(25);
    for (let i = 0; i < 25; i++) inverse[square[i]] = i;
    for (let start = 0; start < this.cipher.length; start += this.period) {
      const size = Math.min(this.period, this.cipher.length - start);
      for (let i = 0; i < size; i++) {
        const a = i,
          b = i + size;
        const row = this.fixed
          ? this.fixed[2 * start + a]
          : a % 2
            ? inverse[this.cipher[start + (a >> 1)]] % 5
            : Math.floor(inverse[this.cipher[start + (a >> 1)]] / 5);
        const col = this.fixed
          ? this.fixed[2 * start + b]
          : b % 2
            ? inverse[this.cipher[start + (b >> 1)]] % 5
            : Math.floor(inverse[this.cipher[start + (b >> 1)]] / 5);
        this.decoded[start + i] = square[5 * row + col];
      }
    }
    return scoreNumbers(this.decoded, this.scores);
  }
  private candidate(square: number[], score: number): Candidate {
    // Call only immediately after evaluate(square): the buffer is that candidate's text.
    return {
      square: square.map((i) => SQUARE_ALPHABET[i]).join(""),
      period: this.period,
      score,
      text: Array.from(this.decoded, (i) => SQUARE_ALPHABET[i]).join(""),
    };
  }
  private mutation(square: number[]) {
    const next = [...square],
      choice = this.rng(),
      a = Math.floor(this.rng() * 5),
      b = (a + 1 + Math.floor(this.rng() * 4)) % 5;
    if (choice < 0.8) {
      const x = Math.floor(this.rng() * 25),
        y = (x + 1 + Math.floor(this.rng() * 24)) % 25;
      [next[x], next[y]] = [next[y], next[x]];
      return {
        square: next,
        move: `Swap ${SQUARE_ALPHABET[square[x]]} and ${SQUARE_ALPHABET[square[y]]}`,
      };
    }
    if (choice < 0.88) {
      for (let i = 0; i < 5; i++)
        [next[5 * a + i], next[5 * b + i]] = [next[5 * b + i], next[5 * a + i]];
      return { square: next, move: `Swap rows ${a + 1} and ${b + 1}` };
    }
    if (choice < 0.96) {
      for (let i = 0; i < 5; i++)
        [next[5 * i + a], next[5 * i + b]] = [next[5 * i + b], next[5 * i + a]];
      return { square: next, move: `Swap columns ${a + 1} and ${b + 1}` };
    }
    if (choice < 0.98) return { square: next.reverse(), move: "Reverse the square" };
    for (let i = 0; i < 25; i++) next[i] = square[(i % 5) * 5 + Math.floor(i / 5)];
    return { square: next, move: "Transpose the square" };
  }
  private restartSearch() {
    this.restart++;
    this.period =
      this.config.minPeriod + (this.restart % (this.config.maxPeriod - this.config.minPeriod + 1));
    const saved = this.periodBest.get(this.period);
    if (saved && this.rng() < 0.6) {
      this.permutation = [...saved.square].map((c) => SQUARE_ALPHABET.indexOf(c));
      for (let i = 0; i < 4; i++) this.permutation = this.mutation(this.permutation).square;
    } else {
      this.permutation = Array.from({ length: 25 }, (_, i) => i);
      for (let i = 24; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [this.permutation[i], this.permutation[j]] = [this.permutation[j], this.permutation[i]];
      }
    }
    this.currentScore = this.evaluate(this.permutation);
    this.saveBest(this.candidate(this.permutation, this.currentScore));
  }
  private saveBest(candidate: Candidate) {
    if (candidate.score > (this.periodBest.get(candidate.period)?.score ?? -Infinity))
      this.periodBest.set(candidate.period, candidate);
    if (candidate.score > this.best.score) this.best = candidate;
  }
  private temperature() {
    const end = Math.min(0.002, this.startTemperature / 10);
    return (
      this.startTemperature *
      Math.pow(end / this.startTemperature, (this.guesses % this.cycle) / this.cycle)
    );
  }
  private record() {
    this.history.push({
      guesses: this.guesses,
      current: this.currentScore,
      best: this.best.score,
      temperature: this.temperature(),
    });
    if (this.history.length > 400)
      this.history = this.history.filter((_, i) => i % 2 === 0 || i === this.history.length - 1);
  }
  advance(count: number) {
    if (!Number.isInteger(count) || count < 1 || count > 1000000)
      throw new Error("Choose a step size from 1 to 1000000 guesses.");
    for (let i = 0; i < count; i++) {
      if (this.guesses > 0 && this.guesses % this.cycle === 0) this.restartSearch();
      const beforeSquare = this.permutation,
        beforeScore = this.currentScore,
        temperature = this.temperature(),
        proposal = this.mutation(beforeSquare),
        score = this.evaluate(proposal.square),
        delta = score - beforeScore,
        draw = delta < 0 ? this.rng() : null,
        decision = acceptance(delta, temperature, draw ?? 0);
      this.guesses++;
      // Full text and square snapshots are only needed for the displayed final proposal.
      if (i === count - 1) {
        const proposed = this.candidate(proposal.square, score);
        this.evaluate(beforeSquare);
        this.trial = {
          number: this.guesses,
          move: proposal.move,
          before: this.candidate(beforeSquare, beforeScore),
          proposed,
          accepted: decision.accepted,
          delta,
          temperature,
          probability: decision.probability,
          draw,
          reason:
            delta > 0
              ? "Kept: the English score improved."
              : delta === 0
                ? "Kept: the English score stayed equal."
                : decision.accepted
                  ? "Kept a worse score: the random draw was below the annealing probability."
                  : "Rejected: the random draw was not below the annealing probability.",
        };
      }
      if (decision.accepted) {
        this.permutation = proposal.square;
        this.currentScore = score;
      }
      if (
        score > (this.periodBest.get(this.period)?.score ?? -Infinity) ||
        score > this.best.score
      ) {
        this.evaluate(proposal.square);
        this.saveBest(this.candidate(proposal.square, score));
      }
      if (this.guesses % 100 === 0) this.record();
    }
    if (this.history[this.history.length - 1].guesses !== this.guesses) this.record();
    return this.snapshot();
  }
  snapshot(): SolverSnapshot {
    this.evaluate(this.permutation);
    return {
      guesses: this.guesses,
      restart: this.restart,
      current: this.candidate(this.permutation, this.currentScore),
      best: this.best,
      trial: this.trial,
      history: [...this.history],
      periods: [...this.periodBest.values()]
        .map(({ period, score }) => ({ period, score }))
        .sort((a, b) => a.period - b.period),
    };
  }
}
