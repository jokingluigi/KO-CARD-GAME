from dsp import *
from r_hits import P,H,T,CR,MW,BF,WI,SEA,GD,BD,GONG,snap,hit
import r_weap as W
from r_weap import wh,tear,G,CS,WS,BG,RP,FX2,FX,SW,FA,AC,CA,MUD,ICE,FL,SPL,FS,R
FSN=lambda i:f'fs/{i}.mp3'
TI='vcsl/Membranophones/Struck Membranophones/Timpani 1/Hit/'
def timp(n,semi=0,v='v3',dur=1800):
    c=sorted(__import__('glob').glob('/tmp/snd/'+TI+f'Timpani{n}_Hit_*'));return S(c[-1],semi,dur=dur)
def cym(sec=1.5,rev=False,semi=0,lp=9000):
    if rev: x=S(FSN(674292),semi);k=np.argmax(np.abs(x).max(1));x=x[max(0,k-ms(sec*1000)):k];x=fade(x,sec*600,4);return eq(x,lp=lp)
    return eq(S(FSN(674292),semi,rev=True,dur=sec*1000),lp=lp)
def rise(d,f0=180,f1=2600,seed=1): # 점점 차오르는 바람
    x=noise(d,f0,f1,.9,'swell',seed=seed,peak=.97);return x
def swellsub(d,f0=38,f1=92):
    n=ms(d);t=np.arange(n)/SR;f=np.linspace(f0,f1,n);e=(np.arange(n)/n)**1.8;return st(np.tanh(1.8*np.sin(2*np.pi*np.cumsum(f)/SR))*e)
def chord(fs,d,att=30,dec=2.4,bright=.3,seed=0): # 따뜻한 금관·합창 느낌의 화음(쇠 '띵' 아님)
    n=ms(d);t=np.arange(n)/SR;y=np.zeros((n,2));r=np.random.default_rng(seed)
    for f in fs:
        for c in range(2):
            for k in range(3):
                ff=f*(1+r.uniform(-.0035,.0035));ph=r.uniform(0,6.28)
                for h in range(1,9): y[:,c]+=np.sin(2*np.pi*ff*h*t+ph*h)*(1/h**(1.9-bright))
    e=np.minimum(1,t/(att/1000))*np.exp(-t*dec);y=y*e[:,None];return y/np.abs(y).max()
def slap(n=14,seed=0,spread_ms=50): # 여러 사람이 치는 박수
    r=np.random.default_rng(seed);import glob;c=sorted(glob.glob('/tmp/snd/vcsl/**/*lap*.wav',recursive=True)+glob.glob('/tmp/snd/vsco/**/*lap*.wav',recursive=True));L=[]
    for i in range(n): L.append((eq(P(c[int(r.integers(len(c)))],r.uniform(-4,2),160),hp=350),float(abs(r.normal(0,spread_ms*.45))),float(r.uniform(-9,-1)),float(r.uniform(-.8,.8))))
    return mix(*L)
O={}
def g(name,nv=1):
    def d(f):
        for v in range(nv): O[name+('' if v==0 else '-'+'bc'[v-1])]=lambda v=v:(W.BODY.__setitem__(0,0.),f(v,[0,1.2,-1.2][v]))[1]
        return f
    return d
