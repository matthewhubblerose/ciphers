import { BifidSearch, type SolverCommand, type SolverReply } from "../utils/bifidSolver";

const scope = globalThis as unknown as {
  onmessage: (event: MessageEvent<SolverCommand>) => void;
  postMessage: (reply: SolverReply) => void;
};
let search: BifidSearch | null = null,
  running = false,
  remaining = 0,
  scheduled = false;
function report() {
  if (search)
    scope.postMessage({
      type: "snapshot",
      snapshot: search.snapshot(),
      running,
      busy: remaining > 0,
    });
}
function schedule() {
  if (!scheduled) {
    scheduled = true;
    setTimeout(pump, 0);
  }
}
function pump() {
  scheduled = false;
  if (!search || (!running && remaining <= 0)) return;
  try {
    const deadline = performance.now() + 30;
    do {
      const count = running ? 100 : Math.min(100, remaining);
      search.advance(count);
      if (!running) remaining -= count;
    } while ((running || remaining > 0) && performance.now() < deadline);
    report();
    if (running || remaining > 0) schedule();
  } catch (error) {
    running = false;
    remaining = 0;
    scope.postMessage({ type: "error", message: (error as Error).message });
  }
}
scope.onmessage = ({ data }) => {
  try {
    if (data.type === "init") {
      running = false;
      remaining = 0;
      search = new BifidSearch(data.config);
      if (data.next === "run") running = true;
      else if (data.next !== undefined) remaining = data.next;
      report();
      if (running || remaining > 0) schedule();
    }
    if (data.type === "pause") {
      running = false;
      remaining = 0;
      report();
    }
    if (data.type === "step" && search) {
      if (!Number.isInteger(data.count) || data.count < 1 || data.count > 1000000)
        throw new Error("Invalid step size.");
      running = false;
      remaining = data.count;
      schedule();
    }
    if (data.type === "run" && search) {
      running = true;
      remaining = 0;
      schedule();
    }
  } catch (error) {
    running = false;
    remaining = 0;
    scope.postMessage({ type: "error", message: (error as Error).message });
  }
};
