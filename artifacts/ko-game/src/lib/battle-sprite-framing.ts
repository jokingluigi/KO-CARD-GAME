import type { CSSProperties } from 'react';
import type { SpritePlacement } from '@workspace/cosmetics';

/** 원본에서 측정한 상반신 영역을 모든 표정에 같은 비율로 적용한다. */
type Framing = { bounds: readonly [top:number,bottom:number,left:number,right:number]; aspect: string };
const FRAMING: Readonly<Record<string, Framing>> = {
  '4914e6bd-66db-44a7-a7a7-aac46c8ebc22.png': { bounds: [0.01712, 1.0, 0.0, 1.0], aspect: '1122 / 1402' }, // 나토마토
  '578d4d63-46b9-4d27-be6b-b17606b76ee2.png': { bounds: [0.0, 1.0, 0.0, 0.99911], aspect: '1122 / 1402' }, // 라 칼라베라
  '93bad247-a128-4275-8ce1-5fdc71509865.png': { bounds: [0.01284, 1.0, 0.11052, 0.92424], aspect: '1122 / 1402' }, // 로지양
  'b80d456e-3605-4805-b618-e970c23cf0a4.png': { bounds: [0.0, 1.0, 0.0, 1.0], aspect: '1122 / 1402' }, // 루나
  'eb064307-1fd1-42a1-b92c-ad13b01c8cc4.png': { bounds: [0.0, 1.0, 0.0, 1.0], aspect: '1122 / 1402' }, // 마왕 벨모르트
  'bacc2cb7-50c0-4201-b5ea-b0fe35b63414.png': { bounds: [0.02496, 1.0, 0.0098, 0.98752], aspect: '1122 / 1402' }, // 블랙마카롱
  '4ae7494c-6753-4fba-8dd0-10aaac76865e.png': { bounds: [0.00214, 1.0, 0.0, 0.99198], aspect: '1122 / 1402' }, // 에델바이스
  'ac189b4c-3fd9-48ed-82a3-1c69cb833a0f.png': { bounds: [0.04351, 1.0, 0.0, 1.0], aspect: '1122 / 1402' }, // 여울
  '0e749e2b-9e85-4ac5-a3ac-553f41f96c04.png': { bounds: [0.0, 1.0, 0.0, 1.0], aspect: '1122 / 1402' }, // 예거
  'f640587b-aef9-42ca-9ee4-e729ef5666fe.png': { bounds: [0.03709, 0.96862, 0.01783, 0.99822], aspect: '1122 / 1402' }, // 크루세이더즈
  '5195a3eb-25e4-435f-b692-703b4e68a922.png': { bounds: [0.0, 1.0, 0.02317, 1.0], aspect: '1122 / 1402' }, // 판도라
  '1f441eab-d2e2-4fb1-83b6-cbd54e544e6b.png': { bounds: [0.0, 1.0, 0.0, 1.0], aspect: '1122 / 1402' }, // 판도라(폭주)
  'ed6254c5-4c3f-403c-87de-03aadac203a3.png': { bounds: [0.01427, 1.0, 0.0, 0.99198], aspect: '1122 / 1402' }, // 퍼플레인
  'f465800e-f0ea-4fad-900c-dea9dae8bd36.png': { bounds: [0.00499, 1.0, 0.0, 1.0], aspect: '1122 / 1402' }, // 피 스타 세븐
  '2c1af6f2-bee1-4c5a-ac03-08b1ce08f88e.png': { bounds: [0.00428, 1.0, 0.0713, 0.9082], aspect: '1122 / 1402' }, // 여고생쟝 판도라
};

/** 기존에 특정 표정·진영에만 저장된 보정은 새 공통 기준에 중복 적용하지 않는다. */
const PREVIOUS: Readonly<Record<string, Partial<Record<'self' | 'opponent', Partial<SpritePlacement>>>>> = {
  "eed91c87-6882-454a-a3fc-d032723fbd90.png": {"self": {"y": 3}},
  "682883ad-51d2-4848-97d6-e1a38b9bf9a4.png": {"self": {"x": 28, "y": 42}},
  "578d4d63-46b9-4d27-be6b-b17606b76ee2.png": {"self": {"y": 72}},
  "5423d644-d6ac-4d54-8e73-05235a185de8.png": {"self": {"x": 56}},
  "cc028bdc-9095-42c0-8f3b-49cfbb47957f.png": {"self": {"scale": 0.9}, "opponent": {"scale": 0.9}},
  "9f5892f1-0c41-4234-804b-e5a51d227848.png": {"self": {"y": 50}},
};

const assetKey = (url?: string) => url?.split(/[?#]/u)[0].split('/').at(-1) ?? '';

/** CSS 배치만 계산한다. 이미지 추가 요청·픽셀 검사·매 프레임 측정은 하지 않는다. */
export function battleSpriteFraming(
  referenceUrl: string | undefined,
  frameUrl: string | undefined,
  placement: SpritePlacement | undefined,
  self: boolean,
): CSSProperties | undefined {
  const reference = FRAMING[assetKey(referenceUrl)];
  if (!reference) return undefined;
  const bounds = reference.bounds;
  const prior = PREVIOUS[assetKey(frameUrl)]?.[self ? 'self' : 'opponent'];
  const scale = Math.min(3, Math.max(.1, placement?.scale ?? 1)) / (prior?.scale ?? 1);
  const x = (placement?.x ?? 50) - (prior?.x ?? 50);
  const y = (placement?.y ?? 35) - (prior?.y ?? 35);
  return {
    position: 'absolute',
    width: 'auto',
    maxWidth: 'none',
    height: `${100 * Math.min(1.08, .94 / (bounds[1] - bounds[0])) * scale}%`,
    aspectRatio: reference.aspect,
    left: `${50 + x}%`,
    top: `${3 + y}%`,
    transform: `translate(${-(bounds[2] + bounds[3]) * 50}%, ${-bounds[0] * 100}%)`,
  };
}
