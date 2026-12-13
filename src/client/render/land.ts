import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Mesh,
  MeshPhongMaterial,
  SphereGeometry,
  Vector3,
  DoubleSide,
  CanvasTexture,
  RepeatWrapping,
} from 'three'
import { RADIUS, smooth, clamp } from '../../shared/data.ts'
import { polar, lateral, roadUp, type Circuit } from '../../shared/circuit.ts'
import { coastalShore } from './coastal.ts'
import { buildForks } from './forks.ts'

type Coast = [number, number, number, number]
const coasts: Coast[][] = [
  [
    [4, -8, 17, 8],
    [68, 2, 20, 17],
    [-82, -9, 23, 22],
    [37, -67, 49, 28],
    [-13, -60, 36, 17],
    [119, 32, 40, 24],
    [-176, 54, 37, 25],
    [171, -55, 37, 24],
    [-151, 3, 17, 11],
    [20, 103, 25, 16],
  ],
  [
    [0, -65, 82, 39],
    [-71, 3, 28, 21],
    [6, 7, 22, 10],
    [79, 7, 21, 38],
    [-171, -22, 51, 38],
    [46, 72, 87, 32],
    [-94, 68, 52, 30],
  ],
  [
    [-3, -7, 13, 8],
    [-43, 39, 23, 19],
    [72, 5, 16, 28],
    [-123, 1, 23, 21],
    [28, -68, 42, 18],
    [174, 73, 26, 19],
    [126, -24, 24, 14],
    [-52, -23, 11, 10],
  ],
  [
    [-9, 16, 18, 10],
    [-72, -2, 14, 20],
    [75, -62, 38, 29],
    [92, 40, 31, 17],
    [157, 57, 34, 16],
    [-155, -39, 28, 17],
    [0, 82, 27, 20],
  ],
  [
    [-10, -26, 18, 10],
    [1, 10, 10, 10],
    [90, 39, 31, 16],
    [-141, 18, 23, 20],
    [-156, -58, 45, 32],
    [176, -20, 25, 19],
    [-77, -7, 10, 16],
    [22, 78, 33, 26],
  ],
  [],
  [
    [168, -19, 26, 14],
    [-145, 48, 15, 11],
  ],
  [],
  [],
  [
    [177, 32, 17, 23],
    [-147, -44, 30, 12],
  ],
]
const palettes = [
  ['#65c53a', '#b6e537', '#48ac3d', '#f9ce77', '#17ece3', '#009ad3', '#0062b1'],
  ['#17bfa6', '#81ef92', '#3b89a9', '#fff6ab', '#33f4ff', '#2688ea', '#4241be'],
  ['#33ad5d', '#9ee843', '#20875d', '#ffac52', '#7bfac5', '#09adc3', '#1472b4'],
  ['#92ac38', '#e3bf58', '#a48546', '#fdd599', '#5eebc6', '#348ab6', '#384a91'],
  ['#6254a7', '#b699d9', '#453987', '#ea9afd', '#59edf9', '#5953ed', '#461b87'],
  ['#224273', '#526398', '#1a244e', '#69529e', '#2bcce0', '#166dbf', '#151d67'],
  ['#78bc34', '#cce656', '#449244', '#e7bf86', '#8ce3d8', '#45a99f', '#196c92'],
  ['#83c543', '#ece26e', '#288953', '#ffe6ad', '#60ede8', '#25a8d2', '#176dbe'],
  ['#7fb265', '#e6da84', '#597451', '#ffdaa2', '#5bfae7', '#138fcb', '#06569e'],
  ['#45a164', '#ace269', '#225958', '#c4ce9a', '#67c7d1', '#478db0', '#325794'],
]

