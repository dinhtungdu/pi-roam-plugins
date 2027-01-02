// James on Coffee's screens: **Ask James** at the end of each screen's top row (the tabs, the back link) opens his chat (Assistants' `AskAssistant`), with what the screen says
// of itself (`Says`) in his message box; **Add from a link or words** makes a bean he fills in. Without Assistants his face is
// not drawn.
import { Button, Field as ElanorField, Input } from "@earendil-works/elanor-react";
import { ErrorLine, useAction } from "@earendil-works/pi-roam/v1/web";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { AskAssistant, type AskMention } from "./ask.ts";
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

/**
 * **Ask** with James's face after it, showing how he is (his name is the button's label for screen readers): a press puts a chip in his message box, his popup coming out of it:
 * the record the screen shows (`mention`), else the screen, `title` with `line`.
 */
export function AskJames({
	title,
	line,
	mention,
}: {
	readonly title: string;
	readonly line: string;
	readonly mention: AskMention | undefined;
}) {
	return (
		<AskAssistant assistant={BARISTA_ID} session={undefined}>
			{(ask, him) => (
				<Button
					aria-label={`Ask ${him.name}`}
					className={styles.askJames}
					data-coffee-james=""
					density="compact"
					hierarchy="secondary"
					iconEnd={him.face}
					onClick={(event) => ask(mention ?? { title, line: `In the Coffee app: ${line}` }, event.currentTarget)}
					// The press would take the selection he is asked about.
					onPointerDown={(event) => event.preventDefault()}
				>
					Ask
				</Button>
			)}
		</AskAssistant>
	);
}

/** Where a screen's top row ends: **Ask James** about the screen shown (the app gives it, `JamesAsk`). */
export const JamesAsk = createContext<ReactNode>(null);
export const JamesHere = () => useContext(JamesAsk);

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
