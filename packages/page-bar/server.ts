// An open page as a file: read by the server for whoever may open it, as a person's own page has a widget only in its frame.
import { allow, constant, contribute, defineFacet, deny, forbidden } from "@earendil-works/pi-roam/v1";
import { WidgetKind } from "@earendil-works/pi-roam/v1/html-widgets";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { callerOfPrincipal, givesTo, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { PageFiles } from "./contract.server.ts";
import { PageAsFile } from "./contract.ts";
import { pageBarPlugin } from "./plugin.ts";

const NOT_YOURS = deny("page-bar: only for a person who may open it");

export default defineFacet((host) => {
	host.serve(PageFiles, { compose: (table) => table.map(({ value }) => value) });
	contribute(host, pageBarPlugin.id("widget-file"), (self) => {
		self.contribute(PageFiles, {
			kind: WidgetKind.name,
			ending: "html",
			type: "text/html",
			text: async ({ workspace, thing }, ctx) => {
				const widget = await ctx.get(WidgetKind.contract, { workspace, thing });
				if (widget.readVersion === undefined) throw forbidden("page-bar: the page can't be read");
				return (await widget.readVersion({}, ctx)).html;
			},
		});
	});
	// Apart from the one before: of two in one the last alone counts.
	contribute(host, pageBarPlugin.id("document-file"), (self) => {
		self.contribute(PageFiles, {
			kind: DocumentKind.name,
			ending: "md",
			type: "text/markdown",
			text: async ({ workspace, thing }, ctx) => {
				const document = await ctx.get(DocumentKind.contract, { workspace, thing });
				if (document.readText === undefined) throw forbidden("page-bar: the document can't be read");
				return (await document.readText({}, ctx)).markdown;
			},
		});
	});
	host.serve(
		PageAsFile,
		({ workspace, thing }, _principal, { kind, name }, self) => {
			const runtime = self.registry(ServerRuntime);
			const files = self.registry(PageFiles);
			return {
				can: self.derive([files], ([all]) => all.some((one) => one.kind === kind)),
				read: async (_args, ctx) => {
					const file = files.value.find((one) => one.kind === kind);
					if (file === undefined) return null;
					const text = await runtime.value.host.root((server) => file.text({ workspace, thing }, server), ctx);
					const called = name.replace(/[/\\:*?"<>|]+/g, "-").trim() || "page";
					return { name: `${called}.${file.ending}`, type: file.type, text };
				},
			};
		},
		{
			admit: ({ workspace, thing }, principal, self) => {
				const caller = callerOfPrincipal(principal);
				if (caller.kind !== "person") return constant(NOT_YOURS);
				return self.derive([givesTo(self, workspace, caller)], ([gives]) => {
					const of = Object.hasOwn(gives, thing) ? gives[thing] : undefined;
					return of === undefined ? NOT_YOURS : allow({ kind: of.kind, name: of.name });
				});
			},
		},
	);
});
