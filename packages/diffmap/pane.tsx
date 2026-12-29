// The Diff map beside a session: the change as layers of parts with what calls what, a flow walked step by step, each part's
// code, and notes on any of it that go to the agent and come back answered.
import { Markdown } from "@earendil-works/elanor-markdown/react";
import { Button, HighlightedCode, SegmentedControl, TextArea } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import {
	ChatBubbleIcon,
	ChevronLeftIcon,
	ChevronRightIcon,
	codeLanguage,
	ErrorLine,
	useAction,
	useCodeColors,
	useHeld,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Drawn, FilePatch, Note, Target } from "./contract.ts";
import { MapView } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./pane.module.css";

const READ = ["drawn", "notes"] as const;
type Tab = "map" | "flows" | "notes";
type Ask = (on: Target, text: string) => Promise<boolean>;
const NOWHERE: Target = { box: "", to: "", path: "", line: 0, quote: "" };
const same = (a: Target, b: Target) => a.box === b.box && a.to === b.to && a.path === b.path && a.line === b.line;

export function MapPane({ session }: { readonly session: SessionId }) {
	const { t } = useMessages(messages);
	const hold = useHeld(MapView, { session }, READ);
	const view = hold.kind === "ready" ? hold.held.plain : undefined;
	const action = useAction(view);
	if (hold.kind !== "ready" || view === undefined) return null;
	const { drawn, notes } = hold.held.data;
	const say = (text: string) => void action.run((ctx) => view.say({ text }, ctx));
	const ask: Ask = async (on, text) => (await action.run((ctx) => view.ask({ on, text }, ctx))).kind === "done";
	const forget = (note: string) => void action.run((ctx) => view.forget({ note }, ctx));
	if (drawn === null)
		return (
			<div className={styles.empty} data-diffmap-empty="">
				<p>{t("empty")}</p>
				<Button hierarchy="primary" onClick={() => say(t("drawAsk"))} pending={action.pending}>
					{t("drawOne")}
				</Button>
				<ErrorLine text={action.error} />
			</div>
		);
	return (
		<Drawing
			ask={ask}
			drawn={drawn}
			error={action.error}
			forget={forget}
			notes={notes}
			redraw={() => say(t("redrawAsk"))}
		/>
	);
}

type DrawingProps = {
	readonly drawn: Drawn;
	readonly notes: readonly Note[];
	readonly ask: Ask;
	readonly forget: (note: string) => void;
	readonly redraw: () => void;
	readonly error: string | undefined;
};

