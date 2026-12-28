// The machine Amp Orb's Settings: how large new orbs are. A session's own orb shows what every machine does.
import {
	CheckIcon,
	ChoiceRow,
	CloudIcon,
	ErrorLine,
	RowHeading,
	RowList,
	RowNote,
	type ThingSettingsProps,
	useAction,
	useHeld,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { MachineSettingsExtras } from "@earendil-works/pi-roam/v1/web/environments";
import { type OrbKind, OrbSize, SIZES, type Size } from "./contract.ts";
import { messages } from "./messages.ts";

const READ = ["size"] as const;

export function OrbSettings({ workspace, thing, readOnly }: ThingSettingsProps<typeof OrbKind>) {
	const { t } = useMessages(messages);
	const hold = useHeld(OrbSize, { machine: thing }, READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const action = useAction(held?.plain);
	// Not Pi's owner, or still loading: nothing to choose.
	if (held === undefined) return null;
	const { size: now } = held.data;
	if (now === null) return <MachineSettingsExtras machine={thing} readOnly={readOnly} workspace={workspace} />;
	return (
		<>
			<RowHeading>{t("size")}</RowHeading>
			<Sizes
				now={now}
				onChoose={
					readOnly || action.pending
						? undefined
						: (size) => void action.run((ctx) => held.plain.choose({ size }, ctx))
				}
			/>
			<RowNote>{t("sizeNote")}</RowNote>
			<ErrorLine text={action.error} />
		</>
	);
}

/** Every size, the one that counts marked. `onChoose` left out: only to be seen. */
export function Sizes({
	now,
	onChoose,
}: {
	readonly now: Size;
	readonly onChoose: ((size: Size) => void) | undefined;
}) {
	const { t } = useMessages(messages);
	return (
		<RowList>
			{SIZES.map(({ size, cpus, memory, price }) => (
				<ChoiceRow
					current={size === now}
					data={{ "data-tung-orb-size": size }}
					description={t("sizePrice", size, price)}
					disabled={onChoose === undefined}
					end={size === now ? <CheckIcon /> : undefined}
					Icon={CloudIcon}
					key={size}
					name={t("sizeName", cpus, memory)}
					onChoose={() => onChoose?.(size)}
				/>
			))}
		</RowList>
	);
}