def M(b,t,mx,o,room='arena',wet=.15,tail=400,sp=.4,pun=4,gap=4,dl=11): return master(verb(spread(punchy(b,pun,0),dl,sp),room,wet,tail),t,max_ms=mx,out=o,gap=gap)
# ── 카드 만지기 ──
@g('card-lift',2)
def _(v,r): return M(mix((P(CA+'card-slide-%d.ogg'%[8,3][v],-1+r,170,pre=50),0,0),(P(FSN(554208),-2+r,110),18,-4),(eq(P(H(23),2+r,70),lp=900),14,-10)),-20,200,80,'room',.08,120,gap=8)
@g('card-draw',3)
def _(v,r): return M(mix((P(CA+'card-slide-%d.ogg'%[5,1,8][v],-1+r,220,pre=80),0,0),(P(CA+'card-place-%d.ogg'%[1,3,2][v],-1+r,140),105,-3),(wh(150,900,2600,1.1,.6,seed=5+v),0,-13)),-20,300,120,'room',.1,150,gap=8)
def land(k,v,r): # 카드가 판에 '탁/쿵' 내려앉는 소리
    if k==0: return M(mix((P(CA+'card-place-%d.ogg'%[1,3,4][v],-3+r,160),0,0),(P(H([23,28,25][v]),1+r,150),0,-3),(P(MW+'wood_hit_0%d.ogg'%[5,8,9][v],-1+r,140),0,-4),(sub(150,75,90,8,2),0,-9)),-17,260,110,'room',.12,160)
    if k==1: return M(mix((P(CA+'card-place-%d.ogg'%[1,3,4][v],-4+r,180),0,-3),(P(H([21,33,25][v]),-1+r,260),0,0),(P(MW+'wood_slam_0%d.ogg'%[4,1,4][v],-2+r,220),0,-3),(sub(150,60,190,7,2.6),0,-5),(wh(180,1400,500,.8,.05,seed=7+v),6,-15)),-14.8,420,190,wet=.13,tail=240)
    if k==2: return M(mix((P(H([36,35][v]),-2+r,460),0,0),(P(H([7,8][v]),-1+r,480),0,-4),(P(MW+'wood_slam_0%d.ogg'%[2,3][v],-6+r,300),0,-3),(sub(150,46,360,6,3.2),0,-2),(snap(-3,11+v),0,-6),(eq(P(RP+'stones_0%d.ogg'%[1,3][v],-6+r,420),hp=250),60,-14),(eq(S(BD,2),lp=900),0,-6)),-12.4,760,340,wet=.2,tail=480)
    if k==3: return M(mix((P(H([20,36][v]),-3+r,620),0,0),(P(H(7),-3+r,660),0,-2),(P(CR%[4,5][v],-7+r,420),6,-6),(sub(145,38,640,5.5,3.6),0,-1),(snap(-5,13+v),0,-4),(eq(S(SEA+'cannon_hit_ship_short.ogg',-2,dur=700),hp=50,lp=5000),0,-6),(eq(S(BD,0),lp=800),0,-3),(eq(P(RP+'stones_03.ogg',-8+r,700),hp=200),90,-13)),-10.8,1200,560,wet=.26,tail=820)
    return M(mix((P(H(20),-4,700),0,0),(P(H(7),-5,720),0,-1),(P(CR%4,-8,500),6,-5),(sub(150,33,1000,5,3.8),0,0),(snap(-5,15),0,-3),(eq(S(SEA+'cannon_hit_1.ogg',-3,dur=1100,out=700),hp=45,lp=5200),0,-3),(eq(S(BD,-2),lp=800),0,-2),(eq(S(GONG+'gong/hit_full2_loudest.mp3',-7,dur=2200),hp=60,lp=1900),0,-11)),-9.8,1900,950,'hall',.28,1200)
for i,(nm,nv) in enumerate([('impact-light',3),('impact-normal',3),('impact-heavy',2),('impact-very-heavy',2),('impact-finisher',1)]): g(nm,nv)(lambda v,r,i=i:land(i,v,r))
@g('summon-bass-heavy')
def _(v,r): return M(mix((sub(120,40,620,5,3.6),0,0),(eq(S(BD,1),lp=700),0,-2),(eq(S(FSN(559529),2,dur=900),lp=900),0,-5)),-15,800,420,wet=.16,tail=420,pun=2,gap=5.5)
@g('summon-bass-massive')
def _(v,r): return M(mix((sub(130,34,950,4.5,3.8),0,0),(eq(S(BD,-1),lp=700),0,-2),(eq(S(FSN(408141),1,dur=1300),lp=1100),0,-3),(eq(S(GD,-3),hp=60),0,-5)),-13,1200,640,wet=.22,tail=700,pun=2,gap=5.5)
@g('summon-bass-champion')
def _(v,r): return M(mix((sub(130,30,1400,4,3.8),0,0),(eq(S(BD,-2),lp=700),0,-2),(eq(S(FSN(222517),1,dur=1900),lp=1200),0,-3),(eq(timp(1,-2),lp=1500),0,-5),(eq(S(GD,-4),hp=60),0,-5)),-12,1800,950,'hall',.26,1100,pun=2,gap=5.5)
# ── 등장 ──
@g('legendary-riser')
def _(v,r): return M(mix((rise(1000,240,3600,21),0,-2),(cym(1.0,True),0,-3),(swellsub(1000,45,110),0,-3),(chord([196,293.7,392],1000,900,.01,.2),0,-9)),-15.5,1000,14,'arena',.12,60,pun=0,gap=5)
@g('champion-riser')
def _(v,r): return M(mix((rise(1180,160,2600,23),0,-1),(cym(1.17,True,-3),0,-3),(swellsub(1180,34,98),0,0),(chord([130.8,196,261.6],1180,1050,.01,.25),0,-7),*[(eq(S(GD,-4+i*.7),hp=60),x,-13+i*1.4) for i,x in enumerate([0,330,590,790,940,1050,1120])]),-14,1180,14,'arena',.14,60,pun=0,gap=5)
@g('legendary-slam')
def _(v,r): return M(mix((land(3,0,-1),0,0),(eq(S(FSN(427803),0,dur=1500),hp=60),0,-9),(cym(1.4),0,-15),(chord([98,146.8,196,293.7],1500,6,2.6,.45,3),0,-8),(eq(P(RP+'stones_03.ogg',-6,700),hp=250),120,-14)),-9.6,1800,900,'hall',.24,1200)
@g('champion-slam')
def _(v,r): return M(mix((land(4,0,0),0,0),(eq(S(FSN(427803),-2,dur=2000),hp=50),0,-6),(eq(timp(1,-3),lp=2500),0,-6),(cym(1.8,False,-2),0,-15),(chord([65.4,98,130.8,196],2000,6,2.0,.5,5),0,-7),(eq(S(SEA+'cannon_hit_1.ogg',-4,dur=1300,out=800),hp=45,lp=4500),0,-5)),-8.8,2300,1200,'hall',.28,1500)
@g('vs-slam')
def _(v,r): return M(mix((land(3,1,-1),0,0),(P(FSN(370204),-3,500),0,-9),(eq(P(MW+'metal_slam_01.ogg',-6,340),lp=3800),0,-7),(eq(timp(1,0),lp=2200),0,-6),(cym(1.1),0,-17)),-10.4,1250,620,'hall',.24,900)
# ── 주문·능력 ──
@g('spell-cast')
def _(v,r): return M(mix((wh(430,380,3400,1.0,.72,seed=31),0,0),(eq(S(FL%4,-2,dur=260),hp=300),0,-6),(swellsub(330,60,150),0,-7),(eq(S(FSN(880771),-7,dur=700),lp=6500),250,-12),(P(H(28),-2,200),300,-6),(sub(170,60,200,7,2.6),300,-7)),-15.4,850,420,wet=.24,tail=520,sp=.65)
@g('spell-impact')
def _(v,r): return M(mix((P(H([36]*3)[v] if False else H(36),-3,420),0,-1),(P(R+'explosions-4/explosion3.ogg',-3,600),0,-1),(sub(150,42,420,6,3.4),0,-1),(wh(420,4200,500,.9,.05,seed=33),0,-5),(snap(-2,35),0,-5),(eq(S(G(R+'energy-drain/**/*.ogg'),0,start=100,dur=460),lp=6000),0,-9)),-11.6,900,460,wet=.26,tail=640,sp=.6)
@g('spell-dissolve')
def _(v,r):
    q=np.random.default_rng(37);d=[(noise(22,float(q.uniform(2600,6800)),None,1.5,'hit',seed=int(q.integers(1e6))),float(q.uniform(0,470)),float(q.uniform(-20,-9))) for _ in range(34)];return M(mix((wh(540,3600,700,1.0,.2,seed=39),0,0),(eq(S(FSN(237407),-3,dur=520),lp=7000),0,-4),*d),-18.5,620,300,wet=.2,tail=320,sp=.7,pun=0)
