import {reviewedDecember31Abilities} from './reviewed-admin-content-20261231';
import {reviewedLegionAbilities} from './reviewed-admin-content-20261231-legion';
import {reviewedDecember25Abilities} from './reviewed-admin-content-20261225';
import {reviewedDecember20Abilities} from './reviewed-admin-content-20261220';
import {reviewedDecember18Abilities} from './reviewed-admin-content-20261218';
import {reviewedDecember16Abilities} from './reviewed-admin-content-20261216';
import {reviewedDecember12Abilities} from "./reviewed-admin-content-20261212";
import {reviewedDecember3Abilities} from './reviewed-admin-content-20261203';
import {reviewedDecember9Abilities} from './reviewed-admin-content-20261209';
import {reviewedDecember10Abilities} from './reviewed-admin-content-20261210';
import type {CardAbility} from "../effects/types";
import type {PublishedCardRecord} from "./published-cards";
/** Exact reviewed admin revisions. Never override a later, unreviewed description. */
const entries = {
  "latest-wrestler-5": {
    "text": "이 카드가 필드에 있을 때 '솔져' 혹은 '용병' 태그를 가진 아군 선수 카드가 필드에 소환될 때마다 해당 카드에게+1/+1을 부여합니다.",
    "abilities": [{
      "trigger": "CARD_ENTERED",
      "eventOwner": "SELF",
      "sourceZones": ["BOARD"],
      "condition": { "type": "FIELD_ENTRY_CAUSE", "causes": ["SUMMON"] },
      "effects": [{
        "type": "STRUCTURED",
        "action": "BUFF",
        "target": {
          "zone": "BOARD", "owner": "SELF", "cardType": "WRESTLER",
          "selection": "SAME_TARGET", "count": 1,
          "filter": { "tagsAny": ["솔져", "용병"] }
        },
        "values": { "attack": 1, "health": 1 }
      }]
    }],
    "effectId": "STRUCTURED_EFFECTS_V1",
    "effectConfig": {
      "effects": [{
        "action": "BUFF",
        "target": {
          "zone": "BOARD", "count": 1, "owner": "SELF",
          "filter": { "tagsAny": ["솔져"] }, "cardType": "WRESTLER",
          "selection": "SAME_TARGET"
        },
        "values": { "attack": 1, "health": 1 }, "trigger": "CARD_ENTERED"
      }],
      "effectText": "회피. 이 카드가 필드에 있는 동안 '솔져' 태그가 있는 카드들이 등장 혹은 소환 될 때 +1/+1을 받습니다."
    }
  },
  "862936b1-9a54-494e-88d1-b0ffbde83528": {
    "text": "이 카드가 필드에 있다면 아군의 업그레이드 효과가 발동할 때 비용이 들지 않습니다.\n이 카드가 '빌런' 태그를 가진 카드를 공격하면 필드에 있는 모든 '히어로' 태그를 가진 카드에게 +1/+1을 부여합니다.",
    "abilities": [
      {
        "trigger": "SELF_ENTERED",
        "effects": [],
        "waiveUpgradeCost": true
      },
      {
        "trigger": "BEFORE_ATTACK",
        "effects": [
          {
            "type": "STRUCTURED",
            "action": "BUFF",
            "target": {
              "zone": "BOARD",
              "owner": "ALL",
              "cardType": "WRESTLER",
              "selection": "ALL",
              "count": 8,
              "filter": {
                "tagsAny": [
                  "히어로"
                ]
              }
            },
            "values": {
              "attack": 1,
              "health": 1
            }
          }
        ],
        "condition": {
          "type": "ATTACK_TARGET_TAG",
          "tag": "빌런"
        }
      }
    ],
    "effectId": null,
    "effectConfig": {}
  },
  "8be831d2-6e56-4f77-985e-3860d6eaa2d3": {
    "text": "등장:자신의 묘지에 있는 선수 카드 2장당 1 씩 공격력이 증가합니다.",
    "abilities": [
      {
        "trigger": "ENTER_FIELD",
        "effects": [
          {
            "type": "STRUCTURED",
            "action": "BUFF",
            "target": {
              "zone": "BOARD",
              "owner": "SELF",
              "selection": "SELF",
              "count": 1
            },
            "values": {
              "attackReference": "GRAVEYARD_WRESTLER_COUNT",
              "referenceDivisor": 2
            }
          }
        ]
      }
    ],
    "effectId": null,
    "effectConfig": {}
  },
  "d71f5f92-c6ab-42ef-8e90-ea9f533d29a0": {
    "text": "선택한 선수 카드를 파괴시키고 그 카드의 체력만큼 챔피언을 회복시킵니다.\n챔피언이 퍼플레인이라면, 이제 고유 능력을 상대에게 쓸 수 있습니다.\n대상이 상대 챔피언일 경우:상대 손패에 있는 카드 중 무작위로 한 장의 비용이 1 증가합니다.(최대 6)\n대상이 상대 선수 카드일 경우:공격력을 1 감소시킵니다.",
    "abilities": [
      {
        "trigger": "ENTER_FIELD",
        "effects": [
          {
            "type": "STRUCTURED",
            "action": "BUFF",
            "target": {
              "zone": "BOARD",
              "owner": "ALL",
              "cardType": "WRESTLER",
              "selection": "PLAYER_CHOICE",
              "count": 1
            },
            "values": {
              "balance": {
                "operation": "RETIRE_HEAL_UPGRADE",
                "destroy": true
              }
            }
          }
        ]
      }
    ],
    "effectId": null,
    "effectConfig": {}
  },
  "latest-wrestler-8": {
    "text": "등장:내 필드에 있는 선수 카드 1장을 덱으로 보냅니다. 그 자리에 덱에 있는 카드들 중 보낸 선수 카드보다 코스트가 낮은 무작위 선수 카드 1장을 소환합니다.",
    "abilities": [
      {
        "trigger": "ENTER_FIELD",
        "effects": [
          {
            "type": "STRUCTURED",
            "action": "MOVE_TO_DECK",
            "target": {
              "zone": "BOARD",
              "owner": "SELF",
              "cardType": "WRESTLER",
              "selection": "PLAYER_CHOICE",
              "count": 1
            },
            "values": {
              "replacementLowerCostSummon": true,
              "replacementFromDeck": true
            }
          }
        ]
      }
    ],
    "effectId": null,
    "effectConfig": {
      "effectText": "등장:내 필드에 있는 선수 카드 1장을 덱으로 보냅니다. 그자리에 보낸 선수 카드보다 코스트가 낮은 무작위 선수 카드 1장을 소환합니다."
    }
  },
  "34ba511c-0479-4fe2-bf7b-48ad1798859d": {
    "text": "이 카드가 필드에 있을 때 선수 카드가 리타이어될 시 리타이어시키지 않고 파괴시킵니다.\n이 카드가 필드에 있을 때 선수 카드가 파괴되면 상대 챔피언에게 1 데미지를 줍니다.",
    "abilities": [
      {
        "trigger": "ANY_BEFORE_RETIRE",
        "effects": [
          {
            "type": "STRUCTURED",
            "action": "DESTROY",
            "target": {
              "zone": "BOARD",
              "owner": "ALL",
              "cardType": "WRESTLER",
              "selection": "SAME_TARGET",
              "count": 1
            },
            "values": {
              "resolvedAutomaticTarget": true
            }
          }
        ]
      },
      {
        "trigger": "CARD_DESTROYED",
        "effects": [
          {
            "type": "STRUCTURED",
            "action": "DAMAGE",
            "target": {
              "zone": "PLAYER",
              "owner": "ENEMY",
              "selection": "SELF",
              "count": 1
            },
            "values": {
              "amount": 1
            }
          }
        ]
      }
    ],
    "effectId": null,
    "effectConfig": {
      "effectText": "이 카드가 필드에 있을 때 선수 카드가 리타이어될 시 리타이어 시키지 않고 파괴시킵니다.\n이 카드가 필드에 있을 때 선수 카드가 파괴되면 상대 챔피언에게 2 데미지를 줍니다."
    }
  },
  "06356c51-b4ab-4b36-af7d-7c5e2f1b416b": {
    "text": "카운트 다운(2):이 카드의 '공격불가' 효과를 제거합니다.",
    "abilities": [
      {
        "trigger": "COUNTDOWN",
        "effects": [
          {
            "type": "STRUCTURED",
            "action": "REMOVE_KEYWORD",
            "target": {
              "zone": "BOARD",
              "owner": "SELF",
              "selection": "SELF",
              "count": 1
            },
            "values": {
              "keyword": "CANNOT_ATTACK"
            }
          }
        ]
      }
    ],
    "effectId": null,
    "effectConfig": {}
  },
  "20251372-b1a0-485e-9158-d82bf05f7371": {
    "text": "이 카드가 데미지를 입으면 1/1인 '좀비'를 소환합니다.(턴당 1회 발동)",
    "abilities": [
      {
        "trigger": "SELF_DAMAGED",
        "effects": [
          {
            "type": "STRUCTURED",
            "action": "SUMMON",
            "values": {
              "definitionRef": {
                "name": "좀비"
              },
              "count": 1,
              "generatedModifiers": {
                "attack": 0,
                "health": 0
              }
            }
          }
        ],
        "oncePerTurn": true
      }
    ],
    "effectId": null,
    "effectConfig": {}
  },
  "epic-spell-return": {
    "text": "내 묘지의 선수 중 무작위로 최대 3장을 선발합니다. 그중 1장을 선택하여 원래 상태로 내 손에 넣습니다.(챔피언 등급 제외)",
    "abilities": [
      {
        "trigger": "ACTIVE",
        "effects": [
          {
            "type": "SCRIPT",
            "script": {
              "steps": [
                {
                  "id": "candidates",
                  "type": "SELECT",
                  "target": {
                    "zone": "GRAVEYARD",
                    "count": 3,
                    "owner": "SELF",
                    "cardType": "WRESTLER",
                    "selection": "RANDOM",
                    "randomScope": "FULL",
                    "filter": {
                      "excludeChampionRarity": true
                    }
                  }
                },
                {
                  "id": "chosen",
                  "type": "SELECT",
                  "target": {
                    "zone": "GRAVEYARD",
                    "count": 1,
                    "owner": "SELF",
                    "cardType": "WRESTLER",
                    "resultId": "candidates",
                    "selection": "PLAYER_CHOICE"
                  }
                },
                {
                  "type": "EFFECT",
                  "effect": {
                    "action": "MOVE_TO_HAND",
                    "target": {
                      "zone": "GRAVEYARD",
                      "count": 1,
                      "owner": "SELF",
                      "cardType": "WRESTLER",
                      "resultId": "chosen",
                      "selection": "ALL"
                    }
                  }
                }
              ],
              "trigger": "ACTIVE",
              "version": "SCRIPT_V1"
            }
          }
        ]
      }
    ],
    "effectId": "SCRIPT_V1",
    "effectConfig": {
      "scripts": [
        {
          "steps": [
            {
              "id": "candidates",
              "type": "SELECT",
              "target": {
                "zone": "GRAVEYARD",
                "count": 3,
                "owner": "SELF",
                "cardType": "WRESTLER",
                "selection": "RANDOM",
                "randomScope": "FULL"
              }
            },
            {
              "id": "chosen",
              "type": "SELECT",
              "target": {
                "zone": "GRAVEYARD",
                "count": 1,
                "owner": "SELF",
                "cardType": "WRESTLER",
                "resultId": "candidates",
                "selection": "PLAYER_CHOICE"
              }
            },
            {
              "type": "EFFECT",
              "effect": {
                "action": "MOVE_TO_DECK",
                "target": {
                  "zone": "GRAVEYARD",
                  "count": 1,
                  "owner": "SELF",
                  "cardType": "WRESTLER",
                  "resultId": "chosen",
                  "selection": "ALL"
                }
              }
            }
          ],
          "trigger": "ACTIVE",
          "version": "SCRIPT_V1"
        }
      ]
    }
  },
  "55e36a1b-9b1d-4ab1-ba42-f097ba4449b5": {
    "text": "이 카드는 침묵당한 카드들에게 입는 데미지를 1 감소해서 받습니다.",
    "abilities": [
      {
        "trigger": "SELF_ENTERED",
        "effects": [],
        "silencedSourceDamageReduction": 1
      }
    ],
    "effectId": null,
    "effectConfig": {
      "armor": 1
    }
  },
  "a40e2092-f479-46f2-8619-2d8a030583d6": {
    "text": "등장:필드에 있는 아군 선수 카드들에게 총 5 만큼 공격력을 무작위로 나눠서 증가시킵니다.\n업그레이드:필드에 있는 상대 선수 카드들에게 총 4 만큼 데미지를 무작위로 나눠서 줍니다.\n이 카드가 '빌런' 태그를 가진 카드를 리타이어시키면 자신의 덱 맨 위에 있는 카드의 공격력을 2 증가시킵니다.(턴당 1회 발동)",
    "abilities": [
      {
        "trigger": "ENTER_FIELD",
        "effects": [
          {
            "type": "STRUCTURED",
            "action": "BUFF",
            "values": {
              "balance": {
                "operation": "DISTRIBUTE_RANDOM",
                "owner": "SELF",
                "amount": 5,
                "stat": "ATTACK"
              }
            }
          },
          {
            "type": "STRUCTURED",
            "action": "PROGRAM",
            "values": {
              "programEffects": [
                {
                  "action": "BUFF",
                  "values": {
                    "balance": {
                      "operation": "DISTRIBUTE_RANDOM",
                      "owner": "ENEMY",
                      "amount": 4,
                      "stat": "DAMAGE"
                    }
                  }
                }
              ]
            }
          }
        ]
      },
      {
        "trigger": "SOURCE_RETIRED_TARGET",
        "effects": [
          {
            "type": "STRUCTURED",
            "action": "BUFF",
            "target": {
              "zone": "DECK",
              "owner": "SELF",
              "selection": "TOP",
              "count": 1
            },
            "values": {
              "attack": 2,
              "topCardOnly": true
            }
          }
        ],
        "oncePerTurn": true,
        "condition": {
          "type": "REMOVED_TARGET_TAG",
          "tag": "빌런"
        }
      }
    ],
    "effectId": null,
    "effectConfig": {
      "effectText": "등장:필드에 있는 아군 선수 카드들에게 총 5 만큼 공격력을 무작위로 나눠서 증가시킵니다.\n업그레이드:필드에 있는 상대 선수 카드들에게 총 5 만큼 데미지를 무작위로 나눠서 줍니다.\n이 카드가 '빌런' 태그를 가진 카드를 리타이어시키면 자신의 덱 맨위에 있는 카드의 공격력을 2 증가시킵니다.(턴당 1회 발동)"
    }
  },
  "8a09fec1-16d8-452b-85c3-a38c7a3a03f6": {
    "text": "등장:상대 전원에게 총 4만큼의 데미지를 무작위로 나눠줍니다.\n이 카드가 필드에서 손패로 돌아가면 비용이 1 감소합니다.",
    "abilities": [
      {
        "trigger": "ENTER_FIELD",
        "effects": [
          {
            "type": "STRUCTURED",
            "action": "DAMAGE",
            "target": {
              "zone": "CHARACTER",
              "owner": "ENEMY",
              "selection": "RANDOM",
              "count": 1
            },
            "values": {
              "amount": 1
            }
          },
          {
            "type": "STRUCTURED",
            "action": "DAMAGE",
            "target": {
              "zone": "CHARACTER",
              "owner": "ENEMY",
              "selection": "RANDOM",
              "count": 1
            },
            "values": {
              "amount": 1
            }
          },
          {
            "type": "STRUCTURED",
            "action": "DAMAGE",
            "target": {
              "zone": "CHARACTER",
              "owner": "ENEMY",
              "selection": "RANDOM",
              "count": 1
            },
            "values": {
              "amount": 1
            }
          },
          {
            "type": "STRUCTURED",
            "action": "DAMAGE",
            "target": {
              "zone": "CHARACTER",
              "owner": "ENEMY",
              "selection": "RANDOM",
              "count": 1
            },
            "values": {
              "amount": 1
            }
          }
        ]
      },
      {
        "trigger": "SELF_RETURNED_TO_HAND",
        "effects": [
          {
            "type": "STRUCTURED",
            "action": "REDUCE_COST",
            "target": {
              "zone": "HAND",
              "owner": "SELF",
              "selection": "SELF",
              "count": 1
            },
            "values": {
              "amount": 1
            }
          }
        ],
        "sourceZones": [
          "HAND"
        ]
      }
    ],
    "effectId": null,
    "effectConfig": {}
  },
  "4ecf3a8f-b344-421f-b524-27ec5c28eeeb": {
    "text": "등장:손에 있는 '실험체' 태그가 달려있는 아군 선수 카드들에게 +1/+1을 부여합니다.",
    "abilities": [
      {
        "trigger": "ENTER_FIELD",
        "effects": [
          {
            "type": "STRUCTURED",
            "action": "BUFF",
            "target": {
              "zone": "HAND",
              "owner": "SELF",
              "selection": "ALL",
              "count": 20,
              "cardType": "WRESTLER",
              "filter": {
                "tagsAny": [
                  "실험체"
                ]
              }
            },
            "values": {
              "attack": 1,
              "health": 1
            }
          }
        ]
      }
    ],
    "effectId": "STRUCTURED_EFFECTS_V1",
    "effectConfig": {
      "effects": [
        {
          "action": "BUFF",
          "target": {
            "count": 20,
            "owner": "SELF",
            "zones": [
              "BOARD",
              "HAND",
              "DECK",
              "GRAVEYARD"
            ],
            "filter": {
              "tagsAny": [
                "실험체"
              ]
            },
            "cardType": "WRESTLER",
            "selection": "ALL"
          },
          "values": {
            "attack": 0,
            "health": 1
          },
          "trigger": "ENTER_FIELD"
        }
      ],
      "effectText": "등장:어디에 있든 '실험체' 태그가 달려있는 모든 아군 카드들에게 체력을 +1을 부여합니다."
    }
  },
  "df532c95-0e4d-4b17-8200-a86e6a682341": {
    "text": "등장:자신의 양 옆에 이 카드와 챔피언 토큰을 제외한 '디 어쏘리티' 카드들 중에서 무작위로 소환하고 자신을 제외한 생성한 그 선수 카드들에게 '기습'을 부여합니다.(소환한 카드들에게 '등장' 효과가 있다면 발동시킵니다.)\n콤보:'디 어쏘리티' 태그를 가진 아군 선수 카드가 상대를 공격하면 그 카드와 이 카드의 공격력을 1 증가시킵니다.",
    "abilities": [
      {
        "trigger": "ENTER_FIELD",
        "effects": [
          {
            "type": "STRUCTURED",
            "action": "BUFF",
            "values": {
              "balance": {
                "operation": "SUMMON_RANDOM_ADJACENT",
                "tag": "디 어쏘리티",
                "excludeChampionTokens": true,
                "keyword": "SURPRISE",
                "triggerEnter": true,
                "side": "LEFT"
              }
            }
          },
          {
            "type": "STRUCTURED",
            "action": "BUFF",
            "values": {
              "balance": {
                "operation": "SUMMON_RANDOM_ADJACENT",
                "tag": "디 어쏘리티",
                "excludeChampionTokens": true,
                "keyword": "SURPRISE",
                "triggerEnter": true,
                "side": "RIGHT"
              }
            }
          }
        ]
      },
      {
        "trigger": "OTHER_ALLY_ATTACK",
        "effects": [
          {
            "type": "STRUCTURED",
            "action": "BUFF",
            "values": {
              "balance": {
                "operation": "BUFF_TAG_ATTACK_PAIR",
                "tag": "디 어쏘리티",
                "attack": 1
              }
            }
          }
        ]
      }
    ],
    "effectId": null,
    "effectConfig": {
      "effectText": "등장:자신의 양 옆에 이 카드와 챔피언 토큰을 제외한 '디 어쏘리티' 카드들 중에서 무작위로 소환하고 자신을 제외한 생성한 그 선수 카드들에게 '기습'을 부여합니다.\n콤보:'디 어쏘리티' 태그를 가진 아군 선수 카드가 상대를 공격하면 그 카드와 이 카드에게 공격력을 +1 부여합니다. 이 카드는 아군 필드에 이 카드를 제외한 '디 어쏘리티' 태그가 있는 카드가 존재하는 동안 '무적'입니다.(이 카드는 '도발'을 보유 할 수 없습니다.)"
    }
  },
  "21e9e816-4d5f-461d-8cf8-b57749a33753": {
    "text": "등장:모든 적 선수의 공격력을 2 감소시킵니다. 이 카드가 필드에 있을 때 공격력이 0이 된 적 선수는 침묵당합니다.",
    "abilities": [
      {
        "trigger": "ENTER_FIELD",
        "effects": [
          {
            "type": "STRUCTURED",
            "action": "WEAKEN_TO_STUN_SILENCE",
            "target": {
              "zone": "BOARD",
              "count": 20,
              "owner": "ENEMY",
              "cardType": "WRESTLER",
              "selection": "ALL"
            },
            "values": {
              "amount": 2,
              "silenceOnly": true
            }
          }
        ]
      }
    ],
    "effectId": "STRUCTURED_EFFECTS_V1",
    "effectConfig": {
      "effects": [
        {
          "action": "WEAKEN_TO_STUN_SILENCE",
          "target": {
            "zone": "BOARD",
            "count": 20,
            "owner": "ENEMY",
            "cardType": "WRESTLER",
            "selection": "ALL"
          },
          "values": {
            "amount": 2
          },
          "trigger": "ENTER_FIELD"
        }
      ]
    }
  }
};
const stable=(value:unknown):string=>JSON.stringify(value,(_key,item)=>item && typeof item==='object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a],[b])=>a.localeCompare(b))) : item);
const scarletRevision12 = "등장:필드에 있는 아군 선수 카드들에게 총 4 만큼 공격력을 무작위로 나눠서 증가시킵니다.\n업그레이드:필드에 있는 상대 선수 카드들에게 총 4 만큼 데미지를 무작위로 나눠서 줍니다.\n이 카드가 '빌런' 태그를 가진 카드를 리타이어시키면 자신의 덱 맨 위에 있는 카드의 공격력을 2 증가시킵니다.(턴당 1회 발동)";
export function reviewedDecember2Abilities(card:PublishedCardRecord):CardAbility[]|null {
 const newest=reviewedLegionAbilities(card)??reviewedDecember31Abilities(card)??reviewedDecember25Abilities(card)??reviewedDecember20Abilities(card)??reviewedDecember18Abilities(card)??reviewedDecember16Abilities(card)??reviewedDecember12Abilities(card)??reviewedDecember10Abilities(card)??reviewedDecember9Abilities(card)??reviewedDecember3Abilities(card);if(newest)return newest;
 const row=(entries as Record<string,{text:string;abilities:unknown;effectId:string|null;effectConfig:unknown}>)[card.id];
 const latestJoker=card.id==='8a09fec1-16d8-452b-85c3-a38c7a3a03f6' && card.text.replace(/\s/gu,'')==="등장:상대 전원에게 총 4만큼의 데미지를 무작위로 나눠줍니다.\n이 카드가 필드에서 손패 혹은 덱으로 돌아가면 비용이 1 감소합니다.".replace(/\s/gu,'');
 const latestScarlet=card.id==='a40e2092-f479-46f2-8619-2d8a030583d6' && card.text.replace(/\s/gu,'')===scarletRevision12.replace(/\s/gu,'');
 if(!row || (!latestScarlet && !latestJoker && row.text.replace(/\s/gu,'')!==card.text.replace(/\s/gu,'')) || row.effectId!==card.effectId || (stable(row.effectConfig)!==stable(card.effectConfig) && !(latestScarlet && stable(card.effectConfig)==='{}')))return null;
 const abilities=structuredClone(row.abilities) as CardAbility[];
 if(latestJoker) abilities.push({trigger:'SELF_RETURNED_TO_DECK',sourceZones:['DECK'],effects:[{type:'STRUCTURED',action:'REDUCE_COST',target:{zone:'DECK',owner:'SELF',selection:'SELF',count:1},values:{amount:1}}]});
 if(latestScarlet)for(const ability of abilities)if(ability.trigger==='ENTER_FIELD')for(const effect of ability.effects){
  if(effect.type==='STRUCTURED' && effect.values?.balance?.operation==='DISTRIBUTE_RANDOM' && effect.values.balance.owner==='SELF' && effect.values.balance.stat==='ATTACK')effect.values.balance.amount=4;
 }
 return abilities;
}
