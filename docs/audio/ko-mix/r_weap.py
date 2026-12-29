from dsp import *
from r_hits import P,H,T,CR,MW,BF,WI,SEA,GD,BD,snap
R='raw/';CS=R+'80-cc0-creature-sfx/';WS=R+'40-cc0-water-splash-slime-sfx/';BG=R+'25-cc0-bang-firework-sfx/';RP=R+'80-cc0-rpg-sfx/';FX2=R+'100-cc0-sfx-2/sfx100v2_';FX=R+'100-cc0-sfx/'
SW=R+'20-sword-sound-effects-attacks-and-clashes/';FA=R+'fantasy-weapons-and-apparel-sfx-library/sfx/';AC=R+'fantasy-accessory-sfx-library/sfx/';ME=R+'3-melee-sounds/melee sounds/';CA=R+'54-casino-sound-effects-cards-dice-chips/Audio/'
MUD=R+'25-cc0-mud-sfx/mud_%02d.ogg';ICE=R+'ice-breakingshattering/IceShatters/LedasLuzta%s.ogg';FL=R+'10-book-page-flips/book_flip.%d.ogg';SPL=R+'8-wet-squish-slurp-impacts/';FS=R+'fire-staff-sound-effects/LEGIT Audio_FIRE STAFF - FREE/Wavs/LEGIT_FIR_Fire_Staff %d-Audio.wav'
import glob
def G(pat):
    r=sorted(glob.glob('/tmp/snd/'+pat,recursive=True))
    if not r: raise ValueError('없음 '+pat)
    return r[0]
