import { CARD_RARITY_LABELS } from "@/game/cards/types";
import {CardIntroduction} from "./card-introduction";
import {useTagLabels,tagLabel} from '@/lib/tag-labels';
import {cardSilenceProtection} from '../lib/card-protection-display';
import {getCardDefinition} from '../game/cards/test-cards';
import {SilenceImmunityNotice} from './silence-immunity-notice';
import {RelatedCards} from "./player-tools/related-cards";
import {WishButton} from "./player-tools/wishlist";
import {useDetailFlight} from "./physical-feedback";
import { useEffect, useState, useRef, type ReactNode } from "react";
import { CardRenderer } from "@/components/card-renderer";
import { CardRulesText } from "@/components/card-rules-text";
import { FullCardArtwork } from "@/components/full-card-artwork";
import { CardTagExplorerDialog } from "@/components/card-tag-explorer-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cardTypeLabel } from "@/lib/display-labels";
import { getVisibleCardRulesText } from "@/lib/card-display-state";

export type CardDetailRecord = {
  isToken?:boolean;
  isChampionToken?:boolean;
  isSilenceImmune?:boolean;
  keywords?: import('../game/effects/types').CardKeyword[];
  effectConfig?: Record<string, unknown> | null;
  id: string;
  name: string;
  cardType: string;
  cost: number;
  attack: number;
  health: number;
  text: string;
  lore?: string;
  rarity: string;
  tags?: string[];
  imageUrl: string | null;
  imageDisplayMode: "COVER" | "CONTAIN" | "CUSTOM" | string;
  imageScale: number;
  imagePositionX: number;
  imagePositionY: number;
};

// 2026-12-12: 영어(NORMAL·EPIC) 대신 게임 공통 한국어 등급 이름
function rarityLabel(rarity: string) {
  return CARD_RARITY_LABELS[rarity as keyof typeof CARD_RARITY_LABELS] ?? CARD_RARITY_LABELS.NORMAL;
}