function Drawing({ drawn, notes, ask, forget, redraw, error }: DrawingProps) {
	const { t } = useMessages(messages);
	const { map, files } = drawn;
	const [tab, setTab] = useState<Tab>("map");
	const [box, setBox] = useState<string>();
	const [walk, setWalk] = useState<{ flow: number; step: number }>();
	const scroller = useRef<HTMLDivElement>(null);
	const byPath = useMemo(() => new Map(files.map((file) => [file.path, file])), [files]);
	const added = files.reduce((sum, file) => sum + file.added, 0);
	const removed = files.reduce((sum, file) => sum + file.removed, 0);
	const open = (id: string) => {
		setBox(id);
		scroller.current?.scrollTo({ top: 0 });
	};
	const opened = map.boxes.find((each) => each.id === box);
	const flow = walk === undefined ? undefined : map.flows[walk.flow];
	const step = walk === undefined ? undefined : flow?.steps[walk.step];
	const ofBox = (id: string) => notes.filter((note) => note.on.box === id && note.on.path === "" && note.on.to === "");

	if (opened !== undefined)
		return (
			<div className={styles.pane} data-diffmap-box={opened.id} ref={scroller}>
				<div className={styles.bar}>
					<button className={styles.back} onClick={() => setBox(undefined)} type="button">
						<ChevronLeftIcon />
						<span>{map.title}</span>
					</button>
				</div>
				<BoxView
					ask={ask}
					box={opened}
					byPath={byPath}
					drawn={drawn}
					forget={forget}
					notes={notes}
					onBox={open}
					ownNotes={ofBox(opened.id)}
				/>
				<ErrorLine text={error} />
			</div>
		);

	return (
		<div className={styles.pane} data-diffmap="" ref={scroller}>
			<header className={styles.head}>
				<h2 className={styles.title}>{map.title}</h2>
				<Summary text={map.summary} />
				<p className={styles.meta}>
					<span className={styles.metaWords}>
						<Counts added={added} removed={removed} />
						{` · ${t("files", files.length)} · ${t("since", drawn.base)}`}
					</span>
					<button className={styles.link} onClick={redraw} type="button">
						{t("redraw")}
					</button>
				</p>
				{map.flows.length === 0 || walk !== undefined ? null : (
					<Button
						className={styles.start}
						hierarchy="primary"
						onClick={() => {
							setTab("flows");
							setWalk({ flow: 0, step: 0 });
						}}
					>
						{t("walkThrough")}
					</Button>
				)}
			</header>
			<SegmentedControl.Root<Tab>
				aria-label={t("title")}
				className={styles.tabs}
				onValueChange={([next]) => {
					if (next === undefined) return;
					setTab(next);
					if (next !== "flows") setWalk(undefined);
				}}
				value={[tab]}
			>
				<SegmentedControl.Item value="map">{t("map")}</SegmentedControl.Item>
				<SegmentedControl.Item value="flows">{t("flows")}</SegmentedControl.Item>
				<SegmentedControl.Item value="notes">
					{notes.length === 0 ? t("notes") : `${t("notes")} ${notes.length}`}
				</SegmentedControl.Item>
			</SegmentedControl.Root>

			{tab === "notes" ? (
				<NotesList drawn={drawn} forget={forget} notes={notes} onBox={open} />
			) : tab === "flows" && walk === undefined ? (
				<FlowList drawn={drawn} onWalk={(index) => setWalk({ flow: index, step: 0 })} />
			) : (
				<>
					<Layers
						byPath={byPath}
						drawn={drawn}
						lit={step?.box}
						onBox={open}
						steps={flow?.steps.map((each) => each.box)}
					/>
					{tab === "map" ? <MapNotes ask={ask} forget={forget} notes={notes} /> : null}
				</>
			)}
			{flow !== undefined && step !== undefined && walk !== undefined ? (
				<div className={styles.walk} data-diffmap-walk={walk.step}>
					<p className={styles.walkHead}>
						{flow.name} · {t("step", walk.step + 1, flow.steps.length)}
					</p>
					<p className={styles.walkText}>{step.text}</p>
					<div className={styles.walkActs}>
						<Button
							disabled={walk.step === 0}
							hierarchy="tertiary"
							onClick={() => setWalk({ ...walk, step: walk.step - 1 })}
						>
							{t("back")}
						</Button>
						<Button hierarchy="tertiary" onClick={() => open(step.box)}>
							{t("openCode")}
						</Button>
						<span className={styles.grow} />
						{walk.step + 1 < flow.steps.length ? (
							<Button hierarchy="primary" onClick={() => setWalk({ ...walk, step: walk.step + 1 })}>
								{t("next")}
							</Button>
						) : (
							<Button hierarchy="primary" onClick={() => setWalk(undefined)}>
								{t("done")}
							</Button>
						)}
					</div>
				</div>
			) : null}
			<ErrorLine text={error} />
		</div>
	);
}

function Summary({ text }: { readonly text: string }) {
	const [all, setAll] = useState(false);
	if (text === "") return null;
	return (
		<button className={`${styles.summary} ${all ? "" : styles.clamped}`} onClick={() => setAll(!all)} type="button">
			{text}
		</button>
	);
}

/** Added and removed lines, leaving out a side with none. */
function Counts({ added, removed }: { readonly added: number; readonly removed: number }) {
	return (
		<>
			{added === 0 && removed > 0 ? null : <span className={styles.added}>+{added.toLocaleString()}</span>}
			{added > 0 && removed > 0 ? " " : null}
			{removed === 0 ? null : <span className={styles.removed}>−{removed.toLocaleString()}</span>}
		</>
	);
}

