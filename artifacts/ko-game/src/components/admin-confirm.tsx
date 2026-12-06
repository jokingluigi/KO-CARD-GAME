import { useEffect, useRef, useState } from "react";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import "./admin-confirm.css";
import { guessConfirmAction } from "../lib/admin-confirm-text";

/**
 * One confirm dialog for every admin screen, in place of the browser's own pop-up.
 * `adminConfirm(text)` resolves true/false. The first line of `text` is the question; the rest is detail.
 */
export type AdminConfirmOptions = {
  /** Button text. Guessed from the question when left out ("지우기", "회수하기", …). */
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red-copper accent for deletes and other things that cannot be undone. Guessed when left out. */
  danger?: boolean;
};
type Request = { id: number; title: string; detail: string[]; confirmLabel: string; cancelLabel: string; danger: boolean; resolve: (ok: boolean) => void };

let queue: Request[] = [];
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());


export function adminConfirm(text: string, options: AdminConfirmOptions = {}): Promise<boolean> {
  const [title, ...detail] = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const guessed = guessConfirmAction(text);
  if (typeof document === "undefined") return Promise.resolve(false);
  return new Promise<boolean>((resolve) => {
    queue = [...queue, {
      id: ++seq, title: title ?? "", detail,
      confirmLabel: options.confirmLabel ?? guessed.label, cancelLabel: options.cancelLabel ?? "취소",
      danger: options.danger ?? guessed.danger, resolve,
    }];
    emit();
  });
}

/**
 * Rendered once by the admin layout. Built on Radix AlertDialog so it stacks correctly on top of the
 * full-screen editor (also a Radix dialog): focus, Esc and clicks all go to the question.
 */
export function AdminConfirmHost() {
  const [, force] = useState(0);
  useEffect(() => { const l = () => force((n) => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  const current = queue[0];
  const answered = useRef<number | null>(null);
  const answer = (ok: boolean) => {
    if (!current || answered.current === current.id) return;
    answered.current = current.id;
    queue = queue.slice(1);
    current.resolve(ok);
    emit();
  };
  return (
    <AlertDialog.Root open={!!current} onOpenChange={(open) => { if (!open) answer(false); }}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="admin-confirm" />
        {current && (
          <AlertDialog.Content className="admin-confirm__box" data-danger={current.danger || undefined}
            onOpenAutoFocus={(e) => {
              // Dangerous questions start on "취소" so a stray Enter never deletes anything.
              if (!current.danger) { e.preventDefault(); (e.currentTarget as HTMLElement).querySelector<HTMLElement>(".admin-confirm__ok")?.focus(); }
            }}>
            <AlertDialog.Title>{current.title}</AlertDialog.Title>
            <AlertDialog.Description asChild>
              <div className="admin-confirm__detail">{current.detail.map((line, i) => <p key={i}>{line}</p>)}</div>
            </AlertDialog.Description>
            <div className="admin-confirm__actions">
              <AlertDialog.Cancel className="admin-confirm__cancel" onClick={() => answer(false)}>{current.cancelLabel}</AlertDialog.Cancel>
              <AlertDialog.Action className="admin-confirm__ok" onClick={() => answer(true)}>{current.confirmLabel}</AlertDialog.Action>
            </div>
          </AlertDialog.Content>
        )}
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
