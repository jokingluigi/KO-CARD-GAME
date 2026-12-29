from dsp import *
H=lambda n:f'raw/37-hitspunches/hits/hit{n:02d}.mp3.flac'
T=lambda n:f'raw/thwack-sounds/PCM/thwack-{n:02d}.wav'
MW='raw/100-cc0-metal-and-wood-sfx/';BF='raw/75-cc0-breaking-falling-hit-sfx/bfh1_';WI='raw/35-wooden-crackshitsdestructions/wood_impact/';CR='raw/5-break-crunch-impacts/impcrunch/impactcrunch%02d.mp3.flac'
SEA='raw/battle-at-sea/';BD='vcsl/Membranophones/Struck Membranophones/Bass Drum 1/BDrumNew_hit_v7_rr1_Sum.wav';GD='vsco/VSCO 1 Percussion/drums/other/ethnic/giant/mallet/EthnicLargeMallet_hit_ff_1.wav'
GONG='vsco/VSCO 1 Percussion/varMetal/Gong/'
def peakstart(p,pre=12):
    """어택이 늦은 녹음: 가장 센 순간 바로 앞부터 쓰기"""
    S(p);x=_c(p);m=np.abs(x).max(1);k=np.argmax(m);o=np.argmax(m>m.max()*.03);return max(0,(k-o)/SR*1000-pre)
import dsp
def _c(p): return dsp._cache[p]
def P(p,semi=0,dur=None,pre=6,**k):
    st_=peakstart(p,pre);return fade(S(p,semi,start=st_,dur=dur,**k),1.2,min(60,(dur or 200)*.4))
def snap(semi=0,seed=1): # 맞는 순간의 '딱'
    return mix((eq(P(T(9),semi+2,90),hp=1400),0,0),(noise(26,3800,2200,1.0,seed=seed),0,-7))
def hit(tier,v):
    r=[0,1.2,-1.3][v]
    if tier==1:
        b=mix((eq(P(H([23,25,28][v]),2+r,200),hp=90,peak=[(420,3,1)]),0,0),(sub(210,95,120,8,2.2),0,-9),(snap(3+r,10+v),0,-6))
        return master(verb(spread(punchy(b,5,-2),9,.35),'room',.07,110),-17,max_ms=300,out=90)
    if tier==2:
        b=mix((eq(P(H([21,33,25][v]),r,300),hp=60,peak=[(380,3.5,1),(2600,2.5,1)]),0,0),(eq(P(H([36,35,20][v]),r-1,260),lp=900),4,-5),(sub(180,68,210,7,2.6),0,-5),(snap(1+r,20+v),0,-5),(eq(P(MW+'wood_slam_04.ogg',r,200),hp=200),6,-10))
        return master(verb(spread(punchy(b,6,-1),10,.4),'room',.12,170),-13.6,max_ms=430,out=140)
    if tier==3:
        b=mix((eq(P(H([36,35,20][v]),-1+r,460),peak=[(320,3,1),(2200,3,1)]),0,0),(eq(P(H([7,8,2][v]),r,520),lp=1600),6,-3),(sub(165,50,360,6.5,3),0,-2.5),(snap(-1+r,30+v),0,-3.5),(eq(P(CR%[4,3,5][v],r,260),hp=350,lp=7500),10,-9),(eq(P(MW+'wood_slam_02.ogg',-4+r,260),hp=250),8,-11),(eq(S(BD,3),lp=900),0,-7))
        return master(verb(spread(punchy(sat(b/np.abs(b).max(),1.6,.5),6,0),11,.45),'arena',.17,420),-10,max_ms=900,out=360)
    if tier==4:
        b=mix((eq(P(H([20,36][v]),-2+r,620),peak=[(300,3,1),(2000,3.5,1)]),0,0),(eq(P(H([7,8][v]),-2+r,640),lp=1800),5,-1.5),(sub(155,42,620,6,3.4),0,-1),(snap(-3+r,40+v),0,-2),(eq(S(SEA+'cannon_hit_ship_short.ogg',r,dur=430,out=260),hp=70,lp=6000),0,-4),(eq(P(CR%[4,5][v],-3+r,420),hp=300,lp=7000),14,-6),(eq(S('raw/explosions-4/explosion3.ogg',-2+r,dur=900),hp=120),6,-7),(eq(S(BD,0),lp=800),0,-4),(eq(S(GD,-3),hp=80),0,-6))
        return master(verb(spread(punchy(sat(b/np.abs(b).max(),2,.6),6,1),12,.5),'arena',.26,1000),-8.8,max_ms=1700,out=800)
    b=mix((eq(P(H(20),-3,700),peak=[(280,4,1),(1900,4,1)]),0,0),(eq(P(H(7),-3,700),lp=1800),4,-1),(P(H(36),0,300),0,-4),(sub(150,36,1100,5,3.6),0,0),(snap(-4,50),0,-1),(snap(0,51),34,-6),(eq(S(SEA+'cannon_hit_1.ogg',-1,dur=470,out=300),hp=60,lp=6500),0,-2),(eq(S('raw/chunky-explosion/Chunky_Explosion.mp3',0,start=250,dur=2200),hp=90),0,-7),
          (eq(P(CR%4,-4,500),hp=260,lp=7000),18,-5),(eq(S(GONG+'gong/hit_full2_loudest.mp3',-5,dur=2600),hp=70,lp=2600),0,-9),(eq(S(BD,-2),lp=800),0,-3),(eq(S(GD,-4),hp=70),0,-4),(eq(S(GD,-4),hp=70),150,-10))
    return master(verb(spread(punchy(sat(b/np.abs(b).max(),2.2,.6),5,1),13,.55),'hall',.3,1500),-8,max_ms=2900,out=1500)
OUT={}
for v in range(3):
    s='' if v==0 else '-'+'bc'[v-1]
    OUT['hit-1'+s]=lambda v=v:hit(1,v);OUT['hit-2'+s]=lambda v=v:hit(2,v);OUT['hit-3'+s]=lambda v=v:hit(3,v)
    if v<2: OUT['hit-4'+s]=lambda v=v:hit(4,v)
OUT['hit-finish']=lambda:hit(5,0)
