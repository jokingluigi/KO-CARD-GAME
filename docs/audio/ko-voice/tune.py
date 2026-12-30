"""한 캐릭터의 대사들이 같은 가락으로 들리지 않게 고른다.
게임 성우 조언: 자기도 모르게 돌아가는 '기본 가락'이 있어, 글자가 달라도 가락이 같으면 녹음을 되풀이하는 것처럼 들린다."""
import numpy as np, parselmouth


def tune(path):
    """대사의 가락을 12칸으로 줄인 것(반음, 평균 0)"""
    hz = parselmouth.Sound(path).to_pitch_ac(time_step=.01, pitch_floor=65, pitch_ceiling=800).selected_array['frequency']; on = hz[hz > 0]
    if len(on) < 24: return None
    st = 12 * np.log2(on / np.median(on)); st = np.clip(st, -14, 14); cut = [np.median(p) for p in np.array_split(st, 12)]; return np.array(cut) - np.mean(cut)


def alike(a, b):
    """두 가락이 닮은 정도 0~1. 거의 안 움직이는 것끼리도 닮은 것으로 본다"""
    if a is None or b is None: return 0
    return max(0, 1 - np.sqrt(((a - b) ** 2).mean()) / 4)


def choose(options, weight=1.2, rounds=6):
    """options: 대사마다 [(점수, 파일)…] 좋은 순. 점수를 크게 잃지 않으면서 서로 닮지 않은 묶음을 고른다"""
    options = [o[:4] for o in options]; tunes = {p: tune(p) for o in options for _, p in o}; pick = [0] * len(options)
    for _ in range(rounds):
        before = list(pick)
        for i, o in enumerate(options):
            others = [options[j][pick[j]][1] for j in range(len(options)) if j != i]
            pick[i] = int(np.argmax([s - weight * np.mean(sorted((alike(tunes[p], tunes[q]) for q in others), reverse=True)[:3] or [0]) for s, p in o]))
        if pick == before: break
    return pick
