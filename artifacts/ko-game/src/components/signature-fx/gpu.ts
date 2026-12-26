import { fxRoot } from '../../lib/fx-root';

/**
 * 그래픽 칩(WebGL)으로 매 순간 계산해 그리는 이펙트 엔진 (2026-12-26, 화면 표시 전용).
 *
 * 왜: 예전 이펙트는 128px 플립북 그림을 크게 늘려 겹친 것이라 흐릿하고 '그림을 붙인' 느낌이 났다.
 * 여기서는 불길·번개·충격파·마법진·균열을 노이즈로 계산해 그린다 → 확대해도 또렷하고, 매번 모양이 다르고, 안쪽은 하얗게 타고 가장자리는 색이 남는다.
 *
 * - vfx.ts의 Stage가 매 프레임 draw()/spark()로 '이번 프레임에 그릴 것'을 넣고 flush()로 한 번에 그린다(수명·위치는 Stage가 관리).
 * - 캔버스는 실제로 그리는 네모만큼만 켜고, 쓰지 않으면 숨긴다. 느린 기기에서는 해상도를 스스로 낮춘다.
 * - WebGL이 안 되는 기기에서는 gpuReady()가 false → 예전 그림 방식 그대로 나온다.
 */
/** over = 고유 연출(맨 위), under = 날아오는 카드 뒤, hit = 일반 공격 타격(데미지 숫자 아래) */
export type Layer = 'over' | 'under' | 'hit';
export type GlKind = 'burst' | 'ring' | 'rays' | 'aura' | 'rune' | 'bolt' | 'crack' | 'comet' | 'vortex' | 'beam' | 'eyes' | 'slash' | 'flare' | 'light' | 'frost' | 'cardlight' | 'splash';
export type PalName = keyof typeof PALS;

/** [가장자리(짙은 색), 중간, 뜨거운 속] */
export const PALS = {
  ember: [[.55, .07, .01], [1, .38, .05], [1, .86, .5]],
  gold: [[.42, .2, .02], [1, .66, .16], [1, .94, .7]],
  crimson: [[.36, 0, .015], [.72, .02, .035], [1, .4, .24]],
  blood: [[.13, 0, .008], [.36, .003, .014], [.82, .11, .06]],
  violet: [[.16, .02, .42], [.56, .2, 1], [.92, .78, 1]],
  neon: [[.4, .01, .32], [1, .16, .66], [1, .8, .95]],
  green: [[.02, .22, .04], [.3, .92, .2], [.88, 1, .66]],
  mint: [[.01, .24, .22], [.2, .92, .74], [.82, 1, .95]],
  cyan: [[.01, .14, .4], [.16, .66, 1], [.82, .97, 1]],
  steel: [[.06, .12, .22], [.42, .62, .84], [.92, .97, 1]],
  pale: [[.26, .2, .13], [.92, .84, .7], [1, .99, .94]],
  ice: [[.03, .15, .36], [.42, .78, 1], [.95, 1, 1]],
} as const;

const VERT = `attribute vec2 a;uniform vec4 uBox;uniform vec4 uTf;uniform vec2 uRes;varying vec2 v;
void main(){v=a;vec2 p=a*uBox.zw;float c=cos(uTf.x),s=sin(uTf.x);p=vec2(p.x*c-p.y*s,p.x*s+p.y*c);p.y*=uTf.y;p+=uBox.xy;
gl_Position=vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,0.,1.);}`;

const HEAD = `precision highp float;varying vec2 v;uniform sampler2D uN;uniform float uT,uTime,uSeed,uA,uAsp;uniform vec3 c2,c1,c0;uniform vec4 P;uniform vec4 uHole;
#define TAU 6.2831853
vec4 N(vec2 p){return texture2D(uN,p);}
float sat(float x){return clamp(x,0.,1.);}
vec3 ramp(float h){return c2*smoothstep(0.,.32,h)*.9+c1*smoothstep(.22,.72,h)*1.25+c0*smoothstep(.68,1.25,h)*1.9;}
float glow(float d,float w){return w*w/(d*d+w*w);}
float edge(vec2 p){vec2 q=1.-abs(p);return smoothstep(0.,.12,q.x)*smoothstep(0.,.12,q.y);}
float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
void put(vec3 c,float dark){c=1.-exp(-max(c,0.)*1.35);float m=max(c.r,max(c.g,c.b));
 if(uHole.z>0.){float h=box(v*vec2(1.,uAsp)-uHole.xy,uHole.zw,.03);float k=smoothstep(-.03,.02,h);c*=k;m*=k;dark*=k;}
 gl_FragColor=vec4(c,max(m,dark*(1.-m)+m))*uA;}
`;

