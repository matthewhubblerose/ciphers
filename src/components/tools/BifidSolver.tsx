import { useEffect, useRef, useState } from "preact/hooks";
import type {
  Candidate,
  SolverCommand,
  SolverReply,
  SolverSnapshot,
} from "../../utils/bifidSolver";
import { parsePolybius, squareLetters } from "../../utils/fractionation";

function SearchPlot({ snapshot }: { snapshot: SolverSnapshot }) {
  const points = snapshot.history,
    last = Math.max(1, snapshot.guesses),
    low = Math.min(...points.map((p) => p.current)) - 0.1,
    high = Math.max(...points.map((p) => p.best)) + 0.1,
    x = (n: number) => 48 + (560 * n) / last,
    y = (n: number) => 178 - (146 * (n - low)) / (high - low),
    path = (key: "current" | "best") =>
      points
        .map((p, i) => `${i ? "L" : "M"}${x(p.guesses).toFixed(2)},${y(p[key]).toFixed(2)}`)
        .join(" "),
    maxTemperature = Math.max(0.001, ...points.map((p) => p.temperature));
  return (
    <figure class="solver-plot">
      <svg
        viewBox="0 0 640 300"
        role="img"
        aria-label="Search history: current and best English scores, with cooling temperature below"
      >
        <text x="48" y="16">
          English score (higher is better)
        </text>
        <path d="M48 28V180H612" class="plot-axis" />
        <text x="2" y="40">
          {high.toFixed(1)}
        </text>
        <text x="2" y="178">
          {low.toFixed(1)}
        </text>
        <path d={path("current")} class="plot-current" />
        <path d={path("best")} class="plot-best" />
        {points.length === 1 && <circle cx={48} cy={y(points[0].best)} r="3" />}
        <text x="48" y="198">
          0 guesses
        </text>
        <text x="608" y="198" text-anchor="end">
          {snapshot.guesses.toLocaleString()} guesses
        </text>
        <text x="48" y="222">
          Temperature (cooling and restarts)
        </text>
        <path d="M48 230V278H612" class="plot-axis" />
        <path
          d={points
            .map(
              (p, i) =>
                `${i ? "L" : "M"}${x(p.guesses).toFixed(2)},${(276 - (42 * p.temperature) / maxTemperature).toFixed(2)}`,
            )
            .join(" ")}
          class="plot-temperature"
        />
        <text x="2" y="239">
          {maxTemperature.toFixed(2)}
        </text>
        <text x="28" y="279">
          0
        </text>
      </svg>
      <figcaption>
        <span class="score-current">Current score</span> ·{" "}
        <span class="score-best">Best saved score</span> ·{" "}
        <span class="score-temperature">Temperature</span>. Samples are thinned on long runs.
      </figcaption>
    </figure>
  );
}

