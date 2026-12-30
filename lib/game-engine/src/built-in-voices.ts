/** 게임에 함께 들어 있는 목소리 목록. docs/audio/ko-voice/to_game.py 가 쓴다(손으로 고치지 않는다). lines = [대사 칸, 파일 이름, 그 대사] */
export type BuiltInVoiceOwner = { kind: "CARD" | "CHAMPION" | "OBSERVER"; id: string; name: string; folder: string; lines: readonly (readonly [slot: string, file: string, line: string])[] };
export const BUILT_IN_VOICE_FILES: readonly BuiltInVoiceOwner[] = [
  {"kind": "CHAMPION", "id": "champion-minion-a", "name": "로지양", "folder": "rojiyang", "lines": [
    ["introLineOne", "introLineOne-6051dd44", "전 여기 있으면 안될거 같은데요!?!?"],
    ["introLineTwo", "introLineTwo-2568c0db", "살려주세요! 전 여기가 어딘지도 모른다고요!"],
    ["ABILITY", "ABILITY-c752ff1d", "아무거나 나와라!"],
    ["SWAP_IN", "SWAP_IN-6d0b00ff", "네?! 갑자기?!"],
    ["HELLO", "HELLO-f53ddcdc", "안녕하세요...? 저 좀 내버려 두실래요....?"],
    ["THANKS", "THANKS-b15effe1", "진짜 진짜 고마워요! 진짜로!!!"],
    ["WELL_PLAYED", "WELL_PLAYED-90b7eafb", "대단해요! 진짜로! 이제 저 좀 보내주실래요....?"],
    ["SORRY", "SORRY-9b597ab7", "내가 지금 뭐하는거지?! 미안해요!"],
    ["OOPS", "OOPS-a2ace5a1", "끄아아악!"],
    ["THREATEN", "THREATEN-089edd6b", "계속 이러시면 제가 뭘 꺼낼지 감도 안올거에요........"],
    ["VICTORY", "VICTORY-4a19b2ac", "어떻게 이긴거야?!"]
  ]},
  {"kind": "CARD", "id": "c651644e-de3b-4e28-b925-a4c9f9bcd29c", "name": "로지양", "folder": "rojiyang", "lines": [
    ["summonLine", "card-summonLine-5a887a80", "젠장 어떻게든 되라~~~~"],
    ["retireLine", "card-retireLine-841452ed", "따흐앙!"]
  ]}
];
