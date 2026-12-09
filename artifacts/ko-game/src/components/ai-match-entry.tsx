import HomeEntry from './home-entry';
import { Link } from 'wouter';

/** Gate before authentication/catalog loading as well as the mode's launch code. */
export default function AiMatchEntry() {
  if (!import.meta.env.DEV && new URLSearchParams(window.location.search).get('mode') === 'battlefield') {
    return (
      <main className="grid min-h-[100dvh] place-content-center bg-black p-6 text-neutral-100" data-testid="battlefield-unavailable">
        <section className="max-w-md space-y-4">
          <h1 className="text-xl font-bold text-amber-200">개발 테스트 전용 모드입니다</h1>
          <p>현재 일반 사이트에서는 이 모드를 이용할 수 없습니다.</p>
          <Link href="/online" className="inline-flex min-h-11 items-center rounded border border-amber-700 px-4 text-amber-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300">대전 메뉴로 돌아가기</Link>
        </section>
      </main>
    );
  }
  return <HomeEntry />;
}
