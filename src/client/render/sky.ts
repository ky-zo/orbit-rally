import {
  LinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three'

const skyShader = `
varying vec2 uv0;
uniform int world;
uniform float aspect;
float h(vec2 uv) {
  vec3 p = fract(vec3(uv.xyx) * vec3(.1031,.1030,.0973));
  p += dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float noise(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);
}
float fbm(vec2 p) {
  float v=0., a=.57;
  mat2 m=mat2(1.62,1.21,-1.21,1.62);
  for (int i=0;i<6;i++) {
    v += a*(noise(p)-.5);
    a*=.51;
    p=m*p+.3;
  }
  return v;
}
float disc(vec2 p,vec2 o,float r){return length(p-o)-r;}
float fluff(vec2 p,float base,float size,float seed) {
  vec2 uv = vec2(p.x,p.y-base) / size;
  uv.x += seed;
  float d = uv.y+.14;
  for(int i=-1;i<=1;i++){
    float x=floor(uv.x)+float(i);
    float r=h(vec2(x,seed));
    vec2 center=vec2(x+.39, .16+.5*r);
    d=min(d,disc(uv,center,.36+r*.36));
    d=min(d,disc(uv,center+vec2(.39,.038),.254+r*.115));
    d=min(d,disc(uv,center+vec2(-.371,-.09),.32+r*.11));
  }
  return d*size;
}
float cumulus(vec2 p,vec2 offset,float s,float q) {
  vec2 xy = (p-offset)/vec2(s,s*.74);
  float d=disc(xy,vec2(-.54,-.03),.269);
  d=min(d,disc(xy,vec2(-.39,.11),.25));
  d=min(d,disc(xy,vec2(-.07,.09),.416));
  d=min(d,disc(xy,vec2(.26,.009),.332));
  d=min(d,disc(xy,vec2(.61,-.081),.202));
  d=min(d,disc(xy,vec2(.836,-.144),.116));
  return max(d,-xy.y-.178+.012*sin(xy.x*17.))+q;
}
float star(vec2 p,float layer) {
  vec2 cell=floor(p);
  float select=h(cell+layer);
  vec2 v=fract(p)-.5;
  v-=vec2(h(cell),h(cell+54.82))*.48-.24;
  float rad=length(v);
  float sparkle=.0;
  if(select>.95) {
    vec2 a=abs(v);
    sparkle=exp(-28.*rad)*.8+smoothstep(.015,.0,a.x)*max(0.,1.-a.y*8.)+smoothstep(.014,.0,a.y)*max(0.,1.-a.x*8.);
  }
  return (smoothstep(.049,.005,rad)+sparkle)*smoothstep(.51,.97,select);
}
void main(){
  vec2 uv=uv0;
  vec2 p=(uv-vec2(.5,0))*vec2(aspect,1.);
  vec3 top=vec3(.067,.535,.937), horizon=vec3(.384,.861,1.), base=vec3(.839,.973,1.);
  vec3 shadow=vec3(.518,.782,.984), mid=vec3(.793,.925,1.), sun=vec3(1.,.993,.959);
  if(world==1){
    top=vec3(.172,.275,.845); horizon=vec3(.426,.698,1.); base=vec3(1.,.678,.46);
    shadow=vec3(.554,.57,.93); mid=vec3(.953,.757,.843); sun=vec3(1.,.972,.785);
  } else if(world==2){
    top=vec3(.045,.564,.77); horizon=vec3(.452,.894,.847); base=vec3(.961,1.,.711);
    shadow=vec3(.417,.852,.875); mid=vec3(.811,.956,.827); sun=vec3(1.,1.,.916);
  } else if(world==3){
    top=vec3(.374,.414,.794); horizon=vec3(.975,.552,.407); base=vec3(1.,.903,.54);
    shadow=vec3(.873,.427,.546); mid=vec3(.997,.707,.51); sun=vec3(1.,.948,.759);
  } else if(world==6) {
    top=vec3(.164,.371,.926);horizon=vec3(.456,.801,1.);base=vec3(1.,.808,.509);
    shadow=vec3(.603,.717,.921);mid=vec3(1.,.886,.716);sun=vec3(1.,.976,.831);
  } else if(world==7) {
    top=vec3(.0,.412,.845);horizon=vec3(.18,.858,.917);base=vec3(.95,1.,.776);
  } else if(world==8) {
    top=vec3(.106,.383,.837);horizon=vec3(.603,.763,.981);base=vec3(1.,.819,.621);
    shadow=vec3(.641,.668,.94);mid=vec3(.999,.862,.874);sun=vec3(1.,.975,.87);
  } else if(world==9) {
    top=vec3(.164,.246,.471);horizon=vec3(.429,.644,.795);base=vec3(.84,.996,1.);
    shadow=vec3(.356,.492,.683);mid=vec3(.781,.896,.91);sun=vec3(1.,.943,.813);
  }
  float light=length(p-vec2(.62,.78));
  vec3 sky=mix(base,horizon,smoothstep(-.22,.51,uv.y));
  sky=mix(sky,top,pow(uv.y,1.57))+.111*vec3(.68,1.,1.)*exp(-2.3*light);
  float n=fbm(p*6.1), f=fbm(p*19.+n);
  if(world==5) {
    sky=mix(vec3(.035,.043,.193),vec3(.188,.183,.57),pow(1.-uv.y,1.6));
    sky+=vec3(.704,.127,.314)*exp(-3.3*abs(uv.y-.06+.05*f+.04*n));
    sky+=vec3(.019,.312,.486)*exp(-length(p-vec2(.59,.42))*4.);
    sky+=vec3(.134,.215,.26)*max(.0, .5+n+f)*exp(-4.*abs(p.y-.4+.27*p.x));
    sky+=vec3(.834,.967,1.)*(star(p*15.,8.2)*1.5+star(p*69.,5.2)*.48);
  } else if(world==4) {
    float nebula=abs(p.y-.48-p.x*.5+n*.43+f*.23);
    sky=mix(vec3(.213,.12,.42),vec3(.028,.036,.168),uv.y);
    sky+=vec3(.116,.136,.514)*exp(-nebula*4.)*(n+1.);
    sky+=vec3(.289,.084,.24)*exp(-nebula*6.)*(f+.63);
    sky+=vec3(.086,.293,.411)*exp(-length(p-vec2(-.59,.71))*5.);
    sky+=vec3(.834,.967,1.)*(star(p*18.,8.2)*1.3+star(p*61.,5.2)*.58+star(p*113.,3.72)*.37);
  } else {
    float wisp=fbm(vec2(p.x*3.,p.y*28.-p.x*7.)+f*.28);
    sky += (wisp*.073+smoothstep(.28,.57,wisp)*.19)*vec3(1.,.87,.8);
    sky+= .025*n;
    float edge = smoothstep(.12,.59,abs(uv.x-.54));
    float b= .043*n+.023*f;
    float puffs=cumulus(p,vec2(.44*aspect,.593),.174,.139*n+.077*f);
    puffs=min(puffs,cumulus(p,vec2(-.495*aspect,.506),.166,.068*n+.052*f));
    sky=mix(sky,mix(mid,sun,.6+f*.45),.694*(1.-smoothstep(-.026,.029,puffs)));
    float filament=abs(p.y-.624-.135*p.x-.058*p.x*p.x);
    float trail=(1.-smoothstep(.0001,.00146,filament))*.182+(1.-smoothstep(.001,.014,filament))*.103;
    sky=mix(sky,sun,trail*smoothstep(.163,.51,p.x));
    float d=fluff(p,.234+edge*.155,.129,9.1)+b;
    sky=mix(sky,mix(mid,sun,.62),.41*(1.-smoothstep(-.017,.004,d)));
    d=fluff(p,.074+edge*.207,.176,12.73)+b;
    sky=mix(sky,mix(mid,sun,.67+smoothstep(-.036,.0,d)*.33),.74*(1.-smoothstep(-.012,.001,d)));
    float y=.001+edge*.184;
    d=fluff(p,y,.223,72.6)+b;
    float volume=noise(p*vec2(11.,15.)+.126*n)+f*.24;
    vec3 cloud=mix(shadow,mid,smoothstep(.04,.34,uv.y-.11*edge+n*.115+volume*.033));
    cloud=mix(cloud,sun,smoothstep(-.132,.0,d+n*.076+f*.04));
    cloud=mix(cloud,sun,.24*(1.-smoothstep(-.022,.0,fluff(p,y+.063,.117,31.32)+b))*(.59+f));
    cloud=mix(cloud,sun,.42*smoothstep(.47,.79,volume+n*.41));
    sky=mix(sky,cloud,1.-smoothstep(-.004,.004,d));
    float fg=fluff(p,edge*.118-.138,.199,23.2)+b*.87;
    cloud=mix(shadow,mid,smoothstep(-.21,-.04,fg+f*.176+n*.18));
    cloud=mix(cloud,sun,.89*smoothstep(-.131,.0,fg+f*.142));
    sky=mix(sky,cloud,1.-smoothstep(-.004,.003,fg));
    // Distant sunlit wisps.
    float cirrus=fbm(vec2(p.x*4.7,p.y*31.+4.7*p.x)+n*.91);
    sky=mix(sky,sun,smoothstep(.22,.52,cirrus)*smoothstep(.47,.96,uv.y)*.20);
  }
  float grain = h(gl_FragCoord.xy)-.5;
  gl_FragColor=vec4(pow(clamp(sky+grain*.0065,0.,1.),vec3(2.2)),1.);
}
`
/** The full sky is rendered once per scene or resize, independently of the race loop. */
export class Sky {
  private layer = new Scene()
  private lens = new OrthographicCamera(-1, 1, 1, -1, 0, 2)
  private cache = new WebGLRenderTarget(1, 1, {
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
  })
  private material = new ShaderMaterial({
    vertexShader: `varying vec2 uv0; void main(){ uv0=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: skyShader,
    uniforms: { world: { value: 0 }, aspect: { value: 1 } },
    depthTest: false,
    depthWrite: false,
  })
  private current = ''
  constructor() {
    const plane = new Mesh(new PlaneGeometry(2, 2), this.material)
    plane.frustumCulled = false
    this.layer.add(plane)
  }
  paint(r: WebGLRenderer, scene: Scene, index: number) {
    const dim = r.getDrawingBufferSize(new Vector2())
    const key = index + ',' + dim.x + ',' + dim.y
    if (this.current === key) return
    this.current = key
    const s = Math.min(1, 3072 / Math.max(dim.x, dim.y))
    this.cache.setSize(Math.ceil(dim.x * s), Math.ceil(dim.y * s))
    this.material.uniforms.world.value = index
    this.material.uniforms.aspect.value = dim.x / dim.y
    r.setRenderTarget(this.cache)
    r.render(this.layer, this.lens)
    r.setRenderTarget(null)
    scene.background = this.cache.texture
  }
}
