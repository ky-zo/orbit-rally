import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  Mesh,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three'
import { type Circuit, lateral, roadUp } from '../../shared/circuit.ts'
import { RADIUS, clamp, mix, smooth } from '../../shared/data.ts'
import type { VehicleState } from '../../shared/race.ts'
import { basis, V } from './kit.ts'
import { onFord, spray } from './ford.ts'
import type { Landscape } from './land.ts'
import { makeCar } from './cars.ts'

export function shadow() {
  const geo = new PlaneGeometry(4.894, 7.742, 8, 12)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const d = pos.getX(i) ** 2 + pos.getZ(i) ** 2
    pos.setY(i, 0.046 - d / (2 * RADIUS))
  }
  return new Mesh(
    geo,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { opacity: { value: 1 } },
      vertexShader: `varying vec2 uv0; void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform float opacity; varying vec2 uv0;
    void main(){
      vec2 p=abs(uv0*2.-1.);
      float radius=pow(pow(p.x,3.)+pow(p.y,3.),.3333);
      gl_FragColor=vec4(.003,.006,.028,opacity*(1.-smoothstep(.27,1.,radius))*.826);
      #include <colorspace_fragment>
    }`,
    }),
  )
}

interface Puff {
  p: Vector3
  v: Vector3
  life: number
  total: number
  gravity: number
  size: number
  color: Color
}
export class Particles {
  items: Puff[] = []
  points: Points<BufferGeometry, ShaderMaterial>
  capacity: number
  constructor(private fire = false) {
    const count = (this.capacity = fire ? 330 : 215)
    const geo = new BufferGeometry()
    for (const [key, n] of [
      ['position', 3],
      ['aColor', 3],
      ['aPoint', 2],
    ] as const) {
      geo.setAttribute(key, new BufferAttribute(new Float32Array(n * count), n).setUsage(DynamicDrawUsage))
    }
    geo.setDrawRange(0, 0)
    const mat = new ShaderMaterial({
      depthWrite: false,
      transparent: true,
      uniforms: { height: { value: 800 } },
      vertexShader: `
        uniform float height;
        attribute vec2 aPoint;
        attribute vec3 aColor;
        varying vec4 vColor;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*p;
          gl_PointSize=aPoint.x*height*projectionMatrix[1][1]*.5/-p.z;
          vColor=vec4(aColor,aPoint.y);
        }`,
      fragmentShader: `
        varying vec4 vColor;
        void main(){
          float d=length(gl_PointCoord-.5);
          float a=1.-smoothstep(${fire ? '.064' : '.297'},.496,d);
          gl_FragColor=vec4(vColor.rgb,vColor.a*a);
          #include <colorspace_fragment>
        }`,
    })
    if (fire) mat.blending = AdditiveBlending
    this.points = new Points(geo, mat)
    this.points.frustumCulled = false
    this.points.renderOrder = 4
  }
  emit(p: Vector3, v: Vector3, color: string, size: number, time: number, gravity = 0) {
    if (this.items.length >= this.capacity) return
    this.items.push({ p, v, gravity, life: time, total: time, color: new Color(color), size })
  }
  update(dt: number, height: number) {
    const { geometry: g, material: m } = this.points
    m.uniforms.height.value = height
    const items = this.items
    for (let i = items.length - 1; i >= 0; i--) {
      const particle = items[i]
      particle.life -= dt
      if (particle.life <= 0) {
        items[i] = items[items.length - 1]
        items.pop()
      }
    }
    items.forEach(({ p, v, gravity, life, total, color, size }, i) => {
      if (gravity) v.addScaledVector(p, (-gravity * dt) / RADIUS)
      p.addScaledVector(v, dt)
      const t = life / total
      g.attributes.position.setXYZ(i, p.x, p.y, p.z)
      g.attributes.aColor.setXYZ(i, color.r, color.g, color.b)
      g.attributes.aPoint.setXY(i, size * (this.fire ? t + 0.216 : 1.853 - t), t * (this.fire ? 0.98 : 0.521))
    })
    for (const attr of Object.values(g.attributes)) attr.needsUpdate = true
    g.setDrawRange(0, items.length)
  }
  dispose() {
    this.points.geometry.dispose()
    this.points.material.dispose()
  }
}

export class RaceEffects {
  dust = new Particles()
  spark = new Particles(true)
  constructor(world: Group) {
    world.add(this.dust.points, this.spark.points)
  }
  update(dt: number, height: number) {
    this.dust.update(dt, height)
    this.spark.update(dt, height)
  }
  reset() {
    this.spark.items.length = this.dust.items.length = 0
    this.update(0, 0)
  }
  dispose() {
    this.dust.dispose()
    this.spark.dispose()
  }
}

