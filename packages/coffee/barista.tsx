// The barista on Coffee's screens: **Ask** opens his chat over the screen (Assistants' `AskAssistant`), with what is on screen
// in his message box; **Add from a link or words** makes a bean he fills in. Without Assistants, Ask draws nothing.
import { Button, Field as ElanorField, Input } from "@earendil-works/elanor-react";
import { ErrorLine, useAction } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { AskAssistant } from "./ask.ts";
import styles from "./coffee.module.css";
import type { Held } from "./parts.tsx";

/** Ask, with `context`: what Tung is looking at, in a line or two. */
export function AskBarista({ context }: { readonly context: string }) {
	return (
		<AskAssistant session={undefined}>
			{(ask, him) => (
				<div className={styles.askRow}>
					<Button
						hierarchy="secondary"
						iconStart={him.face}
						onClick={() => ask(`From the Coffee app, I'm looking at: ${context}\n\n`)}
					>
						{`Ask ${him.name}`}
					</Button>
				</div>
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
