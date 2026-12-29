// Each session's map and notes, who may see them, and a note sent to the agent as the person's message.
import {
	allow,
	bool,
	constant,
	defineFacet,
	deny,
	eq,
	forbidden,
	int,
	method,
	obj,
	queries,
	query,
	SessionId,
	str,
} from "@earendil-works/pi-roam/v1";
import { callerOfPrincipal, givesTo, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { AgentKind, SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import { AgentMap, type Drawn, MapView, type Note, NoteEntry, type Target } from "./contract.ts";
import { diffmapPlugin } from "./plugin.ts";

const MAP = { session: SessionId, drawn: str(), at: int() };
const NOTE = { session: SessionId, id: str(), on: str(), text: str(), by: str(), at: int(), answer: str() };
const Maps = diffmapPlugin.table("maps", { version: 1, columns: MAP, key: ["session"] });
const Notes = diffmapPlugin.table("notes", { version: 1, columns: NOTE, key: ["session", "id"] });

/** Server code of this plugin only: it checks no caller. */
const Store = diffmapPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		maps: queries(obj(MAP), { one: obj({ session: SessionId }) }),
		notes: queries(obj(NOTE), { of: obj({ session: SessionId }) }),
		putMap: method(obj(MAP)),
		putNote: method(obj(NOTE)),
		dropNote: method(obj({ session: SessionId, id: str() })),
		answer: method(obj({ session: SessionId, id: str(), answer: str() }), obj({ found: bool() })),
	},
});

/** What the agent reads of a note: where it is, the line it is about, and what the person says. */
export function noteText(id: string, about: string, on: Target, text: string): string {
	const where = [`id="${id}"`, `about="${escaped(about)}"`];
	if (on.path !== "") where.push(`path="${escaped(on.path)}"`);
	if (on.line > 0) where.push(`line="${on.line}"`);
	const quote = on.quote === "" ? "" : `\n<quote>${escaped(on.quote)}</quote>`;
	return `<map-note ${where.join(" ")}>${quote}\n${escaped(text)}\n</map-note>`;
}

const escaped = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");

/** How a note's place reads, by the names on the map. */
function aboutOf(on: Target, drawn: Drawn | null): string {
	const name = (id: string) => drawn?.map.boxes.find((box) => box.id === id)?.name ?? id;
	if (on.path !== "") return on.line > 0 ? `${on.path}:${on.line}` : on.path;
	if (on.to !== "") return `${name(on.box)} → ${name(on.to)}`;
	if (on.box !== "") return name(on.box);
	return drawn?.map.title ?? "the map";
}

const parsed = <T>(text: string, fallback: T): T => {
	try {
		return JSON.parse(text) as T;
	} catch {
		return fallback;
	}
};

export default defineFacet((host) => {
	host.serve(Store, (_params, self) => {
		const maps = self.table(Maps);
		const notes = self.table(Notes);
		return {
			maps: self.queries(
				maps,
				{ map: (row) => ({ ...row }) },
				{ one: ({ session }: { session: SessionId }) => query(Maps).where((row) => eq(row.session, session)) },
			),
			notes: self.queries(
				notes,
				{ map: (row) => ({ ...row }) },
				{
					of: ({ session }: { session: SessionId }) =>
						query(Notes)
							.where((row) => eq(row.session, session))
							.orderBy((row) => row.at, "asc"),
				},
			),
			putMap: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(maps, row);
					return null;
				}, ctx),
			putNote: (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(notes, row);
					return null;
				}, ctx),
			dropNote: (key, ctx) =>
				self.tx(async (tx) => {
					tx.delete(notes, key);
					return null;
				}, ctx),
			answer: ({ session, id, answer }, ctx) =>
				self.tx(async (tx) => {
					const note = await tx.get(notes, { session, id });
					if (note === undefined) return { found: false };
					tx.put(notes, { ...note, answer });
					return { found: true };
				}, ctx),
		};
	});

	host.serve(
		MapView,
		({ session }, principal, _admitted, self) => {
			const store = self.get(Store, {});
			const runtime = self.registry(ServerRuntime);
			const drawnRows = self.liveQuery(store.maps.one, { session }, { first: 1 });
			const drawn = self.derive([drawnRows], ([{ rows }]) => {
				const [row] = rows;
				return row === undefined ? null : parsed<Drawn | null>(row.drawn, null);
			});
			const notes = self.derive(
				[self.liveQuery(store.notes.of, { session }, { first: 500 })],
				([{ rows }]): Note[] =>
					rows.map(({ id, on, text, by, at, answer }) => ({
						id,
						on: parsed<Target>(on, { box: "", to: "", path: "", line: 0, quote: "" }),
						text,
						by,
						at,
						answer,
					})),
			);
			return {
				drawn,
				notes,
				ask: async ({ on, text }, ctx) => {
					if (principal.kind !== "person") throw forbidden("diffmap: only a person asks");
					const id = `n${Date.now().toString(36)}`;
					const about = aboutOf(on, drawn.value ?? null);
					await store.putNote(
						{ session, id, on: JSON.stringify(on), text, by: principal.name, at: Date.now(), answer: "" },
						ctx,
					);
					await runtime.value.host.root(
						async (root) =>
							(await root.get(SessionControl, { session })).send(
								{
									text: noteText(id, about, on, text),
									author: { kind: "person", person: principal.person, name: principal.name },
									entry: { kind: NoteEntry.kind, data: { note: id, about, text } },
									requestId: `diffmap:${id}`,
									whenBusy: "followUp",
								},
								root,
							),
						ctx,
					);
					return null;
				},
				forget: ({ note }, ctx) => store.dropNote({ session, id: note }, ctx),
				say: async ({ text }, ctx) => {
					if (principal.kind !== "person") throw forbidden("diffmap: only a person asks");
					await runtime.value.host.root(
						async (root) =>
							(await root.get(SessionControl, { session })).send(
								{
									text,
									author: { kind: "person", person: principal.person, name: principal.name },
									requestId: `diffmap:say:${Date.now().toString(36)}`,
									whenBusy: "followUp",
								},
								root,
							),
						ctx,
					);
					return null;
				},
			};
		},
		{
			// Whoever may write to the session's agent.
			admit: ({ session }, principal, self) =>
				self.derive([givesTo(self, session, callerOfPrincipal(principal))], ([answers]) =>
					principal.kind === "person" &&
					Object.values(answers).some(({ kind, ticks }) => kind === AgentKind.name && ticks.includes("send"))
						? allow({})
						: deny("diffmap: not yours to read"),
				),
		},
	);

	host.serve(
		AgentMap,
		({ session }, _principal, _admitted, self) => {
			const store = self.get(Store, {});
			return {
				draw: (drawn, ctx) => store.putMap({ session, drawn: JSON.stringify(drawn), at: drawn.at }, ctx),
				answer: ({ note, text }, ctx) => store.answer({ session, id: note, answer: text }, ctx),
			};
		},
		{
			admit: ({ session }, principal) =>
				constant(
					principal.kind === "worker" && principal.session === session
						? allow({})
						: deny("diffmap: only the session's own agent draws its map"),
				),
		},
	);
});
