// The Scratch app: a field that takes what is pasted, typed or picked, and the list under it, newest first. A press on a row
// copies it (a file: downloads it); "…" unfolds the rest. Deleted shows Undo for seven seconds (docs/look.md, "Done").
import { PAGE_SIGN_IN_STORAGE, SIGN_IN_STORAGE } from "@earendil-works/pi-roam/v1";
import {
	type AppProps,
	ErrorLine,
	useAction,
	useHeld,
	useMessages,
	useNarrowViewport,
} from "@earendil-works/pi-roam/v1/web";
import { TitleBarTitle, useSharedPhoneBar } from "@earendil-works/pi-roam/v1/web/chrome";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { endOf, FILE_PATH, type Item, MAX_FILE, MyScratch } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./scratch.module.css";

const READ = ["items"] as const;
/** The translator `useMessages(messages)` gives. */
const useSay = () => useMessages(messages).t;
type Say = ReturnType<typeof useSay>;

/** The device this page runs on, as the list names where an item came from. */
const DEVICE = (() => {
	const agent = navigator.userAgent;
	if (/iPhone|iPad/.test(agent)) return "iPhone";
	if (/Android/.test(agent)) return "Android";
	if (/Mac/.test(agent)) return "Mac";
	return "Computer";
})();

/** The Android app's (`apps/android`, `PiRoamApp.paste`): what is copied, read without the web view's leave. */
type Pasted = { text?: string; files?: { name: string; mime: string; data: string }[] };
const app = () => (globalThis as { PiRoamApp?: { paste?(): string } }).PiRoamApp;

/** The page's sign-in, for what goes by `fetch`: Pi keeps it in storage, not in a cookie. */
const signedIn = (): HeadersInit => {
	const token = sessionStorage.getItem(PAGE_SIGN_IN_STORAGE) ?? localStorage.getItem(SIGN_IN_STORAGE);
	return token === null ? {} : { Authorization: `Bearer ${token}` };
};