@g('ability-cast')
def _(v,r): return M(mix((wh(260,500,4200,1.1,.8,seed=41),0,-1),(swellsub(230,70,190),0,-6),(eq(S(FSN(880771),-5,dur=620),lp=7000),190,-10),(P(H(25),0,220),200,-1),(sub(190,66,220,7,2.8),200,-4),(wh(260,5200,900,.9,.05,seed=43),200,-7)),-14.6,760,380,wet=.24,tail=460,sp=.6)
@g('heal')
def _(v,r):
    bl=sum(tone(f,420,6,((1,1),(2,.22),(3,.06)),att=9,seed=i)[:ms(420)]*0 for i,f in enumerate([1]))
    L=[(eq(tone(f,460,5.5,((1,1),(2,.25),(3,.07)),att=10,seed=i,detune=.3),lp=4200),i*62,-3-i*.8) for i,f in enumerate([523.3,659.3,784,1046.5])];return M(mix(*L,(wh(520,1800,6200,.8,.35,seed=45),0,-12),(eq(S(FSN(880771),-3,dur=600),lp=8000),130,-13)),-18,720,360,'hall',.3,520,sp=.6,pun=0,gap=8)
@g('stat-up')
def _(v,r): return M(mix(*[(eq(tone(f,260,9,((1,1),(2,.3),(3,.1)),att=5,seed=i,detune=.2),lp=4500),i*58,-2+i*.6) for i,f in enumerate([392,523.3,659.3])],(wh(280,700,4600,1,.75,seed=47),0,-6),(P(H(23),3,130),116,-8)),-15.5,430,200,'room',.18,220,sp=.5,pun=1,gap=8)
@g('stat-down')
def _(v,r): return M(mix(*[(eq(tone(f,270,8,((1,1),(2,.3),(3,.12)),att=5,seed=i,detune=.5),lp=2600),i*66,-1-i*.3) for i,f in enumerate([311.1,261.6,207.7])],(wh(320,2600,350,1,.1,seed=49),0,-6),(sub(130,52,220,6,3),130,-5)),-15.5,470,220,'room',.18,220,sp=.5,pun=1,gap=6)
@g('armor')
def _(v,r): return M(mix((P(MW+'metal_slam_01.ogg',0,300),0,0),(eq(P(MW+'metal_hit_03.ogg',-4,200),lp=5200),0,-3),(P(R+'10-impactshield-blocks/impact.2.ogg',-3,240),0,-3),(P(H(35),-1,280),0,-3),(eq(P(MW+'metal_sheet_05.ogg',-6,180),lp=4800),46,-8),(sub(170,62,180,7,2.8),0,-6)),-14.5,480,220,wet=.16,tail=280)
@g('armor-ting',2) # 방어막에 막히는 '턱!' (쇠 '띵' 대신 묵직한 막힘)
def _(v,r): return M(mix((P(R+'10-impactshield-blocks/impact.%d.ogg'%[5,2][v],-1+r,220),0,0),(eq(P(MW+'metal_slam_01.ogg',3+r,240),lp=5200),0,-2),(P(H([33,21][v]),1+r,200),0,-3),(eq(P(MW+'metal_hit_01.ogg',-4+r,120),lp=5500),0,-6)),-14,380,170,wet=.14,tail=220)
@g('armor-shatter')
def _(v,r): return M(mix((P(CR%5,-2,420),0,0),(P(BF+'glass_breaking_04.ogg',-7,420),0,-4),(P(H(36),-1,360),0,0),(eq(P(MW+'metal_sheet_01.ogg',-7,260),lp=5000),0,-3),(sub(170,48,300,6.5,3.2),0,-3),(P(BF+'metal_falling_02.ogg' if False else RP+'stones_01.ogg',-3,460),90,-9),(snap(-2,51),0,-5)),-11.2,850,420,wet=.2,tail=480,sp=.6)
# ── 카드 끝 ──
@g('card-destroy',2)
def _(v,r): return M(mix((P(CR%[4,5][v],-3+r,380),0,0),(P(MW+'wood_breaking_0%d.ogg'%[1,2][v],-5+r,340),0,-4),(P(H([20,36][v]),-1+r,380),0,-1),(P(BF+'glass_breaking_0%d.ogg'%[4,2][v],-5+r,380),16,-8),(sub(165,46,340,6,3.3),0,-2),(snap(-2,53+v),0,-5),(P(FX+'paper_0%d.ogg'%[1,3][v],-2+r,300),60,-9),(eq(P(RP+'stones_01.ogg',-3+r,480),hp=300),120,-13)),-11.2,880,420,wet=.2,tail=500,sp=.6)
@g('card-retire')
def _(v,r): return M(mix((eq(P(FSN(171255),-1,520,pre=260),lp=8000),0,0),(P(FSN(643876),0,420),150,0),(wh(420,2600,420,1,.3,seed=55),60,-5),(eq(S(FL%5,-3,dur=300),hp=200),40,-8),(P(H(28),-3,240),150,-4),(sub(140,48,320,5,2.8),150,-4)),-15.4,680,320,wet=.22,tail=400,sp=.6)
@g('card-burn')
def _(v,r): return M(mix((eq(P(FSN(178886),2,900,pre=300),hp=130),0,0),(eq(S(FSN(237407),0,dur=900),lp=9500),40,0),(eq(P(RP+'spell_fire_03.ogg',-1,900,pre=260),hp=150),0,-3),(P(R+'various-paper-sound-effects/paper_crushed_-_1.mp3',-3,520),120,-5)),-15.6,980,420,wet=.16,tail=320,sp=.6)
@g('champion-glass-shatter')
def _(v,r): return M(mix((P(BF+'glass_breaking_01.ogg',-3,900),0,0),(P(BF+'glass_breaking_04.ogg',-5,600),0,-1),(P(ICE%'33',-6,700),30,-4),(P(H(20),-3,560),0,0),(sub(160,38,620,5.5,3.6),0,-1),(snap(-3,57),0,-3),(eq(S(SEA+'cannon_hit_ship_short.ogg',-2,dur=650),hp=50,lp=5000),0,-5),(P(BF+'glass_falling_02.ogg',-3,900),260,-9)),-9.6,1700,850,'hall',.24,1000,sp=.7)
# ── 차례·신호 ──
@g('turn-start')
def _(v,r): return M(mix((eq(timp(1,3,dur=1100),lp=2600),0,0),(eq(S(GD,0),hp=70),0,-3),(P(H(25),-1,200),0,-6),(chord([196,293.7,392],900,14,4,.25,7),10,-7),(wh(340,900,3800,.9,.3,seed=59),0,-13)),-15,1000,520,'hall',.26,700,pun=3,gap=6)
@g('finisher-ready')
def _(v,r): return M(mix((rise(330,220,3200,61),0,-4),(swellsub(330,50,130),0,-4),(P(H(36),-2,420),330,0),(sub(150,42,520,5.5,3.4),330,-1),(eq(S(BD,1),lp=900),330,-3),(chord([146.8,220,293.7,440],900,8,3.4,.45,9),332,-6),(cym(.9),330,-16),(eq(P(RP+'spell_fire_06.ogg',-2,500),hp=200),330,-8)),-11.8,1350,600,'hall',.24,800,sp=.6)
@g('heartbeat')
def _(v,r):
    b=lambda s,d:mix((sub(92+s,44,170,4,2.4),0,0),(eq(P(H(28),-9+s*.1,150),lp=700),0,-4),(eq(P(H(8),-6,200),lp=500),0,-5));return M(mix((b(0,0),0,0),(b(10,0),165,-3)),-20,420,140,'room',.12,160,sp=.1,pun=2,gap=7)