export function CardDetailDialog({
  card,
  open,
  onOpenChange,
  quantityText,
  children,
  footer,
}: {
  card: CardDetailRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quantityText?: string;
  children?: ReactNode;
  /** 카드·설명 아래에 전체 폭으로 놓이는 작업 영역(제작·분해 등). */
  footer?: ReactNode;
}) {
  const labels=useTagLabels();
  const detailRoot=useRef<HTMLDivElement>(null);
  useDetailFlight(detailRoot,open,card?.id);
  const [tagExplorer, setTagExplorer] = useState<string | null>(null);
  const [tagDetailCard, setTagDetailCard] = useState<CardDetailRecord | null>(null);

  useEffect(() => {
    setTagExplorer(null);
    setTagDetailCard(null);
  }, [card?.id, open]);

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setTagExplorer(null);
      setTagDetailCard(null);
    }
    onOpenChange(nextOpen);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        ref={detailRoot}
        overlayClassName="!z-[220]"
        overlayProps={{ onClick: (event) => { event.stopPropagation(); handleOpenChange(false); } }}
        className="!z-[230] max-h-[90dvh] max-w-[min(620px,calc(100vw-24px))] overflow-y-auto border-neutral-800 bg-neutral-950 text-white"
      >
        {card && (
          <>
            <DialogHeader>
              <DialogTitle className="text-left text-xl font-black">{card.name}</DialogTitle>
              <DialogDescription className="text-left text-xs text-neutral-500">
                {cardTypeLabel(card.cardType)} · {rarityLabel(card.rarity)}
                {quantityText ? ` · ${quantityText}` : ""}
              </DialogDescription>
            </DialogHeader>
            {/* 2026-12-12: 찜 버튼이 맨 위 제목 자리를 차지해 카드 이름이 밀려 보였다 → 이름·종류 아래로 */}
            <div className="-mt-1"><WishButton item={{id:card.id,kind:"card",name:card.name,image:card.imageUrl}}/></div>
            <SilenceImmunityNotice {...cardSilenceProtection(card,getCardDefinition(card.id))}/>
            <div className="grid gap-5 sm:grid-cols-[minmax(220px,320px)_1fr] sm:items-start">
              <FullCardArtwork name={card.name} imageUrl={card.imageUrl}>
              <CardRenderer
                cardId={card.id}
                isToken={card.isToken}
                isChampionToken={card.isChampionToken}
                isSilenceImmune={card.isSilenceImmune}
                keywords={card.keywords}
                keywordConfig={card.effectConfig}
                name={card.name}
                cardType={card.cardType as "WRESTLER" | "TECHNIQUE"}
                cost={card.cost}
                attack={card.attack}
                health={card.health}
                rulesText={card.text}
                imageUrl={card.imageUrl}
                rarity={card.rarity as "NORMAL" | "EPIC" | "LEGENDARY" | "CHAMPION"}
                imageDisplaySettings={{
                  imageDisplayMode: card.imageDisplayMode as "COVER" | "CONTAIN" | "CUSTOM",
                  imageScale: card.imageScale,
                  imagePositionX: card.imagePositionX,
                  imagePositionY: card.imagePositionY,
                }}
                size="detail"
                className="mx-auto w-full max-w-[320px]"
              />
              </FullCardArtwork>
              <div className="ko-readable-content space-y-4 rounded-lg border border-neutral-800 bg-black/30 p-4">
                <div className="grid grid-cols-2 gap-3">
                  <DetailStat label="비용" value={String(card.cost)} />
                  <DetailStat label="희귀도" value={rarityLabel(card.rarity)} />
                  {card.cardType === "WRESTLER" && (
                    <>
                      <DetailStat label="공격력" value={String(card.attack)} />
                      <DetailStat label="체력" value={String(card.health)} />
                    </>
                  )}
                </div>
                {card.tags?.length ? (
                  <div>
                    <p className="text-[10px] font-black tracking-wider text-neutral-500">태그</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {card.tags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          data-testid="card-detail-tag"
                          aria-label={`${tagLabel(tag,labels)} 태그 카드 보기`}
                          onClick={() => setTagExplorer(tag)}
                          className="rounded-full border border-amber-700/60 bg-amber-950/40 px-2.5 py-1 text-xs font-bold text-amber-200 transition hover:border-cyan-400 hover:bg-cyan-950/60 hover:text-cyan-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
                        >
                          {tagLabel(tag,labels)}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
                <div>
                  <p className="text-[10px] font-black tracking-wider text-neutral-500">카드 효과</p>
                  <p className="mt-2 whitespace-pre-wrap leading-6 text-neutral-200">
                    <CardRulesText sourceDefinitionId={card.id} text={getVisibleCardRulesText(card.text ?? "", card.keywords ?? []) || "효과 없음"} />
                  </p>
                </div>
                <CardIntroduction lore={card.lore}/>
                {children}
              </div>
            </div>
            {footer ? <div className="ko-card-detail-footer">{footer}</div> : null}
            <RelatedCards id={card.id} onSelect={setTagDetailCard}/>
            <CardTagExplorerDialog
              tag={tagExplorer ?? ""}
              open={tagExplorer !== null}
              onOpenChange={(nextOpen) => {
                if (!nextOpen) setTagExplorer(null);
              }}
              onSelectCard={setTagDetailCard}
            />
            {tagDetailCard && (
              <CardDetailDialog
                card={tagDetailCard}
                open={Boolean(tagDetailCard)}
                onOpenChange={(nextOpen) => {
                  if (!nextOpen) setTagDetailCard(null);
                }}
              />
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function DetailStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-neutral-800 bg-neutral-950/70 p-3">
      <p className="text-[10px] font-black text-neutral-500">{label}</p>
      <p className="mt-1 font-black text-amber-200">{value}</p>
    </div>
  );
}