const isLink = (text: string) => /^https?:\/\/\S+$/.test(text.trim());
const sizeOf = (bytes: number) =>
	bytes < 1024
		? `${bytes} B`
		: bytes < 1024 * 1024
			? `${Math.round(bytes / 1024)} KB`
			: `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export function ScratchAppView(_props: AppProps) {
	const t = useSay();
	const hold = useHeld(MyScratch, {}, READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const action = useAction(held?.plain);
	const [text, setText] = useState("");
	const [secret, setSecret] = useState(false);
	const [error, setError] = useState<string>();
	const [note, setNote] = useState<{ text: string; undo?: string }>();
	const [, tick] = useState(0);
	const field = useRef<HTMLTextAreaElement>(null);
	const picker = useRef<HTMLInputElement>(null);

	// The quiet line under each item says how long it has left: once a minute is enough.
	useEffect(() => {
		const timer = setInterval(() => tick((n) => n + 1), 60_000);
		return () => clearInterval(timer);
	}, []);
	useEffect(() => {
		if (note === undefined) return;
		const timer = setTimeout(() => setNote(undefined), note.undo === undefined ? 1600 : 7000);
		return () => clearTimeout(timer);
	}, [note]);

	const addText = async (value: string, hidden: boolean) => {
		if (held === undefined || value.trim() === "") return false;
		const done = await action.overlap((ctx) => held.plain.add({ text: value, secret: hidden, from: DEVICE }, ctx));
		return done.kind === "done";
	};
	const addFile = async (file: File) => {
		setError(undefined);
		if (file.size > MAX_FILE) return setError(t("tooLarge", file.name, sizeOf(file.size)));
		const query = new URLSearchParams({ name: file.name || "File", from: DEVICE });
		const answer = await fetch(`${FILE_PATH}?${query}`, {
			method: "POST",
			body: file,
			headers: { ...signedIn(), "Content-Type": file.type || "application/octet-stream" },
		}).catch(() => undefined);
		if (answer?.ok !== true) return setError(t("sendFailed"));
		setNote({ text: t("pasted") });
	};
	// Each way of reading what is copied on its own, the first that gives something winning: the Android app's (no leave
	// asked), then the browser's text (Chrome asks once; Safari shows its Paste bubble), then its pictures.
	const paste = async () => {
		setError(undefined);
		const got = (await attempt(readApp)) ?? (await attempt(readText)) ?? (await attempt(readFiles));
		if (got === undefined) {
			field.current?.focus();
			return setNote({ text: t("holdToPaste") });
		}
		for (const file of got.files) await addFile(file);
		if (got.files.length > 0) return;
		if (got.text.trim() === "") return setNote({ text: t("clipboardEmpty") });
		if (await addText(got.text, secret)) setSecret(false);
		setNote({ text: t("pasted") });
	};
	const submit = async () => {
		if (text.trim() === "") return;
		if (await addText(text, secret)) {
			setText("");
			setSecret(false);
		}
	};

	// ⌘V or Ctrl+V anywhere outside the field adds what is copied at once.
	useEffect(() => {
		const pasted = (event: ClipboardEvent) => {
			if (event.target === field.current || held === undefined) return;
			const target = event.target as HTMLElement | null;
			if (target?.closest("input, textarea, [contenteditable]")) return;
			const files = [...(event.clipboardData?.files ?? [])];
			const value = event.clipboardData?.getData("text/plain") ?? "";
			if (files.length === 0 && value === "") return;
			event.preventDefault();
			for (const file of files) void addFile(file);
			if (files.length === 0) void addText(value, false).then(() => setNote({ text: t("pasted") }));
		};
		document.addEventListener("paste", pasted);
		return () => document.removeEventListener("paste", pasted);
	});

	const [dragging, setDragging] = useState(false);
	// On a phone the page's name is in Pi's bar, as Tutor's and Coordinator's are; a bar shared with a host shows none.
	const shared = useSharedPhoneBar();
	const inBar = useNarrowViewport() && !shared;
	if (hold.kind === "failed") return <ErrorLine text={hold.error} />;
	const items = held?.data.items ?? [];

	return (
		// A file dropped anywhere on the page is added; the field and the picker are the ways for a keyboard.
		// biome-ignore lint/a11y/noStaticElementInteractions: dropping is a pointer's alone
		<div
			className={styles.page}
			data-tung-scratch=""
			onDragLeave={(event) => event.currentTarget === event.target && setDragging(false)}
			onDragOver={(event) => {
				event.preventDefault();
				setDragging(true);
			}}
			onDrop={(event) => {
				event.preventDefault();
				setDragging(false);
				for (const file of event.dataTransfer.files) void addFile(file);
			}}
		>
			{inBar ? (
				<TitleBarTitle title={<span className={styles.inBar}>{t("app")}</span>} />
			) : (
				<h1 className={styles.name}>{t("app")}</h1>
			)}
			<div className={styles.composer} data-dragging={dragging || undefined}>
				<textarea
					className={styles.field}
					data-secret={secret || undefined}
					onChange={(event) => setText(event.target.value)}
					onKeyDown={(event) => {
						if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void submit();
					}}
					onPaste={(event) => {
						const [file] = event.clipboardData.files;
						if (file === undefined) return;
						event.preventDefault();
						void addFile(file);
					}}
					placeholder={t("placeholder")}
					ref={field}
					rows={2}
					value={text}
				/>
				<div className={styles.tools}>
					<button
						aria-label={t("file")}
						className={styles.sign}
						onClick={() => picker.current?.click()}
						title={t("file")}
						type="button"
					>
						<Icon name="clip" />
					</button>
					<button
						aria-label={t("password")}
						aria-pressed={secret}
						className={styles.sign}
						data-on={secret || undefined}
						onClick={() => setSecret(!secret)}
						title={t("password")}
						type="button"
					>
						<Icon name="lock" />
					</button>
					<button
						aria-label={t("paste")}
						className={styles.sign}
						disabled={held === undefined}
						onClick={() => void paste()}
						title={t("paste")}
						type="button"
					>
						<Icon name="paste" />
					</button>
					<span className={styles.grow} />
					<button
						aria-label={t("add")}
						className={styles.send}
						disabled={held === undefined || text.trim() === ""}
						onClick={() => void submit()}
						title={t("add")}
						type="button"
					>
						<Icon name="send" />
					</button>
				</div>
				<input
					hidden
					multiple
					onChange={(event) => {
						for (const file of event.target.files ?? []) void addFile(file);
						event.target.value = "";
					}}
					ref={picker}
					type="file"
				/>
			</div>
			<ErrorLine text={error ?? action.error} />
			{held === undefined ? null : items.length === 0 ? (
				<p className={styles.empty}>{t("empty")}</p>
			) : (
				<div className={styles.list}>
					{items.map((item) => (
						<Row
							item={item}
							key={item.id}
							onCopied={() => setNote({ text: t("copied") })}
							onDeleted={() => {
								void action.overlap((ctx) => held.plain.remove({ id: item.id }, ctx));
								setNote({ text: t("deleted"), undo: item.id });
							}}
							onDownloading={() => setNote({ text: `${t("downloading")} ${item.name}` })}
							onEdit={(text) => void action.overlap((ctx) => held.plain.edit({ id: item.id, text }, ctx))}
							onPin={(pinned) => void action.overlap((ctx) => held.plain.pin({ id: item.id, pinned }, ctx))}
							t={t}
						/>
					))}
				</div>
			)}
			{note === undefined ? null : (
				<output className={styles.note}>
					<span className={styles.said}>{note.text}</span>
					{note.undo === undefined ? null : (
						<button
							className={styles.undo}
							onClick={() => {
								const id = note.undo as string;
								setNote(undefined);
								if (held !== undefined) void action.overlap((ctx) => held.plain.restore({ id }, ctx));
							}}
							type="button"
						>
							{t("undo")}
						</button>
					)}
				</output>
			)}
		</div>
	);
}

type Got = { text: string; files: File[] };

/** `read`'s answer, or `undefined` when it can't read or reads nothing. */
async function attempt(read: () => Got | undefined | Promise<Got | undefined>): Promise<Got | undefined> {
	try {
		const got = await read();
		return got !== undefined && (got.text.trim() !== "" || got.files.length > 0) ? got : undefined;
	} catch {
		return undefined;
	}
}

function readApp(): Got | undefined {
	const read = app()?.paste;
	if (typeof read !== "function") return undefined;
	const pasted = JSON.parse(read.call(app()) || "{}") as Pasted;
	const files = (pasted.files ?? []).map(
		({ name, mime, data }) => new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], name, { type: mime }),
	);
	return { text: pasted.text ?? "", files };
}

async function readText(): Promise<Got> {
	return { text: await navigator.clipboard.readText(), files: [] };
}

async function readFiles(): Promise<Got> {
	const files: File[] = [];
	for (const entry of await navigator.clipboard.read()) {
		const type = entry.types.find((each) => !each.startsWith("text/"));
		if (type === undefined) continue;
		files.push(new File([await entry.getType(type)], `Pasted.${type.split("/")[1] ?? "bin"}`, { type }));
	}
	return { text: "", files };
}

async function copy(text: string): Promise<void> {
	try {
		await navigator.clipboard.writeText(text);
	} catch {
		const area = document.createElement("textarea");
		area.value = text;
		document.body.append(area);
		area.select();
		document.execCommand("copy");
		area.remove();
	}
}

/** A file's bytes as a URL of this page's own, fetched signed in. */
async function fileUrl(item: Item, inline: boolean): Promise<string | undefined> {
	const answer = await fetch(`${FILE_PATH}/${item.id}${inline ? "?inline" : ""}`, { headers: signedIn() }).catch(
		() => undefined,
	);
	return answer?.ok === true ? URL.createObjectURL(await answer.blob()) : undefined;
}

function Row({
	item,
	onCopied,
	onDeleted,
	onDownloading,
	onEdit,
	onPin,
	t,
}: {
	readonly item: Item;
	readonly onCopied: () => void;
	readonly onDeleted: () => void;
	readonly onDownloading: () => void;
	readonly onEdit: (text: string) => void;
	readonly onPin: (pinned: boolean) => void;
	readonly t: Say;
}) {
	const [open, setOpen] = useState(false);
	/** The words while they are edited, in the row itself; `undefined` while they aren't. */
	const [editing, setEditing] = useState<string>();
	const [shown, setShown] = useState(false);
	const [whole, setWhole] = useState(false);
	const picture = item.kind === "file" && item.type.startsWith("image/");
	const [thumb, setThumb] = useState<string>();
	useEffect(() => {
		if (!picture) return;
		let url: string | undefined;
		void fileUrl(item, true).then((made) => {
			url = made;
			setThumb(made);
		});
		return () => {
			if (url !== undefined) URL.revokeObjectURL(url);
		};
	}, [item, picture]);

	const link = item.kind === "text" && isLink(item.text);
	const long = item.kind === "text" && !link && (item.text.length > 200 || item.text.split("\n").length > 3);
	const kind =
		item.kind === "secret" ? "lock" : picture ? "image" : item.kind === "file" ? "file" : link ? "link" : "text";
	const left = endOf(item) - Date.now();
	const minutes = Math.max(1, Math.round(left / 60_000));
	const facts = [
		item.from,
		item.kind === "file" ? sizeOf(item.size) : undefined,
		long ? t("characters", item.text.length.toLocaleString()) : undefined,
		item.pinned ? t("pinned") : minutes < 60 ? t("minutesLeft", minutes) : t("hoursLeft", Math.round(minutes / 60)),
	]
		.filter(Boolean)
		.join(" · ");

	const press = async () => {
		if (item.kind !== "file") {
			await copy(item.text);
			return onCopied();
		}
		const url = await fileUrl(item, false);
		if (url === undefined) return;
		const anchor = document.createElement("a");
		anchor.href = url;
		anchor.download = item.name;
		document.body.append(anchor);
		anchor.click();
		anchor.remove();
		setTimeout(() => URL.revokeObjectURL(url), 60_000);
		onDownloading();
	};

	let body: ReactNode;
	if (item.kind === "secret") body = <div className={styles.secret}>{shown ? item.text : "••••••••••"}</div>;
	else if (picture)
		body =
			thumb === undefined ? (
				<div className={styles.thumbSpace} />
			) : (
				<img alt={item.name} className={styles.thumb} src={thumb} />
			);
	else if (item.kind === "file") body = <div className={styles.text}>{item.name}</div>;
	else if (link) body = <div className={styles.link}>{item.text.trim()}</div>;
	else
		body = (
			<div className={styles.text} data-whole={whole || undefined}>
				{item.text}
			</div>
		);

	const acts: ReactNode[] = [];
	if (item.kind === "secret")
		acts.push(<Act icon="eye" key="show" label={shown ? t("hide") : t("show")} onPress={() => setShown(!shown)} />);
	if (long)
		acts.push(
			<Act icon="down" key="all" label={whole ? t("showLess") : t("showAll")} onPress={() => setWhole(!whole)} />,
		);
	if (link)
		acts.push(
			<Act
				icon="open"
				key="open"
				label={t("open")}
				onPress={() => window.open(item.text.trim(), "_blank", "noopener")}
			/>,
		);
	if (picture && thumb !== undefined)
		acts.push(
			<Act icon="open" key="open" label={t("open")} onPress={() => window.open(thumb, "_blank", "noopener")} />,
		);
	if (item.kind !== "file")
		acts.push(
			<Act
				icon="edit"
				key="edit"
				label={t("edit")}
				onPress={() => {
					setOpen(false);
					setEditing(item.text);
				}}
			/>,
		);
	if (item.kind !== "secret")
		acts.push(
			<Act icon="pin" key="pin" label={item.pinned ? t("unpin") : t("pin")} onPress={() => onPin(!item.pinned)} />,
		);
	acts.push(<Act danger icon="trash" key="delete" label={t("delete")} onPress={onDeleted} />);

	if (editing !== undefined) {
		const save = () => {
			if (editing.trim() !== "" && editing !== item.text) onEdit(editing);
			setEditing(undefined);
		};
		return (
			<div className={styles.row} data-editing="" data-tung-scratch-item={item.id}>
				<div className={styles.editing}>
					<span className={styles.icon}>
						<Icon name={kind} />
					</span>
					<div className={styles.body}>
						<textarea
							aria-label={t("edit")}
							className={styles.field}
							data-secret={item.kind === "secret" || undefined}
							onChange={(event) => setEditing(event.target.value)}
							onKeyDown={(event) => {
								if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) save();
								if (event.key === "Escape") setEditing(undefined);
							}}
							ref={(area) => area?.focus({ preventScroll: true })}
							value={editing}
						/>
						<div className={styles.editTools}>
							<button className={styles.act} onClick={() => setEditing(undefined)} type="button">
								{t("cancel")}
							</button>
							<button className={styles.main} onClick={save} type="button">
								{t("save")}
							</button>
						</div>
					</div>
				</div>
			</div>
		);
	}

	return (
		<div className={styles.row} data-tung-scratch-item={item.id}>
			<button className={styles.press} onClick={() => void press()} type="button">
				<span className={styles.icon}>
					<Icon name={kind} />
				</span>
				<span className={styles.body}>
					{body}
					<span className={styles.meta}>{facts}</span>
				</span>
			</button>
			<button
				aria-expanded={open}
				aria-label={t("more")}
				className={styles.more}
				onClick={() => setOpen(!open)}
				type="button"
			>
				<Icon name="dots" />
			</button>
			{open ? <div className={styles.acts}>{acts}</div> : null}
		</div>
	);
}

function Act({
	icon,
	label,
	onPress,
	danger,
}: {
	readonly icon: IconName;
	readonly label: string;
	readonly onPress: () => void;
	readonly danger?: boolean;
}) {
	return (
		<button className={styles.act} data-danger={danger || undefined} onClick={onPress} type="button">
			<Icon name={icon} />
			{label}
		</button>
	);
}

/** Thin lines, as Studio's icons: 24 by 24, 1.35 wide, round ends, no fill. */
const PATHS = {
	text: "M5 6h14M5 10h14M5 14h10M5 18h6",
	link: "M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1",
	lock: "M7 10.5h10a2 2 0 012 2v6a2 2 0 01-2 2H7a2 2 0 01-2-2v-6a2 2 0 012-2zM8 10.5V7.5a4 4 0 018 0v3",
	file: "M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8zM14 3v5h5",
	image: "M7 4h10a3 3 0 013 3v10a3 3 0 01-3 3H7a3 3 0 01-3-3V7a3 3 0 013-3zM20 15l-4.5-4.5L6 20M9 7.4a1.6 1.6 0 100 3.2 1.6 1.6 0 000-3.2z",
	clip: "M20 11.5l-7.8 7.8a5 5 0 01-7-7L13 4.5a3.3 3.3 0 014.7 4.7l-7.8 7.8a1.7 1.7 0 01-2.4-2.4L15 7.1",
	open: "M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 01-2 2H6a2 2 0 01-2-2V8a2 2 0 012-2h4",
	down: "M7 10l5 5 5-5",
	pin: "M9 4h6l-1 6 3 3H7l3-3zM12 13v7",
	eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5z",
	trash: "M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13",
	dots: "M6 12h.01M12 12h.01M18 12h.01",
	edit: "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4",
	paste: "M9 4.5h6v3H9zM9 6H7a2 2 0 00-2 2v11a2 2 0 002 2h10a2 2 0 002-2V8a2 2 0 00-2-2h-2M9 13h6M9 16.5h4",
	send: "M12 19V5M6 11l6-6 6 6",
} as const;
type IconName = keyof typeof PATHS;

export function Icon({ name }: { readonly name: IconName }) {
	return (
		<svg
			aria-hidden="true"
			className={styles.svg}
			fill="none"
			stroke="currentColor"
			strokeLinecap="round"
			strokeLinejoin="round"
			strokeWidth={name === "dots" ? 2.4 : 1.35}
			viewBox="0 0 24 24"
		>
			<path d={PATHS[name]} />
		</svg>
	);
}

export const ScratchIcon = () => <Icon name="clip" />;
