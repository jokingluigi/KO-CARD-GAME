import { Button, Chip, Field, Grid, Notice, NumberInput, Panel, Tabs, Toggle } from "./admin-kit";
import "./admin-card-studio.css";
import { useContext, useEffect, useId, useRef, useState } from "react";
import {
  OBSERVER_KINDS,
  OBSERVER_LABELS,
  defaultObserverConfig,
  parseObserverConfig,
  type ObserverConfig,
  type ObserverKind,
} from "@workspace/cosmetics";
import { cosmeticsRequest } from "@/lib/cosmetics-client";
import { AdminDirtyContext } from "./admin-editor-sections";
import { ObserverMessage } from "./observer/observer-sprite";
type ImageRecord = {
  id: string;
  name: string;
  assetUrl: string;
  width: number;
  height: number;
};
type Saved = {
  config: ObserverConfig;
  revision: string | null;
  images?: ImageRecord[];
};
export function AdminObserverManager({
  onDirty,
}: {
  onDirty?: (dirty: boolean) => void;
}) {
  const [config, setConfig] = useState(defaultObserverConfig),
    [saved, setSaved] = useState<Saved | null>(null),
    [images, setImages] = useState<ImageRecord[]>([]),
    [kind, setKind] = useState<ObserverKind>("startled"),
    [compact, setCompact] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const controller = useRef<AbortController | null>(null),
    alive = useRef(true),
    { register } = useContext(AdminDirtyContext),
    id = useId();
  const dirty =
    !!saved && JSON.stringify(config) !== JSON.stringify(saved.config);
  useEffect(() => {
    onDirty?.(dirty || busy);
    return () => onDirty?.(false);
  }, [dirty, busy, onDirty]);
  useEffect(() => {
    register(id, dirty || busy);
    return () => register(id, false);
  }, [dirty, busy, id, register]);
  useEffect(() => {
    if (!dirty && !busy) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty, busy]);
  async function load() {
    setError("");
    setBusy(true);
    try {
      const body = await cosmeticsRequest<Saved>("/admin/observer", {
        cache: "no-store",
      });
      if (!alive.current) return;
      if (!parseObserverConfig(body.config) || !Array.isArray(body.images))
        throw Error("관찰자 설정을 확인하세요.");
      setConfig(body.config);
      setSaved(body);
      setImages(body.images);
    } catch (e) {
      if (alive.current)
        setError(e instanceof Error ? e.message : "불러오기 실패");
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
      controller.current?.abort();
    };
  }, []);
  const patch = (p: Partial<ObserverConfig["reactions"][ObserverKind]>) =>
    setConfig((c) => ({
      ...c,
      reactions: { ...c.reactions, [kind]: { ...c.reactions[kind], ...p } },
    }));
  async function save() {
    if (!saved || controller.current) return;
    const parsed = parseObserverConfig(config);
    if (!parsed) {
      setError(
        "이름·대사 길이와 등장 간격을 확인하세요. 빈 줄은 제외하고, 한 대사 60자·표정당 12개까지입니다.",
      );
      return;
    }
    const c = new AbortController();
    controller.current = c;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await cosmeticsRequest<Saved>(
        "/admin/observer",
        {
          method: "PUT",
          signal: c.signal,
          body: JSON.stringify({ config: parsed, revision: saved.revision }),
        },
        { timeoutMs: 30000, label: "관찰자 설정 저장" },
      );
      if (!alive.current) return;
      setSaved(result);
      setConfig(result.config);
      setMessage(
        "관찰자 설정을 저장했습니다. 새로 시작하는 경기부터 반영됩니다.",
      );
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : "저장 실패");
    } finally {
      controller.current = null;
      if (alive.current) setBusy(false);
    }
  }
  async function upload(file: File) {
    if (controller.current) return;
    if (
      !["image/png", "image/webp"].includes(file.type) ||
      file.size > 10 * 1024 * 1024
    ) {
      setError("PNG·WebP 파일을 선택하세요. 최대 10MB입니다.");
      return;
    }
    const c = new AbortController();
    controller.current = c;
    setBusy(true);
    setError("");
    setMessage("");
    let pending: Record<string, unknown> | null = null;
    const deadline = setTimeout(() => c.abort(), 120000);
    try {
      const url = URL.createObjectURL(file);
      let width = 0,
        height = 0;
      try {
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(Error("그림을 읽지 못했습니다."));
          img.src = url;
        });
        width = img.naturalWidth;
        height = img.naturalHeight;
      } finally {
        URL.revokeObjectURL(url);
      }
      if (width > 4096 || height > 4096)
        throw Error("한 변 4096px 이하 그림을 사용하세요.");
      const start = await cosmeticsRequest<{
        uploadURL: string;
        objectPath: string;
      }>("/admin/game-media/uploads/request-url", {
        method: "POST",
        signal: c.signal,
        body: JSON.stringify({
          mediaType: "OBSERVER_ART",
          name: file.name,
          size: file.size,
          contentType: file.type,
        }),
      });
      const put = await fetch(start.uploadURL, {
        method: "PUT",
        signal: c.signal,
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!put.ok) throw Error("그림 전송에 실패했습니다.");
      pending = await cosmeticsRequest<Record<string, unknown>>(
        "/admin/game-media/uploads/complete",
        {
          method: "POST",
          signal: c.signal,
          body: JSON.stringify({
            mediaType: "OBSERVER_ART",
            objectPath: start.objectPath,
            contentType: file.type,
          }),
        },
      );
      const result = await cosmeticsRequest<{ media: ImageRecord }>(
        "/admin/game-media",
        {
          method: "POST",
          signal: c.signal,
          body: JSON.stringify({
            ...pending,
            name: file.name,
            fileName: file.name,
            contentType: file.type,
            width,
            height,
            gameEnabled: false,
            titleEnabled: false,
            volume: 100,
          }),
        },
      );
      pending = null;
      if (!alive.current) return;
      setImages((list) => [...list, result.media]);
      patch({ imageId: result.media.id });
      setMessage(
        "그림을 등록했습니다. 미리보기를 확인하고 저장을 눌러 주세요.",
      );
    } catch (e) {
      if (alive.current)
        setError(e instanceof Error ? e.message : "그림 등록 실패");
    } finally {
      clearTimeout(deadline);
      if (pending)
        void cosmeticsRequest("/admin/game-media/uploads/discard", {
          method: "POST",
          body: JSON.stringify(pending),
        }).catch(() => {});
      controller.current = null;
      if (alive.current) setBusy(false);
    }
  }
  async function remove() {
    const imageId = config.reactions[kind].imageId;
    if (!imageId) return;
    setBusy(true);
    setError("");
    try {
      await cosmeticsRequest(
        "/admin/game-media/" + encodeURIComponent(imageId),
        { method: "DELETE" },
      );
      setImages((list) => list.filter((i) => i.id !== imageId));
      patch({ imageId: null });
      setMessage("사용하지 않는 그림을 삭제했습니다.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "삭제 실패");
    } finally {
      setBusy(false);
    }
  }
  const reaction = config.reactions[kind],
    image = images.find((i) => i.id === reaction.imageId);
  const inUse = !!image && !!saved && OBSERVER_KINDS.some((k) => saved.config.reactions[k].imageId === image.id);
  return (
    <section className="ak-page" aria-label="관찰자 관리">
      {error && <Notice tone="error">{error}</Notice>}
      {message && <Notice tone="ok">{message}</Notice>}
      {!saved && busy && <p role="status">불러오는 중…</p>}
      {!saved && !busy && <Button onClick={() => void load()}>설정 다시 불러오기</Button>}
      <fieldset disabled={busy || !saved} className="ak-page">
        <legend className="sr-only">관찰자 설정</legend>
        <Panel title="관찰자" hint="경기를 구경하면서 한마디씩 하는 캐릭터예요.">
          <Toggle label="게임에 관찰자 나오기" checked={config.enabled} onChange={(enabled) => setConfig((c) => ({ ...c, enabled }))} />
          <Grid cols={3}>
            <Field label="이름"><input aria-label="관찰자 표시 이름" maxLength={24} value={config.name} onChange={(e) => setConfig((c) => ({ ...c, name: e.target.value }))} /></Field>
            <Field label="큰 일에 말하는 간격" hint="12~120초"><NumberInput ariaLabel="큰 사건 최소 간격" min={12} max={120} suffix="초" value={config.majorInterval} onChange={(majorInterval) => setConfig((c) => ({ ...c, majorInterval }))} /></Field>
            <Field label="보통 일에 말하는 간격" hint="35~300초"><NumberInput ariaLabel="일반 반응 최소 간격" min={35} max={300} suffix="초" value={config.ordinaryInterval} onChange={(ordinaryInterval) => setConfig((c) => ({ ...c, ordinaryInterval }))} /></Field>
          </Grid>
        </Panel>
        <Panel title="언제 무슨 말을 할까요?" hint="상황을 고르고 대사를 적어 주세요. 여러 줄이면 번갈아 말해요.">
          <div className="ak-chips" role="group" aria-label="편집할 반응">{OBSERVER_KINDS.map((k) => <Chip key={k} on={kind === k} onClick={() => setKind(k)}>{OBSERVER_LABELS[k]}{config.reactions[k].enabled ? "" : " (꺼짐)"}</Chip>)}</div>
          <Toggle label="이 상황에 말하기" checked={reaction.enabled} onChange={(enabled) => patch({ enabled })} />
          <Field label="대사 (한 줄에 하나씩)" hint="한 줄 60자, 12줄까지. 비워 두면 표정만 나와요."><textarea rows={4} aria-label="관찰자 대사 목록" value={reaction.lines.join("\n")} onChange={(e) => patch({ lines: e.target.value.split("\n") })} onBlur={() => patch({ lines: reaction.lines.filter((l) => l.trim()) })} /></Field>
          <Grid>
            <Field label="표정 그림"><select aria-label="관찰자 스프라이트" value={reaction.imageId ?? ""} onChange={(e) => patch({ imageId: e.target.value || null })}><option value="">기본 그림</option>{images.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></Field>
            <Field label="새 그림" hint="배경이 투명한 PNG·WebP 한 장, 10MB까지"><label className="ak-image-pick">그림 올리기<input aria-label="관찰자 그림 업로드" type="file" accept="image/png,image/webp,.png,.webp" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} /></label></Field>
          </Grid>
          {image && <>
            <Grid>{([["focusX", "폰에서 얼굴 좌우 위치"], ["focusY", "폰에서 얼굴 위아래 위치"]] as const).map(([k, label]) => <Field key={k} label={`${label} ${reaction[k]}%`}><input aria-label={label} type="range" min={0} max={100} value={reaction[k]} onChange={(e) => patch({ [k]: Number(e.target.value) })} /></Field>)}</Grid>
            <div className="ak-row-actions"><Button kind="danger" disabled={inUse} onClick={() => void remove()}>이 그림 지우기</Button>{inUse && <small className="ak-hint" style={{ margin: 0 }}>쓰고 있는 그림은 지울 수 없어요.</small>}</div>
          </>}
          <Tabs<"phone" | "pc"> value={compact ? "phone" : "pc"} onChange={(v) => setCompact(v === "phone")} tabs={[["phone", "폰 미리보기"], ["pc", "PC 미리보기"]] as const} />
          <div className="ko-observer-preview">
            <ObserverMessage key={kind + String(compact)} kind={kind} config={config} imageUrl={image?.assetUrl} line={reaction.lines.find((l) => l.trim()) ?? ""} compact={compact} narrow={compact} />
          </div>
        </Panel>
        {dirty && <div className="kcb-float"><b>저장을 눌러야 다음 경기부터 나와요</b><Button kind="primary" onClick={() => void save()}>관찰자 설정 저장</Button></div>}
      </fieldset>
    </section>
  );
}
