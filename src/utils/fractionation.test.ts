import { describe, expect, it } from "vitest";
import { coincidence } from "./ciphers";
import {
  bifid,
  bifidBlock,
  bifidCoordinates,
  bifidDistances,
  bifidPeriods,
  bifidTrace,
  keyedSquare,
  parsePolybius,
  polybiusDecode,
  polybiusEncode,
  SQUARE_ALPHABET,
  squareLetters,
} from "./fractionation";
import { PRACTICE } from "./samples";

describe("Polybius conversion", () => {
  it("maps all 25 coordinates one-to-one and preserves code counts and groups", () => {
    const result = polybiusDecode("11 12, 11/55\n24");
    expect(result.output).toBe("ABAZI");
    expect(result.frequencies.find((row) => row.code === "11")).toEqual({
      code: "11",
      letter: "A",
      count: 2,
      percent: 40,
    });
    expect(result.frequencies.reduce((sum, row) => sum + row.count, 0)).toBe(5);
    expect(coincidence(result.output)).toBe(0.1);
    expect(polybiusDecode(polybiusEncode(SQUARE_ALPHABET)).output).toBe(SQUARE_ALPHABET);
    expect(new Set(polybiusDecode(polybiusEncode(SQUARE_ALPHABET)).output).size).toBe(25);
  });
  it("supports zero-based/custom coordinates, reversed order, and keyed squares", () => {
    expect(polybiusDecode("00 01 44", undefined, "01234").output).toBe("ABZ");
    expect(polybiusDecode("12 21", undefined, "12345", true).output).toBe("FB");
    const square = keyedSquare("Jolly zebra!");
    expect(square).toHaveLength(25);
    expect(square.startsWith("IOLYZEBRA")).toBe(true);
    expect(polybiusDecode(polybiusEncode("Jigsaw!", square, "98765"), square, "98765").output).toBe(
      "IIGSAW",
    );
  });
  it("ignores everything outside the configured coordinate characters", () => {
    expect(parsePolybius("1 1 1 2")).toEqual(["11", "12"]);
    expect(polybiusDecode("11!?? 12abc — 11🙂/55\\24 06789").output).toBe("ABAZI");
    expect(polybiusDecode("11a12").output).toBe("AB");
    expect(polybiusDecode("66").output).toBe("");
    expect(polybiusDecode("AA! AD? XX 012345", undefined, "ADFGX").output).toBe("ABZ");
    expect(polybiusDecode("00a01!44 6789", undefined, "01234").output).toBe("ABZ");
    for (const stream of ["1", "11 2", "1101"]) expect(() => polybiusDecode(stream)).toThrow();
    for (const labels of ["11111", "1234", "123456", "AB CD"])
      expect(() => polybiusDecode("", undefined, labels)).toThrow(
        "five different non-space characters",
      );
    for (const square of [
      "A".repeat(25),
      SQUARE_ALPHABET.slice(1),
      SQUARE_ALPHABET.replace("I", "J"),
    ])
      expect(() => polybiusDecode("11", square)).toThrow("exactly once");
    expect(polybiusDecode(" \n").output).toBe("");
    expect(polybiusDecode("").frequencies.every((row) => row.percent === 0)).toBe(true);
  });
});

