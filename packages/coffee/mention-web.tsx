// Coffee's records in the `@` list of any message box, by their names, and where a chip of one opens: its page in Coffee.
import type { FacetSelf, MessageData } from "@earendil-works/pi-roam/v1";
import { type MentionType, type MentionWhere, rankLabel } from "@earendil-works/pi-roam/v1/mentions";
import { useHeld } from "@earendil-works/pi-roam/v1/web";
import { mentionType, type OpenAt, type SourceProps } from "@earendil-works/pi-roam/v1/web/mentions";
import { useEffect } from "react";
import { CoffeeIcon } from "./app.tsx";
import { Coffee, CoffeeApp } from "./contract.ts";
import {
	BeanMention,
	BrewMention,
	beanLabel,
	brewLabel,
	RecipeMention,
	type RecordSubject,
	recipeLabel,
} from "./mentions.ts";
import { messages } from "./messages.ts";
import { READ } from "./parts.tsx";
import { CoffeeRoute, type Piece } from "./route.ts";

type Item = { readonly id: string; readonly label: string; readonly hint: string };
type Found = (data: NonNullable<ReturnType<typeof useData>>) => readonly Item[];

const useData = () => {
	const hold = useHeld(Coffee, {}, READ);
	return hold.kind === "ready" ? hold.held.data : undefined;
};

const opensAt =
	(piece: (id: string) => Piece) =>
	({ id }: RecordSubject, _label: string, where: MentionWhere): OpenAt => ({
		kind: "target",
		// Coffee is one collection, the same wherever it opens: here, where the chip is.
		target: { kind: "workspace", workspace: where.workspace },
		to: { kind: "app", app: CoffeeApp, piece: CoffeeRoute.format(piece(id)) },
	});

/** A type's `@` list: its records whose names match, those on the shelf first. */
const sourceOf = (found: Found) =>
	function Source({ query, base, report }: SourceProps<RecordSubject>) {
		const data = useData();
		useEffect(() => {
			const items = (base && data !== undefined ? found(data) : []).flatMap(({ id, label, hint }) => {
				const score = rankLabel(query, label);
				return score > 0 ? [{ key: id, subject: { id }, label, hint, score }] : [];
			});
			report({ query, items: items.slice(0, 20), done: data !== undefined || !base });
		}, [query, base, data, report, found]);
		return null;
	};

const register = (
	self: FacetSelf,
	type: MentionType<RecordSubject>,
	title: MessageData,
	found: Found,
	piece: (id: string) => Piece,
) => mentionType(self, type, { title, icon: CoffeeIcon, source: sourceOf(found), open: opensAt(piece) });

export function coffeeMentions(self: FacetSelf): void {
	register(
		self,
		BeanMention,
		messages.message("bags"),
		(data) =>
			[...data.beans]
				.sort((a, b) => Number(a.finished) - Number(b.finished))
				.map((bean) => ({ id: bean.id, label: beanLabel(bean), hint: bean.roaster })),
		(id) => ({ kind: "bean", id }),
	);
	register(
		self,
		RecipeMention,
		messages.message("recipes"),
		(data) => data.recipes.map((recipe) => ({ id: recipe.id, label: recipeLabel(recipe), hint: recipe.method })),
		(id) => ({ kind: "recipe", method: "espresso", id }),
	);
	register(
		self,
		BrewMention,
		messages.message("cups"),
		(data) =>
			data.brews.slice(0, 200).map((brew) => ({
				id: brew.id,
				label: brewLabel(
					brew,
					data.beans.find((bean) => bean.id === brew.bean),
				),
				hint: brew.method,
			})),
		(id) => ({ kind: "cup", id }),
	);
}
