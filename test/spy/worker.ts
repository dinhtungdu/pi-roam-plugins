// Keeps each request an agent makes of its model in the folder ORBS_FAKE names.
import { appendFileSync } from "node:fs";
import { contribute, defineFacet, plugin } from "@earendil-works/pi-roam/v1";
import { defineExtension, GenerationTask, hook } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins } from "@earendil-works/pi-roam/v1/worker/harness";

const spy = plugin("tung.orbs-spy");
export default defineFacet((host) => {
	contribute(host, spy.id("asked"), (part) => {
		part.contribute(HarnessPlugins, [
			defineExtension({
				name: spy.id("asked"),
				hooks: [
					hook(GenerationTask, {
						beforeRequest: async ({ messages }, api, context) => {
							const { instructions, ...rest } = (await api.agent(context)) as never as Record<string, unknown>;
							const line = JSON.stringify({ at: Date.now(), messages, instructions, agent: Object.keys(rest) });
							appendFileSync(`${process.env.ORBS_FAKE}/asked`, `${line}\n`);
							return undefined;
						},
					}),
				],
			}),
		]);
	});
});
