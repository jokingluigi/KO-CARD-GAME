import { useEffect, useRef } from 'react';
import { useScreenImpact } from '../screen-impact';
import { setSignatureShaker } from './index';

/** 레전더리 고유 연출(등장이 아닌 때)이 화면을 흔들 수 있게 이어 주는 빈 컴포넌트. 화면 흔들기 설정 안쪽에 둔다. */
export function SignatureShakeBridge() {
  const screen = useScreenImpact(), screenRef = useRef(screen);
  screenRef.current = screen;
  useEffect(() => {
    setSignatureShaker((amplitude, x, y) => screenRef.current.request({ id: `sig-trigger:${Math.round(performance.now())}`, profile: { tier: amplitude >= 9 ? 'HEAVY' : 'MEDIUM', amplitude, duration: amplitude >= 9 ? 300 : 220, rotation: .1, aftershock: false, wave: 2, rarity: 'LEGENDARY' }, x, y, direction: { x: 0, y: 1 }, nearby: amplitude >= 10 } as never));
    return () => setSignatureShaker(null);
  }, []);
  return null;
}
