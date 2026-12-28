// The `amp` command on this Mac, signed in as its person: starts an orb, signs in to its portal, puts it away.

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { BRIDGE_PORT, LOADER } from "./bridge.ts";
import { PortalError } from "./link.ts";

const run = promisify(execFile);
const THREAD = /T-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/;

const command = () =>
	process.env.TUNG_ORBS_AMP ??
	[join(homedir(), ".local/bin/amp"), "/opt/homebrew/bin/amp", "/usr/local/bin/amp"].find(existsSync) ??
	"amp";

async function amp(args: readonly string[], signal?: AbortSignal): Promise<string> {
	try {
		const running = run(command(), [...args], {
			cwd: homedir(),
			timeout: 60_000,
			maxBuffer: 64 * 1024 * 1024,
			...(signal === undefined ? {} : { signal }),
		});
		// `amp` waits for a prompt from an open stdin.
		running.child.stdin?.end();
		return (await running).stdout;
	} catch (error) {
		const said = (error as { stderr?: string }).stderr?.trim().split("\n").at(-1);
		throw new PortalError(`Amp says: ${said?.replace(/^Error: /, "") || (error as Error).message}`);
	}
}

/** The one thing Amp's own agent does in an orb: an orb starts only with a message to it. */
export const FIRST = `Run exactly this one shell command, then answer with only the portal URL it printed. Do nothing else: don't inspect, test or explain.

cat > ~/.pi-orb.mjs <<'PI_ORB_END'
${LOADER}PI_ORB_END
amp orb service start pi --port ${BRIDGE_PORT} --portal --title Pi --command 'exec node ~/.pi-orb.mjs'
`;

/** Starts an orb's thread and answers its id at once; its orb starts on. */
export async function startOrb(
	{ size, project, title }: { readonly size: string; readonly project?: string; readonly title: string },
	signal?: AbortSignal,
): Promise<string> {
	const said = await amp(
		[
			...["-ox", FIRST, "--orb-size", size, "--orb-provider", "builtin", "--mode", "low"],
			...["--title", title, "--visibility", "private"],
			...(project === undefined ? [] : ["--project", project]),
		],
		signal,
	);
	const thread = THREAD.exec(said)?.[0];
	if (thread === undefined) throw new PortalError(`Amp started no thread: ${said.trim().slice(0, 300)}`);
	return thread;
}

/**
 * The portal's address, once the orb's thread names it: it has a code and a port of its own. Amp refuses more than about
 * ten reads of a thread a minute.
 */
export async function portalOf(thread: string, signal?: AbortSignal): Promise<string | undefined> {
	const said = await amp(["threads", "export", thread], signal);
	// What `amp orb service start` printed, as JSON has it.
	return /pi\.json\.\\n(https?:\/\/[^\s\\"/]+)/.exec(said)?.[1];
}

/** Signs in to a portal: a cookie for it alone, for up to 12 hours. */
export async function signIn(url: string, signal?: AbortSignal): Promise<string> {
	const link = (await amp(["portal", "login-url", url], signal)).trim().split(/\s+/).at(-1) ?? "";
	const answer = await fetch(link, { redirect: "manual", ...(signal === undefined ? {} : { signal }) });
	await answer.body?.cancel();
	const cookie = answer.headers
		.getSetCookie()
		.map((each) => each.split(";", 1)[0])
		.join("; ");
	if (cookie === "") throw new PortalError(`Amp's portal gave no sign-in (${answer.status})`);
	return cookie;
}

/** Archives the thread, which pauses its orb at once and lets no request wake it; `back`: takes it out again. */
export const archiveOrb = async (thread: string, back = false): Promise<void> =>
	void (await amp(["threads", "archive", ...(back ? ["--unarchive"] : []), thread]));

/** Where the person sees the orb at Amp. */
export const threadPage = (thread: string) => `https://ampcode.com/threads/${thread}`;

/** Whether this Mac has the command at all. */
export const hasAmp = () => process.env.TUNG_ORBS_AMP !== undefined || command() !== "amp";
