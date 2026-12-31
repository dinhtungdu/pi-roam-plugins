// Public links on the server: who may turn one on, and the address that answers anyone who has it with the thing's page as it is now.
import { randomBytes } from "node:crypto";
import {
	allow,
	type Ctx,
	constant,
	contribute,
	defineFacet,
	deny,
	forbidden,
	isChordError,
	type PiRoamPrincipal,
} from "@earendil-works/pi-roam/v1";
import { WidgetKind } from "@earendil-works/pi-roam/v1/html-widgets";
import {
	callerOfPrincipal,
	givesTo,
	Http,
	type HttpResponse,
	PublicAddresses,
	ServerRuntime,
} from "@earendil-works/pi-roam/v1/server";
import { type PublicView, PublicViews } from "./contract.server.ts";
import { PublicLink } from "./contract.ts";
import { linksPlugin } from "./plugin.ts";
import { HEADERS, publicPage } from "./public-page.ts";
import { LinkStore, serveStore } from "./store.ts";

const PATH = linksPlugin.route("page");
const GONE: HttpResponse = {
	kind: "html",
	status: 404,
	headers: HEADERS,
	body: `<!doctype html><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><title>Not available</title><p style="font:16px/1.5 system-ui;padding:24px">This page isn’t shared any more.</p>`,
};

export default defineFacet((host) => {
	serveStore(host);
	host.serve(PublicViews, { compose: (table) => table.map(({ value }) => value) });
	contribute(host, linksPlugin.id("views"), (self) => {
		self.contribute(PublicViews, {
			kind: WidgetKind.name,
			page: async ({ workspace, thing }, ctx) => {
				const widget = await ctx.get(WidgetKind.contract, { workspace, thing });
				if (widget.readVersion === undefined) throw forbidden("links: the widget can't be read");
				return (await widget.readVersion({}, ctx)).html;
			},
		});
	});
	host.serve(
		PublicLink,
		({ workspace, thing }, _principal, { kind }, self) => {
			const store = self.get(LinkStore, {});
			const rows = self.liveQuery(store.links.ofThing, { thing }, { first: 1 });
			const views = self.registry(PublicViews);
			const addresses = self.registry(PublicAddresses);
			return {
				can: self.derive([views], ([all]) => all.some((view) => view.kind === kind)),
				url: self.derive([rows, addresses], ([{ rows: found }, all]) => {
					const link = found[0];
					// A relay lets in only those signed in there: a stranger needs the Pi's own name.
					const origin = all.find((each) => each.kind === "host")?.origin ?? "";
					return link === undefined ? null : `${origin}${PATH}/${link.token}`;
				}),
				set: ({ on }, ctx) =>
					on
						? store.put({ thing, workspace, token: randomBytes(16).toString("base64url") }, ctx)
						: store.drop({ thing }, ctx),
			};
		},
		{
			admit: ({ workspace, thing }, principal, self) => {
				const caller = callerOfPrincipal(principal);
				// An agent never makes something public: a person presses that.
				if (caller.kind !== "person") return constant(NOT_YOURS);
				return self.derive([givesTo(self, workspace, caller)], ([gives]) => {
					const of = Object.hasOwn(gives, thing) ? gives[thing] : undefined;
					const place = Object.hasOwn(gives, workspace) ? gives[workspace] : undefined;
					return of !== undefined && place?.ticks.includes("share") === true
						? allow({ kind: of.kind })
						: NOT_YOURS;
				});
			},
		},
	);
	contribute(host, linksPlugin.id("pages"), (self) => {
		const runtime = self.registry(ServerRuntime);
		const views = self.registry(PublicViews);
		self.contribute(Http, {
			routes: {
				[`GET ${PATH}/:token`]: {
					public: true,
					handler: (request, ctx) =>
						runtime.value.host.root((server) => shown(request.params.token ?? "", views.value, server), ctx),
				},
			},
		});
	});
});

const NOT_YOURS = deny("links: only for a person who may share there");

/** The page behind `token`, as the server reads it now. */
async function shown(token: string, views: readonly PublicView[], ctx: Ctx<PiRoamPrincipal>): Promise<HttpResponse> {
	if (!/^[\w-]{22}$/.test(token)) return GONE;
	const link = (await (await ctx.get(LinkStore, {})).links.ofToken.page({ token }, 1, ctx)).items[0];
	if (link === undefined) return GONE;
	for (const view of views)
		try {
			return { kind: "html", headers: HEADERS, body: publicPage(await view.page(link, ctx)) };
		} catch (error) {
			// Deleted, moved away or of another kind: gone for whoever has the link.
			if (!isChordError(error)) throw error;
		}
	return GONE;
}