const FRAG: Record<GlKind, string> = {
  /** 불덩이 폭발. P: x=가시 개수(정수) y=일그러짐 z=가시 세기 w=위로 솟는 힘 */
  burst: `void main(){vec2 p=v;p.y+=P.w*uT*(1.-abs(v.x))*.35;float r=length(p),t=uT;float R=mix(.22,.92,1.-pow(1.-t,3.2));vec2 q=p/R;
 vec2 w=N(q*.22+uSeed+vec2(0.,uTime*.09)).rb-.5;q+=w*P.y;float a=atan(p.y,p.x)/TAU;
 float n=N(q*.42+uSeed*1.7-normalize(p+1e-4)*t*.22).r*.6+N(q*.34+uSeed).b*.4;
 float s=1.-length(q)+(N(vec2(a*P.x,uSeed)).a-.5)*P.z;
 float d=s*.95+(n-.5)*1.3-t*1.12+.2;float de=smoothstep(0.,.3,d);float h=d*(1.75-t*1.1);
 vec3 c=ramp(h)*de*mix(1.25,.7,t);float core=glow(r,.13*(1.-t))*(1.-t)*(1.-t)*smoothstep(.95,.1,r);c+=c0*core*2.2;
 float m=smoothstep(1.,.7,r);put(c*m,de*m*smoothstep(.15,.6,t)*.55*(1.-t));}`,
  /** 얇은 충격파. P: x=두께 y=너덜거림 z=두 번째 고리 */
  ring: `void main(){vec2 p=v;float a=atan(p.y,p.x)/TAU,r=length(p),t=uT;float e=1.-pow(1.-t,3.);float R=mix(.08,.88,e);
 float n=N(vec2(a*3.,uSeed+t*.12)).r,n2=N(vec2(a*4.,r*.3-uTime*.2+uSeed)).b;
 float d=r-R-(n-.5)*.1*P.y;float w=mix(.034,.008,t)*P.x*(.35+n2*1.3);float line=glow(d,w)*(.3+n2*1.25)*smoothstep(-.3,.25,.62+n2-t*1.3);
 float inn=smoothstep(-.34,0.,d)*step(d,0.)*(.12+n2*n*1.9)*(1.-t);
 float two=glow(r-R*.72,w*.8)*P.z*(1.-t)*.6;
 vec3 c=ramp(line*1.35)*1.1+c1*inn*.55+c1*two;put(c*smoothstep(1.,.92,r)*(1.-t*t),0.);}`,
  /** 빛줄기. P: x=굵기(정수) y=흔들리는 속도 z=가운데 비우기 */
  rays: `void main(){vec2 p=v;float r=length(p),a=atan(p.y,p.x)/TAU;
 float n=N(vec2(a*P.x,uSeed+uTime*.03*P.y)).a*N(vec2(a*(P.x+1.),uSeed*2.-uTime*.05*P.y)).a*1.9;
 float n3=N(vec2(a*2.,r*.25-uTime*.12)).r;float k=pow(sat(n),1.8)*2.6*(.55+n3*.9);
 float f=pow(sat(1.-r),1.7)*smoothstep(P.z,P.z+.16,r);vec3 c=(mix(c1,c0,sat(k*.6-r*.4))*k+c2*.35)*f;put(c*1.35,0.);}`,
  /** 카드 둘레로 타오르는 기운. P: xy=카드 반크기(가로 1 기준) z=불길 길이 w=모양(0 불길, 1 연기 띠, 2 번개, 3 물결) */
  aura: `void main(){vec2 p=v*vec2(1.,uAsp);float d=box(p,P.xy,.04);vec2 u=p*.55;
 float up=uTime*.55;float n,L=P.z;
 if(P.w<.5){n=N(vec2(u.x*1.3,u.y*.75+up)+uSeed).r*.62+N(vec2(u.x*1.5,u.y*.9+up*1.5)+uSeed).b*.38;L*=1.1+.9*sat(-p.y/P.y*.6+.35);}
 else if(P.w<1.5){vec2 w=N(u*.5+uTime*.05).rb-.5;n=N(u*.7+w*.5+vec2(uTime*.06,-uTime*.09)+uSeed).r;L*=1.35;}
 else if(P.w<2.5){float q=floor(uTime*17.);float z=abs(N(u*.9+vec2(q*.137,q*.071)).r-.5);n=float(.18)+glow(z,.014)*1.2;}
 else{n=.42+.3*sin(d*34.-uTime*7.+N(u*.8).r*6.);}
 float f=1.-max(d,0.)/L;float k=n*1.05+f*.85-.95;float de=smoothstep(0.,.34,k)*step(-.06,d);
 float rim=glow(max(d,-.004),.012);vec3 c=ramp(k*1.7)*de*smoothstep(-.05,.01,d)+(c0*.6+c1)*rim*(.12+n*.75)*smoothstep(-.03,0.,d);
 put(c*edge(v),0.);}`,
  /** 마법진. P: x=꼭짓점 수 y=건너뛰기 z=글자 칸 수(정수) w=그려지는 정도(0~1, 1=다 그림) */
  rune: `float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,e=b-a;return length(q-e*sat(dot(q,e)/dot(e,e)));}
 void main(){vec2 p=v;float r=length(p),a=atan(p.y,p.x);float sweep=smoothstep(0.,.06,P.w*1.1-fract(a/TAU+.25));
 float d=min(min(abs(r-.9),abs(r-.86)),min(abs(r-.7),abs(r-.36)));
 for(int i=0;i<9;i++){if(float(i)>=P.x)break;float A=float(i)/P.x*TAU,B=(float(i)+P.y)/P.x*TAU;d=min(d,seg(p,vec2(cos(A),sin(A))*.7,vec2(cos(B),sin(B))*.7));
  d=min(d,abs(length(p-vec2(cos(A),sin(A))*.7)-.075));}
 float cs=fract(a/TAU+.5)*P.z,id=floor(cs);vec2 g=vec2(fract(cs)-.5,(r-.78)/.055);g.x*=.78*TAU/P.z/.055;float gl=1.;
 for(int i=0;i<3;i++){float f=float(i);vec2 h=N(vec2((id+f*7.3)*.0371+uSeed,f*.217+.11)).ar*1.5-.75;vec2 h2=N(vec2((id+f*3.1)*.0473+.3,f*.317+uSeed)).ra*1.5-.75;gl=min(gl,seg(g,h,h2));}
 d=min(d,gl*.055+step(.055,abs(r-.78)));
 float n=N(p*.6+uTime*.05).r;float k=smoothstep(.0085,.002,d)*1.1+glow(d,.011)*.55+glow(d,.05)*.2;k*=.55+n*1.1;
 float fill=smoothstep(.9,.2,r)*N(vec2(a/TAU*3.,r*.6-uTime*.12)).r*.2;
 vec3 c=mix(c1,c0,sat(k*.8-.25))*k*1.25+c2*fill*1.3;put(c*sweep*smoothstep(1.,.93,r),0.);}`,
  /** 번개(위→아래). P: x=흔들림 y=굵기 z=가지 수 w=깜빡임 속도 */
  bolt: `float path(float y,float s){return (N(vec2(y*.21,s)).r-.5)*1.1+(N(vec2(y*.63,s*1.7)).b-.5)*.5+(N(vec2(y*2.1,s*2.3)).a-.5)*.09;}
 void main(){float y=(v.y+1.)*.5;float q=floor(uTime*P.w)*.173+uSeed;float yy=v.y*uAsp;float x=v.x-path(yy,q)*P.x*smoothstep(0.,.18,y)*smoothstep(1.02,.86,y);
 float topf=smoothstep(0.,.16,y);
 float head=smoothstep(0.,.05,uT*7.-y);float w=.028*P.y;float k=glow(x,w)*1.5+glow(x,w*5.)*.36;
 for(int i=0;i<4;i++){if(float(i)>=P.z)break;float f=float(i),s0=.18+f*.2+N(vec2(q,f*.31)).a*.1;float on=smoothstep(s0,s0+.02,y)*smoothstep(s0+.34,s0+.08,y);
  float dir=mod(f,2.)*2.-1.;float bx=v.x-path(yy,q)*P.x-dir*(y-s0)*2.-(N(vec2(yy*.7,q+f)).r-.5)*.4*(y-s0)*4.;k+=glow(bx,w*.55)*on*.8;}
 float fl=.7+.5*N(vec2(q*3.,.5)).a;vec3 c=ramp(k*1.15)*fl+c0*glow(x,w*.6)*1.4;put(c*head*topf*smoothstep(1.,.75,abs(v.x))*smoothstep(1.,.97,v.y)*(1.-uT*uT),0.);}`,
  /** 바닥이 갈라지며 틈에서 빛이 샘. P: x=갈래(정수) y=틈 너비 z=열기 */
  crack: `void main(){vec2 p=v;float r=length(p),t=uT;float gr=1.-pow(1.-sat(t*4.5),3.);vec2 q=p+(N(p*.3+uSeed).rb-.5)*.3;
 float a=atan(q.y,q.x)/TAU*P.x+uSeed*9.;float id=floor(a);float h=N(vec2(id*.137+.05,uSeed)).a;float f=abs(fract(a)-.5-(h-.5)*.4)*TAU/P.x*r;
 float len=(.55+h*.5)*gr;float w=P.y*.05*(1.-r/len)*sat(1.3-t);float d=f-max(w,0.);
 vec2 c3=N(q*.24+uSeed).gr;float cell=smoothstep(.075,.0,c3.x)*smoothstep(.6*gr,.15,r)*.8;
 float on=step(r,len);float hot=(smoothstep(.012,0.,d)*1.5+glow(max(d,0.),.03)*.6)*on+cell*.75;hot*=1.15*pow(1.-t,1.4);
 float dark=(smoothstep(.028,.0,d)*on+cell*.7)*.8*(1.-t*t);
 float n=N(p*1.2-vec2(0.,uTime*.2)).r;vec3 c=ramp(hot*(.65+n*.8)*P.z)+c1*pow(sat(1.-r),2.5)*.35*(1.-t)*P.z;put(c*smoothstep(1.,.86,r),dark*smoothstep(1.,.86,r));}`,
  /** 날아가는 불덩이(오른쪽이 머리). P: x=꼬리 너덜거림 y=머리 크기 z=나선 */
  comet: `void main(){vec2 p=v;p.y*=uAsp;float x=(p.x+1.)*.5;float hx=p.x-.72;float n=N(vec2(p.x*.32-uTime*1.1,p.y*.9)+uSeed).r*.6+N(vec2(p.x*.4-uTime*1.7,p.y*.8)+uSeed).b*.4;
 float wv=sin(p.x*11.-uTime*22.)*.09*P.z*(1.-x);float w=pow(x,1.1)*.34*P.y*step(p.x,.74)+.001;float b=1.-abs(p.y+wv+(n-.5)*.3*P.x*(1.-x))/w;
 float k=b*.9+(n-.5)*1.25-(1.-x)*.55;float de=smoothstep(0.,.3,k)*smoothstep(.76,.66,p.x);float hd=glow(length(vec2(hx*.8,p.y)),.085*P.y);
 vec3 c=ramp(k*1.5)*de+c0*hd*2.2+c1*glow(length(vec2(hx*.7,p.y)),.2*P.y)*.55;put(c*smoothstep(1.,.72,abs(v.x))*smoothstep(1.,.25,abs(v.y)),0.);}`,
  /** 소용돌이. P: x=팔 수(정수) y=감기는 정도 z=가운데 어둠 w=빨려듦(1)·뿜음(-1) */
  vortex: `void main(){vec2 p=v;float r=length(p),a=atan(p.y,p.x)/TAU;float s=a*P.x+log(r+.04)*P.y-uTime*.55*P.w;
 float n=N(vec2(s*.5,r*.5*P.w+uTime*.28*P.w+uSeed)).r*.65+N(vec2(s,r*1.1+uTime*.5*P.w)).b*.45;float arm=.5+.5*cos(s*TAU);
 float k=n*.95+arm*.55-.62-abs(r-.5)*.75;float de=smoothstep(0.,.35,k);float hole=smoothstep(.3,.08,r)*P.z;
 vec3 c=ramp(k*1.8)*de*smoothstep(1.,.62,r)*(1.-hole);c+=c0*glow(r-.24,.022)*P.z*.8*(.5+n);put(c,hole*.94+de*.2*smoothstep(1.,.6,r));}`,
  /** 빛기둥(아래가 바닥). P: x=너비 y=흐름 속도 */
  beam: `void main(){float y=(v.y+1.)*.5;float n=N(vec2(v.x*.5+uSeed,v.y*.18*uAsp+uTime*.5*P.y)).r,n2=N(vec2(v.x*1.6,v.y*.12*uAsp+uTime*P.y)).a;
 float w=P.x*(.62+.2*n)*mix(1.,.55,uT);float d=abs(v.x+(n-.5)*.1);float b=smoothstep(w,0.,d);float k=b*b*(.65+n2*.9)+glow(v.x,.05*P.x)*.9;
 float open=smoothstep(0.,.12,uT*3.);float base=glow(length(vec2(v.x*.6,(v.y-.9)*uAsp*.4)),.18)*1.2;
 vec3 c=ramp(k*1.2)*smoothstep(0.,.35,y)+c1*base;put(c*open*smoothstep(1.,.12,abs(v.x))*smoothstep(1.,.9,v.y)*(1.-uT*uT),0.);}`,
  /** 어둠 속 두 눈. P: x=뜬 정도(0~1) y=꼬리 불길 */
  eyes: `void main(){vec2 p=v*vec2(1.,uAsp);vec2 q=vec2(abs(p.x)-.46,p.y);q=mat2(.94,.34,-.34,.94)*q;float n=N(vec2(p.x*.7,p.y*1.1+uTime*.35)).r;
 float hh=.1*P.x*(1.-pow(abs(q.x)/.3,1.7))*(q.y<0.?.62:1.);float d=abs(q.y)-hh;d=max(d,abs(q.x)-.3);
 float in1=smoothstep(.012,-.02,d);float iris=glow(length(vec2(q.x*.9,q.y)),.05);float pupil=smoothstep(.016,.006,abs(q.x))*smoothstep(.1,.04,abs(q.y));
 vec3 c=in1*(c1*(.9+n*.8)+c0*iris*1.8)*(1.-pupil*.95)+c1*glow(max(d,0.),.028)*.75+c2*glow(max(d,0.),.09)*.9;
 float tail=N(vec2(q.x*.8-uTime*.5,q.y*1.6)+uSeed).r;float tx=q.x-.24;float tl=smoothstep(.42,0.,tx)*smoothstep(0.,.05,tx)*smoothstep(.09,0.,abs(q.y+tx*.32+(tail-.5)*.14))*P.y*P.x;c+=ramp(tl*(.5+tail))*1.1;
 put(c*edge(v),in1*.6);}`,
  /** 베기(초승달 궤적). P: x=두께 y=휘어짐 */
  slash: `void main(){vec2 p=v;float t=uT;float x=(p.x+1.)*.5;float cv=(1.-p.x*p.x)*P.y;float y=p.y+cv-.35*P.y;float hd=sat(t*3.4);float tl=sat(t*2.1-.62);
 float w=.3*P.x*sin(3.1416*sat(x))*(1.-t*.55);float in1=y/max(w,.001);float n=N(vec2(p.x*.7-uTime*.4,p.y*1.6)+uSeed).r;
 float body=smoothstep(1.,.0,in1)*step(0.,in1);float cut=smoothstep(hd,hd-.12,x)*smoothstep(tl-.02,tl+.2,x+(n-.5)*.35);
 float ed=glow(y,.012)*1.5+glow(y,.05)*.35;vec3 c=(ramp(body*(.45+n*.85)*1.3)+(c0*1.2+c1*.4)*ed*sin(3.1416*sat(x)))*cut;put(c*smoothstep(1.,.9,abs(p.y))*(1.-t*t*.6),0.);}`,
  /** 한순간 번쩍(가로로 긴 렌즈 빛). P: x=가로 길이 */
  flare: `void main(){vec2 p=v;float r=length(p),t=uT;float a=atan(p.y,p.x)/TAU;float k=pow(1.-t,1.6);float sp=pow(N(vec2(a*5.,uSeed)).a,3.)*glow(r,.2*k)*2.4;
 float h=glow(p.y,.008+.012*k)*glow(p.x,.34*P.x*k)*1.1;float vv=glow(p.x,.006)*glow(p.y,.16*k)*.6;float c4=glow(r,.12*k)*2.;
 vec3 c=c0*(c4+h*.9+vv)+c1*(sp+glow(r,.3*k)*.5);put(c*k*smoothstep(1.,.6,r),0.);}`,
  /** 부드러운 빛 고임 */
  light: `void main(){float r=length(v);float n=N(v*.35+uTime*.04+uSeed).r;float k=pow(sat(1.-r),2.)*(.75+n*.5);put(mix(c1,c0,k*.55)*k*.95,0.);}`,
  /** 서리가 카드 둘레에서 결정으로 자라남. P: xy=카드 반크기 z=자란 길이 */
  frost: `void main(){vec2 p=v*vec2(1.,uAsp);float d=box(p,P.xy,.03);float g=P.z*(.35+.65*sat(uT*3.));vec4 n=N(p*.3+uSeed),m=N(p*.75+uSeed*1.3);
 float cr=smoothstep(.12,.0,n.g)*.9+smoothstep(.1,.0,m.g)*.55;float reach=g*(.25+n.r*1.2+(n.g-.3)*.5);reach*=d<0.?.5:1.;float in1=smoothstep(reach,reach*.3,abs(d));
 float k=in1*(.16+m.r*.3+cr*.85+glow(d,.02)*.6);float sp=pow(m.a,14.)*in1*3.*(.5+.5*sin(uTime*6.+n.a*40.));vec3 c=(c1*k+c0*(pow(cr,2.)*in1*.5+sp))*1.05;put(c*edge(v)*smoothstep(1.,.72,uT),in1*.2*smoothstep(1.,.72,uT));}`,
  /** 카드 위: 모서리에 빛이 맺히고 결을 따라 한 줄기 빛이 훑음. P: xy=카드 반크기 z=타는 무늬 세기 */
  cardlight: `void main(){vec2 p=v*vec2(1.,uAsp);float d=box(p,P.xy,.045);float t=uT;float n=N(p*.3+uSeed).r*.75+N(p*.6+uSeed).b*.25;
 float rim=glow(d,.011)*(.2+n*1.7)+smoothstep(-.17,0.,d)*step(d,0.)*.22*(.4+n)+glow(max(d,0.),.05)*.45*step(0.,d);float in1=smoothstep(.004,-.004,d);
 float th=t*1.9-.1;float b=n-(1.-th);float burn=(glow(b,.022)*1.6+glow(b,.07)*.3)*in1*P.z*(1.-t);
 float s=(p.x+p.y*.45)/P.x;float sw=glow(s-mix(-2.2,2.4,sat(t*1.7-.25)),.1)*in1*.75;
 vec3 c=ramp(rim*1.1*(1.-t))+ramp(burn*1.4)+mix(c1,c0,.7)*sw*(.6+n*.7);put(c*edge(v)*(1.-t*t),0.);}`,
  /** 액체가 튐(피·먹물·토마토·거품). P: x=갈래(정수) y=끈적임 */
  splash: `vec2 H(float n){return fract(sin(vec2(n*127.1,n*311.7))*43758.5453);}
 void main(){vec2 p=v;float t=uT,e=1.-pow(1.-t,3.2);float f=0.;vec2 g=vec2(0.);vec2 wob=(N(p*.35+uSeed+t*.05).rb-.5)*.1;p+=wob;
 for(int i=0;i<18;i++){float fi=float(i);vec2 h=H(fi+uSeed*3.7),h2=H(fi*1.7+uSeed*5.1+9.);float a=(fi+h.x*.9)/18.*TAU*P.x;vec2 d=vec2(cos(a),sin(a));
  float far=(i<5?.16+h.y*.2:.3+h.y*.6)*e;vec2 c=d*far+vec2(0.,t*t*(.1+h2.x*.3));float r=(i<5?mix(.075,.03,e):.022+h2.y*.05)*(1.-t*.7)*mix(.2,1.,sqrt(e));
  vec2 q=p-c;float al=dot(q,d);q-=d*al*(al<0.?.86*(1.-t*.6):.0);float k=dot(q,q)+.0004;float w=r*r/k;f+=w;g-=2.*w/k*q;}
 float body=smoothstep(.85,1.15,f);vec2 n2=g/(length(g)+3.);vec3 n=normalize(vec3(-n2,sqrt(max(.05,1.-dot(n2,n2)*.9))));
 float df=sat(dot(n,normalize(vec3(-.45,-.6,.65))));float sp=pow(sat(dot(n,normalize(vec3(-.35,-.5,1.1)))),26.);float fr=pow(1.-n.z,2.);
 vec3 c=c1*(.25+df*1.05)+c2*.4+c0*(sp*2.4+fr*.35);float m=body*smoothstep(1.,.66,t);vec3 gl=c1*smoothstep(.25,1.,f)*(1.-body)*.22*(1.-t);put((c*body)*m+gl,m*.95);}`,
};