const noiseGLSL = `
float hash21(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(.1031,.11369,.13787));
  q += dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise2(vec2 x) {
  vec2 p = floor(x), u = fract(x);
  u = u*u*(3.-2.*u);
  return mix(mix(hash21(p), hash21(p+vec2(1,0)),u.x),mix(hash21(p+vec2(0,1)), hash21(p+1.),u.x),u.y);
}
float triNoise(vec3 point,vec3 weights,vec2 stretch,float drift) {
  return dot(weights,vec3(noise2(point.zy*stretch+drift), noise2(point.xz*stretch+drift), noise2(point.xy*stretch+drift)));
}
`
function wobble(x: number, y: number, z: number) {
  return (
    Math.sin(x * 2 + y) * Math.cos(y * 2.1 + z) +
    0.58 * Math.sin(z * 3.1 - x) * Math.cos(y * 4.3 - x) +
    0.22 * Math.cos(x * 7.9 + y * 4.6 + z * 2.5)
  )
}

export class Landscape {
  private ao?: CanvasRenderingContext2D
  private map?: CanvasTexture
  public coast
  public colors
  constructor(
    public c: Circuit,
    public time: { value: number },
  ) {
    this.coast = coasts[c.index].map(([x, y, w, h]) => {
      const n = polar(x, y),
        right = polar(x + 90, 0)
      return { n, right, up: n.clone().cross(right), w, h }
    })
    this.colors = palettes[c.index].map((c) => new Color(c))
  }

  sample(n: Vector3, distance?: number, s?: number) {
    if (s === undefined || distance === undefined) {
      const nearest = this.c.closest(n)
      distance = nearest.distance
      s = nearest.s
    }
    const verge = distance - this.c.outer(s)
    const harbour = this.c.index === 5 || this.c.index === 7 || this.c.index === 8
    let shore = harbour ? coastalShore(this.c, n) : 35
    for (const point of this.coast) {
      const dot = point.n.dot(n)
      if (dot < 0.26) continue
      const a = n.dot(point.right) * RADIUS,
        b = n.dot(point.up) * RADIUS
      const d = Math.hypot(a / point.w, b / point.h, ((1 - dot) * RADIUS) / point.w)
      shore = Math.min(shore, (d - 1) * Math.min(point.w, point.h))
    }
    const { x, y, z } = n
    const rough = wobble(x * 7, y * 7, z * 7) + 0.4 * wobble(x * 17, y * 17, z * 17)
    const broad = wobble(x * 1.55, y * 1.55, z * 1.55)
    shore = Math.max(
      shore + (rough * 1.34 + broad * 0.68) * (harbour ? 0.3 : 1),
      (harbour ? 1.9 : 2.95) - verge,
    )
    const biome = clamp(0.58 + 0.32 * broad + 0.11 * rough, 0, 1)
    const hills = smooth(0, 12, Math.min(shore - 1, verge - 0.6))
    const h =
      hills *
      (this.c.index === 9 ? 2.26 : this.c.index === 8 ? 1.37 : this.c.index >= 5 ? 0.41 : 1) *
      (0.66 + (1 - biome) * 2.54 + Math.max(0, rough * 0.6) + (this.c.index === 2 ? 1.16 : 0))
    // Build the embankment under the asphalt from the same elevation profile as
    // the physics. Fade it to terrain before the next carriageway or the coast.
    const bank =
      this.c.index >= 5
        ? Math.max(0, this.c.height(s) - 0.32) * (1 - smooth(0, 12, verge)) * smooth(0, 1.85, shore)
        : 0
    const height = shore <= 0 ? -0.43 : -0.43 + 0.44 * smooth(0.05, 2.15, shore) + h + bank
    return { shore, biome, height, rough }
  }