@g('rope-tick')
def _(v,r): return M(mix((P(MW+'wood_hit_05.ogg',2,90),0,0),(P(T(9),5,50),0,-6),(eq(P(H(23),5,70),lp=1500),0,-8)),-17.5,150,60,'room',.1,90,sp=.2)
@g('rope-ignite')
def _(v,r): return M(mix((eq(P(RP+'spell_fire_07.ogg',0,460),hp=150),0,0),(eq(S(FSN(237402),0,start=1500,dur=900),lp=9500),30,-3),(wh(300,1200,4800,.9,.25,seed=63),0,-8)),-16,950,480,wet=.12,tail=260,sp=.5)
@g('board-knock',2)
def _(v,r): return M(mix((P(FSN([629987,540770][v]),r-1,170),0,0),(P(MW+'wood_hit_09.ogg',r,150),0,-3),(P(H(23),2+r,110),0,-9)),-17.5,210,90,'room',.14,120,sp=.2)
@g('coin-flip')
def _(v,r): return M(mix((eq(P(FSN(766544),-5,480,pre=30),lp=8000),0,0),(eq(S(AC+'coinflip-02.wav',-4,dur=560),lp=8000),0,-5),(P(H(23),4,90),0,-9),(wh(320,1500,4200,1.1,.4,seed=65),0,-10)),-18,620,240,'room',.14,220,sp=.4,pun=1,gap=8)
@g('coin-tick',2)
def _(v,r): return M(mix((eq(P(RP+'item_coins_0%d.ogg'%[1,4][v],-3+r,180),lp=8000),0,0),(P(H(23),6+r,70),0,-9)),-17,240,110,'room',.1,120,sp=.3,gap=8)
@g('coins')
def _(v,r): return M(mix((eq(P(RP+'item_coins_02.ogg',-2,460),lp=9000),0,0),(eq(S(AC+'coins-shake-02.wav',-3,dur=420),lp=8500),60,-5),(eq(P(G(R+'sack-of-gold/**/*.*'),1,260),hp=150),0,-6)),-15.8,620,280,'room',.16,240,sp=.5,gap=8)
@g('dialogue-pop')
def _(v,r):
    n=ms(110);t=np.arange(n)/SR;b=st(np.sin(2*np.pi*np.cumsum(300+260*np.exp(-t*60))/SR)*np.exp(-t*30));return M(mix((b,0,0),(P(CA+'card-place-2.ogg',2,90),0,-7),(P(H(23),4,90),0,-6)),-18.5,170,70,'room',.1,110,sp=.3,gap=6)
