import type { MeshStandardMaterial } from 'three';
import type { ModelPart } from '../model/types.ts';

// Coordinates in metres, including the matrices of repeated wall sections.
// Occlusion near joints is deliberately local to the two connected rooms.
const noise = `
varying vec3 vRoom;
float roomHash(vec2 p) {
 vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float roomNoise(vec2 p){
 vec2 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(roomHash(i),roomHash(i+vec2(1.,0.)),f.x),mix(roomHash(i+vec2(0.,1.)),roomHash(i+vec2(1.)),f.x),f.y);
}
`;
const plaster = `
  vec3 p=vRoom;
  if(p.x<6.60 && p.z<3.19 && p.z>=-.08){
   vec2 coord=vec2(p.x+p.z,p.y+.13*p.z);
   float fine=1.-smoothstep(.15,1.,length(fwidth(coord))*185.);
   float grain=(roomNoise(coord*180.)-.5)*fine;
   diffuseColor.rgb*=vec3(1.,.945,.866)*(.963+grain*.095+.055*roomNoise(coord*8.));
   float edge=min(p.y,2.7-p.y);
   float corner=max(abs(p.z),min(abs(p.x),abs(p.x-3.135)));
   diffuseColor.rgb*=.71+.29*smoothstep(0.,.41,min(abs(edge),corner));
   // Soft return at the edges of the north wall and in the reveal of the west wall.
   float end=min(abs(p.x-3.135),abs(p.x-3.385));
   float nearCorner=min(max(abs(p.x),abs(p.z)),max(end,abs(p.z)));
   diffuseColor.rgb*=.72+.28*smoothstep(0.,.57,nearCorner);
  }`;
const concrete = `
  vec2 uv=vRoom.xz;
  float n=.5*roomNoise(uv*2.)+.3*roomNoise(uv*8.)+.2*roomNoise(uv*60.);
  float pores=smoothstep(.82,.98,roomNoise(uv*210.))*(1.-smoothstep(.1,.8,length(fwidth(uv))*210.));
  diffuseColor.rgb*=vec3(.74,.698,.652)*(.71+n*.43-.38*pores);
  diffuseColor.rgb*=.78+.22*smoothstep(0.,.34,min(abs(uv.y),abs(uv.x)));`;
const oak = `
  vec2 uv=vec2(vRoom.x+vRoom.z*.67,vRoom.y+vRoom.z*.32);
  float q=uv.y+.002*sin(uv.x*13.)+.013*roomNoise(uv*2.);
  float grain=roomNoise(vec2(uv.x*2.,q*260.));
  float broad=roomNoise(vec2(uv.x*1.1,q*37.));
  diffuseColor.rgb*=.79+.30*broad+.16*(grain-.5)*(1.-smoothstep(.15,1.,fwidth(q)*230.));`;
