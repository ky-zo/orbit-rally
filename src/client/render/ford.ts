import { Group, Mesh, PlaneGeometry, ShaderMaterial, DoubleSide } from 'three'
import { RADIUS, smooth } from '../../shared/data.ts'
import type { Circuit } from '../../shared/circuit.ts'
import type { Landscape } from './land.ts'
import type { RaceEffects } from './effects.ts'
import { Batch } from './kit.ts'
import { gold, navy, red } from './set.ts'
import type { Vector3 } from 'three'

export const FORD = 487

// A shallow shelf over the gravel, flowing down into the bay to the right.
export function buildFord(land: Landscape) {
  const c = land.c
  const root = new Group()
  const g = new PlaneGeometry(26, 12, 65, 28)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      s = FORD + p.getY(i)
    const point = c.position(s, x)
    const terrain = land.sample(point.clone().normalize()).height
    const blend = smooth(c.gate + 0.2, x > 0 ? 9.1 : 11.8, Math.abs(x))
    point.setLength(RADIUS + (1 - blend) * (c.height(s) + 0.058) + blend * (terrain + (x > 0 ? 0.023 : 0.129)))
    p.setXYZ(i, point.x, point.y, point.z)
  }
  const water = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: { clock: land.time },
    vertexShader: `varying vec2 stream;
    void main(){
      stream=(uv-.5)*vec2(26.,12.);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `varying vec2 stream;
    uniform float clock;
    void main(){
      vec2 p=stream;
      float t=clock;
      float riffle=.48*sin(p.x*1.43-t*3.3+p.y)+.35*cos(2.34*p.x+t*2.-p.y);
      float bank=4.85-abs(p.y+.44*sin(.62*p.x)+.32*riffle)-.24*sin(p.x*3.1+t);
      float coverage=smoothstep(-.23,.24,bank)*(1.-smoothstep(10.7,12.95,abs(p.x)));
      if(coverage<.005) discard;
      vec2 flow=vec2((p.x-t*3.8)*1.36+2.2*sin(1.72*p.y+t*.21),p.y*4.45+riffle*1.08);
      flow.y+=sin(p.x*1.6-t*2.+cos(2.2*p.y))*.52;
      float wave=sin(flow.x+sin(flow.y))*.41+cos(flow.y+.8*cos(flow.x))* .59;
      float white=smoothstep(.72,.974,wave+.16*riffle);
      white+=1.-smoothstep(.16,.62,bank+.28*riffle);
      white+=smoothstep(.31,.76,wave)*smoothstep(5.3,7.9,abs(p.x));
      vec3 tint=mix(vec3(.012,.34,.78),vec3(.03,.92,.96),.59+.26*riffle+.17*wave);
      vec3 col=mix(tint,vec3(.92,1.,1.),clamp(white,0.,1.));
      gl_FragColor=vec4(col,coverage*min(1.,.76+white*.25));
      #include <colorspace_fragment>
    }`,
  })
  const stream = new Mesh(g, water)
  stream.renderOrder = 1
  root.add(stream)
  const b = new Batch()
  for (const side of [-1, 1]) {
    const s = FORD - 8.1
    const post = c.position(s, side * (c.gate + 1.66))
    b.at(post, post.clone().normalize(), c.frame(s).ahead)
    b.cylinder(navy, [0, 0.78, 0], 0.134, 0.176, 3.6, undefined, 8)
    for (const h of [0.24, 0.91, 1.58]) b.cylinder(red, [0, h, 0], 0.182, 0.182, 0.315, undefined, 8)
    b.local([0, 2.65, 0], [-0.85, 0, 0], 1, () => {
      b.box(navy, [0, 0, 0], [2.18, 2.18, 0.227], [0, 0, Math.PI / 4])
      b.box(gold, [0, 0, 0.123], [1.921, 1.921, 0.103], [0, 0, Math.PI / 4])
      for (let j = -1; j <= 1; j++)
        for (let i = -2; i <= 2; i++)
          b.box(navy, [i * 0.285, j * 0.354, 0.19], [0.359, 0.137, 0.067], [0, 0, i % 2 ? 0.471 : -0.471])
    })
    for (let j = 0; j < 8; j++) {
      const x = side * (7.5 + (j % 4) * 1.38)
      const d = (j < 4 ? -1 : 1) * (4.25 + 0.52 * Math.cos(j * 1.64 + side))
      const point = c.position(FORD + d, x)
      const n = point.clone().normalize()
      const h = land.sample(n).height
      point.setLength(RADIUS + h + 0.217)
      b.at(point, n, c.frame(FORD + d).ahead)
      const r = 0.636 + 0.461 * Math.abs(Math.cos(j * 1.92 + side))
      b.rock(j % 3 ? '#898492' : '#64718a', [0, 0.136, 0], [r, r * 0.87, r * 1.14], [0.154, j * 2, 0.22])
      b.rock('#c4b39e', [0.68, 0.1, -0.711], [r * 0.42, r * 0.48, r * 0.61], [0.34, j, 0.17])
      land.shade(n, r * 1.5)
    }
  }
  root.add(b.mesh())
  return root
}

export function onFord(c: Circuit, s: number) {
  return c.index === 3 && Math.abs((s % c.length) - FORD) < 5.3
}

export function spray(
  fx: RaceEffects,
  p: Vector3,
  up: Vector3,
  right: Vector3,
  heading: Vector3,
  side: number,
  speed: number,
) {
  const strength = Math.min(1, speed / 23)
  const rnd = Math.random
  for (let i = 0; i < 3; i++) {
    const origin = p.clone().addScaledVector(heading, i ? 2.84 : 0)
    const velocity = right
      .clone()
      .multiplyScalar(side * (4 + 10 * rnd()) * strength)
      .addScaledVector(up, (3 + rnd() * 7) * strength)
      .addScaledVector(heading, -2 - rnd() * 5)
    if (i === 0) fx.dust.emit(origin, velocity, '#99ebff', 1.22, 0.39, 27)
    else
      fx.spark.emit(
        origin,
        velocity,
        i === 1 ? '#f5ffff' : '#69dfff',
        0.39 + 0.643 * rnd(),
        0.36 + 0.14 * rnd(),
        31,
      )
  }
}
