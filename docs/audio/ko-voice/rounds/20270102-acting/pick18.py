import json,librosa,sys
for d,L in (('act1-cal',['s2-31024','s5-31054','s8-31084','s1-31013','s5-31053','s2-31020','s8-31082','s1-31014']),('act1-ede',['s1-32010','s5-32054','s8-32084','s7-32073','s1-32014','s5-32053','s8-32080'])):
    R=json.load(open(f'/tmp/ko/v7raw/{d}/act.json'))
    for b in L:
        y,sr=librosa.load(f'/tmp/ko/v7raw/{d}/{b}.wav',sr=22050); iv=librosa.effects.split(y,top_db=34,frame_length=1024,hop_length=220); S=[]
        for a,z in iv:
            if S and a-S[-1][1]<.3*sr: S[-1][1]=z
            else: S.append([a,z])
        print(b,round(len(y)/sr,1),[(round(a/sr,1),round(z/sr,1)) for a,z in S],' '.join(f'{w[0].strip()}@{w[1]}' for w in R[b+'.wav']['words']))