describe("Bifid digit mixing", () => {
  it("runs the complete letter/coordinate workflow and explains the actual block", () => {
    expect(bifid("AZ", undefined, 2, false)).toBe("EE");
    expect(bifid("EE", undefined, 2)).toBe("AZ");
    expect(bifidTrace("AZ", undefined, 2, false)).toMatchObject({
      inputLetters: "AZ",
      pairs: ["11", "55"],
      digits: "1155",
      rows: "15",
      columns: "15",
      outputDigits: "1515",
      outputPairs: ["15", "15"],
      outputLetters: "EE",
    });
    expect(bifidTrace("EE", undefined, 2)).toMatchObject({
      rows: "15",
      columns: "15",
      outputDigits: "1155",
      outputLetters: "AZ",
    });
    expect(bifidTrace("1515", undefined, 2, true, true).outputLetters).toBe("AZ");
    expect(bifidTrace("AAHAU", undefined, 3, true, false, 1)).toMatchObject({
      block: 2,
      blocks: 2,
      inputLetters: "AU",
      outputLetters: "DE",
    });
  });
  it("rearranges actual coordinate digits for the period, including short final blocks", () => {
    expect(bifidCoordinates("11! 11?11 23 45", 5)).toEqual(["11", "12", "13", "14", "15"]);
    expect(bifidCoordinates("1111112345", 3)).toEqual(["11", "11", "11", "24", "35"]);
    expect(bifidCoordinates("11 11 23 11 45", 3)).toEqual(["11", "12", "13", "14", "15"]);
    for (let period = 1; period <= 12; period++) {
      const encoded = polybiusEncode("A jolly zebra!");
      expect(
        bifidCoordinates(bifidCoordinates(encoded, period, undefined, false).join(""), period),
      ).toEqual(parsePolybius(encoded));
    }
    expect(() => bifidCoordinates("111", 5)).toThrow("incomplete pair");
    expect(() => bifidCoordinates("1111", 0)).toThrow("whole-number period");
    expect(bifidCoordinates("!🙂67890", 5)).toEqual([]);
  });
  it("matches hand-worked blocks, including the incomplete final block", () => {
    // ABCDE: rows 11111 + columns 12345 -> 11 11 11 23 45 -> AAAHU.
    expect(bifid("ABCDE", undefined, 5, false)).toBe("AAAHU");
    expect(bifid("AAAHU", undefined, 5)).toBe("ABCDE");
    expect(bifid("ABCDE", undefined, 3, false)).toBe("AAHAU");
    expect(bifid("AAHAU", undefined, 3)).toBe("ABCDE");
    expect(bifidBlock("AAAHU rest", undefined, 5)).toEqual({
      block: "AAAHU",
      pairs: ["11", "11", "11", "23", "45"],
      digits: "1111112345",
      rows: "11111",
      columns: "12345",
      restored: ["11", "12", "13", "14", "15"],
    });
  });
  it("round-trips keyed squares, odd/even periods, I/J and every final block size", () => {
    for (const square of [
      SQUARE_ALPHABET,
      keyedSquare("ORANGE"),
      [...SQUARE_ALPHABET].reverse().join(""),
    ])
      for (let period = 1; period <= 17; period++)
        for (let length = 0; length < 45; length++) {
          const plain = squareLetters("A jolly zebra! " + PRACTICE).slice(0, length);
          expect(bifid(bifid(plain, square, period, false), square, period)).toBe(plain);
        }
    expect(bifid("Abcde!", undefined, 100, false)).toBe("AAAHU");
    for (const period of [0, -1, 2.5, NaN, Infinity])
      expect(() => bifid("ABC", undefined, period)).toThrow("whole-number");
  });
  it("produces substitution labels only after applying the supplied coordinate square", () => {
    const square = keyedSquare("ORANGE"),
      cipher = bifid(PRACTICE, square, 7, false),
      labels = bifid(cipher, square, 7, true, SQUARE_ALPHABET),
      plain = squareLetters(PRACTICE);
    expect([...labels].map((c) => square[SQUARE_ALPHABET.indexOf(c)]).join("")).toBe(plain);
    expect(coincidence(labels)).toBe(coincidence(plain));
    expect(bifid(cipher, SQUARE_ALPHABET, 7)).not.toBe(plain);
  });
});

describe("Bifid period clues", () => {
  it("counts exact comparisons, matches and all 625 pair-frequency bins", () => {
    const rows = bifidDistances("AB ABA!", 10);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatchObject({ distance: 1, comparisons: 4, matches: 0, matchPercent: 0 });
    expect(rows[1]).toMatchObject({ distance: 2, comparisons: 3, matches: 3, matchPercent: 100 });
    // At distance 1: AB and BA each have frequency 1/2, all other bins zero.
    expect(rows[0].spread).toBeCloseTo(100 * Math.sqrt(0.5 / 625 - (1 / 625) ** 2));
    expect(bifidDistances("A")).toEqual([]);
    expect(bifidDistances("")).toEqual([]);
    expect(bifidDistances("ABAB", 2)).toHaveLength(2);
  });
  it("finds useful IC evidence for the right period with the right square", () => {
    const square = keyedSquare("ORANGE"),
      cipher = bifid(PRACTICE, square, 7, false),
      trials = bifidPeriods(cipher, square);
    expect(trials).toHaveLength(30);
    expect(trials.find((row) => row.period === 7)!.ic).toBeCloseTo(
      coincidence(squareLetters(PRACTICE)),
    );
    expect(trials.find((row) => row.period === 7)!.ic).toBeGreaterThan(
      trials.find((row) => row.period === 6)!.ic,
    );
    expect(trials[0].ic).toBeCloseTo(coincidence(cipher));
    expect(bifidPeriods("A")).toEqual([]);
    expect(bifidPeriods("ABC")).toHaveLength(1);
  });
});
