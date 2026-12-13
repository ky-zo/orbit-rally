import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DodecahedronGeometry,
  Euler,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Matrix3,
  Matrix4,
  Mesh,
  MeshPhongMaterial,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three'
import type { ColorRepresentation, Material, Object3D } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export type Ink = ColorRepresentation
export type Triple = [number, number, number]
export const TAU = Math.PI * 2
export const X = new Vector3(1, 0, 0),
  Y = new Vector3(0, 1, 0),
  Z = new Vector3(0, 0, 1)
export const V = (x: number, y: number, z: number) => new Vector3(x, y, z)
const geomCache = new Map<string, BufferGeometry>()
function geo(key: string, make: () => BufferGeometry) {
  if (!geomCache.has(key)) geomCache.set(key, make())
  return geomCache.get(key)!
}

export function basis(up: Vector3, forward?: Vector3) {
  const f = (forward ?? (Math.abs(up.y) > 0.97 ? Z : Y)).clone().projectOnPlane(up).normalize()
  return new Matrix4().makeBasis(f.clone().cross(up), up, f.negate())
}

const t = new Matrix4(),
  mat = new Matrix4(),
  normalMat = new Matrix3(),
  q = new Quaternion(),
  euler = new Euler()
const pos = new Vector3(),
  scale = new Vector3(),
  normal = new Vector3(),
  rgb = new Color()
const unit: Triple = [1, 1, 1],
  zero: Triple = [0, 0, 0]