type LayersProps = {
	readonly drawn: Drawn;
	readonly byPath: ReadonlyMap<string, FilePatch>;
	readonly onBox: (id: string) => void;
	/** The boxes of the flow being walked, in order, and the one of its current step. */
	readonly steps: readonly string[] | undefined;
	readonly lit: string | undefined;
};

/** The layers, each a row of its boxes, and the edges between them drawn over. */
function Layers({ drawn, byPath, onBox, steps, lit }: LayersProps) {
	const { map } = drawn;
	const area = useRef<HTMLDivElement>(null);
	const [hover, setHover] = useState<string>();
	const [lines, setLines] = useState<{ key: string; d: string; from: string; to: string }[]>([]);
	const [size, setSize] = useState({ width: 0, height: 0 });
	useLayoutEffect(() => {
		const root = area.current;
		if (root === null) return;
		const measure = () => {
			const at = root.getBoundingClientRect();
			const rect = (id: string) => root.querySelector(`[data-box="${CSS.escape(id)}"]`)?.getBoundingClientRect();
			setSize({ width: at.width, height: at.height });
			setLines(
				map.edges.flatMap((edge, index) => {
					const a = rect(edge.from);
					const b = rect(edge.to);
					if (a === undefined || b === undefined) return [];
					const down = b.top >= a.bottom - 1;
					const up = a.top >= b.bottom - 1;
					const x1 = a.left + a.width / 2 - at.left;
					const x2 = b.left + b.width / 2 - at.left;
					const y1 = (down ? a.bottom : up ? a.top : a.top + a.height / 2) - at.top;
					const y2 = (down ? b.top : up ? b.bottom : b.top + b.height / 2) - at.top;
					const bend = Math.max(Math.abs(y2 - y1) / 2, 16);
					const d =
						down || up
							? `M${x1},${y1} C${x1},${y1 + (down ? bend : -bend)} ${x2},${y2 - (down ? bend : -bend)} ${x2},${y2}`
							: `M${x1},${y1} C${x1},${y1 - 28} ${x2},${y2 - 28} ${x2},${y2}`;
					return [{ key: `${index}`, d, from: edge.from, to: edge.to }];
				}),
			);
		};
		measure();
		const watch = new ResizeObserver(measure);
		watch.observe(root);
		return () => watch.disconnect();
	}, [map]);
	const near = hover ?? lit;
	const order = new Map<string, number[]>();
	for (const [index, id] of (steps ?? []).entries()) order.set(id, [...(order.get(id) ?? []), index + 1]);
	const walkedEdge = (from: string, to: string) => steps?.some((id, index) => id === from && steps[index + 1] === to);
	return (
		<div className={styles.layers} data-walking={steps === undefined ? undefined : ""} ref={area}>
			<svg aria-hidden="true" className={styles.edges} height={size.height} width={size.width}>
				{lines.map((line) => (
					<path
						className={styles.edge}
						d={line.d}
						data-near={near !== undefined && (line.from === near || line.to === near) ? "" : undefined}
						data-walked={walkedEdge(line.from, line.to) ? "" : undefined}
						key={line.key}
					/>
				))}
			</svg>
			{map.layers.map((layer) => {
				const boxes = map.boxes.filter((box) => box.layer === layer.id);
				if (boxes.length === 0) return null;
				return (
					<section className={styles.layer} key={layer.id}>
						<p className={styles.layerName}>
							{layer.name}
							{layer.note === undefined || layer.note === "" ? null : (
								<span className={styles.layerNote}> · {layer.note}</span>
							)}
						</p>
						<div className={styles.boxes}>
							{boxes.map((box) => {
								const own = box.files.map((path) => byPath.get(path)).filter((file) => file !== undefined);
								const added = own.reduce((sum, file) => sum + file.added, 0);
								const removed = own.reduce((sum, file) => sum + file.removed, 0);
								const at = order.get(box.id);
								return (
									<button
										className={styles.box}
										data-box={box.id}
										data-dim={steps !== undefined && at === undefined ? "" : undefined}
										data-lit={lit === box.id ? "" : undefined}
										key={box.id}
										onClick={() => onBox(box.id)}
										onPointerEnter={() => setHover(box.id)}
										onPointerLeave={() => setHover(undefined)}
										type="button"
									>
										{at === undefined ? null : <span className={styles.stepMark}>{at.join(", ")}</span>}
										<span className={styles.boxName}>{box.name}</span>
										<span className={styles.boxMeta}>
											<span className={styles.counts}>
												<Counts added={added} removed={removed} />
											</span>
											<ChevronRightIcon />
										</span>
									</button>
								);
							})}
						</div>
					</section>
				);
			})}
		</div>
	);
}