const linen = `
  float edge=smoothstep(.0,.125,min(vRoom.y-1.54,2.35-vRoom.y));
  float thread=roomNoise(vRoom.xy*251.);
  diffuseColor.rgb*=.62+.31*edge+.12*thread+.07*sin(vRoom.y*38.);
`;
const calendar = `
  vec2 pos=(vRoom.xy-vec2(1.2,.445))/vec2(.088,.087);
  pos.x=1.-pos.x;
  if(pos.y>.22&&pos.y<.81&&pos.x>.09&&pos.x<.91){
    vec2 d=vec2(fract((pos.x-.09)*2.44), (pos.y-.22)/.59);
    bool line=abs(d.y-.5)<.065||d.y<.13||d.y>.87;
    bool upright=(d.y<.5&&pos.x<.5)?d.x<.29:d.x>.71;
    if(d.x>.12&&d.x<.88&&(line||upright))diffuseColor.rgb*=.05;
  }
`;
const patterns = {
  plaster,
  concrete,
  oak,
  linen,
  calendar,
  checker: `
  if(mod(floor(vRoom.x*34.)+floor(vRoom.z*34.),2.)<.5)diffuseColor.rgb*=.07;`,
};
function surface(kind: keyof typeof patterns) {
  const onBeforeCompile: MeshStandardMaterial['onBeforeCompile'] = (shader) => {
    shader.vertexShader =
      'varying vec3 vRoom;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  vec4 rp=vec4(transformed,1.);
  #ifdef USE_INSTANCING
   rp=instanceMatrix*rp;
  #endif
  vRoom=(modelMatrix*rp).xyz;`,
      );
    shader.fragmentShader =
      noise +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n' + patterns[kind],
      );
  };
  return { onBeforeCompile, customProgramCacheKey: () => 'room-v1-' + kind };
}
const hooks = {
  plaster: surface('plaster'),
  concrete: surface('concrete'),
  oak: surface('oak'),
  linen: surface('linen'),
  calendar: surface('calendar'),
  checker: surface('checker'),
};
export function roomSurface(part: ModelPart) {
  if (part.mat === 'chrome') return polished;
  if (part.mat === 'wall') return hooks.plaster;
  if (part.group === 'ceiling') return hooks.concrete;
  if (part.mat === 'light_oak' || part.mat === 'trim_oak' || part.mat === 'walnut')
    return hooks.oak;
  if (part.mat === 'blind' || part.mat === 'blind_fold') return hooks.linen;
  if (part.name === 'Coffee decor checkerboard') return hooks.checker;
  if (part.name === 'Console decor calendar page') return hooks.calendar;
  return undefined;
}
// Broad highlights suggest the window and worktop on small metal parts.
const polished = {
  customProgramCacheKey: () => 'living-polished',
  onBeforeCompile: ((shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
  vec3 r=reflect(-normalize(vViewPosition),normal);
  vec3 reflection=mix(vec3(.053,.038,.029),vec3(.39,.391,.43),smoothstep(-.13,.14,r.y));
  reflection += vec3(.82,.88,1.)*smoothstep(.77,.85,abs(r.x))*(1.-smoothstep(.34,.62,abs(r.y)));
  outgoingLight += reflection*.61;
  #include <opaque_fragment>`,
    );
  }) as MeshStandardMaterial['onBeforeCompile'],
};
const skyline = `
  vec3 ray=normalize(vRoom-cameraPosition);
  vec2 uv=vec2(ray.x,ray.y)/max(.2,-ray.z);
  vec3 sky=mix(vec3(1.45,1.58,1.68),vec3(.39,.75,1.27),smoothstep(-.05,.72,uv.y));
  #ifdef NIGHT_VIEW
   sky=mix(vec3(.44,.248,.18),vec3(.032,.062,.17),smoothstep(-.09,.46,uv.y));
  #endif
  for(int i=0;i<3;i++){
    float row=float(i);
    float h=uv.x*(19.-5.*row)+row*8.46;
    float id=floor(h);
    float seed=roomHash(vec2(id,row));
    float top=-.013-.062*row+seed*(.092+row*.043);
    if(i==2&&seed>.9)top+=.11;
    float distance=top-uv.y;
    float pane=fract(h);
    float edge=max(.001,fwidth(uv.y));
    float fac=smoothstep(.02,.07,pane)*smoothstep(.015,.07,1.-pane)*smoothstep(-edge,edge,distance);
    vec3 wall=mix(vec3(.69,.73,.77),vec3(.91,.67,.462),roomHash(vec2(row,id)))*(.93-.16*row);
    #ifdef NIGHT_VIEW
     wall*=vec3(.17,.21,.33);
    #endif
    float col=pane*6.,level=distance*(104.-row*28.);
    float windows=smoothstep(.04,.18,fract(col))*smoothstep(.13,.25,fract(level))*smoothstep(.15,.26,1.-fract(level));
    float w=roomHash(vec2(floor(col)+id*7.,floor(level)));
    wall*=pane>.73?.72:1.;
    #ifdef NIGHT_VIEW
     wall=mix(wall,w>.83?vec3(1.32,.71,.18):wall*.66,windows);
    #else
     wall*=1.-windows*(.55-.31*w);
    #endif
    sky=mix(sky,wall,fac*(.47+row*.19));
  }
  outgoingLight=sky;
  diffuseColor.a=1.;
`;
const landscape = `
  // An original landscape for the projector. The view faces world +Z.
  vec2 uv=vec2(1.-(vRoom.x-.038)/1.859,(vRoom.y-.87)/1.04);
  vec3 film=mix(vec3(1.85,.64,.19),vec3(.09,.17,.34),smoothstep(.37,1.,uv.y));
  float sun=length((uv-vec2(.668,.606))*vec2(1.78,1.));
  film+=vec3(3.,1.62,.49)*(1.-smoothstep(.106,.109,sun));
  for(int i=0;i<4;i++){
    float n=float(i);
    float ridge=.50-n*.076+.23*roomNoise(vec2(uv.x*5.,3.+n))+.046*roomNoise(vec2(uv.x*33.,4.+n));
    if(uv.y<ridge)film=mix(vec3(.53,.227,.157),vec3(.017,.041,.067),n*.325);
  }
  if(uv.y<.275){
    float glint=roomNoise(uv*vec2(22.,280.));
    film=mix(vec3(.03,.086,.139),vec3(1.28,.43,.115),(.19+glint)*exp(-9.*abs(uv.x-.67)));
  }
  outgoingLight=film*.89+vec3(.072,.048,.03);
`;
function illustration(code: string, id: string) {
  const onBeforeCompile: MeshStandardMaterial['onBeforeCompile'] = (shader) => {
    shader.vertexShader =
      'varying vec3 vRoom;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vRoom=(modelMatrix*vec4(transformed,1.)).xyz;',
      );
    shader.fragmentShader =
      noise +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        code + '\n#include <opaque_fragment>',
      );
  };
  return { onBeforeCompile, customProgramCacheKey: () => id };
}
export const projector = illustration(landscape, 'living-landscape');
export const dayWindow = illustration(skyline, 'living-sky');
export const nightWindow = illustration('#define NIGHT_VIEW\n' + skyline, 'living-night');
