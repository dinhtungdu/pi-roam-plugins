// The row's own tools: the page's words to the clipboard, the page as a file, and Pi's own Share for it.
import { BACKGROUND_CONTEXT } from "@earendil-works/pi-roam/v1";
import {
	CheckIcon,
	DownloadIcon,
	ErrorIcon,
	GroupIcon,
	ManageDialog,
	useHeld,
	useHost,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { type ComponentProps, type ComponentType, useEffect, useEffectEvent, useRef, useState } from "react";
import { PageAsFile } from "./contract.ts";
import { CopyIcon } from "./icons.tsx";
import { messages } from "./messages.ts";
import type { Page, PageTool } from "./page-tools.ts";
import { wordsIn } from "./words.ts";

/** How long what became of a press is said. */
const SAID = 1_500;
const READ = ["can"] as const;

type Said = { readonly id: "copy" | "download"; readonly well: boolean };

export function CopyAndDownload({ page, onButtons }: ComponentProps<PageTool>) {
	const { t } = useMessages(messages);
	const host = useHost();
	const hold = useHeld(PageAsFile, { workspace: page.workspace, thing: page.thing }, READ);
	const can = hold.kind === "ready" && hold.held.data.can;
	const file = hold.kind === "ready" ? hold.held.plain : undefined;
	const [sharing, setSharing] = useState(false);
	const [said, setSaid] = useState<Said>();
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
	useEffect(() => () => clearTimeout(timer.current), []);
	const say = (now: Said) => {
		setSaid(now);
		clearTimeout(timer.current);
		timer.current = setTimeout(() => setSaid(undefined), SAID);
	};
	const copy = useEffectEvent(() => void copied(page).then((well) => say({ id: "copy", well })));
	const download = useEffectEvent(async () => {
		try {
			const read = await host.root(async (ctx) => (await file?.read({}, ctx)) ?? null, BACKGROUND_CONTEXT);
			if (read === null) return say({ id: "download", well: false });
			save(read);
			say({ id: "download", well: true });
		} catch {
			say({ id: "download", well: false });
		}
	});
	useEffect(() => {
		const looks = (id: Said["id"], Icon: ComponentType, label: string) =>
			said?.id !== id
				? { Icon, label }
				: said.well
					? { Icon: CheckIcon, label: id === "copy" ? t("copied") : label }
					: { Icon: ErrorIcon, label: t("notNow") };
		onButtons([
			{ id: "copy", place: "row", onPress: () => copy(), ...looks("copy", CopyIcon, t("copy")) },
			...(can
				? [
						{
							id: "download",
							place: "row",
							onPress: () => void download(),
							...looks("download", DownloadIcon, t("download")),
						} as const,
					]
				: []),
			{ id: "share", place: "more", label: t("share"), Icon: GroupIcon, onPress: () => setSharing(true) },
		]);
	}, [onButtons, said, can, t]);
	return sharing ? (
		<ManageDialog onClose={() => setSharing(false)} thing={page.thing} workspace={page.workspace} />
	) : null;
}

/** Whether the page's words are on the clipboard now. The copy begins in the press itself: Safari allows none later. */
async function copied(page: Page): Promise<boolean> {
	const words = wordsIn(page);
	try {
		if (typeof ClipboardItem === "function" && navigator.clipboard?.write !== undefined) {
			const text = words.then((all) => new Blob([all], { type: "text/plain" }));
			await navigator.clipboard.write([new ClipboardItem({ "text/plain": text })]);
		} else await navigator.clipboard.writeText(await words);
		return true;
	} catch {
		return false;
	}
}

function save({ name, type, text }: { readonly name: string; readonly type: string; readonly text: string }): void {
	const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
	const link = document.createElement("a");
	link.href = url;
	link.download = name;
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
