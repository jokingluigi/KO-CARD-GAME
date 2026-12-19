/** 개발 전용: 고유 능력 컷인 · 피니셔 스플래시 시안 미리보기 (/cutin-preview). */
import { useEffect, useState } from "react";
import { AbilityCutin, FinisherSplash, preloadCutinArt } from "@/components/persona-cutin";
import { preloadCutinSfx } from "@/audio/cutin-sfx";
import { CardRenderer } from "@/components/card-renderer";

type Champ = { id: string; name: string; imageUrl?: string; imagePositionX?: number; imagePositionY?: number; abilityName?: string; questCondition?: { finisher?: { cardDefinitionId?: string } } };
type Card = { id: string; name: string; imageUrl?: string; cost?: number; rulesText?: string; rarity?: string };

export default function CutinPreview() {
  const params = new URLSearchParams(location.search);
  const [champs, setChamps] = useState<Champ[]>([]);
  const [cards, setCards] = useState<Record<string, Card>>({});
  const [index, setIndex] = useState(Number(params.get("c") ?? 0));
  const [play, setPlay] = useState<null | { kind: string; side: "player" | "opponent"; key: number }>(params.get("play") ? { kind: params.get("play")!, side: (params.get("side") as "opponent") ?? "player", key: 1 } : null);
  useEffect(() => {
    fetch("/api/champions", { credentials: "include" }).then(r => r.json()).then(d => setChamps(d.champions ?? d));
    fetch("/api/cards", { credentials: "include" }).then(r => r.json()).then(d => { const list: Card[] = d.cards ?? d; setCards(Object.fromEntries(list.map(c => [c.id, c]))); });
  }, []);
  const champ = champs[index];
  const finisher = champ?.questCondition?.finisher?.cardDefinitionId ? cards[champ.questCondition.finisher.cardDefinitionId] : undefined;
  useEffect(() => { preloadCutinSfx(); }, []);
  useEffect(() => { void preloadCutinArt(champ?.imageUrl, finisher?.imageUrl); }, [champ?.imageUrl, finisher?.imageUrl]);
  const art = champ ? { src: champ.imageUrl ?? "", positionX: Number(champ.imagePositionX ?? 50), positionY: Number(champ.imagePositionY ?? 50) } : null;
  return (
    <main style={{ minHeight: "100dvh", padding: 16, color: "#eee", background: "transparent" }}>
      <h1 style={{ fontSize: 20, marginBottom: 12 }}>컷인 시안</h1>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
        {champs.map((c, i) => <button key={c.id} onClick={() => setIndex(i)} style={{ padding: "6px 10px", border: "1px solid #888", background: i === index ? "#c9a24b" : "#222" }}>{c.name}</button>)}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button onClick={() => setPlay({ kind: "ability", side: "player", key: Date.now() })} style={{ padding: 10, background: "#333" }}>고유 능력 (내 쪽)</button>
        <button onClick={() => setPlay({ kind: "ability", side: "opponent", key: Date.now() })} style={{ padding: 10, background: "#333" }}>고유 능력 (상대)</button>
        <button onClick={() => setPlay({ kind: "finisher", side: "player", key: Date.now() })} style={{ padding: 10, background: "#333" }}>피니셔</button>
      </div>
      {play && champ && art && play.kind === "ability" && <AbilityCutin key={play.key} art={art} side={play.side} onDone={() => setPlay(null)} />}
      {play && champ && art && play.kind === "finisher" && <FinisherSplash key={play.key} art={art} championName={champ.name} finisherName={finisher?.name ?? "피니셔"} cardArt={finisher?.imageUrl}
        card={finisher ? <CardRenderer cardId={finisher.id} name={finisher.name} cardType="TECHNIQUE" cost={finisher.cost ?? 0} attack={0} health={0} rulesText={finisher.rulesText ?? ""} imageUrl={finisher.imageUrl} size="detail" className="h-full w-full" /> : undefined}
        onDone={() => setPlay(null)} />}
    </main>
  );
}
