// A hold that isn't ready, as every screen here says it: nothing while it loads, a line once that takes long (the
// server's side may not be running at all), "Not available" where it is refused or gone, its words where it failed.

import { ErrorLine, NotAvailable, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import styles from "./app.module.css";
import { messages } from "./messages.ts";

/** A hold's answer before it is ready, or instead. */
export type NotReady =
	| { readonly kind: "loading" }
	| { readonly kind: "unavailable" }
	| { readonly kind: "failed"; readonly error: string };

/** What `hold` says (see the file's head). */
export function HoldState({ hold }: { readonly hold: NotReady }) {
	switch (hold.kind) {
		case "loading":
			return <Loading />;
		case "unavailable":
			return <NotAvailable />;
		case "failed":
			return <ErrorLine text={hold.error} />;
	}
}

/** How long a screen may load before it says so. */
const LONG_MS = 4_000;

/** Nothing at first, then that it takes long and where to look. */
function Loading() {
	const { t } = useMessages(messages);
	const [long, setLong] = useState(false);
	useEffect(() => {
		const timer = setTimeout(() => setLong(true), LONG_MS);
		return () => clearTimeout(timer);
	}, []);
	return long ? (
		<output className={styles.words} data-coordinator-loading="">
			{t("loadingLong")}
		</output>
	) : null;
}
