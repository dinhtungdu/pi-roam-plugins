// The same file in packages/tutor, packages/coordinator, as a plugin's build takes nothing from beside it; a test compares them.
// An app's own page: its name and the one thing begun there. On a phone both are in the page's bar, so that what the page
// lists begins right under it; else they stand over the list. An empty page says what will be there, and has the button.
import { Button, Heading, IconButton } from "@earendil-works/elanor-react";
import { AddIcon, useNarrowViewport } from "@earendil-works/pi-roam/v1/web";
import { TitleBarItem, TitleBarTitle, useSharedPhoneBar } from "@earendil-works/pi-roam/v1/web/chrome";
import styles from "./page-head.module.css";

/** What a page begins: its words, and an id that ends in `.page-act`, by which Studio puts it at the bar's end. */
export type Begins = { readonly id: string; readonly label: string; readonly begin: () => void };

/** Whether the bar has the page's name. A bar shared with a host shows none. */
function useInBar(): boolean {
	const shared = useSharedPhoneBar();
	return useNarrowViewport() && !shared;
}

export function PageHead({
	name,
	begins,
	empty = false,
}: {
	readonly name: string;
	readonly begins?: Begins | undefined;
	/** `EmptyPage` stands under it, with the button on a phone. */
	readonly empty?: boolean;
}) {
	const inBar = useInBar();
	if (inBar)
		return (
			<>
				<TitleBarTitle title={<span className={styles.inBar}>{name}</span>} />
				{begins === undefined || empty ? null : (
					<TitleBarItem id={begins.id}>
						<IconButton
							aria-label={begins.label}
							className={styles.act}
							data-page-act=""
							hierarchy="tertiary"
							onClick={begins.begin}
						>
							<AddIcon />
						</IconButton>
					</TitleBarItem>
				)}
			</>
		);
	return (
		<header className={styles.head}>
			<Heading level={1} size={2}>
				{name}
			</Heading>
			{begins === undefined ? null : <Begin {...begins} />}
		</header>
	);
}

/** A page with nothing on it yet. */
export function EmptyPage({ text, begins }: { readonly text: string; readonly begins?: Begins | undefined }) {
	const inBar = useInBar();
	return (
		<div className={styles.empty}>
			<p>{text}</p>
			{inBar && begins !== undefined ? <Begin {...begins} /> : null}
		</div>
	);
}

const Begin = ({ label, begin }: Begins) => (
	<Button data-page-act="" hierarchy="primary" iconStart={<AddIcon />} onClick={begin}>
		{label}
	</Button>
);
