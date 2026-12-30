// The learner's note on disk: watched for an answer under its open question, brought up to date at the learner's pauses
// (by its keeper), and a copy of the learning record beside the notes, so the progress is theirs without this plugin.
import { createHash } from "node:crypto";
import { access, mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join } from "node:path";
import {
	type Ctx,
	contribute,
	type FacetHost,
	type PiRoamPrincipal,
	reportError,
	untilAborted,
} from "@earendil-works/pi-roam/v1";
import type { TopicId } from "./contract.ts";
import { Keeper, notesCommand } from "./keeper.ts";
import { type Keeping, type Linked, NoteStore } from "./note-store.ts";
import { answerUnder } from "./note-text.ts";
import { tutorPlugin } from "./plugin.ts";
import { RuleError } from "./rules.ts";
import type { Stored } from "./topic-value.ts";

/**
 * How often the notes are looked at, how long one has to be left alone before an answer in it counts, how long after the
 * last answer in a lesson the learner has paused, and how long a keeper may take.
 */
const LOOK = Number(process.env.TUTOR_NOTE_LOOK_MS ?? 5_000);
const QUIET = Number(process.env.TUTOR_NOTE_QUIET_MS ?? 90_000);
export const PAUSE = Number(process.env.TUTOR_NOTE_PAUSE_MS ?? 120_000);
export const TAKES = 10 * 60_000;
/** `since` of a keeper that couldn't be given its work: any time long past. */
const FAILED = 1;

/** The most topics with a note that are watched. */
const WATCHED = 200;

export const nameOfNote = (path: string): string => basename(path, ".md");

/** What stands under `question` in the note at `path` now; refused in words the tutor can act on. */
export async function lookAt(path: string, question: string): Promise<string> {
	if (!isAbsolute(path) || !path.endsWith(".md")) throw new RuleError("Give the note's full path, ending in .md.");
	const text = await readFile(path, "utf8").catch(() => {
		throw new RuleError(`There is no note at ${path}.`);
	});
	if (question === "") return "";
	const answer = answerUnder(text, question);
	if (answer === undefined)
		throw new RuleError("That question isn't in the note as a callout. Write it there first, word for word.");
	return answer;
}

/** Watches every linked note while the plugin runs. */
export function serveNoteWatch(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, tutorPlugin.id("note-watch"), (self) => {
		self.onLive(async (ctx) => {
			let looking = false;
			const resting = new Map<TopicId, number>();
			const timer = setInterval(() => {
				if (looking) return;
				looking = true;
				void look(resting, ctx)
					.catch((error: unknown) => reportError("tutor: looking at the notes", error))
					.finally(() => {
						looking = false;
					});
			}, LOOK);
			await untilAborted(ctx).finally(() => clearInterval(timer));
		});
		return {};
	});
}

/** How long a topic is left alone after its keeper couldn't be given work (no model to start with, say). */
const REST = 5 * 60_000;

/** One look at every note; `resting`: until when each topic whose last try failed is left alone. */
async function look(resting: Map<TopicId, number>, ctx: Ctx<PiRoamPrincipal>): Promise<void> {
	const store = await ctx.get(NoteStore, {});
	const linked = (await store.linked.all.page({}, WATCHED, ctx)).items;
	const keeping = new Map((await store.keeping.all.page({}, WATCHED, ctx)).items.map((row) => [row.topic, row]));
	for (const row of linked) {
		const { topic } = row;
		const kept = keeping.get(topic);
		// Linked by the version before keepers: its note is due.
		if (kept === undefined) {
			if ((await notesCommand()) !== undefined) await store.change({ topic, dueAt: Date.now() }, ctx);
			continue;
		}
		// One piece of work at a time; one that never ended doesn't hold up the next for good.
		if (kept.since > FAILED && Date.now() - kept.since < TAKES) continue;
		// A person asking again (`keep`) ends the rest.
		if (kept.since === FAILED && Date.now() < (resting.get(topic) ?? 0)) continue;
		try {
			if (!(await answeredIn(row, ctx))) await paused(kept, ctx);
		} catch (error) {
			// One topic's trouble is its own.
			reportError("tutor: keeping a note", error);
			resting.set(topic, Date.now() + REST);
			await store.change({ topic, since: FAILED }, ctx);
		}
	}
}

/** Has the note brought up to date once the learner paused after something new. */
async function paused({ topic, dueAt, since }: Keeping, ctx: Ctx<PiRoamPrincipal>): Promise<void> {
	// Due since before a keeper that never ended: the next try waits for something new or a person.
	if (dueAt === 0 || dueAt <= since || Date.now() - dueAt < PAUSE) return;
	await (await ctx.get(Keeper, { topic })).work({ answered: null, id: `update:${topic}:${dueAt}` }, ctx);
}

/** Hands a new answer in the note of `row` to its keeper, once it was left alone for a while; whether it did. */
async function answeredIn(row: Linked, ctx: Ctx<PiRoamPrincipal>): Promise<boolean> {
	if (row.path === "" || row.question === "") return false;
	// Not there now: moved, renamed, or not downloaded from iCloud yet.
	const at = await stat(row.path).catch(() => undefined);
	if (at === undefined || Date.now() - at.mtimeMs < QUIET) return false;
	const answer = answerUnder(await readFile(row.path, "utf8"), row.question);
	if (answer === undefined || answer === "" || answer === row.seen) return false;
	const id = createHash("sha256").update(`${row.topic}\n${row.question}\n${answer}`).digest("hex");
	const { topic, question } = row;
	await (await ctx.get(Keeper, { topic })).work({ answered: { question, answer }, id }, ctx);
	// After it was handed over: a failure before this is tried again, and the id keeps it to one message. The keeper may
	// have asked the next question meanwhile.
	const store = await ctx.get(NoteStore, {});
	const now = (await store.linked.one.page({ topic }, 1, ctx)).items[0];
	if (now?.question === question) await store.link({ ...now, seen: answer }, ctx);
	return true;
}

/** Writes the learning record of the note at `path` to its folder's `.agents/learning/`; without such a folder, nothing. */
export async function exportRecord(path: string, { topic, log }: Stored): Promise<void> {
	const root = await notesFolder(dirname(path));
	if (root === undefined) return;
	const folder = join(root, ".agents", "learning");
	await mkdir(folder, { recursive: true });
	const file = join(folder, `${nameOfNote(path)}.json`);
	const { notes, ...rest } = topic;
	await writeFile(`${file}.tmp`, `${JSON.stringify({ ...rest, tutorNotes: notes, answers: log }, null, "\t")}\n`);
	await rename(`${file}.tmp`, file);
}

/** Removes the learning record of the note at `path`, which its topic left for another note. */
export async function dropRecord(path: string): Promise<void> {
	const root = await notesFolder(dirname(path));
	if (root !== undefined) await rm(join(root, ".agents", "learning", `${nameOfNote(path)}.json`), { force: true });
}

/** The notes folder `at` is in: the nearest one upward that a notes app marked. */
async function notesFolder(at: string): Promise<string | undefined> {
	for (const mark of [".markup", ".obsidian"]) {
		const found = await access(join(at, mark)).then(
			() => true,
			() => false,
		);
		if (found) return at;
	}
	const up = dirname(at);
	return up === at ? undefined : notesFolder(up);
}