function FlowList({ drawn, onWalk }: { readonly drawn: Drawn; readonly onWalk: (index: number) => void }) {
	const { t } = useMessages(messages);
	const { flows, boxes } = drawn.map;
	if (flows.length === 0) return <p className={styles.quiet}>{t("noFlows")}</p>;
	const name = (id: string) => boxes.find((box) => box.id === id)?.name ?? id;
	return (
		<ul className={styles.rows}>
			{flows.map((flow, index) => (
				<li key={flow.name}>
					<button className={styles.row} onClick={() => onWalk(index)} type="button">
						<span className={styles.rowWords}>
							<span className={styles.rowName}>{flow.name}</span>
							<span className={styles.rowLine}>
								{flow.steps
									.map((step) => step.box)
									.filter((box, at, all) => box !== all[at - 1])
									.map(name)
									.join(" → ")}
							</span>
						</span>
						<ChevronRightIcon />
					</button>
				</li>
			))}
		</ul>
	);
}

type BoxViewProps = {
	readonly drawn: Drawn;
	readonly box: Drawn["map"]["boxes"][number];
	readonly byPath: ReadonlyMap<string, FilePatch>;
	readonly notes: readonly Note[];
	readonly ownNotes: readonly Note[];
	readonly ask: Ask;
	readonly forget: (note: string) => void;
	readonly onBox: (id: string) => void;
};

/** One part: what changed in it, what it talks to, notes on it, and its code. */
function BoxView({ drawn, box, byPath, notes, ownNotes, ask, forget, onBox }: BoxViewProps) {
	const { t } = useMessages(messages);
	const { map } = drawn;
	const name = (id: string) => map.boxes.find((each) => each.id === id)?.name ?? id;
	const into = map.edges.filter((edge) => edge.to === box.id);
	const out = map.edges.filter((edge) => edge.from === box.id);
	return (
		<>
			<header className={styles.head}>
				<h2 className={styles.title}>{box.name}</h2>
				{box.note === "" ? null : <p className={styles.note}>{box.note}</p>}
			</header>
			{into.length + out.length === 0 ? null : (
				<dl className={styles.links}>
					{into.length === 0 ? null : (
						<>
							<dt>{t("from")}</dt>
							<dd>
								{into.map((edge) => (
									<Chip
										key={edge.from}
										label={edge.label}
										name={name(edge.from)}
										onPress={() => onBox(edge.from)}
									/>
								))}
							</dd>
						</>
					)}
					{out.length === 0 ? null : (
						<>
							<dt>{t("to")}</dt>
							<dd>
								{out.map((edge) => (
									<Chip key={edge.to} label={edge.label} name={name(edge.to)} onPress={() => onBox(edge.to)} />
								))}
							</dd>
						</>
					)}
				</dl>
			)}
			<Thread ask={ask} forget={forget} notes={ownNotes} on={{ ...NOWHERE, box: box.id }} place={box.name} />
			<h3 className={styles.sub}>{t("code")}</h3>
			{box.files.map((path) => {
				const file = byPath.get(path);
				if (file === undefined) return null;
				return (
					<FileView
						ask={ask}
						box={box.id}
						file={file}
						forget={forget}
						key={path}
						notes={notes.filter((note) => note.on.path === path)}
					/>
				);
			})}
		</>
	);
}

function Chip({
	name,
	label,
	onPress,
}: {
	readonly name: string;
	readonly label?: string;
	readonly onPress: () => void;
}) {
	return (
		<button className={styles.chip} onClick={onPress} title={label} type="button">
			{name}
			{label === undefined || label === "" ? null : <span className={styles.chipLabel}> · {label}</span>}
		</button>
	);
}

