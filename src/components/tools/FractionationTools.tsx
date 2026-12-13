import { useMemo, useState } from "preact/hooks";
import { coincidence } from "../../utils/ciphers";
import {
  bifidCoordinates,
  bifidDistances,
  bifidPeriods,
  bifidTrace,
  parsePolybius,
  polybiusDecode,
  polybiusEncode,
  SQUARE_ALPHABET,
} from "../../utils/fractionation";
import { formatOutput, type Spacing } from "../../utils/workbench";
import SquareEditor, { PolybiusSquare } from "./SquareEditor";
import BifidSolver from "./BifidSolver";

type ToolProps = { text: string; copy: (value: string, description?: string) => Promise<void> };

function LetterResult({
  output,
  source,
  copy,
  error,
}: Pick<ToolProps, "copy"> & { output: string; source?: string; error: string }) {
  const [spacing, setSpacing] = useState<Spacing>("blocks"),
    [punctuation, setPunctuation] = useState(true),
    [uppercase, setUppercase] = useState(true);
  // Coordinate input is consumed, never copied back into the letter output as punctuation.
  const effectiveSpacing = source === undefined && spacing === "preserve" ? "blocks" : spacing;
  const formatted =
    output && !error
      ? formatOutput(output, source ?? output, {
          spacing: effectiveSpacing,
          keepPunctuation: source !== undefined && punctuation,
          uppercase,
        })
      : "";
  return (
    <>
      <div class="output-options">
        <label>
          Spacing
          <select
            aria-label="Spacing"
            value={effectiveSpacing}
            onChange={(e) => setSpacing(e.currentTarget.value as Spacing)}
          >
            {source !== undefined && <option value="preserve">Preserve</option>}
            <option value="blocks">Blocks of 5</option>
            <option value="none">No spacing</option>
          </select>
        </label>
        {source !== undefined && (
          <>
            <label>
              <input
                type="checkbox"
                checked={punctuation}
                onChange={(e) => setPunctuation(e.currentTarget.checked)}
              />
              Keep punctuation
            </label>
            <label>
              <input
                type="checkbox"
                checked={uppercase}
                onChange={(e) => setUppercase(e.currentTarget.checked)}
              />
              Uppercase <span class="muted">(off: preserve case)</span>
            </label>
          </>
        )}
      </div>
      <div class="panel-heading">
        <label for="cipher-output">Output</label>
        <button class="text-button" disabled={!formatted} onClick={() => copy(formatted)}>
          Copy output
        </button>
      </div>
      <textarea
        id="cipher-output"
        class="output"
        readOnly
        value={formatted}
        rows={6}
        placeholder="Result"
      />
    </>
  );
}