@g('ui-click')
def _(v,r): return M(mix((P(MW+'wood_hit_05.ogg',4,60),0,0),(P(T(9),6,40),0,-4),(P(CA+'chip-lay-1.ogg',-1,70),0,-5)),-21,90,40,'room',.05,50,sp=.2,gap=8)
@g('ui-confirm')
def _(v,r): return M(mix((P(MW+'wood_hit_05.ogg',2,90),0,0),(P(H(25),2,130),0,-3),(eq(tone(392,220,10,((1,1),(2,.3)),att=4),lp=3000),6,-7),(eq(tone(587.3,240,10,((1,1),(2,.3)),att=4),lp=3000),66,-6)),-16.5,330,150,'room',.14,180,sp=.35,gap=7)
@g('ui-error')
def _(v,r): return M(mix((P(MW+'wood_hit_08.ogg',-3,120),0,0),(P(MW+'wood_hit_08.ogg',-6,140),95,0),(eq(tone(146.8,190,11,((1,1),(2,.6),(3,.4)),att=3),lp=1500),95,-6)),-16.5,300,130,'room',.08,100,sp=.2,gap=6)
@g('button-clunk')
def _(v,r): return M(mix((P(MW+'wood_slam_01.ogg',-3,180),0,0),(P(H(21),-1,220),0,-1),(eq(P(MW+'metal_slam_01.ogg',-3,200),lp=4200),0,-3),(sub(165,56,200,7,3),0,-3),(P(RP+'lock_01.ogg',-6,120),70,-7)),-13.2,420,190,wet=.14,tail=240)
# ── 움직임 ──
@g('combat-movement',3)
def _(v,r): return M(mix((wh(210,520,2900,1.1,.62,seed=71+v),0,0),(eq(P(FSN([9509,683101,9509][v]),-3+r,140),hp=250),40,-5),(eq(P(CA+'card-slide-%d.ogg'%[3,5,8][v],-5+r,150),hp=250),20,-11)),-17.8,260,120,'room',.14,180,sp=.7,pun=1)
@g('dodge-whoosh',2)
def _(v,r): return M(mix((wh(300,900,5200,1.0,.45,seed=75+v),0,0),(wh(260,2600,600,1.1,.3,seed=77+v),90,-4),(eq(P(FSN([9509,72191][v]),-2+r,200),hp=250),60,-3),(eq(P(FL%[3,6][v],-3+r,160),hp=300),30,-10)),-14.4,430,200,wet=.16,tail=260,sp=.8,pun=1)
@g('silence-smear')
def _(v,r): return M(mix((wh(560,2600,240,.9,.1,seed=79),0,0),(sub(130,34,560,4,3.2),0,-1),(eq(S(G(R+'energy-drain/**/*.ogg'),-5,dur=560),lp=2600),0,-6),(P(H(28),-4,220),0,-4)),-14,760,380,wet=.26,tail=460,sp=.6)
@g('reversal-sting')
def _(v,r): return M(mix((P(H(36),-1,420),0,0),(sub(150,40,560,5.5,3.4),0,-1),(chord([155.6,233.1,311.1,466.2],1300,6,2.8,.5,11),0,-4),(eq(timp(1,1),lp=2400),0,-4),(cym(1.2),0,-15),(P(BG+'bang_02.ogg',-2,300),0,-5),(eq(timp(1,4),lp=2400),210,-7)),-10.8,1600,800,'hall',.26,1000)
@g('combo-hit',2)
def _(v,r): return M(mix((P(H([25,33][v]),1+r,240),0,0),(P(T([9,8][v]),1+r,120),0,0),(sub(200,70,160,8,2.8),0,-4),(eq(tone(293.7*2**(r/12),230,10,((1,1),(2,.4),(3,.2)),att=2),lp=3200),0,-7)),-12.6,340,150,'room',.16,200)
@g('arena-tail')
def _(v,r): return M(mix((eq(S(FSN(559529),3,dur=1500),hp=70,lp=2600),0,0),(eq(S(BD,1),lp=1200),0,-4),(wh(1100,900,260,.7,.05,seed=81),0,-9)),-16.5,1700,1100,'hall',.55,1500,pun=0,sp=.8)
@g('ko-bell') # 종 대신 묵직한 KO 도장
def _(v,r): return M(mix((P(H(20),-2,520),0,0),(P(MW+'wood_slam_02.ogg',-7,300),0,-2),(P(CR%4,-5,340),0,-5),(sub(155,42,560,5.5,3.5),0,0),(snap(-3,83),0,-3),(eq(S(BD,0),lp=900),0,-3),(eq(S(GONG+'gong/hit_full2_loudest.mp3',-3,dur=1300,out=800),hp=70,lp=2200),0,-10)),-9.8,1350,680,'hall',.24,800)
@g('sleigh-bell')
def _(v,r): return M(mix((eq(S(FSN(789596),-5,dur=420),lp=8500),0,0),(eq(S(FSN(789596),-7,dur=420),lp=8500),130,-3)),-18.5,560,260,'room',.16,240,sp=.6,pun=0,gap=9)
@g('camera-shutters')
def _(v,r):
    q=np.random.default_rng(85);L=[(eq(S(FSN([376205,61059,376205][i%3]),float(q.uniform(-2,2)),dur=230),hp=180),float(x),float(q.uniform(-7,0)),float(q.uniform(-.8,.8))) for i,x in enumerate([0,110,190,330,400,540])];return M(mix(*L),-17,820,220,'arena',.12,240,sp=.2,pun=2,gap=9)
