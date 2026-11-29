import type { CardDefinition } from "../game";
/** Resolve only explicit reference fields in mechanical data, not arbitrary text. */
export function effectReferenceLabels(
  effects: unknown,
  catalog: readonly CardDefinition[],
) {
  const references = new Map<string, { id: string; name: string }>();
  const visit = (value: unknown, depth = 0) => {
    if (depth > 16 || value === null || typeof value !== "object") return;
    if (Array.isArray(value)) {
      value.forEach((v) => visit(v, depth + 1));
      return;
    }
    for (const [key, item] of Object.entries(value)) {
      if (
        typeof item === "string" &&
        [
          "cardDefinitionId",
          "summonCardDefinitionId",
          "generatedDefinitionId",
          "summonName",
          "cardName",
        ].includes(key)
      ) {
        const card = catalog.find((c) => c.id === item || c.name === item);
        if (card) references.set(card.id, { id: card.id, name: card.name });
      } else visit(item, depth + 1);
    }
  };
  visit(effects);
  return [...references.values()];
}
