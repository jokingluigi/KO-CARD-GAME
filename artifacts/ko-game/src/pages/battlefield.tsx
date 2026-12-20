import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Bot, Swords, Users } from "lucide-react";
import { OnlineAuthGate, OnlineShell } from "@/components/online-lobby-ui";
import { fetchBattlefieldPool } from "@/lib/battlefield-client";

function BattlefieldMenu() {
  const [, navigate] = useLocation();
  const [availability, setAvailability] = useState<
    "loading" | "ready" | "empty" | "error"
  >("loading");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true;
    setAvailability("loading");
    fetchBattlefieldPool()
      .then((c) => {
        if (alive)
          setAvailability(
            c.rules.some((r) => r.enabled && r.effect) ? "ready" : "empty",
          );
      })
      .catch(() => {
        if (alive) setAvailability("error");
      });
    return () => {
      alive = false;
    };
  }, [retry]);
  const ready = availability === "ready";
  return (
    <OnlineShell
      eyebrow="전장 모드"
      title="하나의 전장, 달라지는 승부"
      description="무작위 전장 하나가 3턴에 공개되고 6턴부터 양쪽에 적용돼요. 내 출전 덱으로 참여하세요."
    >
      <section className="mt-8 space-y-5" data-testid="battlefield-menu">
        <p className="rounded-lg border border-amber-800/60 bg-black/30 p-4 text-sm leading-6 text-neutral-300">
          내 차례와 상대 차례를 묶어 한 턴으로 세어요. 추첨된 전장 규칙은 경기
          끝까지 유지돼요.
        </p>
        {availability !== "ready" && (
          <div className="space-y-3 text-sm text-amber-200">
            <p role="status">
              {availability === "loading"
                ? "전장을 확인하고 있어요."
                : availability === "empty"
                  ? "현재 열린 전장이 없어요."
                  : "전장 목록을 불러오지 못했어요."}
            </p>
            {availability !== "loading" && (
              <button
                type="button"
                className="block min-h-11 rounded border border-amber-700 px-4"
                onClick={() => setRetry((x) => x + 1)}
              >
                다시 확인
              </button>
            )}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            {
              id: "quick",
              icon: Swords,
              title: "유저와 대전",
              text: "전장 모드를 선택한 유저와 대결해요.",
              path: "/online/quick?mode=battlefield",
            },
            {
              id: "friendly",
              icon: Users,
              title: "친구와 대전",
              text: "방 코드를 공유해 같은 전장에서 붙어요.",
              path: "/online/friendly?mode=battlefield",
            },
            {
              id: "ai",
              icon: Bot,
              title: "AI와 대전",
              text: "컴퓨터를 상대로 전장 규칙을 연습해요.",
              path: "/ai-match?mode=battlefield",
            },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={!ready}
              data-testid={"button-battlefield-" + item.id}
              onClick={() => navigate(item.path)}
              className="grid min-h-24 grid-cols-[2rem_1fr] items-start gap-x-3 gap-y-1 rounded-lg border border-amber-800 bg-neutral-950 p-3 text-left transition-colors sm:flex sm:min-h-36 sm:flex-col sm:gap-3 sm:p-5 hover:border-amber-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <item.icon
                aria-hidden="true"
                className="row-span-2 h-7 w-7 text-amber-300"
              />
              <b className="text-lg text-white">{item.title}</b>
              <span className="text-sm leading-6 text-neutral-400">
                {item.text}
              </span>
            </button>
          ))}
        </div>
        <p className="text-sm leading-6 text-neutral-400">
          유저 대전은 일반전과 별도로 상대를 찾아요. 전장 AI전은 연습 대전으로,
          일반전 보상과 퀘스트 진행은 지급하지 않아요.
        </p>
      </section>
    </OnlineShell>
  );
}
export default function Battlefield() {
  return <OnlineAuthGate>{() => <BattlefieldMenu />}</OnlineAuthGate>;
}
