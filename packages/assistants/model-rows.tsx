// His model, chosen in his settings sheet (`permissions.tsx`) with Pi's own picker: his main conversation's model, and his
// session's for the conversations it starts after a handoff. Here instead of under his message box, where a list opened
// from the popup lies behind it on a phone.
import { sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { ConversationChoice } from "@earendil-works/pi-roam/v1/sessions";
import { ErrorLine, RowList, useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { ModelPicker, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { useMainConversation, useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";

const NO_READ = [] as const;
const CHOICE = ["model"] as const;

export function ModelRows({ session }: { readonly session: string }) {
	const id = sessionOf(session as unknown as WorkspaceId);
	const main = useMainConversation(id);
	const conversation = main.kind === "ready" ? main.main : undefined;
	const agent = useSessionAgent(id, NO_READ);
	const configure = agent.kind === "ready" ? agent.held.can.configure : undefined;
	const choice = useHeld(
		ConversationChoice,
		conversation === undefined ? undefined : { session: id, conversation },
		CHOICE,
	);
	const offered = useSessionModels(id, "own");
	const action = useAction(agent.kind === "ready" ? agent.held : undefined);
	const choose = (model: ModelChoice | null) =>
		void action.overlap(async (ctx) => {
			if (configure === undefined) return;
			await configure.setModel({ conversation, model }, ctx);
			await configure.setModel({ model }, ctx);
		});
	return (
		<>
			<RowList data={{ "data-assistant-model": "" }}>
				<ModelPicker
					models={offered.kind === "ready" ? offered.rows : undefined}
					onChange={configure === undefined ? undefined : choose}
					value={choice.kind === "ready" ? choice.held.data.model : null}
					variant="rows"
				/>
			</RowList>
			<ErrorLine
				text={
					action.error ??
					(offered.kind === "failed" ? offered.error : offered.kind === "unavailable" ? offered.why : undefined)
				}
			/>
		</>
	);
}
