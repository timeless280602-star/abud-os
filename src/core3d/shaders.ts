/** GLSL sources for the ABUD 3D Intelligence Core and holographic avatar (original work, MIT-compatible with the project). */

// Ashima/Stefan Gustavson 3D simplex noise (public domain / MIT).
export const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.0-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;vec4 s1=floor(b1)*2.0+1.0;vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

const COLOR = /* glsl */ `
uniform float uTint;
vec3 abudColor(float t){
  vec3 crimson=vec3(0.86,0.06,0.13);
  vec3 ember=vec3(1.0,0.36,0.30);
  vec3 ash=vec3(0.42,0.40,0.42);
  vec3 c=mix(crimson,ember,clamp(t,0.0,1.0));
  return uTint<0.0?mix(c,ash,clamp(-uTint,0.0,1.0)*0.75):mix(c,vec3(1.0,0.86,0.82),clamp(uTint,0.0,1.0)*0.35*t);
}`;

export const CORE_VERT = /* glsl */ `
uniform float uTime;uniform float uEnergy;uniform float uAudio;
varying vec3 vNormal;varying vec3 vView;varying float vNoise;varying vec3 vPos;
${NOISE}
void main(){
  float n=snoise(normal*1.4+vec3(uTime*0.16));
  float n2=snoise(normal*3.6-vec3(uTime*0.3));
  float disp=(0.03+uEnergy*0.05)*n+0.012*n2+uAudio*0.12*(0.5+0.5*n2);
  vec3 p=position+normal*disp;
  vNoise=n*0.7+n2*0.3;vPos=p;
  vec4 mv=modelViewMatrix*vec4(p,1.0);
  vView=normalize(-mv.xyz);vNormal=normalize(normalMatrix*normal);
  gl_Position=projectionMatrix*mv;
}`;

export const CORE_FRAG = /* glsl */ `
uniform float uTime;uniform float uEnergy;uniform float uAudio;
varying vec3 vNormal;varying vec3 vView;varying float vNoise;varying vec3 vPos;
${COLOR}
void main(){
  float ndv=max(dot(vNormal,vView),0.0);
  float fres=pow(1.0-ndv,3.0);
  // fine luminous filaments: thin iso-lines of the noise field
  // distance to the nearest iso-line, anti-aliased with screen-space derivatives
  float fv=vNoise*4.0+uTime*0.04;float dv=0.5-abs(fract(fv)-0.5);
  float w=fwidth(fv)*1.2+0.004;
  float veins=1.0-smoothstep(0.01,0.01+w,dv);
  float fy=vPos.y*9.0;float dy=0.5-abs(fract(fy)-0.5);
  float lat=1.0-smoothstep(0.006,0.006+fwidth(fy)*1.5+0.004,dy);
  // obsidian body with a faint internal ember
  vec3 body=mix(vec3(0.012,0.010,0.012),vec3(0.09,0.012,0.022),pow(ndv,2.0)*(0.35+uEnergy*0.5));
  vec3 col=body;
  col+=abudColor(0.15)*fres*(0.55+uEnergy*0.9);
  col+=abudColor(0.55)*veins*(0.10+uEnergy*0.45)*(0.3+0.7*ndv);
  col+=abudColor(0.2)*lat*0.04*(0.4+uEnergy);
  col+=abudColor(0.8)*uAudio*0.35*fres;
  gl_FragColor=vec4(col,1.0);
}`;

export const LINE_VERT = /* glsl */ `
attribute float aProgress;varying float vProgress;varying float vDepth;
void main(){vProgress=aProgress;vec4 mv=modelViewMatrix*vec4(position,1.0);vDepth=-mv.z;gl_Position=projectionMatrix*mv;}`;

export const LINE_FRAG = /* glsl */ `
uniform float uTime;uniform float uRate;uniform float uOpacity;varying float vProgress;varying float vDepth;
${COLOR}
void main(){
  float head=fract(uTime*0.25*uRate+vProgress*0.0);
  float pulse=uRate>0.0?smoothstep(0.12,0.0,abs(vProgress-head)):0.0;
  float fade=clamp(1.4-(vDepth-3.0)*0.35,0.15,1.0);
  vec3 col=abudColor(0.4+pulse*0.6);
  gl_FragColor=vec4(col,(uOpacity*0.35+pulse*0.9)*fade);
}`;

export const POINTS_VERT = /* glsl */ `
uniform float uTime;uniform float uFlow;uniform float uAttract;uniform float uExpand;uniform float uAudio;uniform float uPixel;uniform float uSize;
attribute vec3 aSeed;
varying float vAlpha;varying float vHeat;
${NOISE}
void main(){
  vec3 p=position;
  float r=length(p);
  vec3 dir=normalize(p);
  // orbital flow around the Y axis, speed rises with information flow
  float ang=uTime*(0.05+uFlow*0.35)*(0.6+aSeed.x)/max(r,0.5);
  float c=cos(ang),s=sin(ang);p=vec3(c*p.x-s*p.z,p.y,s*p.x+c*p.z);
  // curl-like drift
  p+=0.12*vec3(snoise(p*0.6+aSeed+uTime*0.08),snoise(p*0.6+aSeed.yzx-uTime*0.07),snoise(p*0.6+aSeed.zxy+uTime*0.06))*(0.4+uFlow);
  float target=mix(1.0,0.72,uAttract)*mix(1.0,1.45,uExpand);
  p=normalize(p)*length(p)*target;
  p+=dir*uAudio*0.35*aSeed.y;
  vec4 mv=modelViewMatrix*vec4(p,1.0);
  gl_Position=projectionMatrix*mv;
  gl_PointSize=uSize*uPixel*(0.6+aSeed.z*1.2)*(1.0+uAudio*0.8)/max(-mv.z,0.5);
  vAlpha=(0.25+0.6*aSeed.z)*clamp(1.6-(-mv.z-2.5)*0.25,0.15,1.0);
  vHeat=aSeed.x;
}`;