const SPARK_VERT = `attribute vec2 p;attribute vec2 q;attribute vec4 col;attribute float sh;uniform vec2 uRes;varying vec2 v;varying vec4 vc;varying float vs;
void main(){v=q;vc=col;vs=sh;gl_Position=vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,0.,1.);}`;
/** sh 0 = 불티(길쭉), 1 = 반짝(네 갈래), 2 = 눈송이(부드러운 동그라미), 3 = 여섯 갈래 눈 결정 */
const SPARK_FRAG = `precision mediump float;varying vec2 v;varying vec4 vc;varying float vs;
float g(float d,float w){return w*w/(d*d+w*w);}
void main(){float r=length(v);float k;if(vs<.5){float y=v.y*.5+.5;k=g(v.x,.13)*smoothstep(0.,.75,y)*smoothstep(1.,.86,y)*1.6+g(length(vec2(v.x,(v.y-.55)*1.4)),.16)*.8;}
else if(vs<1.5){k=(g(v.x,.03)*g(v.y,.24)+g(v.y,.03)*g(v.x,.24))*1.4+g(r,.12)*1.5;}
else if(vs<2.5){k=smoothstep(1.,.1,r)*.95;}
else{float a=atan(v.y,v.x);float s=abs(mod(a+.5236,1.0472)-.5236);vec2 q=r*vec2(cos(s),sin(s));float d=q.y;d=min(d,abs(q.y-(q.x-.38)*.8)+step(.62,q.x)+step(q.x,.38));d=min(d,abs(q.y-(q.x-.6)*.8)+step(.78,q.x)+step(q.x,.6));k=smoothstep(.07,.02,d)*step(r,.92)+smoothstep(.9,0.,r)*.22;}
k*=smoothstep(1.,.8,r);vec3 c=vc.rgb*k*1.5+vec3(1.)*pow(min(k,1.4),3.)*.7;c=1.-exp(-c*1.4);float m=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c,m)*vc.a;}`;

