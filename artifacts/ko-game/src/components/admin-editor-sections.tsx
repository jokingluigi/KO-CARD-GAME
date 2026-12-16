import { adminConfirm } from "./admin-confirm";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
type DirtyContext = { register: (id: string, dirty: boolean) => void };
export const AdminDirtyContext = createContext<DirtyContext>({
  register: () => {},
});
export function useAdminDraftGuard(
  active: boolean,
  value: unknown,
  resetToken?: string,
) {
  const { register } = useContext(AdminDirtyContext),
    id = useId(),
    baseline = useRef<string | null>(null);
  const reset = useRef(resetToken);
  const serialized = JSON.stringify(value);
  if (resetToken !== reset.current) {
    baseline.current = active ? serialized : null;
    reset.current = resetToken;
  }
  if (!active) baseline.current = null;
  else if (baseline.current === null) baseline.current = serialized;
  const dirty = active && baseline.current !== serialized;
  useEffect(() => {
    register(id, dirty);
    return () => register(id, false);
  }, [id, dirty, register]);
  return dirty;
}
/** Asks before throwing away unsaved edits (shared admin dialog). Resolves true right away when nothing is unsaved. */
export async function confirmDiscardAdminDraft(dirty: boolean): Promise<boolean> {
  return (
    !dirty ||
    (await adminConfirm(
      "저장하지 않은 변경사항이 있어요.\n지금 나가면 고친 내용이 사라져요. 버리고 이동할까요?",
    ))
  );
}
let requestedSection: string | null = null;
/** 카드·챔피언 편집 화면 안에 자세한 편집기를 그대로 펼칠 때 쓴다 (따로 뜨는 창 없이). */
export type AdminEmbed = { section: string; close: { current: (() => void) | null }; reveal?: (label: string) => void };
export const AdminEmbedContext = createContext<AdminEmbed | null>(null);
/** The next detailed editor opens on the section with this label (used by the section tabs in 카드·챔피언 편집). */
export function requestAdminEditorSection(label: string | null) { requestedSection = label; }
/**
 * 기본 편집 화면 위 탭으로 자세한 편집을 "같은 화면 안에" 펼친다.
 * 탭끼리 오갈 때는 같은 편집기를 그대로 두고(고친 내용 유지), 기본으로 돌아가거나
 * 다른 항목을 고를 때만 편집기에게 닫기를 부탁한다(저장 안 한 내용이 있으면 편집기가 묻는다).
 */
export function useEmbeddedEditor(own: readonly string[] = []) {
  const [section, setSection] = useState<string | null>(null);
  const [key, setKey] = useState(0);
  const close = useRef<(() => unknown) | null>(null);
  const leaving = useRef<{ next: string | null; after?: () => void } | null>(null);
  const editorOf = (label: string | null) => (label && own.includes(label) ? label : "main");
  async function go(next: string | null, after?: () => void) {
    if (section === null) { setSection(next); after?.(); return; }
    if (next !== null && !after && editorOf(next) === editorOf(section)) { setSection(next); return; }
    if (!close.current) { setSection(next); after?.(); return; }
    leaving.current = { next, after };
    await close.current();
    window.setTimeout(() => { leaving.current = null; }, 400);
  }
  /** 편집기가 끝났을 때(저장하거나 닫힘). reload(id)는 목록을 다시 읽고 그 항목을 고른다. */
  function done(id: string | undefined, reload: (id?: string) => void, closed = false) {
    const l = leaving.current;
    leaving.current = null;
    if (l) {
      setSection(l.next);
      setKey((k) => k + 1);
      if (l.after) l.after(); else reload(id);
      return;
    }
    if (closed || !id) { setSection(null); reload(id); return; }
    setKey((k) => k + 1); // 저장됨: 같은 탭에 머물고 저장된 내용으로 다시 연다
    reload(id);
  }
  const embed = useMemo<AdminEmbed | null>(
    () => (section ? { section, close, reveal: (label: string) => setSection(label) } : null),
    [section],
  );
  return { section, key, go, done, embed };
}

