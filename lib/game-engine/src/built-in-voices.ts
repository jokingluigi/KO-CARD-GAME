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
  ]},
  {"kind": "CHAMPION", "id": "5e4a5a52-ef2c-4e1a-9b76-a4edc9f79e2c", "name": "라 칼라베라", "folder": "calavera", "lines": [
    ["introLineOne", "introLineOne-b65127b6", "하하, 잘 왔어. 술 한잔할지 총 한발 받을지 골라."],
    ["introLineTwo", "introLineTwo-9cec513e", "어서 와, 친구. 관짝은 미리 골라뒀나?"],
    ["ABILITY", "ABILITY-735f4f3b", "일어나!"],
    ["SWAP_IN", "SWAP_IN-de7aaf53", "뭐..... 비용은 나중에 받겠어."],
    ["HELLO", "HELLO-3208454c", "내 이름은 굳이 안 물어봐도 돼. 현상수배지에 적혀 있으니까."],
    ["THANKS", "THANKS-21896aa1", "좋아. 오늘은 네 관짝 값은 아껴주마."],
    ["WELL_PLAYED", "WELL_PLAYED-31ab6610", "살아 있는 놈 중엔 꽤 쓸 만하군."],
    ["SORRY", "SORRY-a213fee9", "이런, 손이 좀 빨랐군. 미안하게 됐어."],
    ["OOPS", "OOPS-7fef7b68", "이거 참… 예상보다 질긴 놈이군"],
    ["THREATEN", "THREATEN-55ab35d3", "죽으면 끝이라고 생각하지 마. 내 동네에선 거기서부터 취직이야."],
    ["VICTORY", "VICTORY-f558e1f6", "자, 일어나. 죽었다고 일이 끝난 줄 알았나?"],
    ["DEFEAT", "DEFEAT-a5e635de", "내 무덤에 흙 덮을 생각 마. 금방 다시 나올 테니까."],
    ["FINISHER:2f47b929-7035-4bb9-abea-0af6a6f9c72d", "FINISHER_2f47b929-7035-4bb9-abea-0af6a6f9c72d-db775834", "슬슬 석영이 지는군....!"]
  ]},
  {"kind": "CHAMPION", "id": "b978632b-8845-45a1-8c36-860c15d7c9e3", "name": "에델바이스", "folder": "edelweiss", "lines": [
    ["introLineOne", "introLineOne-4a1dfeec", "도망칠 거면 지금부터 뛰어."],
    ["introLineTwo", "introLineTwo-56726898", "좋아, 냄새 맡았다. 가자."],
    ["ABILITY", "ABILITY-4a5107fd", "사냥해주마!"],
    ["SWAP_IN", "SWAP_IN-24b41427", "하! 너같은 사냥감을 다른 녀석한테 양보 할 순 없지."],
    ["HELLO", "HELLO-53cd1fd4", "어이, 처음 보네."],
    ["THANKS", "THANKS-27ed9711", "좋네. 이 빚은 나중에 갚아줄게."],
    ["WELL_PLAYED", "WELL_PLAYED-9272746e", "너 꽤 질긴데? 이런 놈 좋아해."],
    ["SORRY", "SORRY-49b063b7", "미안해. 다음엔 덜 거칠게 할게."],
    ["OOPS", "OOPS-6728519c", "이런, 생각보다 머리 좀 쓰는데?"],
    ["THREATEN", "THREATEN-da07fe47", "살아서 잡는 게 좋긴 한데… 꼭 그래야 하는 건 아니지."],
    ["VICTORY", "VICTORY-bf82c143", "좋아, 오늘 밥값은 벌었어."],
    ["DEFEAT", "DEFEAT-58855e89", "다음엔 안 놓친다."],
    ["MATCHUP:5e4a5a52-ef2c-4e1a-9b76-a4edc9f79e2c:VICTORY", "MATCHUP_5e4a5a52-ef2c-4e1a-9b76-a4edc9f79e2c_VICTORY-d9795bf5", "너 생각보다 거물이구나? 그녀석보다 내가 먼저 잡아서 다행이라고."],
    ["MATCHUP:c52da37b-5e7a-4223-bcf3-73824c677534:VICTORY", "MATCHUP_c52da37b-5e7a-4223-bcf3-73824c677534_VICTORY-2d438ee5", "저번의 복수다! 으하하하하!"],
    ["MATCHUP:f7b087d8-3148-43d5-a634-a81d15c81721:VICTORY", "MATCHUP_f7b087d8-3148-43d5-a634-a81d15c81721_VICTORY-0cd46901", "흠. 이런 녀석한테 다같이 죽어버리다니....."]
  ]},
  {"kind": "CARD", "id": "0c41841a-94a2-47e8-875f-7db653828728", "name": "에델바이스", "folder": "edelweiss", "lines": [
    ["summonLine", "card-summonLine-1d5d3d99", "방해하지마!"],
    ["retireLine", "card-retireLine-90e1a2ab", "크아아아아악"]
  ]}
];