type Prog = { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };
const UNIFORMS = ['uBox', 'uTf', 'uRes', 'uN', 'uT', 'uTime', 'uSeed', 'uA', 'uAsp', 'c2', 'c1', 'c0', 'P', 'uHole'];

export type Draw = {
  kind: GlKind; x: number; y: number; w: number; h: number; rot?: number; flat?: number; t: number; alpha: number; pal: PalName;
  seed: number; p?: readonly [number, number, number, number];
  /** 이 네모(화면 좌표, 가운데·반크기) 안은 비운다: '카드 뒤' 이펙트를 화면 맨 위 층에서 그릴 때 */
  hole?: { x: number; y: number; w: number; h: number };
};
type Spark = { x: number; y: number; w: number; h: number; rot: number; alpha: number; pal: PalName; shape: number };

let noiseData: Uint8Array | null = null;
/** 사방으로 이어지는 노이즈 한 장(256²): r=뭉게 g=세포 경계 b=잔무늬 a=고른 무작위(부드럽게) */
function noise() {
  if (noiseData) return noiseData;
  const S = 256, out = new Uint8Array(S * S * 4);
  let seed = 9187;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const layer = (cells: number) => { const g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = rnd(); return g; };
  const sample = (g: Float32Array, n: number, x: number, y: number) => {
    const fx = x / S * n, fy = y / S * n, x0 = Math.floor(fx), y0 = Math.floor(fy); let tx = fx - x0, ty = fy - y0;
    tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    const a = g[(y0 % n) * n + x0 % n], b = g[(y0 % n) * n + (x0 + 1) % n], c = g[((y0 + 1) % n) * n + x0 % n], d = g[((y0 + 1) % n) * n + (x0 + 1) % n];
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  };
  const big = [4, 8, 16, 32, 64].map((n) => [layer(n), n] as const), fine = [16, 32, 64, 128].map((n) => [layer(n), n] as const), one = layer(16);
  const C = 9, pts = new Float32Array(C * C * 2); for (let i = 0; i < pts.length; i++) pts[i] = rnd();
  const stretch = (v: number) => Math.max(0, Math.min(1, (v - .5) * 1.75 + .5));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let r = 0, b = 0, w = .5, k = .5;
    for (const [g, n] of big) { r += sample(g, n, x, y) * w; w *= .5; }
    for (const [g, n] of fine) { b += sample(g, n, x, y) * k; k *= .5; }
    const cx = x / S * C, cy = y / S * C, ix = Math.floor(cx), iy = Math.floor(cy);
    let f1 = 9, f2 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const m = ((iy + j + C) % C) * C + (ix + i + C) % C, dx = ix + i + pts[m * 2] - cx, dy = iy + j + pts[m * 2 + 1] - cy, d = Math.sqrt(dx * dx + dy * dy);
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
    const o = (y * S + x) * 4;
    out[o] = stretch(r / .97) * 255; out[o + 1] = Math.min(1, f2 - f1) * 255; out[o + 2] = stretch(b / .94) * 255; out[o + 3] = sample(one, 16, x, y) * 255;
  }
  return (noiseData = out);
}

