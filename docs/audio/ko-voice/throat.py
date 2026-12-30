"""남자 목소리인지 여자 목소리인지 어림한다: 목소리 길(성도) 길이(cm). 여자 약 14~16, 남자 약 16.5~18.

  python throat.py requests/auditions.json 소리들폴더
"""
import json, sys
import numpy as np, parselmouth
from judge import fit
def vtl(p,top=5500):
    s=parselmouth.Sound(p); f=s.to_formant_burg(time_step=.01,max_number_of_formants=5,maximum_formant=top); t=s.to_pitch_ac(time_step=.01,pitch_floor=65,pitch_ceiling=600); v=[]
    for x in t.xs():
        if t.get_value_at_time(x)==t.get_value_at_time(x):
            F=[f.get_value_at_time(i,x) for i in (1,2,3,4)]
            if all(a==a for a in F): v.append(np.mean([F[i]/((2*i+1)/4*2) for i in range(4)]))  # F_i=(2i-1)c/4L → c/2L
    return 35000/(2*np.median(v)) if len(v)>8 else 0


if __name__ == '__main__':
    for who in json.load(open(sys.argv[1])):
        marks = json.load(open(f"{sys.argv[2]}/{who['slug']}/marks.json"))
        print(who['name'], [(k[:-4], round(float(vtl(f"{sys.argv[2]}/{who['slug']}/{k}")), 1), marks[k]['pitch']) for k in sorted(marks, key=lambda k: -fit(marks[k], who)) if fit(marks[k], who) > 3.2])