export const POINTS_FRAG = /* glsl */ `
varying float vAlpha;varying float vHeat;uniform float uEnergy;uniform float uCoreFade;
${COLOR}
void main(){
  vec2 d=gl_PointCoord-0.5;float l=length(d);if(l>0.5)discard;
  float a=smoothstep(0.5,0.0,l);
  gl_FragColor=vec4(abudColor(vHeat*0.8),a*vAlpha*(0.45+uEnergy)*uCoreFade);
}`;

export const AVATAR_VERT = /* glsl */ `
uniform float uTime;uniform float uAudio;uniform float uJaw;uniform float uPixel;uniform float uSize;uniform float uEnergy;uniform float uAvatarFade;
attribute float aJaw;attribute float aSeed;attribute float aEdge;
varying float vAlpha;varying float vScan;varying float vEdge;
${NOISE}
void main(){
  vec3 p=position;
  // jaw / lower-lip motion follows real TTS amplitude only
  p.y-=aJaw*uJaw*0.11;
  p.z+=aJaw*uJaw*0.02;
  // holographic shimmer
  p+=0.006*vec3(snoise(p*8.0+uTime*0.6))*(0.5+uEnergy);
  vec4 mv=modelViewMatrix*vec4(p,1.0);
  gl_Position=projectionMatrix*mv;
  gl_PointSize=uSize*uPixel*(0.75+aSeed*0.5+aEdge*0.9)/max(-mv.z,0.5);
  vScan=p.y;vEdge=aEdge;
  // brighter where the surface faces the viewer (depth cue on a point cloud)
  float fz=normalize((modelMatrix*vec4(p-vec3(0.0,0.15,-0.15),0.0)).xyz).z;
  float facing=clamp(0.25+0.75*fz,0.08,1.0);
  float rim=smoothstep(0.45,0.0,abs(fz))*step(-0.2,fz);  // silhouette glow, like light catching the edge of a hologram
  // fade the shoulders out toward the bottom so the bust dissolves instead of ending on a hard edge
  float base=smoothstep(-2.25,-1.35,p.y);
  vAlpha=((0.4+0.35*aSeed)*facing+aEdge*0.45+rim*0.9)*base*uAvatarFade;
}`;

export const AVATAR_FRAG = /* glsl */ `
uniform float uTime;uniform float uEnergy;uniform float uAudio;
varying float vAlpha;varying float vScan;varying float vEdge;
${COLOR}
void main(){
  vec2 d=gl_PointCoord-0.5;float l=length(d);if(l>0.5)discard;
  float a=smoothstep(0.5,0.05,l);
  float scan=0.55+0.45*smoothstep(0.0,0.5,abs(fract(vScan*18.0-uTime*0.6)-0.5));
  float sweep=smoothstep(0.08,0.0,abs(fract(uTime*0.12)*3.2-1.6-vScan));
  vec3 col=abudColor(0.25+vEdge*0.5+sweep*0.6+uAudio*0.3);
  gl_FragColor=vec4(col,a*vAlpha*scan*(0.75+uEnergy*0.7+sweep*0.8));
}`;

export const WIRE_VERT = /* glsl */ `
uniform float uJaw;attribute float aJaw;varying float vFacing;varying float vY;
void main(){
  vec3 p=position;p.y-=aJaw*uJaw*0.11;p.z+=aJaw*uJaw*0.02;
  vec3 n=normalize((modelMatrix*vec4(p-vec3(0.0,0.15,-0.1),0.0)).xyz);
  vFacing=n.z;vY=p.y;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);
}`;

export const WIRE_FRAG = /* glsl */ `
uniform float uTime;uniform float uEnergy;uniform float uAudio;uniform float uAvatarFade;varying float vFacing;varying float vY;
${COLOR}
void main(){
  // contour lines are a whisper on the face and only brighten along the silhouette;
  // a uniform grid reads as a wire ball, the rim is what makes the head read as a head
  float face=smoothstep(0.2,1.0,vFacing);
  float rim=smoothstep(0.4,0.05,abs(vFacing));
  float back=step(-0.25,vFacing);
  float sweep=smoothstep(0.08,0.0,abs(fract(uTime*0.12)*3.2-1.6-vY));
  vec3 col=abudColor(0.2+rim*0.45+sweep*0.5+uAudio*0.3);
  float a=(0.035+0.16*face*face+0.42*rim)*back*(0.6+uEnergy*0.5)+sweep*0.25*back;
  gl_FragColor=vec4(col,a*uAvatarFade);
}`;
