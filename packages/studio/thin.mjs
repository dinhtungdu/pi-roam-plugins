// Makes `thin.module.css`: every icon Pi and our plugins use, thin and with round ends, as the bar's at a phone's foot. Pi's icons are
// Google's Material Symbols by their names, so the same one in weight 300 stands in for each, by its drawing alone, wherever it
// is: `node thin.mjs <folder of @material-symbols/svg-300>`. Run it again when `test/thin.test.ts` names an icon that has none.
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { iconsUsed } from "./test/icons-used.ts";

const thin = process.argv[2];
if (thin === undefined) throw new Error("node thin.mjs <folder of @material-symbols/svg-300>");
/** Names of Pi's that Google has otherwise by now. */
const NOW = { "expand-less": "keyboard-arrow-up", "expand-more": "keyboard-arrow-down" };
/** Ours: the Inbox as the bar had it first, in lines. */
const LINES = {
	inbox: "M3.5 13.5 6.2 6a2 2 0 0 1 1.9-1.3h7.8A2 2 0 0 1 17.8 6l2.7 7.5v3.8a2.2 2.2 0 0 1-2.2 2.2H5.7a2.2 2.2 0 0 1-2.2-2.2zM3.5 13.5h4.7c.4 1.7 1.9 2.7 3.8 2.7s3.4-1 3.8-2.7h4.7",
};

/** As exact as a screen shows it; apart from the number before it, as a drawing may leave out what is between two. */
const short = (path) =>
	path
		.replace(/-?\d*\.\d+/g, (number) => ` ${Math.round(Number(number) * 10) / 10}`)
		.replace(/([A-Za-z]) /g, "$1")
		.replace(/ -/g, "-");

/** Google's thin one by its name. */
const drawn = async (name) => {
	const file = join(thin, "rounded", `${name.replaceAll("-", "_")}.svg`);
	return /<path d="([^"]+)"/.exec(await readFile(file, "utf8").catch(() => ""))?.[1];
};

const { used, start } = await iconsUsed();
const rules = [];
for (const [name, drawing] of used) {
	const at = `/* ${name} */\n:root path[d^="${start(drawing)}"]`;
	const lines = LINES[name];
	if (lines !== undefined) {
		rules.push(
			`${at} {\n\td: path("${lines}");\n\tfill: none;\n\tstroke: currentColor;\n\tstroke-width: 1.35;\n\tstroke-linecap: round;\n\tstroke-linejoin: round;\n\ttransform: translateY(-960px) scale(40);\n}`,
		);
		continue;
	}
	const path = await drawn(NOW[name] ?? name);
	// The weight is made for 48: with this much more, at 24, it has the line of 1.35 that our own have.
	if (path === undefined) console.log(`none: ${name}`);
	else rules.push(`${at} {\n\td: path("${short(path)}");\n\tstroke: currentColor;\n\tstroke-width: 10;\n}`);
}
/** Drawn by Pi itself, for its commands on what the sidebar shows, and its sparkle on a grid of 20. */
const PIS = { "M480 -216L144 -480": "layers-clear", "M480 -394L180 -630": "layers" };
for (const [begins, name] of Object.entries(PIS))
	rules.push(
		`/* ${name} */\n:root path[d^="${begins}"] {\n\td: path("${short(await drawn(name))}");\n\tstroke: currentColor;\n\tstroke-width: 10;\n}`,
	);
const SPARKLE =
	"M10 4.5c.8 4.2 2.3 5.7 6.5 6.5-4.2.8-5.7 2.3-6.5 6.5-.8-4.2-2.3-5.7-6.5-6.5C7.7 10.2 9.2 8.7 10 4.5zM18 14.5c.4 1.9 1.1 2.6 3 3-1.9.4-2.6 1.1-3 3-.4-1.9-1.1-2.6-3-3 1.9-.4 2.6-1.1 3-3z";
rules.push(
	`/* auto-awesome */\n:root path[d^="m15.792 7.667-1.084"] {\n\td: path("${short(SPARKLE)}");\n\tfill: none;\n\tstroke: currentColor;\n\tstroke-width: 1.35;\n\tstroke-linejoin: round;\n\ttransform: scale(0.8333);\n}`,
);
await writeFile(
	new URL("thin.module.css", import.meta.url),
	`/* Made by \`thin.mjs\`: Google's Material Symbols, Apache-2.0, weight 300. */\n${rules.join("\n\n")}\n`,
);
console.log(`${rules.length} of ${used.size}`);
