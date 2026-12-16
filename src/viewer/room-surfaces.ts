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
// World-space joints stay aligned on adjoining returns, even in instanced batches.
function ceramic(width: number, height: number, ivory = false) {
  return `
 vec3 tileAxis=abs(cross(dFdx(vRoom),dFdy(vRoom)));
 vec2 p=tileAxis.y>max(tileAxis.x,tileAxis.z)?vRoom.xz:vec2(tileAxis.x>tileAxis.z?vRoom.z:vRoom.x,vRoom.y);
 vec2 grid=p/vec2(${width},${height});
 vec2 edge=min(fract(grid),1.-fract(grid))*vec2(${width},${height});
 vec2 aa=max(fwidth(p),vec2(.0001));
 vec2 fill=smoothstep(vec2(.0014)-aa*.5,vec2(.0014)+aa*.5,edge);
 float tile=roomHash(floor(grid));
 float shine=.95+.11*tile+.045*roomNoise(p*64.);
 float border=min(edge.x,edge.y);
 float relief=.08*exp(-border*130.)-.14*exp(-border*510.);
 float grout=mix(${ivory ? '0.41' : '0.47'},1.,fill.x*fill.y);
 diffuseColor.rgb*=grout*(shine+relief)*(.72+.28*smoothstep(0.,.26,min(vRoom.y,2.7-vRoom.y)));
`;
}
const patterns = {
  // Small framed print above the ensuite cabinet, interpreted from view 36.
  waterbird: `
    vec2 pt=(vRoom.xy-vec2(5.154,2.387))/vec2(.213,.244);
    vec3 ink=vec3(.012,.047,.038);
    vec3 ivory=vec3(.96,.78,.51);
    vec3 gold=vec3(.72,.278,.069);
    float neck=.51+.076*sin((pt.y-.45)*14.);
    if(pt.y>.32&&pt.y<.77&&abs(pt.x-neck)<.063) ink=ivory;
    if(length((pt-vec2(.45,.766))*vec2(1.,1.17))<.104) ink=ivory;
    if(length(pt-vec2(.403,.787))<.018) ink=vec3(.01);
    if(pt.x<.367&&pt.x>.104&&abs(pt.y-.75-(pt.x-.367)*.22)<.14*(pt.x-.104))ink=gold;
    if(pt.y>.055&&pt.y<.31&&abs(abs(pt.x-.528)-.07)<.011)ink=gold;
    if(length((pt-vec2(.534,.346))*vec2(1.,1.75))<.308)ink=ivory;
    if(length((pt-vec2(.614,.373))*vec2(1.,1.66))<.203)ink=vec3(.65,.432,.235);
    diffuseColor.rgb=ink*(.86+.19*roomNoise(pt*65.));
  `,
  spray: `
    vec2 jet=(vRoom.xz-vec2(6.148,6.191))/.019;
    float holes=1.-smoothstep(.086,.145,length(fract(jet+.5)-.5));
    diffuseColor.rgb*=1.-.9*holes*(1.-smoothstep(.23,.8,length(fwidth(jet))));
    totalEmissiveRadiance+=vec3(.155,.14,.128)*(1.-holes);
  `,
  bath_porcelain: `
 float bottom=smoothstep(.842,.858,vRoom.y);
 float inner=smoothstep(.878,.981,vRoom.y);
 float inset=smoothstep(.0,.052,min(.197-abs(vRoom.x-.262),.368-abs(vRoom.z-4.851)));
 diffuseColor.rgb*=mix(.65,1.,bottom)*mix(.7+inner*.3,1.,inset);
`,
  bath_flute: ceramic(0.069, 0.42),
  bath_square: ceramic(0.1, 0.1),
  bath_ivory: ceramic(0.1, 0.1, true),
  bath_timber: `
 vec2 p=vec2(vRoom.x+vRoom.z,vRoom.y);
 float u=p.x+.009*roomNoise(p*vec2(4.,1.6))+.002*sin(13.*p.y);
 float grain=roomNoise(vec2(u*246.,p.y*3.));
 float growth=roomNoise(vec2(u*40.,p.y*1.23));
 diffuseColor.rgb*=.72+.47*growth+.31*(grain-.5)*(1.-smoothstep(.001,.01,fwidth(u)));
`,
  bath_stone: `
 vec2 p=vec2(vRoom.x+vRoom.z,vRoom.y);
 float variation=.09*roomNoise(p*7.)+.067*roomNoise(p*33.)+.11*roomNoise(p*327.);
 diffuseColor.rgb*=.85+variation;
`,
  bath_block: `
 vec2 uv=fract((vRoom.zy-vec2(5.0525,.1675))/.198);
 float edge=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
 vec2 local=uv+floor(vRoom.zy/.198)*.62;
 float ripple=roomNoise(local*7.+roomNoise(local*4.));
 float glint=smoothstep(.62,.81,ripple)+.75*exp(-abs(edge-.08)*48.);
 diffuseColor.rgb*=.6+1.1*ripple;
 totalEmissiveRadiance+=vec3(.84,.94,.54)*(.021+.41*glint+.32*(1.-smoothstep(.05,.92,vRoom.y)));
`,
  bath_linen: `
 float fold=.5+.5*cos((vRoom.x-1.412)*87.26+.6*sin(3.*vRoom.y));
 diffuseColor.rgb*=(.65+.43*fold)*(.93+.12*roomNoise(vRoom.xy*250.));
`,
  bath_mirror: `
 // Analytic reflection of the facing tiled wall and door, no additional render pass.
 vec3 ray=normalize(vRoom-cameraPosition);
 vec2 hit=vRoom.zy+ray.zy*1.80/max(.08,-ray.x);
 float door=max(abs(hit.x-4.513)-.396,hit.y-2.43);
 vec2 tile=abs(fract(hit/vec2(.069,.42))-.5);
 vec3 wall=hit.y<1.17?vec3(.72,.61,.48):vec3(.178,.153,.067)*(1.-.37*smoothstep(.45,.5,max(tile.x,tile.y)));
 vec3 reflected=mix(vec3(.72,.63,.50),wall,smoothstep(-.003,.003,door));
 reflected*=.44+.55*smoothstep(.002,.018,abs(door));
 if(hit.x>5.47)reflected=vec3(.38,.196,.08)*(.64+.5*roomNoise(hit*vec2(110.,2.)));
 if(hit.x<3.35||hit.y>2.7)reflected*=.47;
 diffuseColor.rgb=.83*reflected+.052;
`,

  plaster,
  concrete,
  oak,
  linen,
  calendar,
  checker: `
  if(mod(floor(vRoom.x*34.)+floor(vRoom.z*34.),2.)<.5)diffuseColor.rgb*=.07;`,
};
function surface(kind: keyof typeof patterns) {
  const softLight = kind.startsWith('bath_')
    ? `
  // Approximate indirect light and corner occlusion under the two ceiling tracks.
  bool smallRoom=vRoom.x>4.;
  vec3 at=vRoom-(smallRoom?vec3(5.017,0.,5.043):vec3(0.,0.,3.271));
  vec3 dim=smallRoom?vec3(1.621,2.7,1.502):vec3(1.835,2.7,2.205);
  vec3 nearFace=max(vec3(0.),min(at,dim-at));
  float second=min(max(nearFace.x,nearFace.y),min(max(nearFace.x,nearFace.z),max(nearFace.y,nearFace.z)));
  float edgeFade=.57+.43*smoothstep(0.,.38,second);
  vec3 toLamp=vec3(at.x-.91,at.y-2.48,at.z-(smallRoom?.59:1.51));
  float wash=exp(-1.65*dot(toLamp,toLamp));
  float halo=smallRoom?0.:exp(-4.*pow(length((at-vec3(.08,2.16,1.57))*vec3(1.,1.,.68)),2.));
  diffuseColor.rgb*=edgeFade*(.96+.72*wash+.88*halo);
  `
    : '';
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
        '#include <color_fragment>\n' + patterns[kind] + softLight,
      );
  };
  return { onBeforeCompile, customProgramCacheKey: () => 'room-v2-' + kind };
}
const hooks = {
  waterbird: surface('waterbird'),
  spray: surface('spray'),
  bath_porcelain: surface('bath_porcelain'),
  bath_flute: surface('bath_flute'),
  bath_square: surface('bath_square'),
  bath_ivory: surface('bath_ivory'),
  bath_timber: surface('bath_timber'),
  bath_stone: surface('bath_stone'),
  bath_linen: surface('bath_linen'),
  bath_block: surface('bath_block'),
  bath_mirror: surface('bath_mirror'),
  plaster: surface('plaster'),
  concrete: surface('concrete'),
  oak: surface('oak'),
  linen: surface('linen'),
  calendar: surface('calendar'),
  checker: surface('checker'),
};
export function roomSurface(part: ModelPart) {
  if (part.name === 'Ensuite cupboard picture') return hooks.waterbird;
  if (part.name === 'Ensuite fittings rain head') return hooks.spray;
  if (part.name === 'Bath basin base') return hooks.bath_porcelain;
  if (part.mat.startsWith('bath_') && part.mat in hooks)
    return hooks[part.mat as keyof typeof hooks];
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
