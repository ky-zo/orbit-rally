import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three'
import { SLOTS, clamp } from '../../shared/data.ts'
import type { Circuit } from '../../shared/circuit.ts'
import type { VehicleState } from '../../shared/race.ts'

interface Footprint {
  left: Vector3
  right: Vector3
  s: number
}

/** Both rear tires trace the actual ribbon, including camber and jumps. */
export class Trails {
  private limit = 2240
  private vertices = new Float32Array(this.limit * 18)
  private born = new Float32Array(this.limit * 6)
  private mark = new Float32Array(this.limit * 6)
  private geo = new BufferGeometry()
  private index = 0
  private held = 0
  private prior: (Footprint | undefined)[] = new Array(SLOTS * 2)
  private time = { value: 0 }
  private material = new ShaderMaterial({
    uniforms: { clock: this.time },
    vertexShader: `
      attribute float born;
      attribute float mark;
      uniform float clock;
      varying float opacity;
      void main() {
        opacity=mark*(1.-smoothstep(1.79,6.8,clock-born));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying float opacity;
      void main() {
        gl_FragColor=vec4(.012,.015,.021,opacity);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  })
  constructor(group: Group) {
    for (const [key, arr, n] of [
      ['position', this.vertices, 3],
      ['born', this.born, 1],
      ['mark', this.mark, 1],
    ] as const)
      this.geo.setAttribute(key, new BufferAttribute(arr, n).setUsage(DynamicDrawUsage))
    this.geo.setDrawRange(0, 0)
    const mesh = new Mesh(this.geo, this.material)
    mesh.frustumCulled = false
    mesh.renderOrder = 1
    group.add(mesh)
  }
  reset() {
    this.prior.fill(undefined)
    this.index = this.held = 0
    this.geo.setDrawRange(0, 0)
  }
  private stroke(from: Footprint, to: Footprint, opacity: number) {
    const p = this.index * 6
    const verts = [from.left, from.right, to.left, from.right, to.right, to.left]
    for (let i = 0; i < 6; i++) {
      verts[i].toArray(this.vertices, (p + i) * 3)
      this.born[p + i] = this.time.value
      this.mark[p + i] = opacity
    }
    this.index = (this.index + 1) % this.limit
    this.held = Math.min(this.held + 1, this.limit)
  }
  update(c: Circuit, cars: VehicleState[], dt: number) {
    this.time.value += dt
    const before = this.index
    const grit = c.index === 2 || c.index === 3
    for (let i = 0; i < cars.length; i++) {
      const v = cars[i]
      const sliding = v.slide || Math.abs(v.slip) > 2.25 || v.hit > 0.25
      if (
        v.offRoad > 0 ||
        v.roam ||
        v.air > 0.043 ||
        v.recovery > 0 ||
        v.speed < 4 ||
        v.finished ||
        (!sliding && !grit)
      ) {
        this.prior[2 * i] = this.prior[2 * i + 1] = undefined
        continue
      }
      const metric = clamp(1 - c.curvature(v.s) * v.x, 0.548, 1.51)
      const cos = Math.cos(v.yaw),
        sin = Math.sin(v.yaw)
      for (let tire = 0; tire < 2; tire++) {
        const id = 2 * i + tire
        const last = this.prior[id]
        if (last && Math.abs(v.s - last.s) < 0.324) continue
        const side = tire === 0 ? -1.215 : 1.215
        const s = v.s + (-1.54 * cos - side * sin) / metric
        const x = v.x - 1.54 * sin + side * cos
        const width = grit ? 0.182 : 0.148
        const arm = c.forkAt(s)
        const outside = (arm?.outer ?? c.gate) - 0.095
        const lo = arm && v.x > 0 ? arm.inner + 0.095 : -outside
        const hi = arm && v.x < 0 ? -arm.inner - 0.095 : outside
        const next = {
          left: c.position(s, clamp(x - width, lo, hi), 0.039),
          right: c.position(s, clamp(x + width, lo, hi), 0.039),
          s: v.s,
        }
        if (last && last.left.distanceToSquared(next.left) < 10.5)
          this.stroke(last, next, sliding ? 0.464 : 0.128)
        this.prior[id] = next
      }
    }
    if (before !== this.index) {
      for (const attr of Object.values(this.geo.attributes)) attr.needsUpdate = true
      this.geo.setDrawRange(0, this.held * 6)
    }
  }
}
