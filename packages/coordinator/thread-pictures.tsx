// The pictures a thread's answers showed (`picturesIn`), small under its row, each large in Elanor's viewer at a press. They
// come through Pi's Files, asked as whoever looks, from the machine the thread works on; one that isn't there, or that they
// may not see, is left out.

import { ImageViewer, type ImageViewerItem } from "@earendil-works/elanor-react";
import { isFullPath, lastName, resolvedPath, type SessionId } from "@earendil-works/pi-roam/v1";
import { Files } from "@earendil-works/pi-roam/v1/files";
import { useAction, useHeld, useMessages, useSheet } from "@earendil-works/pi-roam/v1/web";
import { useConversationLocation } from "@earendil-works/pi-roam/v1/web/sessions";
import { useEffect, useMemo, useState } from "react";
import styles from "./app.module.css";
import { messages } from "./messages.ts";

/** The most of a picture that is loaded for a small one, in bytes. */
const MOST = 12_000_000;
/** How many show; the others are in the thread. */
const SHOWN = 3;

const NO_READ = [] as const;
const SHEET = "thread-pictures";
/** Before its own size is known: a picture's usual shape. */
const USUAL = { width: 1600, height: 1000 };

export function ThreadPictures({ session, paths }: { readonly session: SessionId; readonly paths: readonly string[] }) {
	const { t } = useMessages(messages);
	const where = useConversationLocation(session, undefined);
	const at = where.kind === "ready" ? (where.chosen ?? undefined) : undefined;
	const hold = useHeld(Files, at === undefined ? undefined : { workspace: session, machine: at.machine }, NO_READ);
	const files = hold.kind === "ready" ? hold.held : undefined;
	const { overlap } = useAction(files);
	const [found, setFound] = useState<Readonly<Record<string, string>>>({});
	const [sizes, setSizes] = useState<Readonly<Record<string, typeof USUAL>>>({});
	const sheet = useSheet();
	const [handle] = useState(() => ImageViewer.createHandle<ImageViewerItem>());
	const folder = at?.folder;
	const wanted = paths.slice(0, SHOWN).join("\n");
	useEffect(() => {
		if (files === undefined || folder === undefined) return;
		let asked = true;
		for (const path of wanted.split("\n"))
			void overlap(async (ctx) => {
				const named = isFullPath(path) ? resolvedPath(path, "") : resolvedPath(folder, path);
				if (named === undefined) return undefined;
				const { kind, size, path: full } = await files.plain.info({ path: named }, ctx);
				if (kind !== "file" || size > MOST) return undefined;
				return (await files.plain.download({ path: full, lasts: "day" }, ctx)).url;
			}).then((said) => {
				const src = said.kind === "done" ? said.value : undefined;
				if (asked && src !== undefined) setFound((now) => ({ ...now, [path]: src }));
			});
		return () => {
			asked = false;
		};
	}, [files, folder, wanted, overlap]);
	const pictures = useMemo(
		() =>
			wanted.split("\n").flatMap((path): ImageViewerItem[] => {
				const src = found[path];
				return src === undefined ? [] : [{ src, alt: lastName(path), ...(sizes[path] ?? USUAL) }];
			}),
		[wanted, found, sizes],
	);
	if (pictures.length === 0) return null;
	const pathOf = (src: string) => Object.keys(found).find((path) => found[path] === src);
	return (
		<div className={styles.pictures} data-coordinator-thread-pictures={pictures.length}>
			{pictures.map(({ src, alt }, index) => (
				<ImageViewer.Trigger
					aria-label={alt}
					className={styles.picture}
					handle={handle}
					index={index}
					key={src}
					pictures={pictures}
				>
					<img
						alt=""
						decoding="async"
						loading="lazy"
						onLoad={({ currentTarget: { naturalWidth: width, naturalHeight: height } }) => {
							const path = pathOf(src);
							if (path !== undefined) setSizes((now) => ({ ...now, [path]: { width, height } }));
						}}
						src={src}
					/>
				</ImageViewer.Trigger>
			))}
			<ImageViewer.Root
				handle={handle}
				onOpenChange={(open) => (open ? sheet.open(`${SHEET}-${session}`) : sheet.close())}
				open={sheet.isOpen(`${SHEET}-${session}`)}
			>
				<ImageViewer.Popup data-coordinator-picture="" label={(index) => pictures[index]?.alt ?? ""}>
					<ImageViewer.Picture />
					<ImageViewer.Close aria-label={t("closePicture")} />
					<ImageViewer.Previous aria-label={t("previousPicture")} />
					<ImageViewer.Next aria-label={t("nextPicture")} />
				</ImageViewer.Popup>
			</ImageViewer.Root>
		</div>
	);
}
