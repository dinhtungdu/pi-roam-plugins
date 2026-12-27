// The session the page shows, whichever app draws it; `""`: none.
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { usePageView } from "@earendil-works/pi-roam/v1/web";

export function useShown(): string {
	const page = usePageView();
	const last = page.kind === "app" || page.kind === "target" ? page.path.at(-1) : undefined;
	return last?.kind === SessionWorkspace.name ? last.workspace : "";
}
