// The thin icons of a phone's bar for what is Pi's own (`dock-icon.ts`), by the app's id or that of what is no app (`globals.ts`).
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import type { ComponentType, ReactNode } from "react";
import { StudioHome } from "./plugin.ts";

const thin = (lines: ReactNode) => () => (
	<svg
		aria-hidden="true"
		fill="none"
		stroke="currentColor"
		strokeLinecap="round"
		strokeLinejoin="round"
		strokeWidth="1.35"
		viewBox="0 0 24 24"
	>
		{lines}
	</svg>
);

export const THIN: Readonly<Record<string, ComponentType>> = {
	/** Pi's mark, in outline. */
	[StudioHome]: thin(<path d="M4 4.500h11.500v7.200H11v3.600H8V19.500H4zM15.800 11.700H20v7.800h-4.200z" />),
	[CodingApp]: thin(
		<>
			<rect height="16" rx="4" width="17" x="3.5" y="4" />
			<path d="M9.700 9.300 7 12l2.700 2.700M14.300 9.300 17 12l-2.700 2.700" />
		</>,
	),
	inbox: thin(
		<path d="M3.500 13.500 6.200 6a2 2 0 0 1 1.900-1.300h7.800A2 2 0 0 1 17.800 6l2.700 7.500v3.800a2.200 2.200 0 0 1-2.200 2.200H5.700a2.200 2.200 0 0 1-2.200-2.200zM3.500 13.500h4.700c.4 1.700 1.900 2.700 3.800 2.700s3.400-1 3.800-2.700h4.700" />,
	),
};
