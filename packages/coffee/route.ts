// Coffee's piece of the address, one for each screen, so that Back and a link work and an assistant is told where the person is:
//
//   (nothing)               the Bar          shelf, recipes          the other tabs
//   bean/<id>               a bag            cup/<id>[/new]          a cup, `new` just after tasting it
//   recipe/<method>[/<id>]  a recipe, none: a new one; recipe/<method>/new/<brew>: a new one from that cup; recipe/<id>: that one
//   brew, taste             a brew, and its tasting: their numbers live on the page, so a reload goes back to the Bar
import type { RouteShape } from "@earendil-works/pi-roam/v1/web";
import type { BrewMethod } from "./contract.ts";

export type Piece =
	| { readonly kind: "home"; readonly tab: "bar" | "shelf" | "recipes" }
	| { readonly kind: "bean"; readonly id: string }
	| { readonly kind: "cup"; readonly id: string; readonly fresh?: boolean }
	| { readonly kind: "recipe"; readonly method: BrewMethod; readonly id?: string; readonly from?: string }
	| { readonly kind: "brew" }
	| { readonly kind: "taste" };

const BAR: Piece = { kind: "home", tab: "bar" };
const NEW = "new";
const isMethod = (method: string | undefined): method is BrewMethod => method === "espresso" || method === "pour";
const isId = (id: string | undefined): id is string => id !== undefined && /^[\w-]{1,100}$/.test(id);

export const CoffeeRoute: RouteShape<Piece> = {
	parse: ([first, second, third, fourth]) => {
		if (first === undefined) return { value: BAR, inner: [] };
		if (first === "shelf" || first === "recipes") return { value: { kind: "home", tab: first }, inner: [] };
		if (first === "brew" || first === "taste") return { value: { kind: first }, inner: [] };
		if (first === "bean" && isId(second)) return { value: { kind: "bean", id: second }, inner: [] };
		if (first === "cup" && isId(second))
			return { value: { kind: "cup", id: second, fresh: third === NEW }, inner: [] };
		if (first === "recipe" && isMethod(second)) {
			if (third === undefined) return { value: { kind: "recipe", method: second }, inner: [] };
			if (third === NEW && isId(fourth))
				return { value: { kind: "recipe", method: second, from: fourth }, inner: [] };
			if (isId(third)) return { value: { kind: "recipe", method: second, id: third }, inner: [] };
		}
		// A recipe by its id alone, as a mention opens it: the page takes its method from the recipe.
		if (first === "recipe" && isId(second))
			return { value: { kind: "recipe", method: "espresso", id: second }, inner: [] };
		// Typed into an address it may be anything: what isn't Coffee's goes to the Bar.
		return { value: BAR, inner: [] };
	},
	format: (piece) => {
		switch (piece.kind) {
			case "home":
				return piece.tab === "bar" ? [] : [piece.tab];
			case "bean":
				return ["bean", piece.id];
			case "cup":
				return piece.fresh === true ? ["cup", piece.id, NEW] : ["cup", piece.id];
			case "recipe":
				return piece.id !== undefined
					? ["recipe", piece.method, piece.id]
					: piece.from !== undefined
						? ["recipe", piece.method, NEW, piece.from]
						: ["recipe", piece.method];
			case "brew":
			case "taste":
				return [piece.kind];
		}
	},
};
