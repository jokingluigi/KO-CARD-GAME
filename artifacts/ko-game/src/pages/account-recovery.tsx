import {clearLocalSession} from '@/lib/auth-client';
import { FormEvent, useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { GamePageHeader } from "@/components/game-page-header";
const api = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "") + "/api/auth";
export default function AccountRecovery() {
  const token = useRef(
    new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "",
  );
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [confirmation, setConfirmation] = useState(""),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false),
    // 이메일 복구가 서버에 아직 설정되지 않았으면(null=확인 중) 입력부터 받지 않고 먼저 알려 준다(2026-12-12)
    [emailRecovery, setEmailRecovery] = useState<boolean | null>(null);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => {
    if (token.current) return;
    let active = true;
    fetch(api + "/recovery-options", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { emailRecovery?: boolean } | null) => { if (active) setEmailRecovery(data ? data.emailRecovery === true : true); })
      .catch(() => { if (active) setEmailRecovery(true); });
    return () => { active = false; };
  }, []);
  const recoveryUnavailable = !token.current && emailRecovery === false;
  useEffect(() => {
    if (token.current) history.replaceState(null, "", window.location.pathname);
    return () => pending.current?.abort();
  }, []);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending.current) return;
    setError("");
    setMessage("");
    const c = new AbortController();
    pending.current = c;
    setBusy(true);
    try {
      const r = await fetch(
        api + (token.current ? "/password/reset" : "/password/forgot"),
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.any([c.signal, AbortSignal.timeout(15000)]),
          body: JSON.stringify(
            token.current
              ? {
                  token: token.current,
                  password,
                  passwordConfirmation: confirmation,
                }
              : { email },
          ),
        },
      );
      const data = await r.json();
      if (!r.ok) throw Error(data.message ?? "요청을 처리하지 못했어요.");
      setMessage(data.message);
      if (token.current) {
        clearLocalSession();
        setDone(true);
        setPassword("");
        setConfirmation("");
      }
    } catch (e) {
      if (!c.signal.aborted)
        setError(
          e instanceof Error ? e.message : "잠시 후 다시 시도해 주세요.",
        );
    } finally {
      if (pending.current === c) pending.current = null;
      if (!c.signal.aborted) setBusy(false);
    }
  }
  return (
    <main className="ko-player-page ko-account-page">
      <div className="ko-page-content">
        <GamePageHeader
          eyebrow="계정 복구"
          title="비밀번호 재설정"
          description="계정에 등록한 이메일로 본인 확인 후 변경합니다."
        />
        <form onSubmit={submit} className="ko-account-form">
          {recoveryUnavailable && (
            <p role="status" className="ko-account-notice">
              지금은 이메일로 비밀번호를 찾을 수 없어요. 로그인할 수 있다면 설정 › 계정에서 비밀번호를 바꿀 수 있고,
              로그인이 안 되면 공지에 있는 운영 채널로 문의해 주세요.
            </p>
          )}
          {!done && !recoveryUnavailable &&
            (token.current ? (
              <>
                <label>
                  새 비밀번호
                  <input
                    type="password"
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </label>
                <label>
                  새 비밀번호 확인
                  <input
                    type="password"
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    value={confirmation}
                    onChange={(e) => setConfirmation(e.target.value)}
                  />
                </label>
              </>
            ) : (
              <label>
                가입한 이메일
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
            ))}
          {error && <p role="alert">{error}</p>}
          {message && <p role="status">{message}</p>}
          {!done && !recoveryUnavailable && (
            <button disabled={busy || (!token.current && emailRecovery === null)} className="ko-surface-action">
              {busy
                ? "처리 중…"
                : token.current
                  ? "새 비밀번호 저장"
                  : "재설정 메일 요청"}
            </button>
          )}
          <Link href="/" className="ko-surface-back">
            로그인으로 돌아가기
          </Link>
        </form>
      </div>
    </main>
  );
}
