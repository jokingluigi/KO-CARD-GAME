/** Asset failures need a fresh document: React.lazy retains its rejected import. */
export function isScreenAssetFailure(error: Error): boolean {
  return /ChunkLoadError|Loading (?:CSS )?chunk [\s\S]*failed|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i.test(
    error.name + ": " + error.message,
  );
}

const AUTO_RELOAD_KEY = 'ko-asset-auto-reload-at';

/**
 * 새 버전이 올라간 직후 예전 화면 파일을 못 찾을 때, 플레이어가 버튼을 누르지 않아도 한 번만 자동으로 새로 불러온다.
 * 30초 안에 또 실패하면(진짜 연결 문제) 무한 새로고침을 막기 위해 다시 하지 않고 안내 화면을 그대로 둔다.
 */
export function shouldAutoReloadAfterAssetFailure(now: number, lastReloadAt: number | null): boolean {
  return lastReloadAt === null || !Number.isFinite(lastReloadAt) || now - lastReloadAt > 30_000;
}

export function autoReloadOnceAfterAssetFailure(): boolean {
  try {
    const raw = sessionStorage.getItem(AUTO_RELOAD_KEY);
    const now = Date.now();
    if (!shouldAutoReloadAfterAssetFailure(now, raw === null ? null : Number(raw))) return false;
    sessionStorage.setItem(AUTO_RELOAD_KEY, String(now));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}