const now = () => performance.now();
/** 느린 기기에서는 스스로 낮춘다(두 층이 함께 쓴다) */
let quality = typeof navigator !== 'undefined' && (navigator.hardwareConcurrency || 8) <= 4 ? .75 : 1;
let slow = 0, fast = 0;

/** 그래픽 칩 없이 CPU로 흉내 내는 환경인가(이러면 오히려 느리다) */
function softwareGl(g: WebGLRenderingContext) {
  if ((window as { __koGpuAny?: boolean }).__koGpuAny) return false;
  const info = g.getExtension('WEBGL_debug_renderer_info');
  const name = String(g.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : g.RENDERER) ?? '');
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

class Painter {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
  private progs = new Map<GlKind, Prog | null>();
  private sparkProg: Prog | null = null;
  private quad: WebGLBuffer | null = null;
  private sbuf: WebGLBuffer | null = null;
  private sdata = new Float32Array(0);
  private draws: Draw[] = [];
  private sparks: Spark[] = [];
  private box = { l: 0, t: 0, w: 0, h: 0 };
  private shown = false;
  private last = 0;
  lost = false;

  constructor(z: number) {
    const c = document.createElement('canvas');
    c.className = 'ko-sig-gpu'; c.setAttribute('aria-hidden', 'true');
    Object.assign(c.style, { position: 'fixed', left: '0', top: '0', pointerEvents: 'none', zIndex: String(z), display: 'none' });
    this.canvas = c;
    c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; c.style.display = 'none'; });
    c.addEventListener('webglcontextrestored', () => { this.lost = false; this.progs.clear(); this.sparkProg = null; this.setup(); });
    try { this.gl = c.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance',
      // 그래픽 칩이 없어 CPU로 흉내 내는 기기에서는 쓰지 않는다(예전 그림 방식으로)
      failIfMajorPerformanceCaveat: !(window as { __koGpuAny?: boolean }).__koGpuAny }); } catch { this.gl = null; }
    if (this.gl && softwareGl(this.gl)) this.gl = null;
    if (this.gl) this.setup(); else this.lost = true;
  }
  get ok() { return Boolean(this.gl) && !this.lost; }
  private setup() {
    const g = this.gl!;
    this.quad = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, this.quad);
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
    this.sbuf = g.createBuffer();
    const t = g.createTexture(); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, t);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 256, 256, 0, g.RGBA, g.UNSIGNED_BYTE, noise());
    for (const [k, v] of [[g.TEXTURE_WRAP_S, g.REPEAT], [g.TEXTURE_WRAP_T, g.REPEAT], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]] as const) g.texParameteri(g.TEXTURE_2D, k, v);
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.clearColor(0, 0, 0, 0);
  }
  private build(vs: string, fs: string, names: string[]): Prog | null {
    const g = this.gl!;
    const make = (type: number, src: string) => { const s = g.createShader(type)!; g.shaderSource(s, src); g.compileShader(s); return s; };
    const p = g.createProgram()!; const a = make(g.VERTEX_SHADER, vs), b = make(g.FRAGMENT_SHADER, fs);
    g.attachShader(p, a); g.attachShader(p, b); g.bindAttribLocation(p, 0, vs === SPARK_VERT ? 'p' : 'a'); g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) {
      if (import.meta.env?.DEV && !g.isContextLost()) console.error('[ko-gpu]', g.getShaderInfoLog(a), g.getShaderInfoLog(b), g.getProgramInfoLog(p));
      return null;
    }
    const u: Prog['u'] = {}; for (const n of names) u[n] = g.getUniformLocation(p, n);
    return { p, u };
  }
  prog(kind: GlKind) {
    if (!this.progs.has(kind)) this.progs.set(kind, this.build(VERT, HEAD + FRAG[kind], UNIFORMS));
    return this.progs.get(kind)!;
  }
  sparkProgram() { return (this.sparkProg ??= this.build(SPARK_VERT, SPARK_FRAG, ['uRes'])); }

  draw(d: Draw) { if (d.alpha > .004) this.draws.push(d); }
  spark(s: Spark) { if (s.alpha > .004) this.sparks.push(s); }

  /** 이번 프레임에 모인 것을 그린다. 없으면 숨긴다. */
  flush() {
    const g = this.gl;
    if (!g || this.lost) { this.draws = []; this.sparks = []; return; }
    if (!this.draws.length && !this.sparks.length) {
      if (this.shown) { this.canvas.style.display = 'none'; this.shown = false; this.box = { l: 0, t: 0, w: 0, h: 0 }; }
      this.last = 0; return;
    }
    // 느리면 해상도를 낮춘다(한 번 낮아지면 그 판 동안 유지)
    const n0 = now();
    if (this.last && !(window as { __koGpuFixed?: boolean }).__koGpuFixed) {
      const dt = n0 - this.last;
      if (dt > 26 && dt < 1000) { fast = 0; slow += dt > 60 ? 3 : 1; if (slow >= 9) { slow = 0; if (quality <= .43) failed = true; quality = Math.max(.42, quality * .78); } } else if (++fast > 20) { fast = 0; slow = 0; }
    }
    this.last = n0;
    const vw = window.innerWidth, vh = window.innerHeight;
    let l = vw, t = vh, r = 0, b = 0;
    for (const d of this.draws) { const m = d.rot ? Math.hypot(d.w, d.h) : 0, ex = m || d.w, ey = (m || d.h) * (d.flat ?? 1); l = Math.min(l, d.x - ex); r = Math.max(r, d.x + ex); t = Math.min(t, d.y - ey); b = Math.max(b, d.y + ey); }
    for (const s of this.sparks) { const e = Math.max(s.w, s.h); l = Math.min(l, s.x - e); r = Math.max(r, s.x + e); t = Math.min(t, s.y - e); b = Math.max(b, s.y + e); }
    l = Math.max(0, Math.floor(l)); t = Math.max(0, Math.floor(t)); r = Math.min(vw, Math.ceil(r)); b = Math.min(vh, Math.ceil(b));
    if (r <= l || b <= t) { this.draws = []; this.sparks = []; return; }
    const B = this.box;
    if (!this.shown || l < B.l || t < B.t || r > B.l + B.w || b > B.t + B.h) {
      // 매번 크기를 바꾸면 끊기므로 64px 단위로, 줄이지는 않는다
      const L = Math.min(this.shown ? B.l : vw, Math.max(0, Math.floor(l / 64) * 64)), T = Math.min(this.shown ? B.t : vh, Math.max(0, Math.floor(t / 64) * 64));
      const R = Math.max(this.shown ? B.l + B.w : 0, Math.min(vw, Math.ceil(r / 64) * 64)), M = Math.max(this.shown ? B.t + B.h : 0, Math.min(vh, Math.ceil(b / 64) * 64));
      this.box = { l: L, t: T, w: R - L, h: M - T };
      Object.assign(this.canvas.style, { left: `${L}px`, top: `${T}px`, width: `${R - L}px`, height: `${M - T}px` });
    }
    const bx = this.box;
    const scale = Math.min(Math.min(2, window.devicePixelRatio || 1) * .8 * quality, Math.sqrt(1_050_000 * quality / (bx.w * bx.h)));
    const cw = Math.max(1, Math.round(bx.w * scale)), ch = Math.max(1, Math.round(bx.h * scale));
    if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; }
    if (!this.shown) { this.canvas.style.display = 'block'; this.shown = true; }
    g.viewport(0, 0, cw, ch); g.clear(g.COLOR_BUFFER_BIT);
    const time = (n0 / 1000) % 600;
    g.disableVertexAttribArray(1); g.disableVertexAttribArray(2); g.disableVertexAttribArray(3);
    g.bindBuffer(g.ARRAY_BUFFER, this.quad); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    let cur: GlKind | null = null, P: Prog | null = null;
    for (const d of this.draws) {
      if (d.kind !== cur) { cur = d.kind; P = this.prog(d.kind); if (P) { g.useProgram(P.p); g.uniform2f(P.u.uRes, bx.w, bx.h); g.uniform1i(P.u.uN, 0); g.uniform1f(P.u.uTime, time); } }
      if (!P) continue;
      const u = P.u, c = PALS[d.pal], p = d.p ?? [1, 1, 1, 1];
      g.uniform4f(u.uBox, d.x - bx.l, d.y - bx.t, d.w, d.h); g.uniform4f(u.uTf, d.rot ?? 0, d.flat ?? 1, 0, 0);
      g.uniform1f(u.uT, Math.min(1, Math.max(0, d.t))); g.uniform1f(u.uSeed, d.seed); g.uniform1f(u.uA, Math.min(1, d.alpha)); g.uniform1f(u.uAsp, d.h / d.w);
      g.uniform3fv(u.c2, c[0]); g.uniform3fv(u.c1, c[1]); g.uniform3fv(u.c0, c[2]); g.uniform4f(u.P, p[0], p[1], p[2], p[3]);
      if (d.hole) g.uniform4f(u.uHole, (d.hole.x - d.x) / d.w, (d.hole.y - d.y) / d.w, d.hole.w / d.w, d.hole.h / d.w); else g.uniform4f(u.uHole, 0, 0, 0, 0);
      g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    }
    const sp = this.sparks.length ? this.sparkProgram() : null;
    if (sp) {
      const F = 9, need = this.sparks.length * 6 * F;
      if (this.sdata.length < need) this.sdata = new Float32Array(need * 2);
      const D = this.sdata; let o = 0;
      for (const s of this.sparks) {
        const cs = Math.cos(s.rot), sn = Math.sin(s.rot), c = PALS[s.pal], col = c[1], hot = c[2];
        for (const [qx, qy] of [[-1, -1], [1, -1], [-1, 1], [-1, 1], [1, -1], [1, 1]] as const) {
          const px = qx * s.w, py = qy * s.h;
          D[o++] = s.x - bx.l + px * cs - py * sn; D[o++] = s.y - bx.t + px * sn + py * cs; D[o++] = qx; D[o++] = qy;
          D[o++] = col[0] * .65 + hot[0] * .35; D[o++] = col[1] * .65 + hot[1] * .35; D[o++] = col[2] * .65 + hot[2] * .35; D[o++] = Math.min(1, s.alpha); D[o++] = s.shape;
        }
      }
      g.useProgram(sp.p); g.uniform2f(sp.u.uRes, bx.w, bx.h);
      g.bindBuffer(g.ARRAY_BUFFER, this.sbuf); g.bufferData(g.ARRAY_BUFFER, D.subarray(0, o), g.DYNAMIC_DRAW);
      const at = (name: string) => g.getAttribLocation(sp.p, name), st = F * 4;
      for (const [name, size, off] of [['p', 2, 0], ['q', 2, 8], ['col', 4, 16], ['sh', 1, 32]] as const) { const i = at(name); g.enableVertexAttribArray(i); g.vertexAttribPointer(i, size, g.FLOAT, false, st, off); }
      g.drawArrays(g.TRIANGLES, 0, this.sparks.length * 6);
    }
    this.draws = []; this.sparks = [];
  }
}

