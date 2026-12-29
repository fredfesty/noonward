// Floors, walls and water. One mesh a stage, one shader: every surface is painted per pixel from its own coordinates.
import { TRI_FN } from './shaders.js';
export const GROUND_VS = `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aA;layout(location=3) in vec4 aB;uniform mat4 uVP,uVPn,uPVP;out vec3 vP,vN;out vec4 vA,vB,vC,vQ;
void main(){vP=aP;vN=aN;vA=aA;vB=aB;gl_Position=uVP*vec4(aP,1.);vC=uVPn*vec4(aP,1.);vQ=uPVP*vec4(aP,1.);}`;
export const GSHADOW_VS = `layout(location=0) in vec3 aP;uniform mat4 uVP;void main(){gl_Position=uVP*vec4(aP,1.);}`;
// shade throwers may reach far beyond the picture towards the sun: flatten what sticks out of the light's box
export const CAST_VS = `layout(location=0) in vec3 aP;uniform mat4 uVP;void main(){gl_Position=uVP*vec4(aP,1.);gl_Position.z=max(gl_Position.z,-gl_Position.w);}`;
export const GSHADOW_FS = `void main(){}`;
// A: u, v, extra, kind. B: colour, parameter
export const KIND = { BRICK: 2, PLANK: 3, PLATE: 8, WATER: 9, MOLTEN: 10, SALT: 21, SAND: 22, FUSED: 23, CLOTH: 24, LOAM: 25, MASON: 26, HULL: 27, STRATA: 28, SKINS: 29 };
export const GROUND_FS = `${TRI_FN}
in vec3 vP,vN;in vec4 vA,vB,vC,vQ;layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;layout(location=2) out vec3 o2;layout(location=3) out vec2 o3;
uniform sampler2DArray uDet;uniform sampler2D uNoise;uniform float uTime,uWet,uNight,uScr;uniform vec3 uCam;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 hash2(vec2 p){return vec2(hash(p),hash(p+37.2));}
float N1(vec2 p){return texture(uNoise,p).x;}
// rounded bricks: xy distance from the edge and a cell id
vec4 bond(vec2 p,vec2 s,float off,float r){vec2 q=p/s;float row=floor(q.y);q.x+=mod(row,2.)*off;vec2 id=floor(q),f=(fract(q)-.5)*s,d=abs(f)-s*.5+r;float e=length(max(d,0.))+min(max(d.x,d.y),0.)-r;return vec4(e,f/s,hash(id+vec2(0.,row*3.)));}
vec3 bev(float e,vec2 f,float w){float k=smoothstep(-w,0.,e);return vec3(normalize(f+1e-4)*k*.8,0.);}
void main(){
 int K=int(vA.w+.5);vec3 n0=normalize(vN),b=pow(abs(n0),vec3(4.));b/=b.x+b.y+b.z;vec3 P=vP;if(uScr!=0.)P.x+=uScr*vA.z;vec2 q=vA.xy;vec3 base=vB.rgb,c=base,em=vec3(0.),d1=vec3(0.),dl=vec3(0.);float r=.8,m=0.,ao=1.,org=0.,pm=vB.a;
 vec4 big=texture(uNoise,P.xy*.013+P.z*.017),mid=texture(uNoise,P.xy*.061+P.z*.05+.3),fin=texture(uNoise,(P.xy+P.z)*.31);
 // tangent frame: u along dU, v along dV
 vec3 tu=abs(n0.z)>.7?vec3(1,0,0):normalize(vec3(-n0.y,n0.x,0.)*(n0.y<0.?1.:-1.)),tv=abs(n0.z)>.7?vec3(0,1,0):vec3(0,0,1);if(abs(n0.y)>.6&&abs(n0.z)<.7)tu=vec3(1,0,0);
 bool floorK=n0.z>.7;float wet=0.;
 if(K<0){}
 else if(K==2){ // brick, with or without lit windows (pm: share of windows that are lit, below zero for none)
  vec4 w=bond(q,vec2(.52,.20),.5,.02);vec4 t=tri(uDet,P*.6,b,5.,d1);float j=smoothstep(-.005,-.028,w.x);c=base*mix(.66,1.22,w.w)*(.6+.6*t.z)*(.7+.6*big.x);c=mix(vec3(.16,.15,.14)*(.6+.5*t.z),c,j);dl=bev(w.x,w.yz,.04)*.5;d1*=.4;r=.86;ao=mix(.7,1.,j);
  if(pm>-.5){vec2 g=(q-vec2(0.,3.9))/vec2(2.5,3.1),id=floor(g),f=(fract(g)-.5)*vec2(2.5,3.1);if(id.y>=0.){vec2 a=abs(f-vec2(0.,-.1));float fr=max(a.x-.62,a.y-.98);float sill=max(abs(f.x)-.80,abs(f.y+1.16)-.09),lint=max(abs(f.x)-.74,abs(f.y-1.0)-.13);
   if(min(sill,lint)<0.){c=vec3(.34,.32,.29)*(.6+.6*t.z);d1*=.5;dl=vec3(0.);r=.8;}else if(fr<0.){float bar=min(abs(f.x),abs(abs(f.y+.1)-.33));float gl=step(.045,bar)*step(fr,-.09);float h=hash(id+floor(P.y)*7.+3.);if(gl>0.){dl=vec3(0.);d1=vec3(0.);c=vec3(.012,.016,.022);r=.08;float cur=smoothstep(.30,.42,abs(f.x)+.10*hash(id+9.)+.02*sin(f.y*9.));vec3 hue=h<.33*pm+.1?vec3(1.,.55,.20):h<.7*pm?vec3(1.,.70,.38):vec3(.75,.85,.62);if(h<pm)em=hue*(.55+.45*smoothstep(-1.,1.,f.y))*mix(1.5,.45,cur)*(.8+.3*N1(f*.2+id*.3));}else{c=vec3(.10,.085,.07)*(.7+.5*t.z);r=.6;}}}}}
 else if(K==3){vec2 s=vec2(pm>0.?pm:4.2,.40);vec4 w=bond(q,s,.37,.015);vec4 t=tri(uDet,P*vec3(.28,1.6,1.6),b,2.,d1);float gr=N1(vec2(q.x*.05+w.w*7.,q.y*.9+w.w*3.)),g2=N1(vec2(q.x*.17,q.y*2.6+w.w*9.));float j=smoothstep(-.003,-.028,w.x);c=base*mix(.68,1.22,w.w)*(.55+.9*gr)*(.78+.45*g2)*mix(.22,1.,j);dl=bev(w.x,w.yz,.035)*.7+vec3(0.,(g2-.5)*.5,0.);d1*=.12;r=.62+.2*g2;ao=mix(.5,1.,j);vec2 nl=abs(abs(w.yz)*s-s*.5+vec2(.12,.09));if(max(nl.x,nl.y)<.025){c*=.35;m=.6;}wet=.7;}
 else if(K==8){vec2 g=q*3.;vec2 id=floor(g),f=fract(g)-.5;float o=mod(id.x+id.y,2.);vec2 z=o>.5?vec2(f.x+f.y,f.x-f.y):vec2(f.x-f.y,f.x+f.y);float e=length(z*vec2(.55,2.4));float k=smoothstep(.42,.28,e);vec4 t=tri(uDet,P*.4,b,5.,d1);vec4 w=bond(q,vec2(3.,2.2),.0,.02);float j=smoothstep(-.005,-.04,w.x);c=base*(.55+.6*t.z)*mix(.75,1.15,k)*mix(.25,1.,j);float ru=smoothstep(.52,.66,mid.x*.7+t.z*.35);c=mix(c,vec3(.17,.075,.03)*(.6+.6*t.z),ru*.75);m=mix(.85,.2,ru);r=mix(.42,.8,ru);dl=vec3(z*k*(1.-k)*2.,0.);d1*=.35;ao=mix(.5,1.,j);wet=.6;}
 else if(K==9||K==10){vec2 p=P.xy*(K==9?1.:.6)+vec2(pm*uTime,0.);float s=K==9?1.:.35;vec2 a1=p*.05;float e=.006,tt=uTime*s;
  #define HH(z) (N1((z)*1.3+tt*.011)+.5*N1((z)*3.1-tt*.02)+.22*N1((z)*7.3+tt*.031))
  float h0=HH(a1);d1=vec3(h0-HH(a1+vec2(e,0.)),h0-HH(a1+vec2(0.,e)),0.)*(K==9?5.5:3.);if(K==9){c=base*(.7+.5*mid.x);r=.07;float fo=smoothstep(1.04,1.16,h0)*.5;c=mix(c,vec3(.6,.7,.72),fo*.5);}
  else{float h=smoothstep(.62,1.08,h0);em=mix(vec3(.30,.022,.002),vec3(1.,.30,.035)*2.3+vec3(1.,.62,.18)*pow(h,5.)*2.,pow(h,1.5))*base;c=vec3(.02);r=mix(.8,.3,h);}}
 else if(K==21){ // salt pan: big plates with raised, crumbling seams. extra: how deep below the edge of the cut
  vec2 g=P.xy*.42;float d1v=9.,d2v=9.;vec2 bi=vec2(0.),bv=vec2(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 i=floor(g)+vec2(x,y),o=i+.5+(hash2(i)-.5)*.75-g;float d=dot(o,o);if(d<d1v){d2v=d1v;d1v=d;bi=i;bv=o;}else if(d<d2v)d2v=d;}
  float e=sqrt(d2v)-sqrt(d1v),wob=.05*(fin.x-.5);float seam=smoothstep(.13,.02,e+wob);vec4 t=tri(uDet,P*.45,b,3.,d1),t2=tri(uDet,P*1.7,b,5.,dl);d1*=.22;dl*=.18;c=base*mix(.86,1.08,hash(bi))*(.74+.34*t.z)*(.88+.2*t2.z);c=mix(c,base*1.12,seam*.7);d1.xy+=normalize(bv+1e-4)*smoothstep(.22,.05,e)*(1.-seam)*.35;c*=mix(1.,.62,smoothstep(.5,.72,big.x)*.7);r=.72;ao=1.;float gl=step(.994,hash(floor(P.xy*17.)));em=base*gl*.25;}
 else if(K==22){ // sand: ripples that bend with the wind
  float w=(N1(P.xy*.012)-.5)*9.+(N1(P.xy*.05+.4)-.5)*2.4;float ph=(P.x*1.1+P.y*.42+w)*5.2;float a=sin(ph)+.35*sin(ph*2.03+1.3);vec4 t=tri(uDet,P*.8,b,5.,d1);d1*=.14;float k=smoothstep(.35,.8,n0.z);dl=vec3(cos(ph)*.20*k,cos(ph)*.07*k,0.);c=base*(.80+.10*a*k+.22*mid.x)*(.88+.2*t.z);c=mix(c,base*vec3(.72,.60,.52),smoothstep(.55,.75,big.y)*.5);r=.9;float gl=step(.996,hash(floor((P.xy+P.z)*21.)));em=base*gl*.3;}
 else if(K==23){ // ground melted to glass: dark, cracked, still warm underneath (pm)
  vec2 g=P.xy*.30+vec2(0.,P.z*.2);float d1v=9.,d2v=9.;vec2 bi=vec2(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 i=floor(g)+vec2(x,y),o=i+.5+(hash2(i)-.5)*.9-g;float d=dot(o,o);if(d<d1v){d2v=d1v;d1v=d;bi=i;}else if(d<d2v)d2v=d;}
  float e=sqrt(d2v)-sqrt(d1v)+.05*(fin.x-.5);vec4 t=tri(uDet,P*.35,b,7.,d1);float sl=smoothstep(.45,.62,mid.x*.6+big.x*.45);float dust=smoothstep(.40,.66,mid.y*.55+fin.x*.4)*smoothstep(.5,.9,n0.z);d1*=.18;vec2 fl=(hash2(bi)-.5);d1.xy+=fl*.16*(1.-dust);c=base*(.55+.7*hash(bi+3.))*(.8+.3*t.z);r=mix(.08,.22,sl);c=mix(c,vec3(.62,.52,.40)*(.7+.3*t.z),dust*.75);r=mix(r,.85,dust);float cr=smoothstep(.055,.0,e);c*=1.-.7*cr;em=vec3(1.,.28,.05)*cr*pm*(.6+.4*sin(uTime*.7+bi.x*3.+bi.y))*1.6;}
 else if(K==24||K==29){ // cloth; 29: the great sail, patched from thin hides with ribs still in them. pm > 0: how much light comes through
  vec4 t=tri(uDet,P*2.2,b,2.,d1);d1*=.22;float fz=N1(q*vec2(.21,.9));c=base*(.72+.3*t.z)*(.85+.3*fz);r=.86;org=1.;
  if(K==29){vec2 g=q*vec2(1.,1.);float row=floor(g.y);g.x+=mod(row,2.)*.5+hash(vec2(row,3.))*.3;vec2 id=floor(g),f=fract(g)-.5;float a=atan(f.y,f.x+1e-4),rr=length(f*vec2(1.,1.05));float h=hash(id);vec3 hc=mix(vec3(.06,.24,.25),vec3(.30,.20,.13),h)*(.8+.5*hash(id+4.));c=hc*(.7+.4*t.z);float ribs=smoothstep(.10,.03,abs(fract(a*9./6.2832+h)-.5)*rr*1.6)*smoothstep(.5,.40,rr);c=mix(c,vec3(.62,.54,.36),ribs*.75);float seam=smoothstep(.49,.46,max(abs(f.x),abs(f.y)));float st=step(.6,fract((abs(f.x)>abs(f.y)?f.y:f.x)*22.));c=mix(vec3(.50,.42,.28)*(.5+.5*st),c,smoothstep(.0,1.,seam));em=hc*vec3(1.6,1.2,.9)*pm*(1.-.6*ribs);r=.6;}
  else em=base*pm*(.6+.5*t.z);}
 else if(K==25){ // loam and moss of the night garden, with sparks of living light
  vec4 t=tri(uDet,P*.32,b,4.,d1),t2=tri(uDet,P*1.5,b,4.,dl);dl*=.5;float ms=smoothstep(.36,.62,mid.x*.55+big.y*.5+n0.z*.12);c=mix(vec3(.085,.055,.060)*(.5+.9*t.z),base*(.45+.8*t.z)*(.7+.5*t2.z),ms*smoothstep(.2,.6,n0.z));r=.86;org=.0;vec2 g=(P.xy+P.z*.7)*3.1,i=floor(g);float h=hash(i);float dt=length(fract(g)-.5-(hash2(i)-.5)*.6);em=vec3(.25,1.,.72)*step(.93,h)*smoothstep(.09,.03,dt)*(.5+.5*sin(uTime*(.6+h)+h*70.))*pm;}
 else if(K==26){ // old masonry with the marks of the water that once stood here
  vec4 w=bond(q,vec2(2.3,1.15),.5,.06);vec4 t=tri(uDet,P*.28,b,3.,d1),t2=tri(uDet,P*1.1,b,5.,dl);dl*=.2;float j=smoothstep(-.01,-.07,w.x);c=base*mix(.68,1.2,w.w)*(.55+.6*t.z)*(.75+.4*t2.z)*mix(.35,1.,j);dl+=bev(w.x,w.yz,.12)*.8;d1*=.55;r=.8;ao=mix(.55,1.,j);float tide=smoothstep(.5,.0,abs(P.z-pm-.6*(big.x-.5)))*.5+smoothstep(pm,pm-6.,P.z)*.35;c=mix(c,vec3(.10,.17,.13)*(.5+.7*t.z),clamp(tide,0.,1.)*.75);r=mix(r,.38,tide);}
 else if(K==27){ // plates of the city's hull
  vec2 s=vec2(2.6,1.7);vec4 w=bond(q,s,.5,.03);vec4 t=tri(uDet,P*.35,b,5.,d1);float j=smoothstep(-.005,-.04,w.x);c=base*mix(.75,1.15,w.w)*(.55+.6*t.z)*mix(.25,1.,j);float ru=smoothstep(.50,.66,mid.x*.6+t.z*.35+.08*(w.w-.5));c=mix(c,vec3(.20,.085,.035)*(.6+.6*t.z),ru*.75);m=mix(.85,.15,ru);r=mix(.42,.8,ru);dl=bev(w.x,w.yz,.06);d1*=.35;vec2 rv=abs(abs(w.yz)*s-s*.5+.16);float rd=length(max(vec2(0.),abs(vec2(mod(q.x,.52)-.26,w.z*s.y))-vec2(0.,s.y*.5-.16)));float rb=smoothstep(.06,.045,rd);c=mix(c,vec3(.55,.36,.15),rb);ao=mix(.5,1.,j);}
 else if(K==28){ // the cut through the ground: layers, darker and darker further down
  vec4 t=tri(uDet,P*vec3(.20,.20,.42),b,3.,d1),t2=tri(uDet,P*.9,b,3.,dl);dl*=.4;d1*=.8;float y=P.z*1.15+(big.x-.5)*3.+(mid.y-.5)*.8;float la=N1(vec2(.13,y*.075)),l2=N1(vec2(.57,y*.31));c=base*(.45+.75*la)*(.7+.5*l2)*(.45+.8*t.z)*(.75+.4*t2.z);r=.88;float k=exp(-max(vA.z,0.)*.26);c*=.10+.90*k;ao=.35+.64*k;}
 vec3 dd=K==21||K==22||K==23||K==25||K==28?d1+dl:d1+tu*dl.x+tv*dl.y;if(!gl_FrontFacing&&(K==24||K==29)){n0=-n0;}vec3 N=normalize(n0+dd);
 o0=vec4(sqrt(clamp(c,0.,1.)),m);o1=vec4(octE(N),clamp(r,.045,1.),clamp(ao,0.,.999)+org);o2=em;o3=(vC.xy/vC.w-vQ.xy/vQ.w)*.5;}`;
