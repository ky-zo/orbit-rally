import { MathUtils, Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { mix, smooth } from '../../shared/data.ts'
import type { Circuit } from '../../shared/circuit.ts'
import { distanceFor, type World } from '../render/world.ts'

const lens = 2 * Math.tan(Math.PI / 10)
const rad = MathUtils.degToRad

// Stage traffic for scale. The convoy crosses itself on the bridges and
// divides into two groups of three when the road forks.
export function blocking(c: Circuit, t: number) {
  const crossing = c.crossings[0]
  const speed = [22, 26, 28, 24, 23, 27, 32, 29, 24, 30][c.index]
  if (c.index >= 5)
    return { s: c.length * [0.31, 0.066, 0.79, 0.54, 0.17][c.index - 5] + (t - 2.44) * speed, speed }
  switch (c.index) {
    case 0:
      return { s: crossing.under + (t - 3.14) * speed, other: crossing.over + (t - 3.43) * speed, speed }
    case 1:
      return { s: c.forks[0].boost + (t - 0.62) * speed, speed, other: crossing.under + (t - 1.54) * speed }
    case 2:
      return { s: c.forks[0].boost + (t - 4.02) * speed, speed }
    case 3:
      return { s: crossing.over + (t - 1.19) * speed, other: crossing.under + (t - 1.3) * speed, speed }
    default:
      return { s: c.jumps[0] + (t - 4.28) * speed, speed }
  }
}

export class Director {
  constructor(private camera: PerspectiveCamera) {}
  // Position by longitude and latitude, not by the racing line. The ratio
  // specifies the diameter of the island in screen heights. The camera never
  // follows a car except for a single roadside insert on the opening course.
  private orbit(world: World, lon: number, lat: number, roll: number, ratio: number, x: number, y: number) {
    const ar = this.camera.aspect
    const distance = distanceFor(ratio * Math.min(1, ar))
    this.camera.position.z = distance
    world.group.rotation.set(rad(lat), rad(-lon), rad(roll), 'ZXY')
    world.group.position.set(x * lens * distance * Math.min(ar, 2), y * lens * distance, 0)
  }
  private sunshine(world: World, s: number, t: number) {
    const ar = this.camera.aspect
    if (t >= 4.19) {
      const c = world.c
      const mark = c.crossings[0].under + 28
      const eye = c.position(mark, -7.08, 2.35)
      const target = c.position(s, -0.34, 1.29)
      const back = eye.clone().sub(target).normalize()
      const right = new Vector3().crossVectors(c.frame(mark).n, back).normalize()
      const up = new Vector3().crossVectors(back, right)
      const pose = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, up, back)).invert()
      world.group.quaternion.copy(pose)
      world.group.position.copy(target).applyQuaternion(pose).negate()
      this.camera.position.z = eye.distanceTo(target)
      this.camera.zoom = 0.683 * Math.min(1, ar / 1.13)
      this.camera.updateProjectionMatrix()
      return
    }
    const enter = smooth(-1.66, 0.07, t)
    const over = smooth(2.08, 4.21, t)
    const narrow = ar < 1
    const slide = smooth(1.36, 3.16, t)
    const x = narrow ? 0 : 0.188 * enter * (1 - slide)
    const y = mix(-0.92, narrow ? -0.122 : -0.012, enter) - over * 0.144
    const wide = narrow ? 0.706 : Math.min(0.688, 0.422 * ar)
    this.orbit(
      world,
      30 + 14.4 * t,
      -31 + 5 * Math.sin(1.28 * t) + 11 * (1 - enter),
      8 - 3 * Math.sin(t) - 19 * over,
      mix(wide, 1.553, over) * (0.68 + 0.32 * enter),
      x,
      y,
    )
  }
  direct(world: World, s: number, t: number) {
    if (this.camera.zoom !== 1 && (world.index !== 0 || t < 4.19)) this.reset()
    const narrow = this.camera.aspect < 1
    const drift = narrow ? 0.38 : 1
    if (world.index >= 5) {
      const move = smooth(0, 5, t)
      const wave = Math.sin(Math.PI * move)
      switch (world.index) {
        case 5: {
          const enter = smooth(-1.65, 0.12, t),
            fly = smooth(2.12, 4.95, t)
          this.orbit(
            world,
            30 + 12 * t,
            -17 + 6 * Math.sin(t),
            -9 + 7 * t,
            mix(0.68, 1.32, fly) * (0.64 + 0.36 * enter),
            narrow ? 0 : 0.184 * enter * (1 - fly),
            mix(-0.92, narrow ? -0.12 : -0.01, enter) - 0.02 * fly,
          )
          break
        }
        case 6:
          this.orbit(
            world,
            -83 + 22 * t,
            7 - 19 * wave,
            27 - 9.5 * t,
            mix(1.39, 0.698, smooth(0.2, 2.23, t)),
            -0.105 * drift * move,
            -0.09 * (1 - move),
          )
          break
        case 7:
          this.orbit(
            world,
            30 - 24 * t,
            18 - 28 * wave,
            -11 + 39 * move,
            0.716 + 0.59 * smooth(2.14, 5, t),
            drift * 0.13 * Math.cos(0.81 * t),
            -0.04,
          )
          break
        case 8:
          this.orbit(
            world,
            -93 + 20 * t,
            -12 + 12 * wave,
            -33 + 47 * move,
            1.41 - 0.74 * smooth(0.26, 2.55, t),
            -0.092 * drift * wave,
            -0.05 * (1 - move),
          )
          break
        case 9:
          this.orbit(
            world,
            -138 + 23 * t,
            12 * Math.cos(0.9 * t),
            21 - 11.1 * t,
            0.689 + 0.664 * smooth(2.37, 4.9, t),
            0.11 * drift * (1 - wave),
            0.042 * wave,
          )
          break
      }
      return
    }
    switch (world.index) {
      case 0:
        return this.sunshine(world, s, t)
      case 1: {
        // Bank over the turbines. Pull away in a long climbing turn to
        // reveal the iron arch and the beaches on the other hemisphere.
        const climb = smooth(0.42, 2.53, t)
        this.orbit(
          world,
          -149 + t * 29,
          -4 - 21 * Math.sin(0.99 * t),
          37 - 11.9 * t,
          mix(1.512, 0.655, climb),
          drift * climb * 0.114 * Math.cos(t),
          -0.074 * (1 - climb),
        )
        return
      }
      case 2: {
        // Cross the equator from the flower bridge to the mushroom fork.
        const rise = smooth(0.56, 4.67, t)
        const dive = smooth(2.52, 4.97, t)
        this.orbit(
          world,
          -19 + 24 * t,
          -34 + 76 * rise,
          -28 + 68 * rise,
          mix(0.695, 1.54, dive),
          drift * 0.11 * Math.sin(t * 1.03) * (1 - dive),
          0.061 * Math.cos(1.4 * t),
        )
        return
      }
      case 3: {
        // Look across the timber trestle at sunset, rising past the stone
        // portal and around the back of the island to see the bay.
        const pull = smooth(0.14, 2.39, t)
        this.orbit(
          world,
          65 + t * 32,
          -8 - 20 * Math.sin(t * 0.7),
          -28 + 57 * pull,
          mix(1.36, 0.707, pull),
          drift * 0.14 * Math.sin(t * 0.947),
          -0.14 * (1 - pull),
        )
        return
      }
      case 4: {
        // Drift from the dark side into the equatorial arc of neon gates.
        const glide = smooth(2.54, 5.03, t)
        this.orbit(
          world,
          -39 + t * 26,
          18 * Math.cos(t * 0.78) - 1.44 * glide,
          15 * Math.cos(0.94 * t) + 31 * glide,
          mix(0.667, 1.477, glide),
          drift * (0.17 - 0.052 * t),
          -0.018 + glide * 0.041,
        )
      }
    }
  }
  reset() {
    if (this.camera.zoom === 1) return
    this.camera.zoom = 1
    this.camera.updateProjectionMatrix()
  }
}