def wh(d,f0,f1,q=1.1,pk=.6,seed=1,**k): return noise(d,f0,f1,q,'swell' if pk>.3 else 'hit',seed=seed,peak=pk)
def tear(d=90,f0=7000,f1=1700,seed=3): # 베이는 '챡': 위에서 아래로 빠르게 찢기는 질감
    x=noise(d,f0,f1,.8,'hit',seed=seed);n=len(x);r=np.random.default_rng(seed);g=np.repeat(r.uniform(.35,1,n//110+1),110)[:n];return x*g[:,None]
def fin(b,t=-14,mx=420,o=160,room='arena',wet=.13,tail=260,sp=.45,gap=4,dl=10): return master(verb(spread(punchy(b,5,0),dl,sp),room,wet,tail),t,max_ms=mx,out=o,gap=gap)
W={}
import r_hits
_P,_sub=P,sub;BODY=[-9.]
KEEP=dict(fist=0,kick=-1,smash=0,hammer=-1,shield=-3,forge=-4,cannon=-3,gun=-4,great=-3,blood=-7,orb=-3,pop=-3,stone=-5,coin=-7)
def P(p,*a,**k):
    x=_P(p,*a,**k);return x*db(BODY[0]) if 'hitspunches' in p else x
def sub(*a,**k): return _sub(*a,**k)*db(BODY[0]*.75)
def w(name,nv=2):
    def d(f):
        for v in range(nv): W['w-'+name+('' if v==0 else '-'+'bc'[v-1])]=lambda v=v:(BODY.__setitem__(0,KEEP.get(name,-9.)),f(v,[0,1.4,-1.4][v]))[1]
        return f
    return d
meat=lambda v,r,db_=0:(eq(P(H([25,23,21][v]),r,180),hp=110),0,db_)
@w('blade',3)
def _(v,r): return fin(mix((eq(P(G(SW+'**/sword.%d.ogg'%[4,3,7][v]),-3+r,150,pre=45),lp=8500,hp=400),0,-5),(P('fs/%d.mp3'%[420674,442903,370204][v],-1+r,330),30,0),(tear(95,7600,1500,3+v),34,-4),(P(T([8,9,10][v]),r,140),36,-3),meat(v,r,-1)),-13.5,440,190)
@w('great')
def _(v,r): return fin(mix((wh(150,500,1900,seed=5+v),0,-5),(tear(170,5200,700,7+v),50,0),(P(H([36,35][v]),-3+r,360),56,0),(sub(150,50,260,6,3),56,-3),(eq(P(MW+'wood_slam_02.ogg',-6+r,260),hp=150),60,-7),(eq(P(G(SW+'**/sword.7.ogg'),-7+r,240,pre=60),lp=7000),20,-6)),-11.8,560,240,wet=.18,tail=420)
@w('scythe')
def _(v,r): return fin(mix((wh(190,2400,500,1.4,.5,seed=9+v),0,-3),(tear(190,6200,900,11+v),70,0),(eq(P(G(SW+'**/sword.2.ogg'),-6+r,260,pre=90),lp=8000,hp=400),30,-5),(P(G(SPL+'**/impactsplat01*'),-3+r,300),84,-3),(P(H([35,36][v]),-2+r,260),80,-3)),-12.5,560,220,wet=.18,tail=420)
@w('dagger')
def _(v,r):
    one=lambda s,a:mix((tear(52,9000,2600,s),0,0),(P(T(9),4+a,80),6,-2),(P(H(23),4+a,110),6,-5));return fin(mix((one(13+v,r),0,-2),(one(17+v,r+1.5),82,0)),-14.2,300,110,room='room',wet=.1)
@w('claw',3)
def _(v,r):
    t=[tear(105,7400,1500,20+v*4+i) for i in range(3)];return fin(mix((t[0],0,0),(t[1],58,0),(t[2],116,1),(eq(P(CS+'grunt_05.ogg',-3+r,300),hp=180,lp=6000),0,-9),(P(MW+'wood_cracking_0%d.ogg'%[1,2,4][v],-2+r,130),60,-5),(P(MW+'wood_cracking_0%d.ogg'%[2,4,1][v],-3+r,130),122,-5),(P(G(SPL+'**/impactsplat01*'),1+r,220),110,-6),(P(H([36,35,20][v]),r,230),112,0)),-12.8,470,170)
@w('bite')
def _(v,r):
    b=G(R+'apple-bite/**/*.*g');return fin(mix((eq(S(b,-4+r,dur=420),hp=120),0,0),(P(CS+'eat_0%d.ogg'%[4,1][v],-4+r,300),0,-2),(P(CR%[4,5][v],-4+r,280),10,-4),(eq(P(CS+'roar_0%d.ogg'%[1,3][v],-4+r,460),lp=5200,hp=140),0,-4),(P(H(20),r,200),0,-2)),-12.6,520,200)
@w('chain')
def _(v,r):
    ch=lambda n,s:eq(P(RP+'chain_0%d.ogg'%n,s,260,pre=60),lp=6800,hp=350,high=(4000,-7))
    return fin(mix((ch([2,3][v],-9+r),0,-4),(ch([3,2][v],-12+r),40,-3),(P(T([10,8][v]),-3+r,160),70,0),(P(H([25,21][v]),-2+r,240),72,-1),(eq(P(MW+'metal_slam_01.ogg',-3+r,240),lp=5000),70,-4)),-12.8,480,200)
@w('string')
def _(v,r): return fin(mix((tear(120,2600,9500,31+v),0,-4),(tear(50,9500,3000,33+v),98,0),(P(T(9),6+r,70),100,-1),(P(H(28),2+r,150),102,-4)),-14.2,320,110,room='room')
@w('stab')
def _(v,r): return fin(mix((wh(90,1200,4800,1.6,.85,seed=35+v),0,-5),(P(T([10,9][v]),-1+r,130),60,0),(P(G(SPL+'**/impactsplat0%d*'%[4,8][v]),1+r,210),62,-2),(P(H([33,25][v]),-1+r,260),62,-1),(tear(60,5200,1400,37+v),56,-5)),-12.8,400,160)
@w('arrow')
def _(v,r): return fin(mix((wh(85,2400,6200,2.2,.9,seed=39+v),0,-5),(P(MW+'wood_hit_0%d.ogg'%[3,4][v],-2+r,140),62,-2),(P(T(8),2+r,110),62,-1),(P(H([28,25][v]),r,170),62,-3),(eq(tone(190*2**(r/12),150,16,((1,1),(2.7,.4),(5.1,.2))),hp=150),66,-12)),-13.5,340,130,room='room',wet=.12)
@w('gun')
def _(v,r): return fin(mix((P('fs/%d.mp3'%[427594,427592][v],-1+r,520),0,0),(P(BG+'bang_0%d.ogg'%[4,6][v],r,260),0,-6),(snap(-1,41+v),0,1),(sub(210,60,150,9,3.2),0,-3),(wh(240,3600,600,.8,.05,seed=43+v),4,-5),(eq(P(MW+'metal_hit_03.ogg',-1+r,110),lp=5000),120,-11)),-11.8,620,340,wet=.3,tail=560)
@w('cannon')
def _(v,r): return fin(mix((eq(S(SEA+'cannon_hit_ship_short.ogg',r,dur=700),hp=60,lp=7000),0,-2),(P(BG+'cannon_0%d.ogg'%[2,4][v],-2+r,600),0,-2),(P(R+'explosions-4/explosion3.ogg',-3+r,700),0,-2),(sub(150,40,460,6,3.4),0,-2),(snap(-4,45+v),0,-3),(P(CR%4,-4+r,360),40,-6),(eq(P(RP+'stones_01.ogg',-5+r,400),hp=300),120,-11)),-10.2,950,480,wet=.26,tail=800)
@w('beam')
def _(v,r):
    n=ms(300);t=np.arange(n)/SR;f=np.linspace(1500,330,n)*(1+.03*np.sin(2*np.pi*46*t));b=np.tanh(2.2*np.sin(2*np.pi*np.cumsum(f)/SR*2**(r/12)))*np.exp(-t*8);b=eq(st(b),lp=5200,hp=250)
    return fin(mix((b,0,-6),(wh(240,6000,900,1.2,.05,seed=47+v),0,-2),(sub(180,55,220,7,3),0,-4),(P(H([33,25][v]),r,220),4,-3),(P(R+'explosions-4/explosion2.ogg',2+r,320),10,-6)),-12.6,520,240,wet=.22,tail=460)
@w('fist',3)
def _(v,r): return fin(mix((P(T([9,8,10][v]),r,130),0,-1),(P(H([25,33,21][v]),1+r,240),0,0),(P(R+'10-impactshield-blocks/impact.%d.ogg'%[3,6,8][v],r,160),0,-6),(eq(P(G('raw/impact/**/qubodupImpactMeat0%d*'%[1,2,1][v]),r,220),hp=100),2,-3)),-12.8,330,130,room='room',wet=.13)
@w('smash')
def _(v,r): return fin(mix((P(H([7,8][v]),-1+r,520),0,0),(P(H([20,36][v]),-3+r,420),0,-1),(sub(150,42,380,6,3.2),0,-2),(P(CR%[4,5][v],-5+r,320),14,-5),(eq(P(RP+'stones_0%d.ogg'%[1,3][v],-6+r,420),hp=250),50,-10),(eq(S(BD,2),lp=900),0,-6)),-11,720,320,wet=.2,tail=520)
@w('kick')
def _(v,r): return fin(mix((wh(110,700,2600,1.3,.9,seed=51+v),0,-5),(P(T([8,10][v]),-2+r,150),78,0),(P(H([33,21][v]),-1+r,300),78,0),(sub(190,70,160,8,2.6),78,-5)),-12.4,430,160)
@w('wind')
def _(v,r):
    g=mix((wh(380,350,2400,.9,.4,seed=53+v),0,0),(wh(330,1200,5600,1.1,.5,seed=55+v),30,-6),(wh(260,2400,700,1.2,.3,seed=57+v),150,-4),(eq(P('fs/%d.mp3'%[569109,171255][v],r,520,pre=230),hp=160),0,2));return fin(mix((g,0,0),(P(H([28,25][v]),r,180),130,0)),-13.4,560,240,sp=.8)
@w('hammer')
def _(v,r): return fin(mix((P(MW+'wood_slam_0%d.ogg'%[2,3][v],-4+r,280),0,-2),(P(H([36,20][v]),-3+r,420),0,0),(sub(165,48,340,6.5,3.3),0,-2),(snap(-3,57+v),0,-2),(eq(P(MW+'metal_slam_01.ogg',-5+r,260),lp=4200),0,-3),(P(CR%5,-5+r,260),16,-7),(eq(P(RP+'stones_02.ogg',-4+r,360),hp=300),60,-12)),-11,620,280,wet=.18,tail=460)
@w('forge')
def _(v,r): return fin(mix((P(H([20,36][v]),-3+r,380),0,0),(eq(P(MW+'metal_sheet_0%d.ogg'%[1,5][v],-9+r,220),lp=4200),0,-4),(sub(165,50,300,6.5,3.2),0,-2),(snap(-3,59+v),0,-2),(eq(P(RP+'spell_fire_0%d.ogg'%[7,6][v],-3+r,420),hp=200),24,-3),(tear(190,8500,3600,61+v),20,-10)),-11.2,620,280,wet=.18,tail=460)
@w('shield')
def _(v,r): return fin(mix((P(R+'10-impactshield-blocks/impact.%d.ogg'%[2,5][v],-3+r,260),0,-1),(P(H([35,21][v]),-2+r,320),0,0),(eq(P(MW+'metal_slam_01.ogg',-2+r,300),lp=4600),0,-2),(P(MW+'wood_slam_04.ogg',-1+r,240),0,-3),(sub(175,60,220,7,3),0,-4)),-11.8,480,200)
@w('sweep')
def _(v,r):
    b=np.zeros((ms(230),2));r_=np.random.default_rng(63+v)
    for i in range(26): b=mix((b,0,0),(noise(18,r_.uniform(2400,6500),None,1.4,'hit',seed=int(r_.integers(1e6))),float(r_.uniform(0,190)),float(r_.uniform(-14,-5))))
    return fin(mix((b,0,-1),(wh(220,900,3000,.9,.45,seed=65+v),0,-4),(P(H([28,23][v]),r,170),90,-3),(P(MW+'wood_hit_04.ogg',-3+r,150),90,-6)),-13.6,400,160,sp=.6)
@w('fire',3)
def _(v,r): return fin(mix((P(R+'explosions-4/explosion%s.ogg'%['3','2','4s'.replace('4s','3')][v],-1+r*1.4,430),0,-3),(eq(P(RP+'spell_fire_0%d.ogg'%[7,3,6][v],-2+r,640),hp=120),0,0),(eq(P('fs/178886.mp3',r,620,pre=120),hp=120),0,-1),(sub(165,52,260,7,3),0,-3),(wh(330,900,4200,.9,.2,seed=67+v),10,-9),(snap(-2,69+v),0,-6)),-12,740,360,wet=.18,tail=420,sp=.6)
@w('crimson')
def _(v,r): return fin(mix((eq(P(RP+'spell_fire_0%d.ogg'%[7,6][v],-6+r,640),lp=6500),0,0),(eq(P(CS+'roar_0%d.ogg'%[1,2][v],-8+r,520),lp=3600),0,-6),(sub(140,38,420,6,3.6),0,-1),(P(H([36,20][v]),-4+r,360),0,-2),(eq(P(G(SPL+'**/impactsplat03*'),-4+r,320),hp=100),26,-5)),-11.4,780,380,wet=.24,tail=620,sp=.6)
@w('firework')
def _(v,r): 
    c=[(noise(24,4200,2400,1,'hit',seed=80+i+v),130+i*37+(i*i*7)%29,-11-i*.8) for i in range(9)];return fin(mix((P(BG+'fw_0%d.ogg'%[1,4][v],r,420),0,0),(P(BG+'bang_0%d.ogg'%[2,5][v],r,260),0,-2),(sub(200,65,170,8,3),0,-5),*c),-11.8,760,340,wet=.24,tail=520,sp=.6)
@w('ice',3)
def _(v,r): return fin(mix((P(ICE%['33','4','5'][v],-3+r,430),0,0),(P(ICE%['4','33','33'][v],1+r,360),46,-6),(P(BF+'glass_breaking_04.ogg',-6+r,240),0,-6),(P(H([33,25,21][v]),-1+r,240),0,-2),(sub(180,62,190,7,2.8),0,-6),(P(CR%2,2+r,220),8,-8)),-12.6,560,260,wet=.18,tail=460,sp=.6)
@w('crystal')
def _(v,r): return fin(mix((P(ICE%['33','5'][v],-7+r,480),0,0),(P(RP+'stones_0%d.ogg'%[3,2][v],-4+r,340),0,-4),(P(H([36,20][v]),-2+r,340),0,-1),(sub(165,50,280,6.5,3),0,-3),(P(FX+'glass_0%d.ogg'%[2,4][v],-5+r,300),24,-8),(P(CR%4,-3+r,300),10,-7)),-11.6,640,300,wet=.2,tail=520,sp=.6)
@w('thunder')
def _(v,r):
    z=noise(330,8200,1700,.6,'hit',seed=91+v);n=len(z);r_=np.random.default_rng(93+v);g=(r_.random(n//150+1)>.5).astype(float).repeat(150)[:n];z=z*(.08+g[:,None]*.92)
    return fin(mix((z,0,1),(snap(1,95+v),0,0),(P(BG+'bang_%s.ogg'%['10','02'][v],1+r,420),0,-3),(eq(S(FX2+'thunder_01.ogg',1+r,dur=1500),hp=80),30,0),(sub(150,40,420,6,3.4),0,-2)),-11,1350,760,wet=.3,tail=900,sp=.65,gap=4.5)
@w('dark')
def _(v,r):
    pd=G(R+'energy-drain/**/*.ogg');return fin(mix((eq(S(pd,-5+r,start=60,dur=640),lp=6500),0,2),(wh(300,300,4200,1.6,.85,seed=99+v),0,-6),(eq(P(CS+'monster_0%d.ogg'%[3,5][v],-7+r,520),lp=4200,hp=120),0,-5),(sub(135,36,460,5.5,3.8),0,2),(P(H([35,36][v]),-5+r,360),0,0),(wh(260,3400,300,1.4,.05,seed=97+v),0,-5)),-11.8,880,440,wet=.36,tail=820,sp=.75)
@w('soul')
def _(v,r): return fin(mix((eq(P(G(R+'ghost-monster-voice-moaning-growling/**/*0%d*'%[2,4][v]),-2+r,620),hp=200,lp=6000),0,-3),(eq(P(G(R+'ghost-breath/**/*.*'),2+r,560),hp=300),0,-4),(sub(140,45,320,6,3.2),0,-3),(P(H([28,33][v]),-3+r,260),0,-3)),-12.8,820,420,wet=.34,tail=760,sp=.8)
@w('holy')
def _(v,r):
    ch=sum(tone(f*2**(r/24),620,5.2,((1,1),(2,.35),(3,.12)),att=14,seed=i,detune=.4)*g for i,(f,g) in enumerate([(392,1),(587.3,.8),(784,.6),(1174.7,.3)]))
    return fin(mix((eq(ch,lp=5200),0,-6),(wh(420,2200,7600,.8,.25,seed=101+v),0,-7),(P(H([33,25][v]),-1+r,300),0,-1),(sub(170,55,280,7,2.8),0,-3),(eq(S(BD,3),lp=900),0,-6),(snap(1,103+v),0,-6)),-12.2,880,460,wet=.3,tail=760,sp=.6)
@w('feather')
def _(v,r):
    fl=[(eq(P(FL%[3,4,5,6,7][(i+v)%5],-1+r,130),hp=350,lp=9000),i*72,-1-i*1.0) for i in range(5)];return fin(mix((wh(120,500,2600,1.1,.4,seed=105+v),0,-5),(wh(120,500,2600,1.1,.4,seed=106+v),144,-6),*fl,(P(T(9),2+r,90),150,-9),(P(H(23),r,170),150,0)),-13.8,520,190,sp=.75)
@w('blood')
def _(v,r): return fin(mix((P(G(SPL+'**/impactsplat0%d*'%[1,7][v]),-1+r,330),0,0),(P(T([10,8][v]),-2+r,140),0,-1),(P(H([36,35][v]),-2+r,300),0,-1),(P(WS+'splash_0%d.ogg'%[7,8][v],-1+r,320),30,-6),(P(MW+'wood_cracking_02.ogg',-6+r,120),6,-9)),-12.4,520,220)
@w('poison')
def _(v,r): return fin(mix((P(WS+'slime_0%d.ogg'%[9,4][v],-3+r,360),0,-1),(P(MUD%[4,22][v],-2+r,320),0,-1),(P(H([28,21][v]),-2+r,220),0,-3),*[(P(WS+'bubble_0%d.ogg'%(1+(i+v)%3),-2+i*2,170),110+i*78,-8-i*1.5) for i in range(3)],(eq(noise(330,5200,3400,.8,'hit',seed=107+v)),30,-13)),-13.2,620,260)
@w('nature')
def _(v,r):
    r_=np.random.default_rng(109+v);b=[(noise(26,float(r_.uniform(2200,6400)),None,1.3,'hit',seed=int(r_.integers(1e6))),float(r_.uniform(0,260)),float(r_.uniform(-13,-5))) for _ in range(20)]
    return fin(mix(*b,(P(MW+'wood_cracking_0%d.ogg'%[4,1][v],-3+r,140),0,-2),(P(MW+'wood_breaking_01.ogg',-3+r,260),6,-5),(P(H([33,25][v]),-1+r,260),0,-1),(wh(230,700,2600,1,.4,seed=111+v),0,-6)),-13,480,200,sp=.6)
@w('ink')
def _(v,r): return fin(mix((P(MUD%[21,23][v],-1+r,260),0,0),(P(WS+'splash_%s.ogg'%['11','14'][v],r,360),6,-3),(P(H([21,28][v]),-1+r,230),0,-2),(wh(110,900,3000,1.2,.8,seed=113+v),0,-9)),-13,500,220)
@w('water')
def _(v,r): return fin(mix((P(WS+'splash_0%d.ogg'%[2,5][v],-1+r,520),0,0),(eq(P(SEA+'cannon_miss_1.ogg',2+r,620),hp=120),0,-3),(P(H([33,21][v]),-1+r,260),0,-3),(sub(170,55,220,7,2.6),0,-5),(P(WS+'bubble_02.ogg',1+r,180),240,-9)),-12.4,760,360,sp=.7)
@w('card')
def _(v,r): return fin(mix((P(CA+'card-slide-%d.ogg'%[8,5][v],2+r,150,pre=50),0,-1),(tear(60,9000,2600,115+v),44,-1),(P(CA+'card-place-%d.ogg'%[1,3][v],r,150),52,0),(P(T(9),4+r,80),52,-3),(P(H(23),3+r,130),52,-5)),-14,320,120,room='room',wet=.12)
@w('coin')
def _(v,r): return fin(mix((eq(P(G(R+'sack-of-gold/**/*.*'),r,420),hp=150,lp=9000),0,0),(eq(P(RP+'item_coins_0%d.ogg'%[2,4][v],-3+r,360),lp=8500),20,-5),(P(AC+'coins-shake-0%d.wav'%[2,5][v],-2+r,340),50,-8),(P(H([25,33][v]),r,230),0,-2),(sub(180,65,170,8,2.6),0,-6)),-12.8,560,240)
@w('page')
def _(v,r): return fin(mix((S(FL%[3,9][v],1+r,dur=330),0,0),(S(FL%[7,5][v],3+r,dur=300),60,-2),(P(FX+'paper_0%d.ogg'%[1,3][v],-1+r,300),120,-2),(P(T(8),3+r,100),130,-6),(P(H([28,23][v]),1+r,180),130,0)),-13.8,520,180,sp=.6)
@w('gear')
def _(v,r):
    tk=[(eq(P(RP+'lock_0%d.ogg'%(1+(i+v)%3),-7+r,90),lp=6500),i*46,-3-(i%2)*2) for i in range(6)];return fin(mix((P(MW+'metal_slam_01.ogg',-1+r,280),0,0),(eq(P(MW+'metal_hit_0%d.ogg'%[1,3][v],-7+r,170),lp=5200),0,-1),(eq(P(MW+'metal_sheet_05.ogg',-8+r,170),lp=5000),92,-5),(P(H([35,21][v]),-1+r,300),0,0),(sub(180,62,190,7.5,3),0,-2),*tk),-12.4,520,190)
@w('orb')
def _(v,r):
    n=ms(170);t=np.arange(n)/SR;bl=st(np.sin(2*np.pi*np.cumsum(240+520*np.exp(-t*26))/SR*2**(r/12))*np.exp(-t*17));return fin(mix((bl,0,-3),(P(H([33,25][v]),1+r,230),0,0),(P(WS+'bubble_0%d.ogg'%[3,1][v],-1+r,170),70,-7),(P(T(10),r,120),0,-3),(P(BF+'glass_06.ogg' if False else FX2+'glass_06.ogg',-3+r,240),16,-10)),-13,400,170)
@w('tomato')
def _(v,r): return fin(mix((P(G(SPL+'**/impactsplat0%d*'%[6,1][v]),r,420),0,0),(P(MUD%[2,4][v],r,340),4,0),(P(WS+'slime_0%d.ogg'%[9,4][v],3+r,300),40,-5),(P(WS+'splash_08.ogg',4+r,260),50,-10),(P(H([28,23][v]),1+r,170),0,0)),-12.8,520,200)
@w('pop')  # 별·하트: 장난감처럼 통통 튀는 주먹
def _(v,r):
    n=ms(140);t=np.arange(n)/SR;bl=st(np.sin(2*np.pi*np.cumsum(330+900*np.exp(-t*34))/SR*2**(r/6))*np.exp(-t*21));return fin(mix((bl,0,-4),(P(T(9),3+r,110),0,0),(P(H([23,25][v]),3+r,190),0,-1),(P(FX+'plop_0%d.ogg'%[1,2][v],r,130),34,-7),(wh(150,3200,8200,.9,.1,seed=121+v),10,-14)),-13.2,320,130,room='room',wet=.14)
@w('glass')
def _(v,r): return fin(mix((P(BF+'glass_breaking_0%d.ogg'%[4,1][v],-2+r,520),0,0),(P(FX+'glass_0%d.ogg'%[2,4][v],-3+r,360),18,-7),(P(H([25,33][v]),r,220),0,-1),(sub(180,65,160,8,2.6),0,-6)),-12.6,620,280,sp=.6)
@w('stone')
def _(v,r): return fin(mix((P(RP+'stones_0%d.ogg'%[3,4][v],-4+r,320),0,-1),(P(CR%[4,5][v],-3+r,260),0,-3),(P(H([33,21][v]),-1+r,280),0,0),(sub(175,60,200,7,2.8),0,-4)),-12.4,460,190)
OUT=W