export function AdminEditorSections({
  panels,
  children,
}: {
  panels: { id: string; label: string }[];
  children: ReactNode[];
}) {
  const prefix = useId();
  const embed = useContext(AdminEmbedContext);
  const sectionRoot=useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(() => {
    const hit = requestedSection ? panels.find((p) => p.label === requestedSection) : undefined;
    requestedSection = null;
    return hit?.id ?? panels[0]?.id;
  });
  const embedId = embed ? panels.find((p) => p.label === embed.section)?.id : undefined;
  const current = embedId ?? active;
  const show = (id: string | undefined) => {
    if (!id) return;
    const label = panels.find((p) => p.id === id)?.label;
    if (embed && label && label !== embed.section) embed.reveal?.(label);
    setActive(id);
  };
  const showRef = useRef(show);
  showRef.current = show;
  useEffect(()=>{
    const node=sectionRoot.current;
    if(!node)return;
    const reveal=(event:Event)=>{
      const field=event.target as HTMLElement;
      const panel=field.closest<HTMLElement>('[data-admin-panel]');
      if(panel?.dataset.adminPanel)showRef.current(panel.dataset.adminPanel);
      for(let parent=field.parentElement;parent&&parent!==node;parent=parent.parentElement)if(parent instanceof HTMLDetailsElement)parent.open=true;
      requestAnimationFrame(()=>{field.focus({preventScroll:true});field.scrollIntoView({block:'center',behavior:'instant'});});
    };
    node.addEventListener('ko-admin-reveal-field',reveal);
    return()=>node.removeEventListener('ko-admin-reveal-field',reveal);
  },[]);
  return (
    <div ref={sectionRoot}
      className="admin-editor-sections min-w-0 md:col-span-2"
      data-embedded={embedId ? true : undefined}
      onInvalidCapture={(e) => {
        const panel = (e.target as HTMLElement).closest<HTMLElement>(
          "[data-admin-panel]",
        );
        if (panel?.dataset.adminPanel) show(panel.dataset.adminPanel);
      }}
    >
      <div
        hidden={Boolean(embedId)}
        className="admin-editor-tabs"
        onKeyDown={(e) => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key))
            return;
          e.preventDefault();
          const index = panels.findIndex((p) => p.id === current);
          const next =
            e.key === "Home"
              ? 0
              : e.key === "End"
                ? panels.length - 1
                : (index + (e.key === "ArrowRight" ? 1 : -1) + panels.length) %
                  panels.length;
          setActive(panels[next].id);
          document.getElementById(prefix + "tab-" + panels[next].id)?.focus();
        }}
        role="tablist"
        aria-label="편집 설정"
      >
        {panels.map((p,index) => (
          <button
            type="button"
            role="tab"
            aria-selected={current === p.id}
            tabIndex={current === p.id ? 0 : -1}
            aria-controls={prefix + "panel-" + p.id}
            id={prefix + "tab-" + p.id}
            key={p.id}
            onClick={() => setActive(p.id)}
          >
            <span className="admin-editor-tab-number" aria-hidden="true">{index+1}</span>{p.label}
          </button>
        ))}
      </div>
      {panels.map((p, i) => (
        <section
          className="admin-editor-panel"
          role="tabpanel"
          hidden={current !== p.id}
          aria-labelledby={prefix + "tab-" + p.id}
          id={prefix + "panel-" + p.id}
          data-admin-panel={p.id}
          key={p.id}
        >
          {!embedId && <h4>{p.label}</h4>}
          <div className="grid min-w-0 gap-4 md:grid-cols-2">{children[i]}</div>
        </section>
      ))}
    </div>
  );
}

export function useAdminMutableDraft(value: unknown, identity?: string) {
  const [revision, setRevision] = useState(0);
  const dirty = useAdminDraftGuard(
    true,
    value,
    JSON.stringify([identity, revision]),
  );
  return {
    dirty,
    markSaved: () => setRevision((v) => v + 1),
    confirm: () => confirmDiscardAdminDraft(dirty),
  };
}
