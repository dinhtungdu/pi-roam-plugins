// What runs in an orb: a small HTTP server behind the orb's portal that keeps one pi-env daemon per channel, as text, since it
// is sent there. Amp's portal checks who asks (`collaborator=yes`: the thread's owner), so it needs no secret of its own.
// Every byte either way has an offset, so a request that was cut is asked again and nothing is lost or doubled. Pings
// never cross the portal: each would keep the orb awake, and paid for. The bridge pings its daemons itself.

/** The port the bridge listens on in the orb. */
export const BRIDGE_PORT = 47_811;

/** Goes up with every change of `BRIDGE`, so an orb with an older one gets the new one. */
export const BRIDGE_VERSION = 2;

/**
 * What the agent that starts an orb writes there, short as it copies it word by word: it takes the bridge from this Pi,
 * keeps it on disk, and hands every other request to it, also after the orb woke or the service started again.
 */
export const LOADER = `import { createServer } from "node:http";
import { readFileSync, writeFileSync } from "node:fs";
const file = process.env.HOME + "/.pi-orb-bridge.mjs";
let bridge;
const load = async () => { bridge = (await import("data:text/javascript;base64," + readFileSync(file).toString("base64"))).default; };
load().catch(() => {});
createServer((ask, answer) => {
  if (!String(ask.headers["x-amp-authenticated"]).includes("collaborator=yes")) return answer.writeHead(403).end();
  if (ask.url !== "/load") return bridge ? bridge(ask, answer) : answer.writeHead(200, { "x-pi-orb": "empty" }).end();
  const parts = [];
  ask.on("data", (part) => parts.push(part));
  ask.on("end", () => { writeFileSync(file, Buffer.concat(parts)); load().then(() => answer.writeHead(200, { "x-pi-orb": "loaded" }).end(), (error) => answer.writeHead(500).end(String(error))); });
}).listen(process.env.PORT, "0.0.0.0");
`;

