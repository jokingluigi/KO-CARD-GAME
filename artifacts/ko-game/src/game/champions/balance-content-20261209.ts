import type { PublishedChampionRecord } from "./published-champions";

/**
 * 2026-12-09 비공개·비활성화 챔피언의 고유 능력.
 * 관리자 화면의 능력 글과 같을 때(띄어쓰기 무시)만 적용하고, 관리자가 직접 넣은 효과가 있으면
 * 그 효과를 우선한다(판도라(폭주)는 글과 다른 피해량이 저장돼 있어 글 기준으로 맞춘다).
 */
const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/gu, "");
const empty = (config: PublishedChampionRecord["abilityEffects"] | null | undefined) =>
  !config?.effects?.length && !config?.scripts?.length;
const balance = (operation: string, extra: Record<string, unknown> = {}, target?: unknown) =>
  ({ action: "BUFF", ...(target ? { target } : {}), values: { balance: { operation, ...extra } } });

export function reviewedDecember9Champion(record: PublishedChampionRecord): PublishedChampionRecord {
  const ability = clean(record.abilityText);
  switch (record.id) {
    case "37d15c5e-04a1-4b0c-be42-cedb83d17c11": // 극한 조킹루이지(로마니 마피아)
      if (empty(record.abilityEffects) && ability === clean("필드에 있는 모든 상대 선수 카드들에게 1 데미지 씩 줍니다. 이 효과로 처치한 상대 선수 카드 1장당 체력을 1 회복합니다."))
        return { ...record, abilityEffects: { effects: [balance("DAMAGE_ALL_HEAL_PER_RETIRE", { amount: 1, healPer: 1 })] } as never };
      return record;
    case "a25a264f-aa01-4a0b-83ca-47f487602aa6": { // 아르겐튬 발테리유스
      let r = record;
      if (empty(r.abilityEffects) && ability === clean("내 손에 있는 카드 1장을 선택해서 덱으로 보낸 후, 덱에서 카드 1장을 드로우합니다."))
        r = { ...r, abilityEffects: { scripts: [{ version: "SCRIPT_V1", trigger: "ACTIVE", steps: [
          { type: "SELECT", id: "returned", target: { zone: "HAND", owner: "SELF", selection: "PLAYER_CHOICE", count: 1 } },
          { type: "EFFECT", effect: { action: "MOVE_TO_DECK", target: { zone: "HAND", owner: "SELF", resultId: "returned" } } },
          { type: "EFFECT", effect: { action: "DRAW", values: { amount: 1 } } },
        ] }] } as never };
      if (empty(r.gameStartAbilityEffects) && clean(r.gameStartAbilityText) === clean("모든 '엔젤 크리스탈' 카드를 한 장씩 덱에 섞어 넣습니다."))
        r = { ...r, gameStartAbilityEffects: { effects: [balance("SHUFFLE_TAGGED_INTO_DECK", { tag: "엔젤릭 크리스탈" })] } as never };
      return r;
    }
    case "4744a1c0-8b1b-4ec3-8f59-ffec2ee306c0": // 조킹루이지(로마니 마피아)
      if (empty(record.abilityEffects) && [clean("자신에게 1 데미지를 주고, '마피아 잡졸'을 소환합니다."), clean("자신에게 1 데미지를 주고, '로마니 마피아 신입'을 소환합니다.")].includes(ability))
        return { ...record, abilityText: record.abilityText.replace('마피아 잡졸', '로마니 마피아 신입'), abilityEffects: { effects: [
          { action: "DAMAGE", target: { zone: "PLAYER", owner: "SELF", selection: "SELF", count: 1 }, values: { amount: 1 } },
          { action: "SUMMON", values: { definitionRef: { name: "로마니 마피아 신입" }, count: 1, resolveByName: true } },
        ] } as never };
      return record;
    case "57d906c3-80ab-4ed9-8f0d-cbf049d51df6": // 판도라(폭주): 판도라와 같은 방식, 피해 2
      if (ability === clean("자신이 선택한 선수 카드에게 2 데미지를 줍니다. 핀폴로 처치했다면 체력을 2 회복합니다."))
        return { ...record, abilityEffects: { effects: [balance("PANDORA_DAMAGE", { amount: 2 },
          { zone: "BOARD", owner: "ALL", cardType: "WRESTLER", selection: "PLAYER_CHOICE", count: 1 })] } as never };
      return record;
    default:
      return record;
  }
}
