// The pretend orb by itself, for `amp.mjs`: it stops with its folder's `stop`.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fakeOrb } from "./portal.ts";

const folder = process.argv[2] as string;
const home = join(folder, "home");
mkdirSync(home);
const orb = await fakeOrb(home);
writeFileSync(join(folder, "url"), orb.portal.url);
const until = Date.now() + Number(process.env.ORBS_LIFE ?? 120_000);
setInterval(() => {
	writeFileSync(join(folder, "requests"), String(orb.counts.requests));
	if (!existsSync(join(folder, "stop")) && Date.now() < until) return;
	orb.stop();
	process.exit(0);
}, 300);
