#!/usr/bin/env node
// Stands for `amp` in tests: its one orb is a pretend one on this Mac (`portal.ts`). ORBS_FAKE names its folder.
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, openSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const at = (name) => join(process.env.ORBS_FAKE, name);
const args = process.argv.slice(2);
const THREAD = "T-00000000-0000-7000-8000-000000000001";
appendFileSync(
	at("calls"),
	`${args[0] === "-ox" ? `start ${args[args.indexOf("--orb-size") + 1]}` : args.join(" ")}\n`,
);
if (existsSync(at("broken"))) {
	console.error("Error: Out of credits");
	process.exit(1);
}
if (args[0] === "-ox") {
	const log = openSync(at("orb.log"), "a");
	spawn(process.execPath, [fileURLToPath(new URL("run-orb.ts", import.meta.url)), process.env.ORBS_FAKE], {
		detached: true,
		stdio: ["ignore", log, log],
	}).unref();
	console.log(`https://ampcode.com/threads/${THREAD}`);
} else if (args[1] === "export") {
	const slow = Number(process.env.ORBS_SLOW ?? 0) * 1000;
	const url =
		existsSync(at("url")) && Date.now() - statSync(at("url")).mtimeMs >= slow
			? readFileSync(at("url"), "utf8")
			: undefined;
	console.log(JSON.stringify({ output: url === undefined ? "" : `Wrote portal manifest /x/pi.json.\n${url}/\n` }));
} else if (args[1] === "login-url") console.log(`${args[2]}/sign-in`);
else if (args[1] === "archive") writeFileSync(at("archived"), args.includes("--unarchive") ? "no" : "yes");
