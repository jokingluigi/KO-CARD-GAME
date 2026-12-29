import {confirmDiscardAdminDraft} from './admin-editor-sections';
import {AdminObserverManager} from './admin-observer-manager';
import { Button, Notice, Panel, Tabs, Toggle } from "./admin-kit";
import { sizedImage } from "@/lib/sized-image";
import {SavedAudioStartControl} from './audio-start-control';
import {AdminHomeMenuArt} from "./admin-home-menu-art";
import { useEffect, useMemo, useRef, useState } from "react";
import { audioManager } from "../audio/audio-manager";

type MediaType =
  | "BACKGROUND"
  | "BGM"
  | "VICTORY_BGM"
  | "DEFEAT_BGM"
  | "LIGHT_ATTACK"
  | "NORMAL_ATTACK"
  | "HEAVY_ATTACK"
  | "VERY_HEAVY_ATTACK";
type ResultMediaType = "VICTORY_BGM" | "DEFEAT_BGM";
type AttackMediaType = Exclude<MediaType, "BACKGROUND" | "BGM" | ResultMediaType>;
const resultSoundConfig: Array<{type: ResultMediaType; title: string}> = [
  {type: "VICTORY_BGM", title: "승리 음악"}, {type: "DEFEAT_BGM", title: "패배 음악"},
];
const isResultMusic = (type: MediaType): type is ResultMediaType => type === "VICTORY_BGM" || type === "DEFEAT_BGM";
const isMusic = (type: MediaType) => type === "BGM" || isResultMusic(type);

const attackSoundConfig: Array<{ type: AttackMediaType; title: string }> = [
  { type: "LIGHT_ATTACK", title: "약한 공격음 (0~1)" },
  { type: "NORMAL_ATTACK", title: "일반 공격음 (2~3)" },
  { type: "HEAVY_ATTACK", title: "강한 공격음 (4~5)" },
  { type: "VERY_HEAVY_ATTACK", title: "매우 강한 공격음 (6 이상)" },
];

type MediaRecord = {
  id: string;
  mediaType: MediaType;
  name: string;
  assetId: string;
  assetUrl: string;
  fileName: string;
  contentType: string;
  width: number | null;
  height: number | null;
  volume: number;
  gameEnabled: boolean;
  titleEnabled: boolean;
};

type Props = {
  onUnauthorized: () => void;
};

