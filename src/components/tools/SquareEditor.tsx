import { useState } from "preact/hooks";
import { letters } from "../../utils/ciphers";
import { keyedSquare } from "../../utils/fractionation";

export function PolybiusSquare({ square, labels = "12345" }: { square: string; labels?: string }) {
  const symbols = [...labels];
  return (
    <div class="table-scroll">
      <table class="polybius-square">
        <caption>Rows down, columns across · I/J share I</caption>
        <thead>
          <tr>
            <th scope="col">Row / col</th>
            {Array.from({ length: 5 }, (_, i) => (
              <th scope="col" key={i}>
                {symbols[i] ?? "?"}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: 5 }, (_, row) => (
            <tr key={row}>
              <th scope="row">{symbols[row] ?? "?"}</th>
              {Array.from({ length: 5 }, (_, col) => (
                <td class="mono" key={col}>
                  {square[row * 5 + col] ?? "·"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function SquareEditor({
  square,
  onChange,
  labels = "12345",
}: {
  square: string;
  onChange: (square: string) => void;
  labels?: string;
}) {
  const [phrase, setPhrase] = useState("");
  return (
    <section class="square-editor" aria-label="5 by 5 square">
      <div class="controls">
        <label class="field">
          Square keyphrase
          <input
            value={phrase}
            onInput={(e) => setPhrase(e.currentTarget.value)}
            placeholder="Optional, e.g. ORANGE"
          />
        </label>
        <button class="secondary" onClick={() => onChange(keyedSquare(phrase))}>
          Build square from keyphrase
        </button>
        <button
          class="text-button"
          onClick={() => {
            setPhrase("");
            onChange(keyedSquare(""));
          }}
        >
          Reset square
        </button>
      </div>
      <label class="field">
        Square alphabet (row by row)
        <input
          class="mono"
          value={square}
          onInput={(e) => onChange(letters(e.currentTarget.value))}
          spellcheck={false}
        />
      </label>
      <p class="hint">
        25 unique letters, with I/J sharing I. A keyphrase removes repeats, then adds unused
        letters. Edit the alphabet to try a different arrangement.
      </p>
      <PolybiusSquare square={square} labels={labels} />
    </section>
  );
}
