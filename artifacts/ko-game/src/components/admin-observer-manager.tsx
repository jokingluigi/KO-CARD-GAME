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
        "그림을 등록했습니다. 미리보기를 확인하고 관찰자 설정 저장을 눌러 적용하세요.",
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
  return (
    <section className="ko-observer-editor space-y-4" aria-label="관찰자 관리">
      <header>
        <h3 className="text-xl font-bold text-amber-200">
          관찰자 · 대사와 스프라이트
        </h3>
        <p className="mt-2 text-sm text-neutral-300">
          표정별 대사와 그림을 바꿉니다. 한 줄에 대사 하나씩 적으면 번갈아
          표시합니다. 빈 원고는 표정만 보여줍니다.
        </p>
        <p className="mt-1 text-xs text-neutral-400">
          모바일은 필수 안내가 없는 때 안내칸을 공유합니다. 그림 등록 후 아래
          저장을 눌러야 적용됩니다.
        </p>
      </header>
      {!saved && busy && <p role="status">설정 불러오는 중…</p>}
      <fieldset disabled={busy || !saved} className="space-y-4">
        <legend className="sr-only">관찰자 설정</legend>
        <label className="flex min-h-11 items-center gap-3">
          <input
            aria-label="관찰자 켜기"
            type="checkbox"
            checked={config.enabled}
            onChange={(e) =>
              setConfig((c) => ({ ...c, enabled: e.target.checked }))
            }
          />
          게임에서 관찰자 표시
        </label>
        <label className="block">
          표시 이름{" "}
          <input
            aria-label="관찰자 표시 이름"
            maxLength={24}
            value={config.name}
            onChange={(e) => setConfig((c) => ({ ...c, name: e.target.value }))}
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            큰 사건 최소 간격(초)
            <input
              aria-label="큰 사건 최소 간격"
              className="ml-2 w-24"
              type="number"
              min={12}
              max={120}
              value={config.majorInterval}
              onChange={(e) =>
                setConfig((c) => ({
                  ...c,
                  majorInterval: Number(e.target.value),
                }))
              }
            />
          </label>
          <label>
            일반 반응 최소 간격(초)
            <input
              aria-label="일반 반응 최소 간격"
              className="ml-2 w-24"
              type="number"
              min={35}
              max={300}
              value={config.ordinaryInterval}
              onChange={(e) =>
                setConfig((c) => ({
                  ...c,
                  ordinaryInterval: Number(e.target.value),
                }))
              }
            />
          </label>
        </div>
        <label className="block">
          편집할 반응
          <select
            aria-label="편집할 반응"
            className="mt-1 block w-full"
            value={kind}
            onChange={(e) => setKind(e.target.value as ObserverKind)}
          >
            {OBSERVER_KINDS.map((k) => (
              <option key={k} value={k}>
                {OBSERVER_LABELS[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-3">
          <input
            aria-label="이 반응 사용"
            type="checkbox"
            checked={reaction.enabled}
            onChange={(e) => patch({ enabled: e.target.checked })}
          />
          이 반응 사용
        </label>
        <label className="block">
          대사 목록 · 한 줄에 하나
          <textarea
            aria-label="관찰자 대사 목록"
            value={reaction.lines.join("\n")}
            onChange={(e) => patch({ lines: e.target.value.split("\n") })}
            onBlur={() =>
              patch({ lines: reaction.lines.filter((l) => l.trim()) })
            }
          />
        </label>
        <p className="text-xs text-neutral-400">
          대사 한 개 60자·표정당 12개까지. 긴 대사는 모바일 안전 공간에 들어갈
          때만 표시합니다.
        </p>
        <label className="block">
          스프라이트 그림
          <select
            aria-label="관찰자 스프라이트"
            className="mt-1 block w-full"
            value={reaction.imageId ?? ""}
            onChange={(e) => patch({ imageId: e.target.value || null })}
          >
            <option value="">기본 {OBSERVER_LABELS[kind]} 그림</option>
            {images.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          새 스프라이트 업로드
          <input
            aria-label="관찰자 그림 업로드"
            className="mt-1 block"
            type="file"
            accept="image/png,image/webp,.png,.webp"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void upload(f);
              e.target.value = "";
            }}
          />
        </label>
        <p className="text-xs text-neutral-400">
          표정별 한 장짜리 투명 PNG·WebP를 넣으세요. 시트가 아닌 개별
          그림입니다. 최대 10MB·4096px.
        </p>
        {image && (
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["focusX", "모바일 얼굴 가로 기준점"],
                ["focusY", "모바일 얼굴 세로 기준점"],
              ] as const
            ).map(([k, label]) => (
              <label key={k}>
                {label} {reaction[k]}%
                <input
                  aria-label={label}
                  type="range"
                  min={0}
                  max={100}
                  value={reaction[k]}
                  onChange={(e) => patch({ [k]: Number(e.target.value) })}
                />
              </label>
            ))}
            <button
              type="button"
              className="border border-red-800 px-3"
              onClick={() => void remove()}
              disabled={
                !!saved &&
                OBSERVER_KINDS.some(
                  (k) => saved.config.reactions[k].imageId === image.id,
                )
              }
            >
              미사용 그림 삭제
            </button>
          </div>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            className="border px-3"
            aria-pressed={compact}
            onClick={() => setCompact(true)}
          >
            모바일 미리보기
          </button>
          <button
            type="button"
            className="border px-3"
            aria-pressed={!compact}
            onClick={() => setCompact(false)}
          >
            PC 미리보기
          </button>
        </div>
        <div className="ko-observer-preview">
          <ObserverMessage
            key={kind + String(compact)}
            kind={kind}
            config={config}
            imageUrl={image?.assetUrl}
            line={reaction.lines.find((l) => l.trim()) ?? ""}
            compact={compact}
            narrow={compact}
          />
        </div>
        <button
          type="button"
          className="border border-amber-600 bg-amber-950 px-5 disabled:opacity-40"
          disabled={!dirty}
          onClick={() => void save()}
        >
          관찰자 설정 저장
        </button>
        <p className="text-xs text-neutral-400">
          {dirty ? "저장하지 않은 변경이 있습니다." : "저장된 설정입니다."} 저장
          후 새 경기부터 적용됩니다.
        </p>
      </fieldset>
      {!saved && !busy && (
        <button
          type="button"
          className="min-h-11 border px-4"
          onClick={() => void load()}
        >
          설정 다시 불러오기
        </button>
      )}
      {busy && <p role="status">처리 중…</p>}
      {message && (
        <p role="status" className="text-amber-200">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="text-red-200">
          {error}
        </p>
      )}
    </section>
  );
}