  // Soft ambient occlusion is painted once in the planet's texture coordinates.
  shade(n: Vector3, r: number) {
    if (!this.ao) return
    const ctx = this.ao
    const u = ((Math.atan2(n.z, -n.x) / Math.PI) * 0.5 + 1) % 1
    const v = Math.acos(n.y) / Math.PI
    const w = ctx.canvas.width,
      h = ctx.canvas.height
    const ry = (r * h) / (Math.PI * RADIUS),
      rx = ry / Math.max(0.04, Math.sqrt(1 - n.y * n.y))
    for (const x of [u * w, (u - 1) * w, (u + 1) * w]) {
      if (x < -rx || x > w + rx) continue
      ctx.save()
      ctx.translate(x, v * h)
      ctx.scale(rx, ry)
      const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
      shade.addColorStop(0, 'rgba(4,17,24,.72)')
      shade.addColorStop(0.48, 'rgba(4,17,24,.33)')
      shade.addColorStop(1, 'rgba(4,17,24,0)')
      ctx.fillStyle = shade
      ctx.fillRect(-1, -1, 2, 2)
      ctx.restore()
    }
    this.map!.needsUpdate = true
  }
  *build() {
    const canvas = document.createElement('canvas')
    canvas.width = 2048
    canvas.height = 1024
    this.ao = canvas.getContext('2d')!
    this.ao.fillStyle = '#ffffff'
    this.ao.fillRect(0, 0, 2048, 1024)
    this.map = new CanvasTexture(canvas)
    this.map.wrapS = RepeatWrapping
    const g = new SphereGeometry(RADIUS, this.c.index >= 5 ? 392 : 304, this.c.index >= 5 ? 220 : 178)
    const p = g.attributes.position
    const n = new Vector3(),
      color = new Color()
    const [grass, highlight, low, sand, aqua, sea, deep] = this.colors
    const colors = new Float32Array(p.count * 3),
      info = new Float32Array(p.count * 2)
    for (let i = 0; i < p.count; i++) {
      if (i % 4096 === 0) yield
      n.fromBufferAttribute(p, i).normalize()
      const { distance, s } = this.c.closest(n)
      const { shore, biome, height, rough } = this.sample(n, distance, s)
      const fork = this.c.forkAt(s)
      const edgeDistance = fork
        ? Math.max(distance - fork.outer, fork.inner - distance)
        : distance - this.c.gate
      if (shore >= 0) {
        color
          .copy(low)
          .lerp(grass, smooth(0.02, 0.63, biome))
          .lerp(highlight, smooth(0.46, 1, biome) * 0.89)
        color.lerp(sand, 1 - smooth(1.15, 2.2, shore))
        color.multiplyScalar((1 - 0.32 * (1 - smooth(0.09, 1.16, edgeDistance))) * (1 + rough * 0.065))
      } else {
        color
          .copy(aqua)
          .lerp(sea, smooth(0, 6.2, -shore))
          .lerp(deep, smooth(5, 18, -shore) * 0.81)
      }
      color.toArray(colors, 3 * i)
      info[i * 2] = shore
      info[i * 2 + 1] = edgeDistance
      n.multiplyScalar(RADIUS + height)
      p.setXYZ(i, n.x, n.y, n.z)
    }
    g.setAttribute('color', new Float32BufferAttribute(colors, 3))
    g.setAttribute('landInfo', new Float32BufferAttribute(info, 2))
    g.computeVertexNormals()
    const m = new MeshPhongMaterial({ map: this.map, vertexColors: true, shininess: 18, specular: 0x121720 })
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.time
      shader.vertexShader =
        'attribute vec2 landInfo; varying vec2 vLand; varying vec3 vLocal;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        vLand=landInfo; vLocal=position;`,
        )
      shader.fragmentShader =
        `uniform float uTime; varying vec2 vLand; varying vec3 vLocal;
        ${noiseGLSL}
        ` +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `
        #include <color_fragment>
        vec2 px=vLocal.xy + vec2(.45,-.78)*vLocal.z;
        float water=1.-smoothstep(-.24,.08,vLand.x);
        vec3 foamColor=vec3(.84,1.,.98);
        float foam=0.;
        if (water > 0.) {
          vec3 nw=abs(vLocal);
          nw=nw*nw*nw;
          nw*=nw;
          nw/=dot(nw,vec3(1.));
          float swell=.12*sin(uTime*1.6+vLocal.y) + .32*triNoise(vLocal,nw,vec2(.45),uTime*.45);
          foam = 1.-smoothstep(.07,.38,abs(vLand.x+.44+swell));
          foam += (1.-smoothstep(0.,.16,abs(vLand.x+1.24-swell))) * .38;
          float ripple=triNoise(vLocal,nw,vec2(.62,2.65),uTime*.53);
          float reef=triNoise(vLocal,nw,vec2(.379),-uTime*.24+ripple*.27);
          float bands=abs(sin((reef+ripple*.23)*8.4));
          float glitter = smoothstep(.668,.922,ripple)*smoothstep(.464,.871,reef);
          diffuseColor.rgb *= .833 + .28*reef;
          diffuseColor.rgb += vec3(.019,.072,.055) * (1.-smoothstep(.0,.193,bands))*water;
          foam += glitter;
          diffuseColor.rgb=mix(diffuseColor.rgb,foamColor,clamp(foam*water*.72,0.,1.));
        } else {
          float m=noise2(px*.84);
          float g=hash21(floor(vLocal.xy*14.)+floor(vLocal.z*14.));
          diffuseColor.rgb *= .88 + .15*m + .111*g;
          diffuseColor.rgb += vec3(.07,.08,.06)*smoothstep(.85,.94,m);
        }`,
          )
          .replace(
            '#include <opaque_fragment>',
            `
          float rim=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.);
          outgoingLight += water*(diffuseColor.rgb*.23 + .14*clamp(foam,0.,1.));
          outgoingLight += rim * vec3(.047,.142,.184);
          #include <opaque_fragment>`,
          )
    }
    const ground = new Mesh(g, m)
    ground.receiveShadow = true
    return ground
  }
}

