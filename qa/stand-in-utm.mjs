// A stand-in for the Agenics UTM Builder, so the suites never touch the live tool or its Sheet.
// It serves the built-in rules (plus one test partner, to tell a live answer from a copy) and
// records what the builder sends to the log. run.mjs starts it and points the builder at it.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import path from "node:path";
import { QA_DIR } from "./lib.mjs";

export const UTM_PORT = 3299;
export const UTM_URL = `http://localhost:${UTM_PORT}`;
export const UTM_KEY = "qa-only-log-key";
export const QA_PARTNER = { key: "qa_partner", label: "QA Partner", type: "distributor" };

const taxonomy = JSON.parse(readFileSync(path.join(QA_DIR, "../src/lib/utm-builtin.json"), "utf8"));
taxonomy.partners = [...taxonomy.partners, QA_PARTNER];

/** What the builder sent to /api/log, newest last. `failNext` makes the next save fail like the Sheet would. */
export const standIn = { logs: [], failNext: false, server: null };

function handle(req, res) {
  const send = (status, body) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  };
  if (req.method === "GET" && req.url === "/api/taxonomy") return send(200, taxonomy);
  if (req.method === "POST" && req.url === "/api/log") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const auth = req.headers.authorization ?? "";
      const parsed = JSON.parse(body || "{}");
      standIn.logs.push({ auth, body: parsed });
      if (auth !== `Bearer ${UTM_KEY}`) return send(401, { ok: false, error: "The key from the other tool does not match." });
      if (standIn.failNext) {
        standIn.failNext = false;
        return send(502, { ok: false, error: "Could not reach the Sheet script." });
      }
      send(200, { ok: true, written: parsed.rows?.length ?? 0 });
    });
    return;
  }
  send(404, { error: "not found" });
}

export function startStandIn() {
  return new Promise((resolve) => {
    standIn.server = createServer(handle).listen(UTM_PORT, resolve);
  });
}

export function stopStandIn() {
  return new Promise((resolve) => (standIn.server ? standIn.server.close(() => resolve()) : resolve()));
}