const painters: Partial<Record<Layer, Painter>> = {};
let failed = false;
function painter(layer: Layer): Painter | null {
  // 가장 낮춰도 느리면 이 경기 동안은 예전 그림 방식으로 되돌린다
  if (failed || typeof document === 'undefined') return null;
  let p = painters[layer];
  if (!p) {
    p = painters[layer] = new Painter(layer === 'under' ? 237 : layer === 'hit' ? 240 : 301);
    if (!p.ok) { failed = true; return null; }
  }
  if (!p.canvas.isConnected) fxRoot().appendChild(p.canvas);
  return p.ok ? p : null;
}
/** 이 기기에서 새 방식으로 그릴 수 있는가 */
export const gpuReady = () => Boolean(painter('over'));
export const gpuDraw = (layer: Layer, d: Draw) => painter(layer)?.draw(d);
export const gpuSpark = (layer: Layer, s: Spark) => painter(layer)?.spark(s);
export const gpuFlush = () => {
   painters.under?.flush(); painters.hit?.flush(); painters.over?.flush(); };
/** 카드 뒤 층: 날아오는 카드 연출 층 맨 아래에 끼운다 / 화면 층으로 되돌린다 */
export function gpuUnderTo(parent: HTMLElement | null) {
  const p = painter('under'); if (!p) return;
  const root = parent?.isConnected ? parent : fxRoot();
  if (p.canvas.parentElement === root) return;
  if (root === parent) root.prepend(p.canvas); else root.appendChild(p.canvas);
}