@g('boss-siren')
def _(v,r):
    n=ms(2300);t=np.arange(n)/SR;f=116.5*(1+.5*np.clip(np.sin(np.pi*t/2.3),0,1)**.7);h=sum(np.sin(2*np.pi*np.cumsum(f)/SR*k+k)*(1/k**.9) for k in range(1,12));e=np.minimum(1,t/.16)*np.minimum(1,(2.3-t)/.7);b=eq(st(np.tanh(h*1.2)*e),lp=1900,hp=90);return M(mix((b,0,0),(eq(S(CS+'roar_01.ogg',-9,dur=1400),lp=2600),150,-8),(sub(120,34,1500,3,3.8),0,-2),(P(H(20),-4,520),0,-1),(eq(timp(1,-3),lp=2000),0,-4)),-11,2600,900,'hall',.32,1300)
# ── 관중(진짜 녹음) ──
def crowd(L,t,mx,o,wet=.25,fin_=80): 
    b=mix(*[(eq(S(FSN(i),s,start=a,dur=d,out=600),hp=140,lp=9500),x,g_,p) for i,s,a,d,x,g_,p in L]);b=fade(b,fin_,0);return master(verb(spread(comp(b,-20,2.2,20,200),17,.6),'hall',wet,1200),t,max_ms=mx,out=o,gap=9)
