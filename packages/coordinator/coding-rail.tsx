// Coordinators have an app of their own, so Coding's sidebar doesn't list them and their threads a second time. It has no
// setting for that, but draws a kind's rows with the icon the kind's plugin gives; this one marks its row, and the style
// takes the marked item out.
import type { CodingRailRow } from "@earendil-works/pi-roam/v1/web/coding";
import styles from "./app.module.css";
import { CoordinatedWorkspace } from "./contract.ts";

function HiddenRow() {
	return <span className={styles.railHidden} />;
}

export const COORDINATOR_RAIL_ROW: CodingRailRow = { kind: CoordinatedWorkspace.name, icon: HiddenRow };