/** The most lines of a file colored: past them, plain text. */
const COLORED_MAX = 3000;

type Line = { kind: "hunk" | "add" | "del" | "same"; text: string; old: number; now: number };

/** A patch's lines with their numbers in the old and new file. */
function linesOf(patch: string): Line[] {
	const lines: Line[] = [];
	let old = 0;
	let now = 0;
	for (const raw of patch.split("\n")) {
		const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)$/.exec(raw);
		if (hunk !== null) {
			old = Number(hunk[1]);
			now = Number(hunk[2]);
			lines.push({ kind: "hunk", text: hunk[3]?.trim() ?? "", old: 0, now: 0 });
		} else if (raw.startsWith("+")) lines.push({ kind: "add", text: raw.slice(1), old: 0, now: now++ });
		else if (raw.startsWith("-")) lines.push({ kind: "del", text: raw.slice(1), old: old++, now: 0 });
		else if (raw.startsWith("\\")) continue;
		else lines.push({ kind: "same", text: raw.slice(1), old: old++, now: now++ });
	}
	return lines;
}

type FileViewProps = {
	readonly file: FilePatch;
	readonly box: string;
	readonly notes: readonly Note[];
	readonly ask: Ask;
	readonly forget: (note: string) => void;
};

function FileView({ file, box, notes, ask, forget }: FileViewProps) {
	const { t } = useMessages(messages);
	const [writing, setWriting] = useState<number>();
	const lines = useMemo(() => linesOf(file.patch), [file.patch]);
	// The code's lines in one text, hunks' headers left out, colored as Pi's Changes pane colors them.
	const code = useMemo(() => lines.map((line) => (line.kind === "hunk" ? "" : line.text)).join("\n"), [lines]);
	const colors = useCodeColors(code, codeLanguage(file.path), { from: 0, to: Math.min(lines.length, COLORED_MAX) });
	const tokensOf = (index: number) => colors.lines[index - colors.from];
	return (
		<section className={styles.file} data-diffmap-file={file.path}>
			<p className={styles.fileHead}>
				<span className={styles.path}>{file.path}</span>
				<span className={styles.counts}>
					<Counts added={file.added} removed={file.removed} />
				</span>
			</p>
			{file.patch === "" ? (
				<p className={styles.quiet}>{t("noPatch")}</p>
			) : (
				<div className={styles.code}>
					{lines.map((line, index) => {
						const on = line.now > 0 ? line.now : 0;
						const here = on === 0 ? [] : notes.filter((note) => note.on.line === on);
						const key = `${index}`;
						if (line.kind === "hunk")
							return (
								<div className={styles.hunk} key={key}>
									{line.text}
								</div>
							);
						return (
							<div key={key}>
								<button
									className={styles.line}
									data-kind={line.kind}
									data-noted={here.length > 0 ? "" : undefined}
									disabled={on === 0}
									onClick={() => setWriting(writing === index ? undefined : index)}
									type="button"
								>
									<span className={styles.num}>{line.kind === "del" ? line.old : line.now}</span>
									<span className={styles.sign}>
										{line.kind === "add" ? "+" : line.kind === "del" ? "−" : " "}
									</span>
									<span className={styles.text}>
										{tokensOf(index) === undefined ? (
											line.text
										) : (
											<HighlightedCode lines={[tokensOf(index)!]} />
										)}
									</span>
								</button>
								{writing === index || here.length > 0 ? (
									<div className={styles.inline}>
										<Thread
											ask={ask}
											forget={forget}
											notes={here}
											on={{ box, to: "", path: file.path, line: on, quote: line.text.slice(0, 2000) }}
											onClose={() => setWriting(undefined)}
											open={writing === index}
											place={`${file.path.split("/").at(-1)}:${on}`}
										/>
									</div>
								) : null}
							</div>
						);
					})}
				</div>
			)}
		</section>
	);
}

type ThreadProps = {
	readonly on: Target;
	readonly place: string;
	readonly notes: readonly Note[];
	readonly ask: Ask;
	readonly forget: (note: string) => void;
	/** Written into at once; else behind "Ask about …". */
	readonly open?: boolean;
	readonly onClose?: () => void;
};

