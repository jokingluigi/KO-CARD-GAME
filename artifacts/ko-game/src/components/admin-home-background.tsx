import { Button, Field, Tabs } from "./admin-kit";
import { useEffect, useState } from "react";
import {
  defaultHomeBackgroundPlacement,
  type HomeBackgroundPlacement,
} from "@workspace/cosmetics";
import { fetchMainContent } from "@/lib/main-content-client";
import { HomeBackgroundImage } from "./home-background-image";
export function AdminHomeBackground({
  value,
  onChange,
}: {
  value?: HomeBackgroundPlacement;
  onChange: (next: HomeBackgroundPlacement) => void;
}) {
  const [device, setDevice] = useState<"desktop" | "mobile">("mobile"),
    [url, setUrl] = useState<string | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    void fetchMainContent()
      .then((v) => {
        if (active) setUrl(v.background?.assetUrl ?? null);
      })
      .catch(() => {
        if (active)
          setError(
            "대표 배경을 불러오지 못했습니다. 새로 진입해 다시 확인하세요.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const p = value ?? defaultHomeBackgroundPlacement();
  return (
    <div className="ak-home-bg" data-device={device}>
      <div className="ak-body">
        <Tabs<"mobile" | "desktop"> value={device} onChange={setDevice} tabs={[["mobile", "폰에서 보일 때"], ["desktop", "PC에서 보일 때"]] as const} />
        {device === "mobile" && <Field label="보이는 방법"><select aria-label="모바일 배경 표시" value={p.mobile.mode ?? "PAN"} onChange={(e) => onChange({ ...p, mobile: { ...p.mobile, mode: e.target.value as "PAN" | "HEIGHT" | "COVER" } })}><option value="PAN">좌우로 천천히 움직이기</option><option value="HEIGHT">위아래 맞추고 멈춰 있기</option><option value="COVER">화면 꽉 채우기 (가장자리 잘림)</option></select></Field>}
        {(["x", "y"] as const).map((axis) => (
          <Field key={axis} label={`${axis === "x" ? "좌우" : "위아래"} ${p[device][axis]}%`}>
            <input aria-label={axis === "x" ? "배경 가로 위치" : "배경 세로 위치"} type="range" min={0} max={100} step={1} value={p[device][axis]} onChange={(e) => onChange({ ...p, [device]: { ...p[device], [axis]: Number(e.target.value) } })} />
          </Field>
        ))}
        <div className="ak-row-actions"><Button onClick={() => onChange({ ...p, [device]: defaultHomeBackgroundPlacement()[device] })}>처음 위치로</Button></div>
      </div>
      <div className="ak-home-bg__view" style={{ aspectRatio: device === "mobile" ? "390 / 844" : "1440 / 900" }}>
        {url ? <HomeBackgroundImage url={url} placement={p} device={device} /> : <p>{loading ? "배경을 불러오는 중…" : error || "등록된 배경이 없어요."}</p>}
        <span>메뉴가 놓이는 자리</span>
      </div>
    </div>
  );
}