/** Bake a collection of individually painted parts into a single indexed draw call. */
export class Batch {
  vertices: number[] = []
  normals: number[] = []
  colors: number[] = []
  indices: number[] = []
  root = new Matrix4()
  at(origin: Vector3, up: Vector3, front?: Vector3, size = 1) {
    this.root.copy(basis(up, front)).setPosition(origin).scale(scale.setScalar(size))
    return this
  }
  local(center: Triple, rot: Triple, size: number | Triple, paint: () => void) {
    const prev = this.root.clone()
    const s = typeof size === 'number' ? scale.setScalar(size) : scale.set(...size)
    this.root.multiply(t.compose(pos.set(...center), q.setFromEuler(euler.set(...rot, 'YXZ')), s))
    paint()
    this.root.copy(prev)
  }
  add(
    g: BufferGeometry,
    color: Ink,
    center: Triple,
    size: Triple,
    angles: Triple | Quaternion = zero,
    shade = 0,
  ) {
    const rot = angles instanceof Quaternion ? angles : q.setFromEuler(euler.set(...angles, 'YXZ'))
    t.compose(pos.set(...center), rot, scale.set(...size))
    mat.multiplyMatrices(this.root, t)
    normalMat.getNormalMatrix(mat)
    rgb.set(color)
    const p = g.attributes.position,
      n = g.attributes.normal,
      offset = this.vertices.length / 3
    for (let i = 0; i < p.count; i++) {
      pos.fromBufferAttribute(p, i)
      const amount = 1 - shade * (0.5 - pos.y)
      pos.applyMatrix4(mat)
      normal.fromBufferAttribute(n, i).applyNormalMatrix(normalMat)
      this.vertices.push(pos.x, pos.y, pos.z)
      this.normals.push(normal.x, normal.y, normal.z)
      this.colors.push(rgb.r * amount, rgb.g * amount, rgb.b * amount)
    }
    const index = g.index
    if (index) for (let i = 0; i < index.count; i++) this.indices.push(offset + index.array[i])
    else for (let i = 0; i < p.count; i++) this.indices.push(offset + i)
  }
  box(c: Ink, p: Triple, size: Triple, rot: Triple = zero, rounding = 0) {
    if (rounding === 0)
      this.add(
        geo('box', () => new BoxGeometry()),
        c,
        p,
        size,
        rot,
      )
    else {
      const g = geo('r' + size.join(',') + ':' + rounding, () => new RoundedBoxGeometry(...size, 1, rounding))
      this.add(g, c, p, unit, rot)
    }
  }
  ball(c: Ink, p: Triple, radii: Triple, rot: Triple = zero, seg = 10, shade = 0.14) {
    this.add(
      geo('o' + seg, () => new SphereGeometry(0.5, seg, Math.max(4, Math.round(seg * 0.65)))),
      c,
      p,
      [2 * radii[0], 2 * radii[1], 2 * radii[2]],
      rot,
      shade,
    )
  }
  rock(c: Ink, p: Triple, radii: Triple, rot: Triple = zero, detail = 0, shade = 0.3) {
    this.add(
      geo('d' + detail, () =>
        detail === 0 ? new DodecahedronGeometry(0.5) : new IcosahedronGeometry(0.5, detail - 1),
      ),
      c,
      p,
      [2 * radii[0], 2 * radii[1], 2 * radii[2]],
      rot,
      shade,
    )
  }
  cylinder(
    c: Ink,
    p: Triple,
    top: number,
    bottom: number,
    height: number,
    rot: Triple = zero,
    sides = 10,
    shade = 0.1,
  ) {
    const r = Math.max(top, bottom)
    const a = Math.round((top / r) * 100) / 100,
      b = Math.round((bottom / r) * 100) / 100
    this.add(
      geo('c' + [a, b, sides].join('/'), () => new CylinderGeometry(a, b, 1, sides)),
      c,
      p,
      [r, height, r],
      rot,
      shade,
    )
  }
  ring(c: Ink, p: Triple, radius: number, tube: number, rot: Triple = zero, sides = 28) {
    const ratio = Math.round((tube / radius) * 1000) / 1000
    this.add(
      geo('t' + ratio + ':' + sides, () => new TorusGeometry(1, ratio, 6, sides)),
      c,
      p,
      [radius, radius, radius],
      rot,
    )
  }
  rod(c: Ink, from: Triple, to: Triple, r: number, sides = 6) {
    const dir = V(...to).sub(V(...from))
    const center = V(...from).lerp(V(...to), 0.5)
    const h = dir.length()
    this.add(
      geo('rod' + sides, () => new CylinderGeometry(1, 1, 1, sides)),
      c,
      center.toArray() as Triple,
      [r, h, r],
      new Quaternion().setFromUnitVectors(Y, dir.normalize()),
    )
  }
  /** A continuous collar with a rectangular cross-section, used for automotive glass and panels. */
  shell(c: Ink, rows: Array<[number, number, number, number, number]>, cut = 0.2) {
    const g = new BufferGeometry(),
      arr: number[] = []
    const rings = rows.map(([y, w, d, x, z]) => {
      const a = w * 0.5,
        b = d * 0.5,
        k = Math.min(a, b) * cut
      return [
        [-a + k, -b],
        [a - k, -b],
        [a, -b + k],
        [a, b - k],
        [a - k, b],
        [-a + k, b],
        [-a, b - k],
        [-a, -b + k],
      ].map(([i, j]) => [x + i, y, z + j])
    })
    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i]
      for (let j = 0; j < 8; j++) {
        const a = ring[j],
          b = ring[(j + 1) % 8]
        if (i === 0) arr.push(...a, ...b, rows[i][3], rows[i][0], rows[i][4])
        if (i === rings.length - 1) arr.push(...b, ...a, rows[i][3], rows[i][0], rows[i][4])
        else {
          const d = rings[i + 1][j],
            e = rings[i + 1][(j + 1) % 8]
          arr.push(...a, ...d, ...e, ...e, ...b, ...a)
        }
      }
    }
    g.setAttribute('position', new Float32BufferAttribute(arr, 3))
    g.computeVertexNormals()
    this.add(g, c, zero, unit)
  }
  geo() {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(this.vertices, 3))
    g.setAttribute('normal', new Float32BufferAttribute(this.normals, 3))
    g.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    g.setIndex(this.indices)
    this.clear()
    return g
  }
  clear() {
    this.vertices = []
    this.normals = []
    this.colors = []
    this.indices = []
  }
  mesh(material: Material = paintMaterial(), cast = true) {
    const mesh = new Mesh(this.geo(), material)
    mesh.castShadow = cast
    mesh.receiveShadow = true
    return mesh
  }
}

export function paintMaterial(gloss = false) {
  return new MeshPhongMaterial({
    color: 0xffffff,
    vertexColors: true,
    specular: gloss ? 0x727580 : 0x181c22,
    shininess: gloss ? 48 : 12,
  })
}

// Races and flyovers need the same geometry immediately, even if a menu
// preview has only been partially built.
export function finishBuild<T>(steps: Generator<void, T>): T {
  let step = steps.next()
  while (!step.done) step = steps.next()
  return step.value
}

export function disposeObject(obj: Object3D) {
  const materials = new Set<Material>()
  obj.traverse((o) => {
    if (o instanceof Mesh) {
      o.geometry.dispose()
      const all: Material[] = Array.isArray(o.material) ? o.material : [o.material]
      for (const mat of all) materials.add(mat)
    }
  })
  materials.forEach((m) => {
    if ('map' in m && m.map && !m.userData.keepMap) (m as MeshPhongMaterial).map?.dispose()
    m.dispose()
  })
  obj.removeFromParent()
}