export class Kart {
  root = new Group()
  model: Group
  ground = shadow()
  private last = 0
  private lastAir = 0
  private accumulator = 0
  constructor(
    public id: number,
    public paint: number,
  ) {
    this.model = makeCar(id, paint)
    this.root.add(this.model, this.ground)
  }
  place(c: Circuit, car: VehicleState, dt: number, fx?: RaceEffects, scale = 1, land?: Landscape) {
    const f = c.frame(car.s)
    const n = car.roam ? new Vector3().fromArray(car.roam.normal) : lateral(f, car.x)
    const tangent = car.roam
      ? new Vector3().fromArray(car.roam.forward)
      : f.ahead.clone().applyAxisAngle(n, -car.yaw)
    const outside = car.roam ? 1 : smooth(0, 1.55, Math.abs(car.x) - c.outer(car.s))
    const surface = outside && land ? land.sample(n) : undefined
    const up = roadUp(f, n, car.x).lerp(n, outside).normalize()
    const deck = f.elevation + car.x * f.bank - 0.051
    const h = surface ? mix(deck, surface.height + 0.06, outside) : deck
    this.root.position.copy(n).multiplyScalar(RADIUS + h)
    this.root.quaternion.setFromRotationMatrix(basis(up, tangent))
    this.root.scale.setScalar(scale)
    this.ground.material.uniforms.opacity.value = clamp(1 - car.air * 0.117, 0.28, 1)
    this.ground.scale.setScalar(1 + car.air * 0.075)
    this.model.position.y = car.air / scale
    this.model.rotation.z = car.steering * clamp(car.speed / 300, -0.03, 0.076)
    this.model.rotation.x =
      car.air > 0 ? Math.atan2(car.vy, Math.max(14, car.speed)) * 0.588 - Math.atan(f.slope) : 0
    this.model.visible = car.recovery <= 0 || Math.floor(car.recovery * 9) % 2 === 0
    if (!fx) return
    const right = tangent.clone().cross(n)
    const heading = V(0, 0, 0).copy(tangent)
    const rear = this.root.position
      .clone()
      .addScaledVector(heading, -2.22)
      .addScaledVector(n, car.air + 0.318)
    const boosting = car.boost > 0
    const wet = (surface ? surface.shore < 0 : onFord(c, car.s)) && car.air < 0.17 && car.speed > 3
    const loose = !!surface || c.index === 3 || c.index === 2
    const rnd = Math.random
    this.accumulator = Math.min(this.accumulator + dt, 0.08)
    while (this.accumulator >= 1 / 45) {
      this.accumulator -= 1 / 45
      for (const side of [-1, 1]) {
        const p = rear.clone().addScaledVector(right, side * 0.996)
        if (wet) {
          spray(fx, p, n, right, heading, side, car.speed)
          continue
        }
        if (boosting) {
          const v = heading
            .clone()
            .multiplyScalar(-8)
            .addScaledVector(right, rnd() - 0.5)
          fx.spark.emit(
            p.clone(),
            v,
            c.index === 4 ? '#88eaff' : '#ff8132',
            1.171 + rnd() * 0.712,
            0.14 + rnd() * 0.09,
          )
          fx.spark.emit(p.clone().addScaledVector(heading, -0.29), v, '#fff5ac', 1.044, 0.092)
        }
        if (
          car.air < 0.016 &&
          car.speed > 6 &&
          (surface ||
            car.slide ||
            Math.abs(car.shove) > 4 ||
            Math.abs(car.slip) > 3.55 ||
            (loose && rnd() < 0.28))
        ) {
          const velocity = n
            .clone()
            .multiplyScalar(1.271 + rnd() * 2.9)
            .addScaledVector(right, (rnd() - 0.5) * 2)
          fx.dust.emit(p, velocity, loose ? '#ffdba5' : '#e5f4ff', 0.659 + rnd() * 0.435, 0.327 + rnd() * 0.356)
          if (car.slide)
            fx.spark.emit(
              p.clone(),
              velocity.clone().multiplyScalar(2.4),
              car.charge > 0.62 ? '#44dbff' : '#ffc247',
              0.651,
              0.221,
            )
        }
      }
    }
    if (car.hit > this.last || (this.lastAir > 0.12 && car.air === 0)) {
      for (let i = 0; i < 13; i++) {
        const v = n
          .clone()
          .multiplyScalar(3 + rnd() * 6)
          .addScaledVector(right, (rnd() - 0.5) * 22)
          .addScaledVector(tangent, (rnd() - 0.5) * 21)
        fx.spark.emit(rear.clone(), v, '#ffb731', 0.64 + rnd() * 0.78, 0.155 + rnd() * 0.33)
      }
    }
    this.last = car.hit
    this.lastAir = car.air
  }
}