export const BRIDGE = `import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, renameSync, writeFileSync, appendFileSync, readFileSync, statSync } from "node:fs";
import { arch, platform, uptime } from "node:os";

const TOOLS = process.env.HOME + "/.local/share/pi/tools";
const PING = Buffer.from([0, 0, 0, 11, 6, 0, 0, 0, 0, 0, 0, 0, 2, 123, 125]);
const FULL = 32 * 1024 * 1024;
const channels = new Map();
const daemonAt = (sha) => TOOLS + "/pi-env-" + sha;

// Whole frames only, without pings; the line before them as it is.
function frames(give) {
  let rest = Buffer.alloc(0), synced = false;
  return (chunk) => {
    rest = rest.length ? Buffer.concat([rest, chunk]) : chunk;
    if (!synced) {
      const at = rest.indexOf("PI-ENV "), end = at < 0 ? -1 : rest.indexOf(10, at);
      if (end < 0) return;
      synced = true;
      give(rest.subarray(at, end + 1));
      rest = rest.subarray(end + 1);
    }
    while (rest.length >= 5) {
      const size = 4 + rest.readUInt32BE(0);
      if (rest.length < size) break;
      if (rest[4] !== 6) give(rest.subarray(0, size));
      rest = rest.subarray(size);
    }
  };
}

function open(id, sha, token) {
  const daemon = spawn(daemonAt(sha), ["serve", "--token", token], { cwd: process.env.HOME, stdio: ["pipe", "pipe", "ignore"] });
  const channel = { daemon, out: [], base: 0, end: 0, taken: 0, waiting: new Set(), gone: false, asked: Date.now() };
  const wake = () => { for (const one of channel.waiting) one(); };
  daemon.stdout.on("data", frames((frame) => {
    channel.out.push(frame);
    channel.end += frame.length;
    if (channel.end - channel.base > FULL) daemon.stdout.pause();
    wake();
  }));
  daemon.stdin.on("error", () => {});
  const pings = setInterval(() => {
    // A Pi that went away without a word leaves its daemon behind.
    if (Date.now() - channel.asked > 12 * 3600000 && channel.waiting.size === 0) return daemon.stdin.end();
    daemon.stdin.write(PING);
  }, 5000);
  const gone = () => { clearInterval(pings); channel.gone = true; wake(); setTimeout(() => channels.delete(id), 60000).unref(); };
  daemon.on("error", gone);
  daemon.on("close", gone);
  channels.set(id, channel);
}

function seen(channel, upTo) {
  while (channel.out.length && channel.base + channel.out[0].length <= upTo) channel.base += channel.out.shift().length;
  if (channel.end - channel.base < FULL / 2) channel.daemon.stdout.resume();
}

const body = (ask) => new Promise((done, fail) => {
  const parts = [];
  ask.on("data", (part) => parts.push(part));
  ask.on("end", () => done(Buffer.concat(parts)));
  ask.on("error", fail);
  ask.on("aborted", () => fail(new Error("cut")));
});

async function handle(ask, answer) {
  const url = new URL(ask.url, "http://orb"), id = url.searchParams.get("id"), number = (name) => Number(url.searchParams.get(name) ?? 0);
  const say = (status, value) => answer.writeHead(status, { "x-pi-orb": "${BRIDGE_VERSION}", "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify(value));
  if (url.pathname === "/state") {
    const sha = url.searchParams.get("sha");
    return say(200, { pid: process.pid, uptime: uptime(), now: Date.now(), channels: channels.size, daemon: sha !== null && /^[0-9a-f]{64}$/.test(sha) && existsSync(daemonAt(sha)), home: process.env.HOME, platform: platform(), arch: arch() });
  }
  if (url.pathname === "/daemon") {
    const sha = url.searchParams.get("sha"), part = await body(ask);
    if (!/^[0-9a-f]{64}$/.test(sha ?? "")) return say(400, "no sha");
    const file = daemonAt(sha) + ".part";
    mkdirSync(TOOLS, { recursive: true });
    if (number("from") === 0) writeFileSync(file, part);
    else if (statSync(file).size === number("from")) appendFileSync(file, part);
    else if (statSync(file).size !== number("from") + part.length) return say(409, statSync(file).size);
    if (statSync(file).size < number("size")) return say(200, statSync(file).size);
    if (createHash("sha256").update(readFileSync(file)).digest("hex") !== sha) return say(422, "not what was sent");
    chmodSync(file, 0o755);
    renameSync(file, daemonAt(sha));
    return say(200, "whole");
  }
  if (url.pathname === "/open") {
    if (!channels.has(id)) open(id, url.searchParams.get("sha"), url.searchParams.get("token"));
    return say(200, "open");
  }
  const channel = channels.get(id);
  if (channel === undefined) return say(410, "gone");
  channel.asked = Date.now();
  if (url.pathname === "/in") {
    const from = number("from"), all = await body(ask);
    if (from > channel.taken) return say(409, channel.taken);
    const fresh = all.subarray(channel.taken - from);
    if (fresh.length > 0) { channel.taken += fresh.length; channel.daemon.stdin.write(fresh); }
    seen(channel, number("seen"));
    return say(200, channel.taken);
  }
  if (url.pathname === "/out") {
    let sent = number("from");
    seen(channel, sent);
    // The first byte only opens the answer, so that nothing on the way holds back its head.
    answer.writeHead(200, { "x-pi-orb": "${BRIDGE_VERSION}", "content-type": "application/octet-stream", "cache-control": "no-store, no-transform", "x-accel-buffering": "no" });
    answer.write(".");
    const push = () => {
      let at = channel.base;
      for (const frame of channel.out) {
        if (at + frame.length > sent) { answer.write(frame.subarray(Math.max(0, sent - at))); sent = at + frame.length; }
        at += frame.length;
      }
      if (channel.gone) answer.end();
    };
    channel.waiting.add(push);
    answer.on("close", () => channel.waiting.delete(push));
    return push();
  }
  if (url.pathname === "/close") { channel.daemon.stdin.end(); channels.delete(id); return say(200, "closed"); }
  return say(404, "nothing here");
}

export default (ask, answer) => { handle(ask, answer).catch((error) => { if (answer.headersSent) answer.destroy(); else answer.writeHead(500, { "x-pi-orb": "${BRIDGE_VERSION}" }).end(String(error)); }); };
`;
