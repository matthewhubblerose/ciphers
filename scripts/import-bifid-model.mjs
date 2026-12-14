// Usage: node scripts/import-bifid-model.mjs path/to/google-books-common-words.txt
// Source: Norvig's word-count download, linked from the existing Mayzner reference.
import fs from "node:fs";
import process from "node:process";
import { createHash } from "node:crypto";
import { Buffer } from "node:buffer";

const input = process.argv[2];
if (!input) throw new Error("Supply the Google Books common-word counts file.");
const alphabet = "ABCDEFGHIKLMNOPQRSTUVWXYZ",
  raw = fs.readFileSync(input),
  counts = [null, null, new Map(), new Map(), new Map()],
  totals = [0, 0, 0, 0, 0];
for (const line of raw.toString("utf8").split(/\r?\n/)) {
  const [word, number] = line.trim().split(/\s+/),
    count = Number(number);
  if (!/^[A-Z]+$/.test(word ?? "") || !Number.isFinite(count) || count <= 0) continue;
  const clean = word.replace(/J/g, "I");
  for (let n = 2; n <= 4; n++)
    for (let i = 0; i <= clean.length - n; i++) {
      const gram = clean.slice(i, i + n);
      counts[n].set(gram, (counts[n].get(gram) ?? 0) + count);
      totals[n] += count;
    }
}
const probability = (gram) => (counts[gram.length].get(gram) ?? 0.01) / totals[gram.length];
const values = Buffer.alloc(25 ** 4);
for (let i = 0; i < values.length; i++) {
  let index = i,
    gram = "";
  for (let j = 0; j < 4; j++) {
    gram = alphabet[index % 25] + gram;
    index = Math.floor(index / 25);
  }
  const backoff =
      (probability(gram.slice(0, 3)) * probability(gram.slice(1))) / probability(gram.slice(1, 3)),
    p = 0.9 * probability(gram) + 0.1 * backoff;
  values[i] = Math.round((Math.max(-30, Math.min(0, Math.log(p))) + 30) * 8);
}
fs.writeFileSync(
  "src/data/bifidEnglish.json",
  JSON.stringify(
    {
      source: "https://www.norvig.com/mayzner.html",
      basis:
        "Google Books common-word counts; J merged into I; 90% four-gram probability plus 10% trigram backoff; natural logs quantized to 1/8.",
      inputSha256: createHash("sha256").update(raw).digest("hex"),
      alphabet,
      offset: -30,
      scale: 8,
      scores: values.toString("base64"),
    },
    null,
    2,
  ) + "\n",
);
