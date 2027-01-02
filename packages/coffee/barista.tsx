// James on Coffee's screens: his face in Pi's title bar, while Coffee is shown, opens his chat (Assistants' `AskAssistant`), with what the screen says
// of itself (`Says`) in his message box; **Add from a link or words** makes a bean he fills in. Without Assistants his face is
// not drawn.
import { Button, Field as ElanorField, IconButton, Input } from "@earendil-works/elanor-react";
import { ErrorLine, useAction } from "@earendil-works/pi-roam/v1/web";
import { createContext, useContext, useEffect, useState } from "react";
import { AskAssistant } from "./ask.ts";
import { BARISTA_ID } from "./barista.ts";
import styles from "./coffee.module.css";
import type { Held } from "./parts.tsx";

/** What the screen shows says this of itself: the current view, and where it puts its line. */
export const ScreenLine = createContext<{
	readonly view: unknown;
	readonly say: (view: unknown, line: string) => void;
}>({
	view: undefined,
	say: () => undefined,
});

/** Says what is on this screen in a line, for James: the numbers as they are now, ids to find the records by. */
export function Says({ line }: { readonly line: string }): null {
	const { view, say } = useContext(ScreenLine);
	useEffect(() => say(view, line), [view, line, say]);
	return null;
}

/** James's face, which Coffee puts in Pi's title bar while it is shown: his face shows how he is; a press asks him about `line`. */
export function JamesSpot({ line }: { readonly line: string }) {
	return (
		<AskAssistant assistant={BARISTA_ID} session={undefined}>
			{(ask, him) => (
				<IconButton
					aria-label={`Ask ${him.name}`}
					data-coffee-james=""
					hierarchy="tertiary"
					onClick={(event) => ask(`From the Coffee app, I'm looking at: ${line}\n\n`, event.currentTarget)}
					// The press would take the selection he is asked about.
					onPointerDown={(event) => event.preventDefault()}
					title={`Ask ${him.name}`}
				>
					{him.face}
				</IconButton>
			)}
		</AskAssistant>
	);
}

/** A roaster's link or a few words; the new bean opens as `go` says while he fills it in. */
export function AddFrom({ held, go }: { readonly held: Held; readonly go: (id: string) => void }) {
	const [text, setText] = useState("");
	const action = useAction(held.plain);
	const add = async () => {
		const given = text.trim();
		if (given === "") return;
		const done = await action.run((ctx) => held.plain.addFrom({ text: given }, ctx));
		if (done.kind === "done") {
			setText("");
			go(done.value.id);
		}
	};
	return (
		<form
			className={styles.askRow}
			onSubmit={(event) => {
				event.preventDefault();
				void add();
			}}
		>
			<ElanorField.Root>
				<ElanorField.Label>A roaster's link or a few words</ElanorField.Label>
				<Input onChange={(event) => setText(event.currentTarget.value)} value={text} />
			</ElanorField.Root>
			<Button disabled={text.trim() === ""} hierarchy="secondary" type="submit">
				Add
			</Button>
			<ErrorLine text={action.error} />
		</form>
	);
}
