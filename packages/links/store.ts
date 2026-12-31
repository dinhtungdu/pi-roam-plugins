// Which things have a public link. Server code of this plugin only: it checks no caller.
import {
	EpochMs,
	epochNow,
	eq,
	type FacetHost,
	method,
	obj,
	type PiRoamPrincipal,
	queries,
	query,
	str,
	ThingId,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { linksPlugin } from "./plugin.ts";

const LINK = { thing: ThingId, workspace: WorkspaceId, token: str(), at: EpochMs };
const Link = obj(LINK);
const Links = linksPlugin.table("links", {
	version: 1,
	columns: LINK,
	key: ["thing"],
	indexes: { by_token: ["token"] },
});

export const LinkStore = linksPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		links: queries(Link, { ofThing: obj({ thing: ThingId }), ofToken: obj({ token: str() }) }),
		put: method(obj({ thing: ThingId, workspace: WorkspaceId, token: str() })),
		drop: method(obj({ thing: ThingId })),
	},
});

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(LinkStore, (_params, self) => {
		const table = self.table(Links);
		return {
			links: self.queries(
				table,
				{ map: (row) => row, reads: ["thing", "workspace", "token", "at"] },
				{
					ofThing: ({ thing }) => query(Links).where((row) => eq(row.thing, thing)),
					ofToken: ({ token }) => query(Links).where((row) => eq(row.token, token)),
				},
			),
			put: (link, ctx) =>
				self.tx(async (tx) => {
					tx.put(table, { ...link, at: epochNow() });
					return null;
				}, ctx),
			drop: (key, ctx) =>
				self.tx(async (tx) => {
					tx.delete(table, key);
					return null;
				}, ctx),
		};
	});
}
