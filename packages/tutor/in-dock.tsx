// This app's icon in a phone's bar, where Studio has it: thin, as all of them there.
import { TutorApp } from "./contract.ts";
import { dockIcon } from "./dock-icon.ts";

/** An open book. */
const Icon = () => (
	<svg
		aria-hidden="true"
		fill="none"
		stroke="currentColor"
		strokeLinecap="round"
		strokeLinejoin="round"
		strokeWidth="1.35"
		viewBox="0 0 24 24"
	>
		<path d="M12 6.800C10 5.200 7 4.700 3.500 4.900v12.900c3.500-.2 6.500.3 8.500 1.900 2-1.600 5-2.100 8.500-1.900V4.900C17 4.700 14 5.200 12 6.800zM12 6.800v12.900" />
	</svg>
);

export const IN_DOCK = dockIcon(TutorApp, Icon);
