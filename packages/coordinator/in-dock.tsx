// This app's icon in a phone's bar, where Studio has it: thin, as all of them there.
import { CoordinatorApp } from "./contract.ts";
import { dockIcon } from "./dock-icon.ts";

/** One, and the threads that hang on it. */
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
		<circle cx="12" cy="5.800" r="2.600" />
		<circle cx="5.800" cy="17.800" r="2.600" />
		<circle cx="18.200" cy="17.800" r="2.600" />
		<path d="M10.700 8.100 7.100 15.500M13.300 8.100l3.600 7.400M8.400 17.800h7.200" />
	</svg>
);

export const IN_DOCK = dockIcon(CoordinatorApp, Icon);
