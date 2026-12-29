// A sketch in the agent's answer: its HTML in a sandboxed frame (`sketch.ts`), in Pi's colours, as tall as it is, and
// a press in it sent as the person's message.
import { type SessionId, uuidv7 } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import { ErrorLine, useAction, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { messages } from "./messages.ts";
import type { Place } from "./places.ts";
import { SKETCH_CHANNEL, SKETCH_MAX_HEIGHT, SKETCH_PATH, SKETCH_SEND_MAX, wholeSketch } from "./sketch.ts";
import styles from "./visuals.module.css";

const NO_READ = [] as const;

/** A sketch's short names for the theme's tokens, which it uses as `var(--ink)` and so on. */
const TOKENS: Readonly<Record<string, string>> = {
	ink: "--semantic-color-text-primary",
	soft: "--semantic-color-text-secondary",
	bg: "--semantic-color-background-canvas",
	pane: "--semantic-color-background-fill-secondary",
	line: "--semantic-color-border-secondary",
	accent: "--semantic-color-text-link",
	good: "--semantic-color-text-on-secondary-fill-positive",
	warn: "--semantic-color-text-on-secondary-fill-warning",
	bad: "--semantic-color-text-on-secondary-fill-negative",
	info: "--semantic-color-text-on-secondary-fill-information",
	font: "--semantic-typography-ui-primary-font-family",
};

/** The theme's tokens where `element` stands, as CSS declarations for the sketch's `:root`. */
function tokensAt(element: HTMLElement, mode: "light" | "dark"): string {
	const style = getComputedStyle(element);
	const said = Object.entries(TOKENS)
		.map(([short, long]) => [short, style.getPropertyValue(long).trim()] as const)
		.filter(([, value]) => value !== "" && !/[;{}<]/.test(value))
		.map(([short, value]) => `--${short}:${value};`);
	return `${said.join("")}--faint:color-mix(in srgb,var(--ink) 40%,transparent);--mono:ui-monospace,Menlo,monospace;--scheme:${mode};`;
}

export const Sketch = memo(function Sketch({
	mode,
	place,
}: {
	readonly mode: "light" | "dark";
	readonly place: Place;
}) {
	const { block, code, conversation, session, writing, host } = place;
	const { t } = useMessages(messages);
	const hold = useHeld(
		AgentConversation,
		session === undefined || conversation === ""
			? undefined
			: { session: session as SessionId, conversation: conversation as ConversationKey },
		NO_READ,
	);
	const send = hold.kind === "ready" ? hold.held.can.send : undefined;
	const action = useAction(send);
	const [refused, setRefused] = useState(false);
	const [height, setHeight] = useState(48);
	const frame = useRef<HTMLIFrameElement>(null);
	const ready = useRef(false);
	const shown = useRef<string>("");
	// What it is now, for a frame that says it is ready later.
	const now = useRef({ code, writing, mode });
	now.current = { code, writing, mode };

	useLayoutEffect(() => {
		block.dataset.tungVisual = "drawn";
	}, [block]);

	const post = () => {
		const into = frame.current?.contentWindow;
		if (!ready.current || into == null) return;
		const { code: html, writing: still, mode: scheme } = now.current;
		const tokens = tokensAt(host, scheme);
		if (still) into.postMessage({ channel: SKETCH_CHANNEL, kind: "grow", html, tokens }, "*");
		else if (shown.current !== html) {
			shown.current = html;
			into.postMessage({ channel: SKETCH_CHANNEL, kind: "whole", document: wholeSketch(html, tokens) }, "*");
		}
	};

	// biome-ignore lint/correctness/useExhaustiveDependencies: posted again as what it shows changes.
	useEffect(post, [code, writing]);

	// A new theme is a new frame: the finished sketch's scripts drew with the old one.
	// biome-ignore lint/correctness/useExhaustiveDependencies: the frame is keyed by the mode.
	useEffect(() => {
		ready.current = false;
		shown.current = "";
	}, [mode]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: `post` and `send` are read when a message comes.
	useEffect(() => {
		const heard = (event: MessageEvent) => {
			const data: unknown = event.data;
			if (event.source !== frame.current?.contentWindow || typeof data !== "object" || data === null) return;
			const said = data as { channel?: unknown; kind?: unknown; height?: unknown; text?: unknown };
			if (said.channel !== SKETCH_CHANNEL) return;
			if (said.kind === "ready") {
				ready.current = true;
				post();
			} else if (said.kind === "height" && typeof said.height === "number" && Number.isFinite(said.height)) {
				setHeight(Math.max(24, Math.min(SKETCH_MAX_HEIGHT, Math.ceil(said.height))));
			} else if (said.kind === "send" && typeof said.text === "string") {
				void press(said.text.slice(0, SKETCH_SEND_MAX));
			}
		};
		window.addEventListener("message", heard);
		return () => window.removeEventListener("message", heard);
	}, []);

	const sendRef = useRef(send);
	sendRef.current = send;
	const press = async (text: string) => {
		const to = sendRef.current;
		const words = text.trim();
		if (words === "" || action.pending) return;
		setRefused(to === undefined);
		if (to === undefined) return;
		await action.run((ctx) => to.submit({ parts: [words], whenBusy: "steer", requestId: uuidv7() }, ctx));
	};

	return (
		<div className={styles.drawing} data-tung-drawing={writing ? "writing" : "done"}>
			<iframe
				className={styles.sketch}
				key={mode}
				ref={frame}
				sandbox="allow-scripts"
				src={SKETCH_PATH}
				style={{ blockSize: `${height}px` }}
				title={t("sketch")}
			/>
			<ErrorLine text={refused ? t("cannotSend") : action.error} />
		</div>
	);
});