/** The notes on one place, each with the agent's answer, and a field for another. */
function Thread({ on, place, notes, ask, forget, open = false, onClose }: ThreadProps) {
	const { t } = useMessages(messages);
	const [writing, setWriting] = useState(open);
	const [text, setText] = useState("");
	const [sending, setSending] = useState(false);
	const send = async () => {
		if (text.trim() === "") return;
		setSending(true);
		const done = await ask(on, text.trim());
		setSending(false);
		if (done) {
			setText("");
			setWriting(false);
			onClose?.();
		}
	};
	return (
		<div className={styles.thread}>
			{notes.map((note) => (
				<NoteView forget={forget} key={note.id} note={note} />
			))}
			{writing || open ? (
				<div className={styles.compose}>
					<TextArea
						aria-label={t("askAbout", place)}
						autoFocus
						onValueChange={setText}
						placeholder={t("askPlaceholder")}
						rows={2}
						value={text}
					/>
					<div className={styles.composeActs}>
						<Button
							hierarchy="tertiary"
							onClick={() => {
								setWriting(false);
								setText("");
								onClose?.();
							}}
						>
							{t("cancel")}
						</Button>
						<Button disabled={text.trim() === ""} hierarchy="primary" onClick={send} pending={sending}>
							{t("ask")}
						</Button>
					</div>
				</div>
			) : same(on, NOWHERE) || on.path === "" ? (
				<button className={styles.askLink} onClick={() => setWriting(true)} type="button">
					<ChatBubbleIcon />
					{t("askAbout", place)}
				</button>
			) : null}
		</div>
	);
}

function NoteView({ note, forget }: { readonly note: Note; readonly forget: (note: string) => void }) {
	const { t } = useMessages(messages);
	return (
		<div className={styles.noteBox} data-diffmap-note={note.id}>
			<div className={styles.noteHead}>
				<span className={styles.by}>{note.by}</span>
				<button className={styles.link} onClick={() => forget(note.id)} type="button">
					{t("remove")}
				</button>
			</div>
			<p className={styles.noteText}>{note.text}</p>
			{note.answer === "" ? (
				<p className={styles.quiet}>{t("waiting")}</p>
			) : (
				<div className={styles.answer} data-diffmap-answer="">
					<Markdown text={note.answer} />
				</div>
			)}
		</div>
	);
}

/** Notes on the whole change, under the map. */
function MapNotes({ notes, ask, forget }: Pick<DrawingProps, "notes" | "ask" | "forget">) {
	const { t } = useMessages(messages);
	return (
		<div className={styles.mapNotes}>
			<Thread
				ask={ask}
				forget={forget}
				notes={notes.filter((note) => same(note.on, NOWHERE))}
				on={NOWHERE}
				place={t("wholeMap")}
			/>
		</div>
	);
}

function NotesList({
	drawn,
	notes,
	forget,
	onBox,
}: Pick<DrawingProps, "drawn" | "notes" | "forget"> & { readonly onBox: (id: string) => void }) {
	const { t } = useMessages(messages);
	if (notes.length === 0) return <p className={styles.quiet}>{t("noNotes")}</p>;
	const name = (id: string) => drawn.map.boxes.find((box) => box.id === id)?.name ?? id;
	const where = ({ on }: Note): ReactNode => {
		if (on.path !== "") return `${on.path}${on.line > 0 ? `:${on.line}` : ""}`;
		if (on.to !== "") return `${name(on.box)} → ${name(on.to)}`;
		if (on.box !== "") return name(on.box);
		return t("wholeMap");
	};
	return (
		<div className={styles.notesList}>
			{notes.map((note) => (
				<div key={note.id}>
					{note.on.box === "" ? (
						<p className={styles.where}>{where(note)}</p>
					) : (
						<button className={`${styles.where} ${styles.link}`} onClick={() => onBox(note.on.box)} type="button">
							{where(note)}
						</button>
					)}
					<NoteView forget={forget} note={note} />
				</div>
			))}
		</div>
	);
}