function CodeHistogram({ rows }: { rows: ReturnType<typeof polybiusDecode>["frequencies"] }) {
  const maximum = Math.max(1, ...rows.map((row) => row.percent));
  return (
    <div class="frequency-plot">
      <p class="chart-scale small muted">
        Frequency (%) · 0–{maximum.toFixed(1)}%. Labels show code / output letter.
      </p>
      <div
        class="chart-scroll"
        tabIndex={0}
        aria-label="Two-digit code histogram; scroll horizontally"
      >
        <div
          class="frequency-chart code-histogram"
          role="img"
          aria-label="Two-digit code frequencies"
        >
          {rows.map((row) => (
            <div
              class="chart-column"
              key={row.code}
              title={`${row.code} / ${row.letter}: ${row.count} (${row.percent.toFixed(2)}%)`}
            >
              <div class="bar-track">
                <div
                  class="bar cipher-bar"
                  data-code={row.code}
                  data-count={row.count}
                  style={{ height: `${(100 * row.percent) / maximum}%` }}
                />
              </div>
              <span>
                {row.code}
                <br />
                {row.letter}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PolybiusTool({ text, copy }: ToolProps) {
  const [labels, setLabels] = useState("12345"),
    [columnFirst, setColumnFirst] = useState(false),
    [ranked, setRanked] = useState(false);
  const analysis = useMemo(() => {
    try {
      return { data: polybiusDecode(text, SQUARE_ALPHABET, labels, columnFirst), error: "" };
    } catch (e) {
      return { data: null, error: (e as Error).message };
    }
  }, [text, labels, columnFirst]);
  const rows = [...(analysis.data?.frequencies ?? [])];
  if (ranked) rows.sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));
  return (
    <>
      <div class="polybius-settings">
        <PolybiusSquare square={SQUARE_ALPHABET} labels={labels} />
        <div>
          <label class="field">
            Coordinate labels
            <input
              value={labels}
              onInput={(e) => setLabels(e.currentTarget.value)}
              placeholder="12345"
            />
          </label>
          <label class="field">
            Coordinate order
            <select
              value={columnFirst ? "column-row" : "row-column"}
              onChange={(e) => setColumnFirst(e.currentTarget.value === "column-row")}
            >
              <option value="row-column">Row, then column</option>
              <option value="column-row">Column, then row</option>
            </select>
          </label>
          <p class="hint">
            Only these five coordinate characters are read. Everything else is ignored.
          </p>
        </div>
      </div>
      {analysis.error && (
        <p class="error" role="alert">
          {analysis.error}
        </p>
      )}
      <div class="stats">
        <div>
          <strong>{analysis.data?.pairs.length ?? 0}</strong>
          <span>Two-digit codes</span>
        </div>
        <div>
          <strong>{new Set(analysis.data?.pairs ?? []).size}</strong>
          <span>Distinct codes</span>
        </div>
        <div>
          <strong>{coincidence(analysis.data?.output ?? "").toFixed(4)}</strong>
          <span>Index of Coincidence</span>
        </div>
      </div>
      <label class="controls">
        <input
          type="checkbox"
          checked={ranked}
          onChange={(e) => setRanked(e.currentTarget.checked)}
        />
        Order by frequency
      </label>
      <CodeHistogram rows={rows} />
      <LetterResult output={analysis.data?.output ?? ""} copy={copy} error={analysis.error} />
    </>
  );
}

function DistanceChart({
  rows,
  spread = false,
}: {
  rows: ReturnType<typeof bifidDistances>;
  spread?: boolean;
}) {
  const value = (row: (typeof rows)[number]) => (spread ? row.spread : row.matchPercent),
    maximum = Math.max(0.01, ...rows.map(value));
  return (
    <div
      class="chart-scroll"
      tabIndex={0}
      aria-label={`${spread ? "Pair spread" : "Equal-letter"} distance chart; scroll horizontally`}
    >
      <div
        class="bifid-distance-chart"
        role="img"
        aria-label={`${spread ? "Pair frequency standard deviation" : "Equal-letter percentage"} by distance`}
      >
        {rows.map((row) => (
          <div
            key={row.distance}
            title={`Distance ${row.distance}: ${value(row).toFixed(3)}%; ${row.comparisons} comparisons`}
          >
            <span>
              <i style={{ height: `${(100 * value(row)) / maximum}%` }} />
            </span>
            <b>{row.distance}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

export function BifidTool({ text, copy }: ToolProps) {
  const [square, setSquare] = useState(SQUARE_ALPHABET),
    [period, setPeriod] = useState(5),
    [operation, setOperation] = useState("decode"),
    [outputMode, setOutputMode] = useState("square"),
    [inputFormat, setInputFormat] = useState("auto"),
    [traceBlock, setTraceBlock] = useState(1);
  const coordinateInput =
    inputFormat === "coordinates" ||
    (inputFormat === "auto" && /\d/.test(text) && !/[A-Za-z]/.test(text));
  const input = useMemo(() => {
    try {
      const coordinates = coordinateInput
          ? parsePolybius(text).join("")
          : polybiusEncode(text, square).replace(/ /g, ""),
        cipher = polybiusDecode(coordinates, square).output;
      return { coordinates, cipher, error: "" };
    } catch (e) {
      return { coordinates: "", cipher: "", error: (e as Error).message };
    }
  }, [text, square, coordinateInput]);
  const analysis = useMemo(() => {
    try {
      const coordinates = bifidCoordinates(
          input.coordinates,
          period,
          "12345",
          operation === "decode",
        ),
        output = polybiusDecode(
          coordinates.join(""),
          operation === "decode" && outputMode === "labels" ? SQUARE_ALPHABET : square,
        ).output;
      return { coordinates, output, error: input.error };
    } catch (e) {
      return { coordinates: [], output: "", error: (e as Error).message };
    }
  }, [input, square, period, operation, outputMode]);
  const periods = useMemo(
      () => (input.error ? [] : bifidPeriods(input.cipher, square)),
      [input, square],
    ),
    distances = useMemo(() => bifidDistances(input.cipher), [input.cipher]),
    maximumIC = Math.max(0.08, ...periods.map((row) => row.ic));
  const trace = useMemo(() => {
    try {
      return bifidTrace(
        text,
        square,
        period,
        operation === "decode",
        coordinateInput,
        traceBlock - 1,
        operation === "decode" && outputMode === "labels" ? SQUARE_ALPHABET : square,
      );
    } catch {
      return null;
    }
  }, [text, square, period, operation, coordinateInput, traceBlock, outputMode]);
  return (
    <>
      <section class="key-length-analysis bifid-analysis" aria-label="Bifid period candidates">
        <h3>Possible periods</h3>
        <p class="hint">
          Click a bar to try that many letters per block. Taller bars have a higher IC after undoing
          the digit mixing with the current square. A wrong square can hide the right period.
        </p>
        {periods.length ? (
          <>
            <div class="length-chart" aria-label="Restored IC by candidate Bifid period">
              {periods.map((row) => (
                <button
                  type="button"
                  key={row.period}
                  aria-label={`Try Bifid period ${row.period}, restored IC ${row.ic.toFixed(4)}`}
                  aria-pressed={period === row.period}
                  style={{ "--score": `${(100 * row.ic) / maximumIC}%` }}
                  onClick={() => setPeriod(row.period)}
                >
                  <span>{row.ic.toFixed(3)}</span>
                  <span class="ic-track">
                    <i />
                  </span>
                  <b>{row.period}</b>
                </button>
              ))}
            </div>
            <p class="small muted">
              Horizontal axis: period. Vertical bars: restored IC (0–{maximumIC.toFixed(3)}).{" "}
              {input.cipher.length < 200
                ? "Short message: scores are noisy."
                : "English is often around 0.066; use readable output to check a guess."}
            </p>
          </>
        ) : (
          <p class="hint">Enter at least two letters or coordinate pairs to compare periods.</p>
        )}
      </section>
      <div class="controls">
        <label class="field">
          Bifid period
          <input
            type="number"
            min={1}
            step={1}
            value={period}
            onInput={(e) => setPeriod(Number(e.currentTarget.value))}
          />
        </label>
        <label class="field">
          Input format
          <select
            aria-label="Input format"
            value={inputFormat}
            onChange={(e) => setInputFormat(e.currentTarget.value)}
          >
            <option value="auto">Detect letters or coordinates</option>
            <option value="letters">Letters</option>
            <option value="coordinates">Coordinates (1–5)</option>
          </select>
        </label>
        <label class="field">
          Bifid operation
          <select value={operation} onChange={(e) => setOperation(e.currentTarget.value)}>
            <option value="decode">Decode (restore coordinates)</option>
            <option value="encode">Encode (mix coordinates)</option>
          </select>
        </label>
      </div>
      <p class="hint">
        Input: {coordinateInput ? "coordinate pairs (1–5)" : "letters (I/J share I)"}. A period of{" "}
        {period || "…"} uses up to {Number.isInteger(period) && period > 0 ? 2 * period : "…"}{" "}
        coordinate digits per block, then re-pairs its two halves.
      </p>
      <details class="fractionation-details">
        <summary>Square and input settings</summary>
        <SquareEditor square={square} onChange={setSquare} />
        {operation === "decode" && (
          <label class="field">
            Output alphabet
            <select value={outputMode} onChange={(e) => setOutputMode(e.currentTarget.value)}>
              <option value="square">Square letters (plaintext guess)</option>
              <option value="labels">Fixed letter labels (for substitution)</option>
            </select>
          </label>
        )}
      </details>
      {analysis.error && (
        <p class="error" role="alert">
          {analysis.error}
        </p>
      )}
      <LetterResult
        output={analysis.output}
        source={coordinateInput ? undefined : text}
        copy={copy}
        error={analysis.error}
      />
      <details class="fractionation-details bifid-steps">
        <summary>Show the digit steps</summary>
        <p class="hint">
          {operation === "encode"
            ? "Encode: look up each letter, collect the row digits then the column digits, re-pair, and look up the new letters."
            : "Decode: look up the ciphertext, split the digits in half, then pair one digit from each half to recover the letters."}{" "}
          Repeat for each block; a short final block uses its actual size.
        </p>
        {trace && trace.blocks > 0 ? (
          <>
            <label class="field">
              Block to inspect
              <input
                type="number"
                min={1}
                max={trace.blocks}
                value={trace.block}
                onInput={(e) => setTraceBlock(Number(e.currentTarget.value) || 1)}
              />
            </label>
            <div class="table-scroll">
              <table>
                <caption>
                  Block {trace.block} of {trace.blocks}:{" "}
                  {operation === "encode" ? "encoding" : "decoding"}
                </caption>
                <tbody>
                  <tr>
                    <th>Input letters</th>
                    <td class="mono" data-testid="bifid-step-input">
                      {trace.inputLetters}
                    </td>
                  </tr>
                  <tr>
                    <th>Look up coordinates</th>
                    <td class="mono">{trace.pairs.join(" ")}</td>
                  </tr>
                  <tr>
                    <th>Joined digits</th>
                    <td class="mono">{trace.digits}</td>
                  </tr>
                  <tr>
                    <th>{operation === "encode" ? "Row digits" : "First half"}</th>
                    <td class="mono">{trace.rows}</td>
                  </tr>
                  <tr>
                    <th>{operation === "encode" ? "Column digits" : "Second half"}</th>
                    <td class="mono">{trace.columns}</td>
                  </tr>
                  <tr>
                    <th>After rearranging</th>
                    <td class="mono" data-testid="bifid-step-digits">
                      {trace.outputDigits}
                    </td>
                  </tr>
                  <tr>
                    <th>New coordinate pairs</th>
                    <td class="mono">{trace.outputPairs.join(" ")}</td>
                  </tr>
                  <tr>
                    <th>Look up output letters</th>
                    <td class="mono" data-testid="bifid-step-output">
                      {trace.outputLetters}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p class="hint">Enter a valid message and period to inspect a block.</p>
        )}
        <p class="hint">
          Standard-square example, period 2: AZ → 11 55 → rows 15 + columns 15 → 15 15 → EE.
        </p>
      </details>
      <BifidSolver
        text={text}
        coordinates={coordinateInput}
        square={square}
        period={period}
        copy={copy}
        onApply={(candidate) => {
          setSquare(candidate.square);
          setPeriod(candidate.period);
          setOperation("decode");
          setOutputMode("square");
        }}
      />
      <details class="fractionation-details">
        <summary>Reordered coordinates</summary>
        <p class="cipher-excerpt mono" data-testid="bifid-coordinates">
          {analysis.error ? "" : analysis.coordinates.join(" ")}
        </p>
      </details>
      <details class="fractionation-details">
        <summary>Ciphertext-only period clues</summary>
        <p class="hint">
          These charts work without a square guess. Look for repeating rises in equal-letter
          matches. Pair-spread peaks around distance d suggest trying periods 2d−1, 2d or 2d+1.
          Short messages and multiples can mislead.
        </p>
        <h4>Equal-letter matches by distance (%)</h4>
        <DistanceChart rows={distances} />
        <h4>Pair-frequency spread by distance (%)</h4>
        <DistanceChart rows={distances} spread />
      </details>
    </>
  );
}
