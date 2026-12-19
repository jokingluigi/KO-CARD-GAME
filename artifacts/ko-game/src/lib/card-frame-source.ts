/**
 * 예전 프레임 기록의 절대 주소도 현재 화면의 이미지 창구로 읽는다.
 * 같은 업로드를 다른 출처에서 읽으면 픽셀 판독이 차단되어 설명 칸 위치를 잃는다.
 * 카드 프레임 업로드 경로만 정리하며 외부 이미지·다른 종류의 자산은 바꾸지 않는다.
 */
export function cardFrameSource(url: string | null | undefined, baseUrl = '/'): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url, 'https://card-frame.local');
    if (!['http:', 'https:'].includes(parsed.protocol)) return url;
    const base = baseUrl.replace(/\/$/, '');
    const pathname = base && parsed.pathname.startsWith(base + '/')
      ? parsed.pathname.slice(base.length) : parsed.pathname;
    if (!/^\/api\/storage\/objects\/uploads\/card-images\/[^/]+$/.test(pathname)) return url;
    return base + pathname + parsed.search + parsed.hash;
  } catch {
    return url;
  }
}

/** 재시도는 같은 등록 이미지의 주소만 다시 요청한다. 다른 그림은 선택하지 않는다. */
export function cardFrameRetrySource(url: string, attempt: number): string {
  if(attempt<=0)return url;
  try{
    const parsed=new URL(url,'https://card-frame.local');
    if(!['http:','https:'].includes(parsed.protocol))return url;
    parsed.searchParams.set('_frameRetry',String(attempt));
    return /^https?:\/\//i.test(url)||url.startsWith('//')?parsed.href:parsed.pathname+parsed.search+parsed.hash;
  }catch{return url;}
}