const roadInk = [
  '#494c5b',
  '#44425a',
  '#bd7040',
  '#b28562',
  '#292c5b',
  '#575d76',
  '#514f58',
  '#555963',
  '#49475a',
  '#434c55',
]
export function buildRoad(c: Circuit, time: { value: number }) {
  const g = new BufferGeometry(),
    vertices: number[] = [],
    normals: number[] = [],
    uvs: number[] = [],
    bounds: number[] = [],
    ix: number[] = []
  const edge = c.index !== 2 && c.index !== 3
  // Two continuous ribbons meet on the centreline. The inside verges unfold
  // from that seam only at a fork, with no hidden road across the island.
  for (const sign of [-1, 1]) {
    let previous: number[] = []
    for (let i = 0; i <= c.size; i++) {
      const f = c.samples[i % c.size],
        s = i * c.step
      const fork = c.forkAt(s)
      const inner = fork?.inner ?? 0,
        outer = fork?.outer ?? c.gate
      const row: number[] = []
      function add(x: number, h: number, wall = 0) {
        row.push(vertices.length / 3)
        const offset = sign * x
        const n = lateral(f, offset)
        const v = n.clone().multiplyScalar(RADIUS + f.elevation + offset * f.bank + h)
        vertices.push(v.x, v.y, v.z)
        if (wall) n.copy(f.right).multiplyScalar(sign * wall)
        else n.copy(roadUp(f, n, offset))
        normals.push(n.x, n.y, n.z)
        uvs.push(offset, s)
        bounds.push(inner, outer)
      }
      add(outer, -1, 1)
      add(outer, 0)
      add(outer - 0.78, 0)
      add(outer - 1, -0.086)
      add((outer + inner) * 0.5, -0.07)
      if (inner > 0) {
        const blend = smooth(0, 0.53, inner)
        add(inner + 1, -0.086)
        add(inner + 0.78, -0.07 * (1 - blend))
        add(inner, -0.07 * (1 - blend))
        add(inner, -1, -1)
      } else {
        add(0, -0.07)
        row.push(row[5], row[5], row[5])
      }
      if (i) {
        const [a, b] = sign < 0 ? [previous, row] : [row, previous]
        for (let j = 1; j < row.length; j++) {
          if (a[j - 1] !== a[j]) ix.push(a[j - 1], a[j], b[j - 1])
          if (b[j - 1] !== b[j]) ix.push(a[j], b[j], b[j - 1])
        }
      }
      previous = row
    }
  }
  g.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  g.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  g.setAttribute('verge', new Float32BufferAttribute(bounds, 2))
  g.setIndex(ix)
  const ink = new Color(roadInk[c.index])
  const m = new MeshPhongMaterial({ color: ink, specular: 0x191d24, shininess: 17, side: DoubleSide })
  const hit = c.boosts.map((b) => `abs(s-${b.toFixed(3)}) < 3.4`).join(' || ') || 'false'
  const forkHit =
    c.forks.map(({ boost, side }) => `(abs(s-${boost.toFixed(3)}) < 3.4 && x*${side}. > 0.)`).join(' || ') ||
    'false'
  const arrows = c.forks
    .map(
      ({ start, side }) => `
    if (abs(s-${(start - 6.5).toFixed(3)}) < 4. && edge > 1.08) {
      vec2 p=vec2(sx-2.84,s-${(start - 6.5).toFixed(3)});
      vec2 q=mat2(.91,.415,-.415,.91)*p;
      float shaft=max(abs(q.x)-.4,abs(q.y+1.02)-1.61);
      float head=max(abs(q.x)*1.43+q.y-2.44,-q.y);
      float shape=min(head,shaft);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.024,.041,.071),1.-smoothstep(.12,.29,shape));
      vec3 paint=x*${side}. > 0. ? vec3(1.,.625,.043) : vec3(.92,.99,1.);
      diffuseColor.rgb=mix(diffuseColor.rgb,paint,1.-smoothstep(-.06,.055,shape));
    }`,
    )
    .join('')
  const span = c.crossings
    .map(({ over }) => `abs(s-${over.toFixed(2)})`)
    .reduce((a, b) => `min(${a},${b})`, '9999.')
  const shade = c.crossings
    .map(({ under }) => `abs(s-${under.toFixed(2)})`)
    .reduce((a, b) => `min(${a},${b})`, '9999.')
  m.customProgramCacheKey = () => 'road-' + c.index
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time
    shader.vertexShader =
      'attribute vec2 verge; varying vec2 vVerge; varying vec2 vTrack;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vTrack=uv; vVerge=verge;`,
      )
    shader.fragmentShader =
      `uniform float uTime; varying vec2 vTrack; varying vec2 vVerge;
      ${noiseGLSL}
      float line(float d,float w) {
        float aa=max(.016,fwidth(d)*.56);
        return 1.-smoothstep(w-aa,w+aa,abs(d));
      }
      ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      float x=vTrack.x, s=vTrack.y, sx=abs(x);
      float split=smoothstep(.0,.53,vVerge.x);
      float edge=min(vVerge.y-sx,sx-vVerge.x+(1.-split)*vVerge.y);
      float arm=abs(sx-.5*(vVerge.x+vVerge.y));
      float wheels=mix(sx,arm+1.55,split);
      float d = mod(s+45.,${c.length.toFixed(2)})-45.;
      vec3 cream=vec3(.958,.946,.873), red=vec3(.954,.055,.042);
      float grain=hash21(floor(vTrack*17.));
      float fast=noise2(vTrack*vec2(4.3,.12));
      float tiremarks=line(wheels-2.72+.85*sin(s*.23),.084)*.2 + line(wheels-2.04+.85*sin(s*.23),.079)*.18;
      diffuseColor.rgb *= .81+grain*.21 + fast*.117+noise2(vTrack*1.5)*.105 - tiremarks;
      diffuseColor.rgb *= 1.-.117*smoothstep(3.6,4.9,wheels);
      float bright=0.;
      ${
        !edge
          ? `
      diffuseColor.rgb *= .82 + .16*noise2(vTrack*vec2(.97,.46)) + .15*fast;
      diffuseColor.rgb *= 1.+.124*line(wheels-2.17,.71)-.165*line(wheels-3.53,.37);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.57,.3,.105),1.-smoothstep(.4,.94,edge+.38*fast));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.87,.67,.32),.61*line(edge-.47,.09));
      vec3 border=mix(vec3(.93,.26,.23),vec3(1.,.87,.48),step(1.,mod(s*.69,2.)));
      diffuseColor.rgb=mix(diffuseColor.rgb,border,split*(1.-smoothstep(.48,.58,edge)));
      `
          : `
      float curb=1.-smoothstep(.76,.87,edge);
      vec3 stripe=mix(red,cream,step(1.,mod(s*.52,2.)));
      ${
        c.index === 1
          ? `
      stripe=mix(vec3(.96,.257,.017),vec3(.15,.085,.11),step(1.,mod((s+edge)*.64,2.)));
      diffuseColor.rgb *= 1.-.37*line(mod(s+2.,4.)-2.,.03)-.19*line(wheels-2.08,.042);
      `
          : ''
      }
      ${
        c.index === 4
          ? `
      cream=vec3(.24,.96,.99);
      stripe=mix(vec3(.69,.061,1.),vec3(.26,.041,.68),step(1.,mod(s*.52,2.)));
      bright=.8*line(edge-1.22,.116)+curb*.32;
      diffuseColor.rgb += vec3(.023,.18,.21)*exp(-1.92*max(edge-.91,0.));
      `
          : ''
      }
      ${
        c.index === 5
          ? `
      stripe=mix(vec3(1.,.056,.108),cream, step(1.,mod(s*.62,2.)));
      bright=.32+.51*line(edge-1.2,.11)+.14*cos(s*.52);
      diffuseColor.rgb+=vec3(.018,.061,.102)*exp(-.88*edge);
      `
          : c.index === 6
            ? `
      stripe=mix(stripe,vec3(.035,.482,.19),step(2.,mod(s*.52,3.)));
      `
            : c.index === 7
              ? `
      stripe=mix(vec3(.006,.385,.155),vec3(1.,.705,.039),step(1.,mod(s*.52,2.)));
      `
              : c.index === 9
                ? `
      stripe=mix(red,vec3(1.,.804,.025),step(1.,mod(s*.52,2.)));
      `
                : ''
      }
      diffuseColor.rgb=mix(diffuseColor.rgb,stripe,curb);
      diffuseColor.rgb *= 1.-.4*line(edge-.8,.046);
      diffuseColor.rgb=mix(diffuseColor.rgb,cream,line(edge-1.19,.101));
      `
      }
      // Planked decks with iron nailheads on the woodland circuits, reflective
      // studs on the asphalt bridges and a soft pool of shade on the lower road.
      float spanDist=${span};
      if(spanDist < 17.5) {
        ${
          c.index === 2 || c.index === 3
            ? `
          float plank = floor(s*.93), joint=mod(s*.93,1.);
          float nail=length(vec2(abs(edge-.91),joint-.47));
          vec3 oak=mix(vec3(.42,.16,.064),vec3(.74,.365,.124),hash21(vec2(plank,9.)));
          oak *= .89 + .17*noise2(vec2(x*.32,s*8.7)) + .13*grain;
          oak *= 1.-.64*line(joint-.06,.052);
          oak *= 1.-.23*line(edge-.88,.44);
          diffuseColor.rgb=mix(oak,vec3(.093,.067,.061),1.-smoothstep(.07,.127,nail));
        `
            : `
          float dots=line(edge-.44,.141)*line(mod(s,2.)-1.,.172);
          diffuseColor.rgb += vec3(1.,.923,.602)*dots;
        `
        }
      }
      diffuseColor.rgb *=  .72+.28*smoothstep(3.2,11.,${shade});
      if (d < -2.3 && d > -25.6) {
        float stanza=mod(-d-3.3-(x>0.?1.45:0.),7.5);
        float box = max(line(stanza-.48,.1)*step(abs(sx-2.62),1.81),
          line(abs(sx-2.62)-1.78,.09)*step(.43,stanza)*step(stanza,2.61));
        diffuseColor.rgb=mix(diffuseColor.rgb,cream,box*.96);
      }
      if (abs(d)<1.35 && edge>.91) {
        float k=mod(floor(x/.796)+floor((d+1.194)/.796),2.);
        diffuseColor.rgb = mix(vec3(.015,.018,.034),vec3(1.,1.,.98),max(k,step(1.19,abs(d))));
      }
      ${arrows}
      if (((${hit}) && edge>1.22) || ((${forkHit}) && edge>1.)) {
        float arrow=step(1.05,mod(s+mix(sx,arm,split)*.55-uTime*2.4,2.3));
        diffuseColor.rgb=mix(vec3(.97,.227,.004),vec3(1.,.909,.339),arrow);
        bright=.56+arrow*.42;
      }
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      outgoingLight+=bright*diffuseColor.rgb;
      #include <opaque_fragment>`,
        )
  }
  const mesh = new Mesh(g, m)
  if (c.forks.length) mesh.add(buildForks(c, time))
  mesh.receiveShadow = true
  mesh.castShadow = true
  return mesh
}
