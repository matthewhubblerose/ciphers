import { coincidence, letters } from "./ciphers";

export const SQUARE_ALPHABET = "ABCDEFGHIKLMNOPQRSTUVWXYZ";
export const squareLetters = (text: string) => letters(text).replace(/J/g, "I");

export function keyedSquare(key: string) {
  return [...new Set(squareLetters(key) + SQUARE_ALPHABET)].join("");
}

export function validateSquare(square: string) {
  if (
    square.length !== 25 ||
    new Set(square).size !== 25 ||
    [...square].some((c) => !SQUARE_ALPHABET.includes(c))
  )
    throw new Error(
      "The square must contain each A–Z letter except J exactly once (I/J share a cell).",
    );
}

export function validateCoordinates(labels: string) {
  if ([...labels].length !== 5 || new Set(labels).size !== 5 || /\s/.test(labels))
    throw new Error(
      "Coordinate labels must be five different non-space characters, e.g. 12345, 01234 or ADFGX.",
    );
}

export function parsePolybius(text: string, labels = "12345") {
  validateCoordinates(labels);
  // Only the configured coordinate characters participate, even inside a pair.
  const digits = [...text].filter((c) => labels.includes(c));
  if (digits.length % 2)
    throw new Error("An incomplete pair remains. Supply an even number of coordinate characters.");
  return Array.from({ length: digits.length / 2 }, (_, i) => digits[2 * i] + digits[2 * i + 1]);
}

export function polybiusDecode(
  text: string,
  square = SQUARE_ALPHABET,
  labels = "12345",
  columnFirst = false,
) {
  validateSquare(square);
  const pairs = parsePolybius(text, labels);
  const symbols = [...labels];
  const decode = (pair: string) => {
    const digits = [...pair],
      row = symbols.indexOf(digits[columnFirst ? 1 : 0]),
      col = symbols.indexOf(digits[columnFirst ? 0 : 1]);
    return square[row * 5 + col];
  };
  const counts = new Map<string, number>();
  for (const pair of pairs) counts.set(pair, (counts.get(pair) ?? 0) + 1);
  return {
    pairs,
    output: pairs.map(decode).join(""),
    frequencies: symbols.flatMap((a) =>
      symbols.map((b) => {
        const code = a + b,
          count = counts.get(code) ?? 0;
        return {
          code,
          letter: decode(code),
          count,
          percent: pairs.length ? (100 * count) / pairs.length : 0,
        };
      }),
    ),
  };
}

export function polybiusEncode(text: string, square = SQUARE_ALPHABET, labels = "12345") {
  validateSquare(square);
  validateCoordinates(labels);
  const symbols = [...labels];
  return [...squareLetters(text)]
    .map((c) => {
      const index = square.indexOf(c);
      return symbols[Math.floor(index / 5)] + symbols[index % 5];
    })
    .join(" ");
}

function validatePeriod(period: number) {
  if (!Number.isInteger(period) || period < 1)
    throw new Error("Choose a whole-number period of at least 1.");
}

// A period is a number of letter-pairs, so every block contains up to 2 × period
// coordinate characters. Re-pair the halves; merely adding spaces changes nothing.
export function bifidCoordinates(text: string, period = 5, labels = "12345", decrypt = true) {
  validatePeriod(period);
  const pairs = parsePolybius(text, labels),
    result: string[] = [];
  for (let start = 0; start < pairs.length; start += period) {
    const block = pairs.slice(start, start + period).map((pair) => [...pair]),
      size = block.length,
      digits = decrypt
        ? block.flat()
        : [...block.map((pair) => pair[0]), ...block.map((pair) => pair[1])];
    for (let i = 0; i < size; i++)
      result.push(digits[decrypt ? i : 2 * i] + digits[decrypt ? size + i : 2 * i + 1]);
  }
  return result;
}

function coordinates(text: string, square: string) {
  return [...text].map((c) => {
    const i = square.indexOf(c);
    return [Math.floor(i / 5), i % 5];
  });
}

