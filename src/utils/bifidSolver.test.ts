import { describe, expect, it } from "vitest";
import { acceptance, BifidSearch, englishScore } from "./bifidSolver";
import {
  bifid,
  keyedSquare,
  polybiusEncode,
  SQUARE_ALPHABET,
  squareLetters,
} from "./fractionation";
import { PRACTICE } from "./samples";

describe("explainable Bifid search", () => {
  it("scores independent English better than random letters", () => {
    expect(
      englishScore("THE CHILDREN WALKED ALONG THE RIVER AND LOOKED FOR A BRIDGE"),
    ).toBeGreaterThan(englishScore("ZXQVKQZFJZMXZQXKWQVKZXQFPQXZQVXZJZQMZVQPKQQFZKQXZVQKZKXK"));
  });
  it("explains both uphill and downhill acceptance", () => {
    expect(acceptance(1, 0.1, 0.99)).toEqual({ probability: 1, accepted: true });
    expect(acceptance(-0.1, 0.1, 0.2).accepted).toBe(true);
    expect(acceptance(-0.1, 0.1, 0.9).accepted).toBe(false);
    expect(acceptance(-0.1, 0.01, 0.2).accepted).toBe(false);
  });
  it("replays a seed exactly across different step sizes and keeps the best result", () => {
    const config = {
      text: bifid(PRACTICE.slice(0, 300), keyedSquare("MONARCHY"), 7, false),
      coordinates: false,
      minPeriod: 6,
      maxPeriod: 7,
      square: SQUARE_ALPHABET,
      seed: 42,
      cycleLength: 100,
    };
    const a = new BifidSearch(config),
      b = new BifidSearch(config),
      start = a.snapshot();
    const end = a.advance(250);
    for (let i = 0; i < 250; i++) b.advance(1);
    const replay = b.snapshot();
    expect(end.best).toEqual(replay.best);
    expect(end.current).toEqual(replay.current);
    expect(end.trial).toEqual(replay.trial);
    expect(end.best.score).toBeGreaterThanOrEqual(start.best.score);
    expect(end.restart).toBe(2);
    expect(end.periods.map((row) => row.period)).toEqual([6, 7]);
    expect(end.current.text).toBe(bifid(config.text, end.current.square, end.current.period));
    expect(end.best.text).toBe(bifid(config.text, end.best.square, end.best.period));
    expect(end.trial!.proposed.score).toBeCloseTo(englishScore(end.trial!.proposed.text));
    expect(
      end.history.every((point, i, history) => i === 0 || point.best >= history[i - 1].best),
    ).toBe(true);
  });
  it("uses supplied coordinates directly and rejects invalid search settings", () => {
    const config = {
      text: polybiusEncode(bifid(PRACTICE.slice(0, 200), undefined, 5, false)),
      coordinates: true,
      minPeriod: 5,
      maxPeriod: 5,
      square: SQUARE_ALPHABET,
      seed: 1,
    };
    const result = new BifidSearch(config).snapshot();
    expect(result.best.text).toBe(squareLetters(PRACTICE.slice(0, 200)));
    for (const patch of [
      { minPeriod: 0 },
      { maxPeriod: 4 },
      { square: "AAAAA" },
      { text: "AZ", coordinates: false },
      { seed: -1 },
      { temperature: NaN },
      { temperature: 0 },
      { cycleLength: Infinity },
      { cycleLength: 10 },
    ])
      expect(() => new BifidSearch({ ...config, ...patch })).toThrow();
  });
  it("recovers a nonstandard square without knowing its keyphrase", () => {
    const plain = squareLetters(PRACTICE).slice(0, 500),
      square = keyedSquare("MONARCHY"),
      text = bifid(plain, square, 7, false),
      search = new BifidSearch({
        text,
        coordinates: false,
        minPeriod: 7,
        maxPeriod: 7,
        square: SQUARE_ALPHABET,
        seed: 42,
      });
    const result = search.advance(300000);
    expect(result.best.text).toBe(plain);
  }, 60000);
});
