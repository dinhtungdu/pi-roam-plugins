// Finds the vaults Obsidian knows on a machine and the notes in them.
import type { Context, EpochMs } from "@earendil-works/pi-roam/v1";
import type { MachineHost } from "@earendil-works/pi-roam/v1/server/environments";
import type { FoundNote } from "./contract.ts";

/** Where Obsidian keeps its list of vaults, below the home folder: on a Mac, on Linux. */
const LISTS = ["Library/Application Support/obsidian/obsidian.json", ".config/obsidian/obsidian.json"];
const NOTES_MAX = 20_000;

type At = Pick<MachineHost, "env" | "home">;

export async function vaultsOn({ env, home }: At, ctx: Context): Promise<readonly string[]> {
	for (const list of LISTS) {
		const read = await env.readTextFile(`${home}/${list}`, ctx);
		if (read.ok) return vaultsIn(read.value);
	}
	return [];
}

/** The folders in Obsidian's own list, the last opened first. */
export function vaultsIn(text: string): readonly string[] {
	let vaults: unknown;
	try {
		vaults = (JSON.parse(text) as { readonly vaults?: unknown } | null)?.vaults;
	} catch {
		return [];
	}
	return Object.values((vaults ?? {}) as Record<string, { readonly path?: unknown; readonly ts?: number } | null>)
		.flatMap((each) => (typeof each?.path === "string" ? [{ path: each.path, ts: each.ts ?? 0 }] : []))
		.sort((a, b) => b.ts - a.ts)
		.map(({ path }) => path.replace(/\/+$/, ""));
}

/** Every note below `vault`; what is hidden (Obsidian's own folder, a bin, an agent's files) is no note. */
export async function notesIn({ env }: At, vault: string, ctx: Context): Promise<FoundNote[]> {
	const notes: FoundNote[] = [];
	let folders = [""];
	while (folders.length > 0 && notes.length < NOTES_MAX) {
		const below: string[] = [];
		const listed = await Promise.all(folders.map((folder) => env.listDir(`${vault}/${folder}`, ctx)));
		for (const [index, entries] of listed.entries()) {
			if (!entries.ok) continue;
			for (const { name, kind, mtimeMs } of entries.value) {
				if (name.startsWith(".")) continue;
				if (kind === "directory") below.push(`${folders[index]}${name}/`);
				else if (kind === "file" && name.endsWith(".md"))
					notes.push({
						vault,
						note: `${folders[index]}${name}`,
						modified: Math.max(0, Math.round(mtimeMs)) as EpochMs,
					});
			}
		}
		folders = below;
	}
	return notes.slice(0, NOTES_MAX);
}
