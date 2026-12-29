import {AdminHomeBackground} from "./admin-home-background";
import { Button, Field, Grid, Notice, Panel, Tabs, Toggle } from "./admin-kit";
import "./admin-card-studio.css";
import { useEffect, useRef, useState } from "react";
import {
  defaultHomeMenuLayout,
  parseHomeMenuLayout,
  type HomeMenuLayout,
  type HomeArtPlacement,
} from "@workspace/cosmetics";
import { cosmeticsRequest } from "@/lib/cosmetics-client";
import { BattleModeButton } from "./battle-mode-button";
type ImageRecord = {
  id: string;
  name: string;
  assetUrl: string;
  width: number | null;
  height: number | null;
};
export function AdminHomeMenuArt({
  onUnauthorized,
}: {
  onUnauthorized: () => void;
}) {
  const [layout, setLayout] = useState(defaultHomeMenuLayout),
    [saved, setSaved] = useState<HomeMenuLayout | null>(null),
    [images, setImages] = useState<ImageRecord[]>([]),
    [device, setDevice] = useState<"desktop" | "mobile">("mobile"),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [reload, setReload] = useState(0),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [deleting, setDeleting] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const controller = new AbortController();
    void cosmeticsRequest<{ layout: HomeMenuLayout; images: ImageRecord[] }>(
      "/admin/home-menu",
      { signal: controller.signal, cache: "no-store" },
      { timeoutMs: 15000, label: "홈 메뉴 설정 불러오기" },
    )
      .then((v) => {
        if (active) {
          if (!parseHomeMenuLayout(v.layout) || !Array.isArray(v.images))
            throw Error("홈 메뉴 설정 형식을 확인해 주세요.");
          setLayout(v.layout);
          setSaved(v.layout);
          setImages(v.images);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
      const pending = request.current;
      request.current = null;
      pending?.abort();
    };
  }, [reload]);
  const image = images.find((i) => i.id === layout.imageId),
    battlefieldImage = images.find((i) => i.id === layout.battlefieldImageId),
    dirty = JSON.stringify(layout) !== JSON.stringify(saved);
  const patch = (p: Partial<HomeArtPlacement>) =>
    setLayout((x) => ({ ...x, [device]: { ...x[device], ...p } }));
  async function save() {
    if (request.current || !saved) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const v = await cosmeticsRequest<{ layout: HomeMenuLayout }>(
        "/admin/home-menu",
        {
          method: "PUT",
          signal: controller.signal,
          body: JSON.stringify(layout),
        },
        { timeoutMs: 30000, label: "홈 메뉴 배치 저장" },
      );
      if (controller.signal.aborted) return;
      setLayout(v.layout);
      setSaved(v.layout);
      setMessage("홈 메뉴 이미지와 배치를 저장했습니다.");
    } catch (e) {
      if (!controller.signal.aborted)
        setError(e instanceof Error ? e.message : "저장 실패");
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }
  async function upload(file: File, target: "home"|"battlefield" = "home") {
    if (request.current) return;
    if (
      !["image/png", "image/webp"].includes(file.type) ||
      file.size > 10 * 1024 * 1024
    ) {
      setError("PNG 또는 WebP 이미지를 선택하세요. 최대 10MB입니다.");
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    setMessage("이미지를 업로드하고 있어요.");
    let pending: Record<string, unknown> | null = null;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    try {
      const objectURL = URL.createObjectURL(file);
      let width = 0,
        height = 0;
      try {
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(Error("이미지를 읽지 못했습니다."));
          img.src = objectURL;
        });
        width = img.naturalWidth;
        height = img.naturalHeight;
      } finally {
        URL.revokeObjectURL(objectURL);
      }
      if (controller.signal.aborted) return;
      const start = await cosmeticsRequest<{
        uploadURL: string;
        objectPath: string;
      }>(
        "/admin/game-media/uploads/request-url",
        {
          method: "POST",
          signal: controller.signal,
          body: JSON.stringify({
            mediaType: "HOME_MENU_ART",
            name: file.name,
            size: file.size,
            contentType: file.type,
          }),
        },
        { timeoutMs: 30000 },
      );
      deadline = setTimeout(() => controller.abort(), 120000);
      const put = await fetch(start.uploadURL, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
        signal: controller.signal,
      });
      clearTimeout(deadline);
      if (!put.ok) throw Error("이미지 파일 전송에 실패했습니다.");
      pending = await cosmeticsRequest<Record<string, unknown>>(
        "/admin/game-media/uploads/complete",
        {
          method: "POST",
          signal: controller.signal,
          body: JSON.stringify({
            mediaType: "HOME_MENU_ART",
            objectPath: start.objectPath,
            contentType: file.type,
          }),
        },
        { timeoutMs: 30000 },
      );
      const result = await cosmeticsRequest<{ media: ImageRecord }>(
        "/admin/game-media",
        {
          method: "POST",
          signal: controller.signal,
          body: JSON.stringify({
            ...pending,
            name: file.name,
            fileName: file.name,
            contentType: file.type,
            width,
            height,
            volume: 100,
            gameEnabled: false,
            titleEnabled: false,
          }),
        },
        { timeoutMs: 30000 },
      );
      pending = null;
      if (controller.signal.aborted) return;
      setImages((x) => [result.media, ...x]);
      setLayout((x) => ({ ...x, [target==="battlefield"?"battlefieldImageId":"imageId"]: result.media.id }));
      setMessage(
        "이미지를 등록했습니다. 배치를 확인하고 저장하면 홈에 반영됩니다.",
      );
    } catch (e) {
      if (pending)
        void cosmeticsRequest("/admin/game-media/uploads/discard", {
          method: "POST",
          body: JSON.stringify(pending),
        }).catch(() => {});
      if (!controller.signal.aborted)
        setError(e instanceof Error ? e.message : "업로드 실패");
      else if (request.current === controller)
        setMessage(
          "업로드 대기를 취소했습니다. 등록 이미지를 다시 확인해 주세요.",
        );
    } finally {
      clearTimeout(deadline);
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }
  async function remove(id: string) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    try {
      await cosmeticsRequest("/admin/game-media/" + encodeURIComponent(id), {
        method: "DELETE",
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setImages((x) => x.filter((i) => i.id !== id));
      setLayout((x) => (x.imageId === id ? { ...x, imageId: null } : x));
      setDeleting(null);
      setMessage("사용하지 않는 이미지를 삭제했습니다.");
    } catch (e) {
      if (!controller.signal.aborted)
        setError(e instanceof Error ? e.message : "삭제 실패");
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }
  const deviceTabs = (
    <Tabs<"mobile" | "desktop"> value={device} onChange={setDevice} tabs={[["mobile", "폰에서 보일 때"], ["desktop", "PC에서 보일 때"]] as const} />
  );
  return (
    <section className="ak-page" aria-label="홈 메뉴 이미지 관리">
      {error && <Notice tone="error">{error}</Notice>}
      {message && <Notice tone="ok">{message}</Notice>}
      {busy && (
        <div role="status" className="ak-row-actions">
          처리 중…
          <Button onClick={() => { request.current?.abort(); setMessage("기다리기를 멈췄어요. 저장은 됐을 수 있으니 다시 불러와 확인해 주세요."); }}>그만 기다리기</Button>
        </div>
      )}
      {!loading && !saved && <Button onClick={() => setReload((x) => x + 1)}>설정 다시 불러오기</Button>}
      {loading ? <p role="status">불러오는 중…</p> : (
        <fieldset disabled={busy || !saved} className="ak-page">
          <legend className="sr-only">등록과 배치</legend>
          <Panel title="'대전 모드' 버튼 그림" hint="버튼 오른쪽에 들어갈 캐릭터 그림이에요. 배경이 투명한 PNG·WebP가 좋아요. 제목과 테두리는 넣지 마세요.">
            <Grid>
              <Field label="쓸 그림">
                <select aria-label="홈 메뉴 등록 이미지" value={layout.imageId ?? ""} onChange={(e) => setLayout((x) => ({ ...x, imageId: e.target.value || null }))}>
                  <option value="">그림 없이 글자만</option>
                  {images.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                </select>
              </Field>
              <Field label="새 그림"><label className="ak-image-pick">그림 올리기<input type="file" accept="image/png,image/webp,.png,.webp" aria-label="홈 메뉴 그림 업로드" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} /></label></Field>
            </Grid>
            {image && <>
              {deviceTabs}
              <div className="ak-home-preview"><div style={{ width: device === "mobile" ? 366 : 700 }}>
                <BattleModeButton artwork={{ ...layout, imageUrl: image?.assetUrl ?? null }} onClick={() => setMessage("미리보기예요. 게임에서는 대전 모드 고르는 창이 열려요.")} previewDevice={device} />
              </div></div>
              <Grid cols={3}>
                {([["scale", "크기", 0.25, 3, 0.05], ["x", "좌우", 0, 100, 1], ["y", "위아래", 0, 100, 1]] as const).map(([key, label, min, max, step]) => (
                  <Field key={key} label={`${label} ${layout[device][key]}`}><input type="range" aria-label={label} value={layout[device][key]} min={min} max={max} step={step} onChange={(e) => patch({ [key]: Number(e.target.value) })} /></Field>
                ))}
              </Grid>
              <div className="ak-row-actions">
                <Toggle label="좌우 뒤집기" checked={layout[device].flip} onChange={(flip) => patch({ flip })} />
                <select aria-label="메뉴 그림 맞춤" value={layout[device].fit} onChange={(e) => patch({ fit: e.target.value as HomeArtPlacement["fit"] })}><option value="contain">그림 전체 보기</option><option value="cover">여백 없이 채우기</option></select>
                <Button onClick={() => patch(defaultHomeMenuLayout()[device])}>처음 위치로</Button>
                <Button kind="danger" disabled={saved?.imageId === image.id || saved?.battlefieldImageId === image.id} onClick={() => setDeleting(image.id)}>이 그림 지우기</Button>
              </div>
              {(saved?.imageId === image.id || saved?.battlefieldImageId === image.id) && <p className="ak-hint" style={{ margin: 0 }}>지금 쓰고 있는 그림은 지울 수 없어요. 다른 그림으로 바꾸고 저장한 뒤 지워 주세요.</p>}
            </>}
            {deleting && <Notice tone="warn">'{images.find((i) => i.id === deleting)?.name}' 그림을 지울까요? <span className="ak-row-actions" style={{ marginTop: 8 }}><Button kind="danger" onClick={() => void remove(deleting)}>지우기</Button><Button onClick={() => setDeleting(null)}>취소</Button></span></Notice>}
          </Panel>

          <Panel title="'전장 모드' 그림" hint="대전 고르는 화면에서 빠른 대전 바로 아래에 나와요. 안 고르면 챔피언 그림을 저절로 써요.">
            <Grid>
              <Field label="쓸 그림"><select aria-label="전장 등록 이미지" value={layout.battlefieldImageId ?? ""} onChange={(e) => setLayout((x) => ({ ...x, battlefieldImageId: e.target.value || null }))}><option value="">자동 (챔피언 그림)</option>{images.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
              <Field label="새 그림"><label className="ak-image-pick">그림 올리기<input type="file" accept="image/png,image/webp" aria-label="전장 모드 그림 업로드" onChange={(e) => { const file = e.target.files?.[0]; if (file) void upload(file, "battlefield"); e.target.value = ""; }} /></label></Field>
            </Grid>
            {battlefieldImage && <div className="ak-battlefield-preview"><img src={battlefieldImage.assetUrl} alt="전장 모드 그림 미리보기" /><span>전장 모드</span></div>}
          </Panel>

          <Panel title="홈 화면 배경 위치" hint="배경 그림 자체는 '게임 배경 그림' 칸에서 바꿔요.">
            <AdminHomeBackground value={layout.background} onChange={(background) => setLayout((x) => ({ ...x, background }))} />
          </Panel>
          {dirty && <div className="kcb-float"><b>저장을 눌러야 홈 화면에 나와요</b><Button kind="primary" onClick={() => void save()}>홈 메뉴 저장</Button></div>}
        </fieldset>
      )}
    </section>
  );
}
