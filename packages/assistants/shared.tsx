// What is shared to the Android app from another app (`apps/android`) goes to Alfred: his popup opens with it in his message box,
// not sent. The app keeps it until the page takes it, also when the page is still loading.
import { useEffect } from "react";
import { askHim } from "./quote.tsx";

interface Shared {
	text?: string;
	files?: { name: string; mime: string; data: string }[];
}
const app = () => (globalThis as { PiRoamApp?: { shared?(): string } }).PiRoamApp;
/** His popup can be opened once his face is on the page: until then it is tried again, for this long. */
const TRIES = 60;
const EVERY_MS = 250;

function take(): void {
	const json = app()?.shared?.();
	if (!json) return;
	const shared = JSON.parse(json) as Shared;
	const files = (shared.files ?? []).map(
		(file) =>
			new File([Uint8Array.from(atob(file.data), (char) => char.charCodeAt(0))], file.name, { type: file.mime }),
	);
	const quote = shared.text ? `${shared.text}\n\n` : "";
	let tries = 0;
	const give = () => askHim(quote, files) || (++tries < TRIES && setTimeout(give, EVERY_MS));
	give();
}

/** On the page while Assistants is: takes what was shared before it came and as it comes. */
export function Shares(): null {
	useEffect(() => {
		take();
		addEventListener("piroamshare", take);
		return () => removeEventListener("piroamshare", take);
	}, []);
	return null;
}