@g('crowd-cheer')
def _(v,r): return crowd([(221567,-1,500,3600,0,0,-.2),(182571,-2,1400,3400,60,-2,.3),(57587,-3,0,3300,150,-5,0),(184833,-1,3200,3200,0,-3,0)],-15,3900,1500)
@g('crowd-roar')
def _(v,r): return crowd([(494362,-1,2600,2600,0,0,0),(184833,-2,3400,2600,0,-2,.3),(182571,-3,1500,2400,80,-5,-.3)],-15.5,2900,1200)
@g('crowd-boo')
def _(v,r): return crowd([(778104,-1,0,2700,0,0,.2),(403060,-3,0,2600,60,-6,-.4),(752707,-2,0,1900,90,-2,-.2),(353925,-4,0,2600,120,-7,.4)],-16.5,2700,900,.4)
@g('crowd-stomp-clap')
def _(v,r):
    st_=lambda s:mix(*[(eq(S(BD,q),lp=700),x,g_) for q,x,g_ in [(0,0,0),(2,14,-4),(-2,26,-3)]],(eq(P(H(8),-5,260),lp=1200),6,-4),(eq(P(H(28),-6,220),lp=1000),22,-6));return master(verb(mix((st_(0),0,0),(st_(1),240,-1),(slap(26,87,60),480,2)),'hall',.3,700),-13.5,max_ms=1050,out=380,gap=5)
# ── 발사·폭발(전설 이펙트 재료) ──
@g('fire-launch')
def _(v,r): return M(mix((eq(P(FSN(178886),1,800,pre=420),hp=100),0,0),(eq(P(RP+'spell_fire_03.ogg',-2,760,pre=300),hp=110),0,-2),(rise(420,260,2600,91),0,-8)),-14.4,760,300,wet=.18,tail=300,sp=.7,pun=1)
@g('fire-impact',2)
def _(v,r): return W.OUT['w-fire'+['','-b'][v]]()
@g('magic-launch')
def _(v,r): return M(mix((wh(430,480,4600,1.1,.72,seed=93),0,0),(swellsub(320,80,220),0,-6),(eq(S(FSN(880771),-6,dur=520),lp=7000),60,-11)),-15.4,560,220,wet=.2,tail=300,sp=.7,pun=0)
@g('shadow-launch')
def _(v,r): return M(mix((wh(450,240,1700,1.2,.72,seed=95),0,0),(eq(S(G(R+'energy-drain/**/*.ogg'),-6,start=60,dur=480),lp=3600),0,-1),(swellsub(400,40,120),0,-2)),-14.8,600,240,wet=.24,tail=360,sp=.7,pun=0)
@g('boom-deep')
def _(v,r): return M(mix((sub(120,30,1000,4.5,3.8),0,0),(eq(S(FSN(408141),0,dur=1500),lp=1500),0,-1),(eq(S(SEA+'cannon_hit_1.ogg',-4,dur=1000,out=600),hp=45,lp=3500),0,-4),(P(H(7),-5,520),0,-4)),-12.6,1500,800,'hall',.24,900,gap=5)
@g('boom-crunch',2)
def _(v,r): return M(mix((P(R+'explosions-4/explosion3.ogg',-1+r,800),0,0),(P(CR%[4,5][v],-4+r,420),0,-3),(sub(150,40,460,6,3.5),0,-1),(snap(-3,97+v),0,-3),(P(BG+'cannon_0%d.ogg'%[2,4][v],-1+r,500),0,-3),(eq(P(RP+'stones_03.ogg',-6+r,600),hp=220),100,-11)),-11,1050,520,wet=.24,tail=700,sp=.6)
@g('field',2)
def _(v,r): return M(mix((eq(S(G(R+'energy-drain/**/*.ogg'),-1+r*2,start=70,dur=560),hp=110),0,0),(sub(150,55,360,5,3.2),0,-2),(wh(460,900,3600,.9,.25,seed=101+v),0,-5),(P(H(28),-2+r,200),0,-7)),-14,760,380,wet=.26,tail=520,sp=.7)
@g('metal-hit',2)
def _(v,r): return W.OUT['w-shield'+['','-b'][v]]()
@g('wood-hit',2)
def _(v,r): return M(mix((P(MW+'wood_slam_0%d.ogg'%[2,4][v],-3+r,280),0,0),(P(H([33,21][v]),-1+r,280),0,-2),(P(WI+'impactwood%02d.mp3.flac'%[24,17][v],-1+r,260),0,-3),(sub(170,58,200,7,2.8),0,-4)),-13,480,210,wet=.16,tail=300)
@g('soft-hit',2)
def _(v,r): return M(mix((P(H([7,8][v]),r,420),0,0),(P(H([36,35][v]),-2+r,320),0,-3),(sub(150,50,280,6,3),0,-3),(P(CA+'cards-pack-take-out-1.ogg',-8+r,160),0,-13)),-13,560,250,wet=.16,tail=320)
@g('cloth',2)
def _(v,r): return M(mix((wh(280,400,1900,1.0,.5,seed=105+v),0,0),(eq(S(FL%[4,6][v],-6+r,dur=300),hp=150,lp=6000),20,-4),(P(H(28),-1+r,130),140,-9)),-18,420,190,wet=.14,tail=220,sp=.7,pun=0)
@g('glass-tick',2) # 유리 '틱' → 결정이 '짤깍' 갈라지는 소리
def _(v,r): return M(mix((P(ICE%['','2'][v],-4+r,240),0,0),(P(BF+'glass_hit_0%d.ogg'%[1,2][v],-5+r,160),0,-5),(P(T(9),2+r,70),0,-5)),-16.5,340,160,'room',.2,260,sp=.5,gap=8)
@g('slice',3)
def _(v,r): return M(mix((P(FSN([420674,442903,323526][v]),r,320),0,0),(tear(90,7600,1500,107+v),20,-4),(P(H([25,23,21][v]),r,180),24,-5)),-13.4,420,190,wet=.14,tail=260)
@g('scratch',2) # 긁고 조이는 소리(줄·쇠사슬·칼끝)
def _(v,r): return M(mix((tear(170,2400,7200,121+v),0,0),(eq(P(RP+'chain_0%d.ogg'%[2,3][v],-10+r,220,pre=60),lp=6500,hp=300),0,-5),(P(MW+'wood_cracking_0%d.ogg'%[1,4][v],-5+r,130),60,-6)),-15.5,320,140,wet=.14,tail=200,sp=.5)
@g('low-toll',2) # 낮고 불길한 한 번의 울림(종 '띵' 아님)
def _(v,r): return M(mix((eq(timp([1,3][v] if False else 1,-5+r*2,dur=1500),lp=2000),0,0),(sub(120,44,520,5,3.2),0,-2),(eq(S(GONG+'gong/hit_full2_loudest.mp3',-8+r,dur=1300,out=800),hp=60,lp=1500),0,-7),(P(H(28),-6+r,200),0,-7)),-14.5,1100,560,'hall',.26,700,gap=5)
# ── 승패 ──
@g('victory-stinger')
def _(v,r):
    a=[(chord([196,246.9,293.7],420,10,5,.55,111),0,-3),(chord([220,277.2,329.6],420,10,5,.55,112),230,-3),(chord([293.7,370,440,587.3,146.8],2400,14,1.3,.55,113),460,0)];return M(mix(*a,(land(3,0,0),460,-3),(eq(timp(1,2),lp=2600),0,-4),(eq(timp(1,2),lp=2600),230,-4),(eq(timp(1,-1),lp=2600),460,0),(cym(2.2),460,-12),(O['crowd-cheer'](),380,-9)),-11,3600,1500,'hall',.3,1500,sp=.4)