function TrialSquare({
  square,
  before,
  label,
}: {
  square: string;
  before?: string;
  label: string;
}) {
  return (
    <div class="solver-square">
      <h5>{label}</h5>
      <div class="solver-square-cells" role="group" aria-label={label}>
        {[...square].map((c, i) => (
          <span key={i} class={before && before[i] !== c ? "changed-cell" : ""}>
            {c}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function BifidSolver({
  text,
  coordinates,
  period,
  square,
  onApply,
  copy,
}: {
  text: string;
  coordinates: boolean;
  period: number;
  square: string;
  onApply: (candidate: Candidate) => void;
  copy: (text: string, description?: string) => Promise<void>;
}) {
  const [range, setRange] = useState(false),
    [minimum, setMinimum] = useState(2),
    [maximum, setMaximum] = useState(12),
    [seed, setSeed] = useState(42),
    [step, setStep] = useState(100),
    [temperature, setTemperature] = useState(0.15),
    [cycle, setCycle] = useState(20000),
    [snapshot, setSnapshot] = useState<SolverSnapshot | null>(null),
    [running, setRunning] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const worker = useRef<Worker | null>(null),
    minPeriod = range ? minimum : period,
    maxPeriod = range ? maximum : period;
  let count = 0;
  try {
    count = coordinates ? parsePolybius(text).length : squareLetters(text).length;
  } catch {
    /* Manual tool shows the input error. */
  }
  function reset() {
    worker.current?.terminate();
    worker.current = null;
    setSnapshot(null);
    setRunning(false);
    setBusy(false);
    setError("");
  }
  useEffect(() => {
    reset();
    return () => {
      worker.current?.terminate();
      worker.current = null;
    };
  }, [text, coordinates, minPeriod, maxPeriod, seed, temperature, cycle]);
  function send(command: SolverCommand) {
    worker.current?.postMessage(command);
  }
  function start(next: number | "run") {
    setError("");
    setBusy(true);
    if (!worker.current) {
      const nextWorker = new Worker(
        new URL("../../workers/bifidSolver.worker.ts", import.meta.url),
        { type: "module" },
      );
      worker.current = nextWorker;
      nextWorker.onmessage = ({ data }: MessageEvent<SolverReply>) => {
        if (worker.current !== nextWorker) return;
        if (data.type === "error") {
          setError(data.message);
          setBusy(false);
          setRunning(false);
          nextWorker.terminate();
          worker.current = null;
          return;
        }
        setSnapshot(data.snapshot);
        setRunning(data.running);
        setBusy(data.busy);
      };
      nextWorker.onerror = () => {
        setError("The solver could not run. Reset and try again.");
        setBusy(false);
        setRunning(false);
        nextWorker.terminate();
        if (worker.current === nextWorker) worker.current = null;
      };
      send({
        type: "init",
        config: {
          text,
          coordinates,
          minPeriod,
          maxPeriod,
          square,
          seed,
          temperature,
          cycleLength: cycle,
        },
        next,
      });
    } else send(next === "run" ? { type: "run" } : { type: "step", count: next });
  }
  const trial = snapshot?.trial;
  return (
    <details class="bifid-solver">
      <summary>Automated solver: watch the search</summary>
      <p>
        Guess a square, change it, decode, then score the result for English letter patterns. Better
        changes stay. Simulated annealing sometimes keeps a worse change to escape a dead end;
        cooling makes this less likely. Restarts explore another square or period.
      </p>
      <div class="controls">
        <label class="field">
          Periods to search
          <select
            aria-label="Periods to search"
            value={range ? "range" : "selected"}
            disabled={running || busy}
            onChange={(e) => setRange(e.currentTarget.value === "range")}
          >
            <option value="selected">Selected period ({period})</option>
            <option value="range">A range of periods</option>
          </select>
        </label>
        {range && (
          <>
            <label class="field">
              Minimum solver period
              <input
                type="number"
                min={2}
                max={100}
                value={minimum}
                disabled={running || busy}
                onInput={(e) => setMinimum(Number(e.currentTarget.value))}
              />
            </label>
            <label class="field">
              Maximum solver period
              <input
                type="number"
                min={2}
                max={100}
                value={maximum}
                disabled={running || busy}
                onInput={(e) => setMaximum(Number(e.currentTarget.value))}
              />
            </label>
          </>
        )}
        <label class="field">
          Guesses per step
          <select
            aria-label="Guesses per step"
            value={step}
            disabled={running || busy}
            onChange={(e) => setStep(Number(e.currentTarget.value))}
          >
            {[1, 10, 100, 1000, 10000].map((n) => (
              <option key={n} value={n}>
                {n.toLocaleString()}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div class="choice-buttons">
        <button disabled={count < 20 || running || busy} onClick={() => start(step)}>
          Step {step.toLocaleString()} {step === 1 ? "guess" : "guesses"}
        </button>
        <button
          disabled={count < 20 || (!running && busy)}
          onClick={() => (running ? send({ type: "pause" }) : start("run"))}
        >
          {running ? "Pause search" : "Run search"}
        </button>
        <button onClick={reset} disabled={!snapshot && !busy && !error}>
          Reset search
        </button>
      </div>
      {count < 20 && (
        <p class="hint">
          Use at least 20 letters or coordinate pairs for a search. Several hundred give much better
          evidence.
        </p>
      )}
      <details>
        <summary>Search settings and scoring</summary>
        <div class="controls">
          <label class="field">
            Random seed
            <input
              type="number"
              min={0}
              max={4294967295}
              value={seed}
              disabled={running || busy}
              onInput={(e) => setSeed(Number(e.currentTarget.value))}
            />
          </label>
          <label class="field">
            Starting temperature
            <input
              type="number"
              min={0.001}
              max={1}
              step={0.01}
              value={temperature}
              disabled={running || busy}
              onInput={(e) => setTemperature(Number(e.currentTarget.value))}
            />
          </label>
          <label class="field">
            Guesses per restart
            <input
              type="number"
              min={100}
              step={100}
              value={cycle}
              disabled={running || busy}
              onInput={(e) =>
                setCycle(Math.max(100, Math.trunc(Number(e.currentTarget.value)) || 20000))
              }
            />
          </label>
        </div>
        <p class="hint">
          The same text, starting square, settings and seed replay the same guesses, even with
          different step sizes. Reset to start from an edited square. Range searches give each
          period a full cooling cycle in turn.
        </p>
        <p class="hint">
          Score = average natural-log probability of overlapping four-letter groups, using Google
          Books word counts with three-letter backoff. Higher (less negative) is more English-like,
          not a probability that the answer is correct. Spaces are ignored. Names, short texts and a
          wrong period can mislead it. The search can plateau; try more restarts or a different
          seed. Everything runs locally in a background worker.
        </p>
        {coordinates && (
          <p class="hint">
            Coordinate input already supplies cell positions. The search guesses which letters
            occupy those cells.
          </p>
        )}
      </details>
      {error && (
        <p class="error" role="alert">
          {error}
        </p>
      )}
      {snapshot && (
        <>
          <div class="stats">
            <div>
              <strong>{snapshot.guesses.toLocaleString()}</strong>
              <span>Guesses tested</span>
            </div>
            <div>
              <strong>{snapshot.best.score.toFixed(3)}</strong>
              <span>Best English score</span>
            </div>
            <div>
              <strong>{snapshot.restart}</strong>
              <span>Restarts</span>
            </div>
          </div>
          <p class="small" role="status">
            {running ? "Searching" : busy ? "Finishing this step" : "Paused"}. Current period{" "}
            {snapshot.current.period}.{" "}
            {trial ? `Latest proposal #${trial.number}: ${trial.move}.` : "Starting square scored."}
          </p>
          <SearchPlot snapshot={snapshot} />
          {trial && (
            <details open class="solver-trial">
              <summary>Inside the latest guess</summary>
              <p>
                <strong>{trial.move}</strong>. {trial.reason}{" "}
                {step > 1 &&
                  "This is the final proposal in the batch; choose a step size of 1 to inspect every proposal."}
              </p>
              <div class="solver-square-pair">
                <TrialSquare square={trial.before.square} label="Before the change" />
                <TrialSquare
                  square={trial.proposed.square}
                  before={trial.before.square}
                  label="Proposed square"
                />
              </div>
              <p class="mono">
                Before {trial.before.score.toFixed(4)} → proposed {trial.proposed.score.toFixed(4)}{" "}
                · change {trial.delta.toFixed(4)}
              </p>
              <p class="hint">
                Temperature {trial.temperature.toFixed(5)}.{" "}
                {trial.draw === null
                  ? "An equal or better score is always accepted."
                  : `Acceptance chance exp(change ÷ temperature) = ${(100 * trial.probability).toFixed(2)}%; random draw ${(100 * trial.draw).toFixed(2)}%.`}
              </p>
              <p class="small">Proposed plaintext (first 180 letters)</p>
              <p class="cipher-excerpt mono">{trial.proposed.text.slice(0, 180)}</p>
            </details>
          )}
          <section class="solver-best" aria-label="Best solver result">
            <h4>Best saved result · period {snapshot.best.period}</h4>
            <p class="hint">
              The current guess can get worse; this saved result keeps the highest score seen. Check
              that it makes sense before accepting it. Equivalent squares can produce the same
              plaintext.
            </p>
            <TrialSquare square={snapshot.best.square} label="Best square" />
            <textarea
              aria-label="Best solver plaintext"
              class="output"
              readOnly
              rows={5}
              value={snapshot.best.text}
            />
            <div class="choice-buttons">
              <button disabled={busy || running} onClick={() => onApply(snapshot.best)}>
                Use best square and period
              </button>
              <button onClick={() => copy(snapshot.best.text, "Best solver plaintext")}>
                Copy best plaintext
              </button>
            </div>
          </section>
          <details>
            <summary>Period scores and recorded samples</summary>
            <div class="table-scroll">
              <table>
                <caption>Best score found for each visited period</caption>
                <thead>
                  <tr>
                    <th>Period</th>
                    <th>Best English score</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshot.periods.map((row) => (
                    <tr key={row.period}>
                      <th>{row.period}</th>
                      <td>{row.score.toFixed(4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <table>
                <caption>Latest 20 recorded score samples</caption>
                <thead>
                  <tr>
                    <th>Guesses</th>
                    <th>Current</th>
                    <th>Best</th>
                    <th>Temperature</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshot.history.slice(-20).map((p) => (
                    <tr key={p.guesses}>
                      <th>{p.guesses}</th>
                      <td>{p.current.toFixed(4)}</td>
                      <td>{p.best.toFixed(4)}</td>
                      <td>{p.temperature.toFixed(5)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </details>
  );
}