let warmed = false;
/** 경기가 시작될 때 틈틈이 준비해 둔다(첫 연출에서 멈칫하지 않게) */
export function warmGpu() {
  if (warmed || typeof window === 'undefined') return;
  warmed = true;
  const jobs: Array<() => void> = [() => noise(), () => { painter('hit'); }];
  // 일반 공격 타격이 가장 자주 쓰이므로 먼저, 고유 연출은 그 카드가 손·판에 보일 때(warmGpu(true))
  jobs.push(() => { painter('hit')?.sparkProgram(); });
  for (const k of ['burst', 'ring', 'flare', 'light'] as const) jobs.push(() => { painter('hit')?.prog(k); });
  run(jobs);
}
let warmedAll = false;
export function warmSignatureGpu() {
  if (warmedAll || typeof window === 'undefined') return;
  warmedAll = true;
  const jobs: Array<() => void> = [() => noise(), () => { painter('over'); }, () => { painter('under'); }];
  for (const layer of ['over', 'under'] as const) {
    jobs.push(() => { painter(layer)?.sparkProgram(); });
    for (const k of (layer === 'over' ? Object.keys(FRAG) : ['aura', 'rays', 'rune', 'light', 'vortex', 'eyes', 'frost']) as GlKind[]) jobs.push(() => { painter(layer)?.prog(k); });
  }
  run(jobs);
}
function run(jobs: Array<() => void>) {
  const idle = (fn: () => void) => {
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(fn, { timeout: 900 }); else window.setTimeout(fn, 60);
  };
  const next = () => { const job = jobs.shift(); if (!job) return; job(); idle(next); };
  idle(next);
}