@g('defeat-stinger')
def _(v,r): return M(mix((P(H(20),-5,600),0,-1),(sub(130,30,1500,3.5,3.8),0,0),(chord([146.8,174.6,220],1300,40,1.6,.25,115),0,-3),(chord([98,116.5,146.8],2300,60,1.1,.2,116),900,-2),(eq(timp(1,-4),lp=1800),0,-2),(eq(timp(1,-6),lp=1800),900,-3),(wh(1500,1800,260,.8,.1,seed=117),0,-12)),-12.6,3300,1500,'hall',.34,1600,sp=.4,gap=6)
# ── 반복 재생(배경) ──
def loopfold(x,d,f): # 끝을 앞에 겹쳐 이음매 없이
    n,k=ms(d),ms(f);y=x[:n+k].copy();w=np.sin(np.linspace(0,np.pi/2,k))[:,None];y[:k]=y[:k]*w+y[n:n+k]*np.cos(np.linspace(0,np.pi/2,k))[:,None];return y[:n]
@g('crowd-murmur')
def _(v,r):
    b=mix((eq(S(FSN(457043),0,start=500,dur=11500),hp=160,lp=6000),0,0),(eq(S(FSN(480808 if False else 678671),-2,dur=6800),hp=200,lp=5000),1500,-8),(eq(S(FSN(274516),-2,dur=8000),hp=160,lp=5000),2500,-7));b=spread(comp(b,-24,3,40,400),19,.6);b=verb(b,'hall',.3,900);b=loopfold(b/np.abs(b).max(),8800,1500);p=phone(b);return limit(b*db(-24-p),-3)
@g('tension-drums')
def _(v,r):
    B=2400/8;b=mix(*[(mix((eq(S(BD,q),lp=900),0,0),(eq(S(GD,q-2),hp=70),0,-3),(sub(115+q*3,42,260,4.5,2.8),0,-3)),x*B,g_) for x,q,g_ in [(0,0,0),(1.5,3,-9),(2,2,-6),(4,0,-1),(5,3,-9),(6,2,-5),(6.5,3,-9),(7,3,-7)]]);b=verb(balance(b/np.abs(b).max(),6),'arena',.16,300);n=ms(2400);y=np.zeros((n,2));
    for i in range(0,len(b),n): q=b[i:i+n];y[:len(q)]+=q
    p=phone(y);return limit(y*db(-19-p),-2)
@g('aim-tension')
def _(v,r):
    n=ms(2000);t=np.arange(n)/SR;b=st(np.tanh(2.6*np.sin(2*np.pi*55*t))*(.6+.4*np.sin(2*np.pi*4*t-1.57)));b=eq(harmonics(b,1.6),hp=100,lp=1500);w=loopfold(np.concatenate([noise(2600,500,700,.8,'swell',seed=119,peak=.5)]*1),2000,500);y=mix((b,0,0),(w,0,-10))[:n];p=phone(y);return limit(y*db(-22-p),-3)
OUT=O