// Every block, including a short final block, is split at its actual length.
export function bifid(
  text: string,
  square = SQUARE_ALPHABET,
  period = 5,
  decrypt = true,
  outputSquare = square,
) {
  validateSquare(square);
  validateSquare(outputSquare);
  validatePeriod(period);
  const clean = squareLetters(text);
  let output = "";
  for (let start = 0; start < clean.length; start += period) {
    const block = coordinates(clean.slice(start, start + period), square),
      size = block.length,
      digits = decrypt ? block.flat() : [...block.map((p) => p[0]), ...block.map((p) => p[1])];
    for (let i = 0; i < size; i++) {
      const row = digits[decrypt ? i : 2 * i],
        col = digits[decrypt ? size + i : 2 * i + 1];
      output += outputSquare[5 * row + col];
    }
  }
  return output;
}

export function bifidBlock(text: string, square = SQUARE_ALPHABET, period = 5) {
  validateSquare(square);
  validatePeriod(period);
  const block = squareLetters(text).slice(0, period),
    pairs = coordinates(block, square).map((pair) => pair.map((d) => d + 1).join("")),
    digits = pairs.join(""),
    rows = digits.slice(0, block.length),
    columns = digits.slice(block.length),
    restored = [...rows].map((row, i) => row + columns[i]);
  return { block, pairs, digits, rows, columns, restored };
}

export function bifidTrace(
  text: string,
  square = SQUARE_ALPHABET,
  period = 5,
  decrypt = true,
  coordinateInput = false,
  blockIndex = 0,
  outputSquare = square,
) {
  validateSquare(square);
  validateSquare(outputSquare);
  validatePeriod(period);
  const allPairs = coordinateInput
      ? parsePolybius(text)
      : parsePolybius(polybiusEncode(text, square)),
    blocks = Math.ceil(allPairs.length / period),
    index = Math.max(0, Math.min(Math.trunc(blockIndex) || 0, Math.max(0, blocks - 1))),
    pairs = allPairs.slice(index * period, (index + 1) * period),
    digits = pairs.join(""),
    rows = decrypt ? digits.slice(0, pairs.length) : pairs.map((pair) => pair[0]).join(""),
    columns = decrypt ? digits.slice(pairs.length) : pairs.map((pair) => pair[1]).join(""),
    outputPairs = bifidCoordinates(digits, period, "12345", decrypt);
  return {
    block: index + 1,
    blocks,
    inputLetters: polybiusDecode(digits, square).output,
    pairs,
    digits,
    rows,
    columns,
    outputDigits: outputPairs.join(""),
    outputPairs,
    outputLetters: polybiusDecode(outputPairs.join(""), outputSquare).output,
  };
}

// Ciphertext-only clues: equal letters at distance d, and spread of all 25²
// ordered-pair frequencies at that distance. Neither measure needs a guessed square.
export function bifidDistances(text: string, maximum = 40) {
  const clean = squareLetters(text);
  return Array.from({ length: Math.max(0, Math.min(maximum, clean.length - 1)) }, (_, index) => {
    const distance = index + 1,
      comparisons = clean.length - distance,
      counts = new Map<string, number>();
    let matches = 0;
    for (let i = 0; i < comparisons; i++) {
      if (clean[i] === clean[i + distance]) matches++;
      const pair = clean[i] + clean[i + distance];
      counts.set(pair, (counts.get(pair) ?? 0) + 1);
    }
    const sumSquares = [...counts.values()].reduce((sum, n) => sum + (n / comparisons) ** 2, 0),
      variance = Math.max(0, sumSquares / 625 - (1 / 625) ** 2);
    return {
      distance,
      comparisons,
      matches,
      matchPercent: (100 * matches) / comparisons,
      spread: 100 * Math.sqrt(variance),
    };
  });
}

// This second guide assumes the entered ciphertext square is correct. IC still
// works when the restored pairs are given arbitrary, unique letter labels.
export function bifidPeriods(text: string, square = SQUARE_ALPHABET, maximum = 30) {
  validateSquare(square);
  const clean = squareLetters(text);
  return Array.from({ length: Math.min(maximum, Math.floor(clean.length / 2)) }, (_, i) => {
    const period = i + 1,
      output = bifid(clean, square, period, true, SQUARE_ALPHABET);
    return {
      period,
      ic: coincidence(output),
      blocks: Math.floor(clean.length / period),
    };
  });
}
