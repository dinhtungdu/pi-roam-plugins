// Alfred's room, at the top of Coding's sidebar: himself, and beside him what he says. It is as high whatever he does, so
// that nothing under it moves. A press goes to his page, as any row's does.
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { ErrorLine, useAction, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import { Bubble } from "./bubble.tsx";
import { Figure } from "./figure.tsx";
import { messages } from "./messages.ts";
import { useMine, useMood, useWords } from "./mine.ts";
import styles from "./room.module.css";
import { useShown } from "./shown.ts";

const IN_CODING = { kind: "app", app: CodingApp } as const;

export function Room() {
	const { t } = useMessages(messages);
	const mine = useMine();
	const links = useLinks();
	const session = mine?.data.session ?? "";
	const mood = useMood(session);
	const words = useWords(session);
	const hour = useHour();
	const call = useAction(mine);
	const now = useShown() === session && session !== "";
	if (mine === undefined) return null;
	const night = hour < 6 || hour >= 23;
	const idle = night ? "night" : hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
	const go = () =>
		void call.run(async (ctx) => {
			const his = session || (await mine.plain.call({}, ctx)).session;
			links.open({ kind: "workspace", workspace: his as unknown as WorkspaceId }, IN_CODING);
		});
	return (
		<>
			<button
				aria-current={now ? "page" : undefined}
				className={styles.room}
				data-alfred-room={mood}
				onClick={go}
				type="button"
			>
				<Figure mood={mood} night={night} scale={3} />
				{words === undefined ? (
					<span className={styles.rest}>
						<span className={styles.name}>{t("alfred")}</span>
						<span className={styles.line}>{t(idle)}</span>
					</span>
				) : (
					<span className={styles.says}>
						<span className={styles.hidden}>{t("alfred")}: </span>
						<Bubble from="start" key={mood} words={words} />
					</span>
				)}
			</button>
			<ErrorLine text={call.error} />
		</>
	);
}

/** The hour it is where the person is. */
function useHour(): number {
	const [hour, setHour] = useState(() => new Date().getHours());
	useEffect(() => {
		const timer = setInterval(() => setHour(new Date().getHours()), 60_000);
		return () => clearInterval(timer);
	}, []);
	return hour;
}
