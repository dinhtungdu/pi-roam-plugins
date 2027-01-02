// Coffee's records as mentions: a bag, a recipe or a cup, named by its id alone, so that a chip points at the record itself and
// whoever reads it reads it as it is now (`worker.ts`). Shown by their names (`mention-web.tsx`), in any message box.
import { obj, type Static, str } from "@earendil-works/pi-roam/v1";
import { defineMentionType } from "@earendil-works/pi-roam/v1/mentions";
import type { Bean, Brew, Recipe } from "./contract.ts";
import { coffeePlugin } from "./plugin.ts";

export const RecordSubject = obj({ id: str({ max: 100 }) });
export type RecordSubject = Static<typeof RecordSubject>;

export const BeanMention = defineMentionType(coffeePlugin.id("bean"), RecordSubject);
export const RecipeMention = defineMentionType(coffeePlugin.id("recipe"), RecordSubject);
export const BrewMention = defineMentionType(coffeePlugin.id("brew"), RecordSubject);

/** The chips' words. */
export const beanLabel = (bean: Bean | undefined): string => (bean === undefined ? "A bag" : bean.name || "New bean");
export const recipeLabel = (recipe: Recipe): string => recipe.name || "Untitled recipe";
export const brewLabel = (brew: Brew, bean: Bean | undefined): string =>
	`Cup of ${beanLabel(bean)}, ${new Date(brew.at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;