const apiBase = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/admin`;
const imageAccept = ".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp";
const audioAccept = ".mp3,.ogg,.wav,audio/mpeg,audio/ogg,audio/wav,audio/x-wav";

async function readMessage(response: Response) {
  try {
    return ((await response.json()) as { message?: string }).message ?? "요청을 처리하지 못했습니다.";
  } catch {
    return "요청을 처리하지 못했습니다.";
  }
}

function isImage(file: File) {
  return ["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    /\.(png|jpe?g|webp)$/i.test(file.name);
}

function isAudio(file: File) {
  return ["audio/mpeg", "audio/ogg", "audio/wav", "audio/x-wav"].includes(file.type) ||
    /\.(mp3|ogg|wav)$/i.test(file.name);
}

function useViewportInfo() {
  const [viewport, setViewport] = useState(() => ({
    width: typeof window === "undefined" ? 0 : window.innerWidth,
    height: typeof window === "undefined" ? 0 : window.innerHeight,
  }));

  useEffect(() => {
    const update = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  return viewport;
}

export function AdminGameMediaManager({ onUnauthorized }: Props) {
  const [media, setMedia] = useState<MediaRecord[]>([]);
  const [backgroundName, setBackgroundName] = useState("");
  const [bgmName, setBgmName] = useState("");
  const [resultNames, setResultNames] = useState<Record<ResultMediaType, string>>({VICTORY_BGM:"",DEFEAT_BGM:""});
  const [attackNames, setAttackNames] = useState<Record<AttackMediaType, string>>({
    LIGHT_ATTACK: "",
    NORMAL_ATTACK: "",
    HEAVY_ATTACK: "",
    VERY_HEAVY_ATTACK: "",
  });
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState<MediaType | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [message, setMessage] = useState("");
  const viewport = useViewportInfo();

  const backgrounds = media.filter((item) => item.mediaType === "BACKGROUND");
  const bgms = media.filter((item) => item.mediaType === "BGM");
  const viewportRatio = viewport.height > 0 ? viewport.width / viewport.height : 1;
  const viewportRatioLabel = viewport.height > 0
    ? `${viewport.width} × ${viewport.height}px / ${viewportRatio.toFixed(2)}:1`
    : "현재 viewport 확인 중";

  const backgroundGuidance = useMemo(() => ({
    recommended: viewport.height > 0
      ? `${viewport.width} × ${viewport.height}px 이상`
      : "현재 viewport 이상",
    ratio: viewport.height > 0
      ? `${viewportRatio.toFixed(2)}:1 (현재 viewport 기준)`
      : "100vw / 100dvh",
  }), [viewport.height, viewport.width, viewportRatio]);

  useEffect(() => {
    void loadMedia();
    return () => {
      audioManager.stopBgm();
      audioManager.stopAttack();
    };
  }, []);

  async function loadMedia() {
    setLoading(true);
    try {
      const response = await fetch(`${apiBase}/game-media`, { credentials: "include" });
      if (response.status === 401) {
        onUnauthorized();
        return;
      }
      if (!response.ok) throw new Error(await readMessage(response));
      const body = (await response.json()) as { media?: MediaRecord[] };
      setMedia(body.media ?? []);
    } catch (reason) {
      setErrorMessage(reason instanceof Error ? reason.message : "백그라운드 정보를 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }

  async function upload(file: File, mediaType: MediaType) {
    const valid = mediaType === "BACKGROUND" ? isImage(file) : isAudio(file);
    if (!valid) {
      setErrorMessage(mediaType === "BACKGROUND"
        ? "PNG, JPG, JPEG, WEBP 파일만 선택할 수 있습니다."
        : "MP3, OGG, WAV 파일만 선택할 수 있습니다.");
      return;
    }

    setUploading(mediaType);
    setErrorMessage("");
    setMessage("");
    let pending: { mediaType: MediaType; assetId: string; uploadToken: string } | null = null;
    try {
      let width: number | null = null;
      let height: number | null = null;
      if (mediaType === "BACKGROUND") {
        const objectUrl = URL.createObjectURL(file);
        try {
          const image = new window.Image();
          await new Promise<void>((resolve, reject) => {
            image.onload = () => resolve();
            image.onerror = () => reject(new Error("이미지 크기를 확인하지 못했습니다."));
            image.src = objectUrl;
          });
          width = image.naturalWidth;
          height = image.naturalHeight;
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
      }

      const requestResponse = await fetch(`${apiBase}/game-media/uploads/request-url`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mediaType,
          name: file.name,
          size: file.size,
          contentType: file.type,
        }),
      });
      if (requestResponse.status === 401) {
        onUnauthorized();
        return;
      }
      if (!requestResponse.ok) throw new Error(await readMessage(requestResponse));
      const uploadInfo = await requestResponse.json() as {
        uploadURL: string;
        objectPath: string;
        contentType: string;
      };
      const uploadResponse = await fetch(uploadInfo.uploadURL, {
        method: "PUT",
        headers: { "Content-Type": uploadInfo.contentType },
        body: file,
      });
      if (!uploadResponse.ok) throw new Error("파일 저장에 실패했습니다.");

      const completeResponse = await fetch(`${apiBase}/game-media/uploads/complete`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mediaType,
          objectPath: uploadInfo.objectPath,
          contentType: uploadInfo.contentType,
        }),
      });
      if (!completeResponse.ok) throw new Error(await readMessage(completeResponse));
      const completed = await completeResponse.json() as {
        mediaType: MediaType;
        assetId: string;
        assetUrl: string;
        uploadToken: string;
      };
      pending = completed;

      const name = (
        mediaType === "BACKGROUND"
          ? backgroundName
          : mediaType === "BGM"
            ? bgmName
            : isResultMusic(mediaType) ? resultNames[mediaType] : attackNames[mediaType]
      ).trim() || file.name;
      const saveResponse = await fetch(`${apiBase}/game-media`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mediaType,
          name,
          assetId: completed.assetId,
          assetUrl: completed.assetUrl,
          fileName: file.name,
          contentType: uploadInfo.contentType,
          width,
          height,
          volume: 100,
          gameEnabled: true,
          titleEnabled: false,
          uploadToken: completed.uploadToken,
        }),
      });
      if (!saveResponse.ok) throw new Error(await readMessage(saveResponse));
      if (mediaType === "BACKGROUND") setBackgroundName("");
      else if (mediaType === "BGM") setBgmName("");
      else if (isResultMusic(mediaType)) setResultNames(current => ({...current, [mediaType]: ""}));
      else setAttackNames((current) => ({ ...current, [mediaType]: "" }));
      setMessage(`${mediaType === "BACKGROUND" ? "배경 이미지" : mediaType === "BGM" ? "BGM" : [...attackSoundConfig,...resultSoundConfig].find((entry) => entry.type === mediaType)?.title ?? "오디오"}을 등록했습니다.`);
      await loadMedia();
      pending = null;
    } catch (reason) {
      setErrorMessage(reason instanceof Error ? reason.message : "파일을 등록하지 못했습니다.");
    } finally {
      if (pending) {
        await fetch(`${apiBase}/game-media/uploads/discard`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(pending),
        });
      }
      setUploading(null);
    }
  }

  async function patchItem(item: MediaRecord, patch: Partial<Pick<MediaRecord, "name" | "gameEnabled" | "titleEnabled" | "volume">> & {startSeconds?:number}) {
    const response = await fetch(`${apiBase}/game-media/${encodeURIComponent(item.id)}`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (response.status === 401) {
      onUnauthorized();
      return;
    }
    if (!response.ok) {
      setErrorMessage(await readMessage(response));
      return;
    }
    const body = await response.json() as { media: MediaRecord };
    if (patch.startSeconds !== undefined) setMessage(`재생 시작 지점을 ${patch.startSeconds}초로 저장했습니다.`);
    setMedia((current) => current.map((entry) => entry.id === item.id ? body.media : isResultMusic(item.mediaType) && patch.gameEnabled && entry.mediaType === item.mediaType ? {...entry, gameEnabled:false} : entry));
  }

  async function deleteItem(item: MediaRecord) {
    if (isMusic(item.mediaType)) audioManager.stopBgm();
    else if (item.mediaType !== "BACKGROUND") audioManager.stopAttack();
    const response = await fetch(`${apiBase}/game-media/${encodeURIComponent(item.id)}`, {
      method: "DELETE",
      credentials: "include",
    });
    if (response.status === 401) {
      onUnauthorized();
      return;
    }
    if (!response.ok) {
      setErrorMessage(await readMessage(response));
      return;
    }
    setMedia((current) => current.filter((entry) => entry.id !== item.id));
    setMessage(`${item.mediaType === "BACKGROUND" ? "배경 이미지" : item.mediaType === "BGM" ? "BGM" : "공격음"}을 삭제했습니다.`);
  }

  const ratioWarning = (item: MediaRecord) => {
    if (!item.width || !item.height || viewport.height === 0) return null;
    const ratio = item.width / item.height;
    return Math.abs(ratio - viewportRatio) / viewportRatio > 0.12;
  };

  const [observerDirty,setObserverDirty]=useState(false);
  type MediaTab = "home" | "bg" | "bgm" | "hit" | "result" | "observer";
  const [mediaTab, setTab] = useState<MediaTab>(() => { const tab = new URLSearchParams(window.location.search).get("tab"); return ["home", "bg", "bgm", "hit", "result", "observer"].includes(tab ?? "") ? tab as MediaTab : "bgm"; });
  const setMediaTab = (tab: MediaTab) => { setTab(tab); history.replaceState(history.state, "", `${window.location.pathname}?tab=${tab}`); };
  return (
    <div className="ak-page">
      <Tabs<MediaTab> value={mediaTab} onChange={tab=>{void confirmDiscardAdminDraft(observerDirty).then(ok=>{if(ok)setMediaTab(tab);});}} tabs={[["bgm", "배경 음악"], ["result", "승리·패배 음악"], ["hit", "공격 소리"], ["bg", "게임 배경 그림"], ["home", "홈 화면"], ["observer", "관찰자"]] as const} />
      {(errorMessage || message) && <Notice tone={errorMessage ? "error" : "ok"}>{errorMessage || message}</Notice>}
      {loading && mediaTab !== "home" && <p className="ak-hint">불러오는 중…</p>}
      {mediaTab === "observer" && <AdminObserverManager onDirty={setObserverDirty}/>}
      {mediaTab === "home" && <AdminHomeMenuArt onUnauthorized={onUnauthorized}/>}
      {mediaTab === "bg" && <MediaSection
        title="게임 배경 그림"
        description="가로로 긴 그림(1920×1080 이상)이 좋아요. 화면에 따라 가장자리가 조금 잘릴 수 있으니 중요한 건 가운데에 두세요."
        items={backgrounds}
        name={backgroundName}
        setName={setBackgroundName}
        accept={imageAccept}
        uploading={uploading === "BACKGROUND"}
        onUpload={(file) => void upload(file, "BACKGROUND")}
        onPatch={patchItem}
        onDelete={deleteItem}
        ratioWarning={ratioWarning}
      />}
      {mediaTab === "bgm" && <><MediaSection
        title="배경 음악"
        description="켜 둔 음악 중 하나가 경기마다 골라져서 계속 반복돼요. MP3·OGG·WAV"
        items={bgms}
        name={bgmName}
        setName={setBgmName}
        accept={audioAccept}
        uploading={uploading === "BGM"}
        onUpload={(file) => void upload(file, "BGM")}
        onPatch={patchItem}
        onDelete={deleteItem}
        ratioWarning={() => null}
      /></>}
      {mediaTab === "hit" && <>
        <Notice>공격력에 맞는 소리가 골라져요. 아무것도 안 올리면 게임에 들어 있는 타격음을 써요. MP3·OGG·WAV, 최대 20MB</Notice>
        {attackSoundConfig.map(({ type, title }) => (
          <MediaSection
            key={type}
            title={title}
            items={media.filter((item) => item.mediaType === type)}
            name={attackNames[type]}
            setName={(value) => setAttackNames((current) => ({ ...current, [type]: value }))}
            accept={audioAccept}
            uploading={uploading === type}
            onUpload={(file) => void upload(file, type)}
            onPatch={patchItem}
            onDelete={deleteItem}
            ratioWarning={() => null}
          />
        ))}
      </>}
      {mediaTab === "result" && <>
  {resultSoundConfig.map(({type,title}) => <MediaSection key={type}
    title={title} description="결과 화면에서 한 번 나와요. 한 곡만 켤 수 있어요." items={media.filter(item => item.mediaType === type)}
    name={resultNames[type]} setName={value => setResultNames(current => ({...current,[type]:value}))}
    accept={audioAccept} uploading={uploading === type} onUpload={file => void upload(file,type)}
    onPatch={patchItem} onDelete={deleteItem} ratioWarning={() => null}
  />)}
</>}
    </div>
  );
}

type Patch = Partial<Pick<MediaRecord, "name" | "gameEnabled" | "titleEnabled" | "volume">> & { startSeconds?: number };
function MediaSection({ title, description, items, name, setName, accept, uploading, onUpload, onPatch, onDelete, ratioWarning, empty = "올린 것이 없어서 기본 것을 쓰고 있어요." }: {
  title: string; description?: string; items: MediaRecord[]; name: string; setName: (value: string) => void; accept: string; uploading: boolean; empty?: string;
  onUpload: (file: File) => void; onPatch: (item: MediaRecord, patch: Patch) => Promise<void>; onDelete: (item: MediaRecord) => Promise<void>; ratioWarning: (item: MediaRecord) => boolean | null;
}) {
  return (
    <Panel title={title} hint={description} right={<span className="ak-count">{items.length ? `${items.length}개 · 쓰는 중 ${items.filter((i) => i.gameEnabled || i.titleEnabled).length}개` : ""}</span>}>
      <div className="ak-upload">
        <input value={name} onChange={(event) => setName(event.target.value)} placeholder="이름 (안 적으면 파일 이름)" aria-label={`${title} 이름`} />
        <label className="ak-image-pick" data-busy={uploading || undefined}>{uploading ? "올리는 중…" : "파일 올리기"}<input type="file" accept={accept} disabled={uploading} onChange={(event) => { const file = event.target.files?.[0]; if (file) onUpload(file); event.currentTarget.value = ""; }} /></label>
      </div>
      {items.length === 0 ? <p className="ak-hint" style={{ margin: 0 }}>{empty}</p> : <ul className="ak-media">{items.map((item) => <MediaRow key={item.id} item={item} onPatch={onPatch} onDelete={onDelete} warning={ratioWarning(item)} />)}</ul>}
    </Panel>
  );
}

function MediaRow({ item, onPatch, onDelete, warning }: { item: MediaRecord; onPatch: (item: MediaRecord, patch: Patch) => Promise<void>; onDelete: (item: MediaRecord) => Promise<void>; warning: boolean | null }) {
  const [volume, setVolume] = useState(item.volume);
  const [more, setMore] = useState(false);
  const wait = useRef<number | null>(null);
  useEffect(() => setVolume(item.volume), [item.volume]);
  useEffect(() => () => { if (wait.current) window.clearTimeout(wait.current); }, []);
  const image = item.mediaType === "BACKGROUND", music = isMusic(item.mediaType);
  return (
    <li data-image={image || undefined}>
      {image && <img src={sizedImage(item.assetUrl, 384)} alt="" loading="lazy" />}
      <div className="ak-media__main">
        <input defaultValue={item.name} aria-label="이름" onBlur={(event) => { const next = event.target.value.trim(); if (next && next !== item.name) void onPatch(item, { name: next }); }} />
        {image && <small>{item.width}×{item.height}{warning ? " · 지금 화면과 비율이 달라서 가장자리가 잘려요" : ""}</small>}
        <div className="ak-media__use">
          <Toggle label={image || item.mediaType === "BGM" ? "경기 중에 쓰기" : "쓰기"} checked={item.gameEnabled} onChange={(gameEnabled) => void onPatch(item, { gameEnabled })} />
          {(image || item.mediaType === "BGM") && <Toggle label="첫 화면에 쓰기" checked={item.titleEnabled} onChange={(titleEnabled) => void onPatch(item, { titleEnabled })} />}
        </div>
      </div>
      <div className="ak-media__tools">
        {!image && <>
          <Button onClick={() => (music ? audioManager.previewBgm(item.assetUrl, volume) : audioManager.previewAttack(item.assetUrl, volume))}>▶ 듣기</Button>
          <Button onClick={() => (music ? audioManager.stopBgm() : audioManager.stopAttack())}>■</Button>
          <label className="ak-media__volume">소리 {volume}%<input type="range" min="0" max="100" aria-label={`${item.name} 소리 크기`} value={volume} onChange={(event) => {
            const next = Number(event.target.value); setVolume(next);
            if (wait.current) window.clearTimeout(wait.current); // 막대를 끄는 동안 저장 요청이 수십 번 나가지 않게
            wait.current = window.setTimeout(() => void onPatch(item, { volume: next }), 450);
          }} /></label>
        </>}
        {music && <Button onClick={() => setMore((v) => !v)}>{more ? "접기" : "시작 위치"}</Button>}
        <Button kind="danger" onClick={() => void onDelete(item)}>지우기</Button>
      </div>
      {more && <div className="ak-media__more"><SavedAudioStartControl url={item.assetUrl} volume={volume} label={item.name} onSave={(startSeconds) => onPatch(item, { startSeconds })} /></div>}
    </li>
  );
}
