// The models offered now, on the server: those that came with Pi, and over them pi.dev's list of Claude's, from where Pi's
// own provider of Claude has its newer ones. Fetched here too, as that provider may be gone. The last list is kept in a
// file, so that a model chosen from it is still there after a restart without a network.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
	type Api,
	BACKGROUND_CONTEXT,
	epochOf,
	type FacetHost,
	invalid,
	type JsonValue,
	type Model,
	method,
	obj,
	type PiRoamPrincipal,
	reportError,
	unknown,
} from "@earendil-works/pi-roam/v1";
import { ModelId, ModelsRefreshedAt } from "@earendil-works/pi-roam/v1/providers";
import {
	getBuiltinModelDataGeneratedAt,
	isModelType,
	loadProvider,
	ServerRuntime,
} from "@earendil-works/pi-roam/v1/server";
import { CheckSchedule, ModelRows, modelRows, usableModels } from "@earendil-works/pi-roam/v1/server/providers";
import { messages } from "./messages.ts";
import { type Models, offered } from "./models.ts";
import { claudePlugin } from "./plugin.ts";

/** As often as Pi asks for its own lists. */
const OFTEN = 4 * 60 * 60 * 1000;
const AGAIN = 15 * 60 * 1000;
const PATIENCE = 10_000;

/** pi.dev's list as last fetched: when it was written there, and when it was fetched. */
type Fetched = { readonly models: readonly Model<Api>[]; readonly written: number; readonly at: number };

/** pi.dev's list of Claude's models, from `origin`. */
async function fetched(origin: string): Promise<Fetched> {
	const url = new URL("/api/models/providers/anthropic", origin);
	url.searchParams.set("types", "chat");
	const response = await fetch(url, {
		headers: { accept: "application/json" },
		signal: AbortSignal.timeout(PATIENCE),
	});
	if (!response.ok) throw new Error(`pi.dev answered ${response.status}`);
	const models = usable(await response.json());
	if (models.length === 0) throw new Error("pi.dev's answer has no model in it");
	return { models, written: Date.parse(response.headers.get("last-modified") ?? "") || 0, at: Date.now() };
}

const usable = (all: readonly unknown[]) =>
	usableModels(all, "pi.dev's list of Claude's").filter((model): model is Model<Api> => isModelType(model, "chat"));

async function read(file: string): Promise<Fetched | undefined> {
	try {
		const { models, written, at } = JSON.parse(await readFile(file, "utf8"));
		return { models: usable(models), written: Number(written), at: Number(at) };
	} catch {
		// None yet, or nothing that can be read: the next one takes its place.
		return undefined;
	}
}

/** The models offered, for as long as anybody holds them. */
export const Offered = claudePlugin.local("offered", {
	version: 1,
	params: {},
	members: {
		rows: ModelRows,
		refreshedAt: ModelsRefreshedAt,
		definition: method(obj({ model: ModelId }), unknown()),
		refresh: method(obj({})),
	},
});

export function serveOffered(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Offered, (_params, self) => {
		const runtime = self.registry(ServerRuntime);
		const now = self.writable<Models>({ infos: [], definitions: new Map() });
		const refreshedAt = self.writable<ModelsRefreshedAt>({ kind: "none" });
		const schedule = new CheckSchedule();
		const file = () => join(runtime.value.cacheDir, "tung.claude-agent", "models.json");
		let shipped: readonly Model<Api>[] = [];
		const show = (list: Fetched | undefined) => {
			// A Pi newer than the list knows better.
			const newer = list !== undefined && list.written > (getBuiltinModelDataGeneratedAt() ?? 0) ? list.models : [];
			const ids = new Set(newer.map(({ id }) => id));
			now.set(offered([...shipped.filter(({ id }) => !ids.has(id)), ...newer]));
			if (runtime.value.modelCatalogOrigin === null) return;
			refreshedAt.set(list === undefined ? { kind: "never" } : { kind: "refreshed", at: epochOf(list.at) });
		};
		let running: Promise<void> | undefined;
		const refresh = (origin: string) => {
			running ??= (async () => {
				const list = await fetched(origin);
				const part = `${file()}.part`;
				await mkdir(dirname(part), { recursive: true });
				await writeFile(part, JSON.stringify(list));
				await rename(part, file());
				show(list);
			})().finally(() => {
				running = undefined;
			});
			return running;
		};
		self.open(
			async () => {
				shipped = (await loadProvider("anthropic"))?.getModels() ?? [];
				const list = await read(file());
				show(list);
				if (runtime.value.modelCatalogOrigin !== null) schedule.dueAt(list === undefined ? 0 : list.at + OFTEN);
			},
			() => {},
		);
		self.onLive((ctx) =>
			schedule.run(async () => {
				const { modelCatalogOrigin: origin } = runtime.value;
				schedule.dueIn(OFTEN);
				if (origin === null) return;
				await refresh(origin).catch((error: unknown) => {
					schedule.dueIn(AGAIN);
					reportError("claude-agent: the list of Claude's models", error, BACKGROUND_CONTEXT);
				});
			}, ctx),
		);
		return {
			rows: modelRows(
				self,
				self.derive([now], ([{ infos }]) => infos),
			),
			refreshedAt: self.derive([refreshedAt], ([at]) => at),
			definition: async ({ model }) => (now.value.definitions.get(model) ?? null) as JsonValue,
			refresh: async () => {
				const { modelCatalogOrigin: origin } = runtime.value;
				if (origin === null)
					throw invalid("args", "claude-agent: no live list", { message: messages.message("noList") });
				await refresh(origin).catch((error: unknown) => {
					throw invalid("args", `claude-agent: ${error}`, { message: messages.message("listFailed") });
				});
				schedule.dueIn(OFTEN);
				return null;
			},
		};
	});
}
