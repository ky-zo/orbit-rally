import { Matrix4, Quaternion, Vector3 } from 'three'
import { mod } from '../../shared/data.ts'
import type { Circuit } from '../../shared/circuit.ts'

/**
 * Move the ground underneath a steady overhead camera. Average the road over
 * an entire bend so that cars can cross the screen through a switchback.
 * Parallel transport the screen axes along the sphere. The road heading is
 * used once on the grid and has no influence on roll during a lap.
 */
export class SteadyCamera {
  private center = new Vector3()
  private target = new Vector3()
  private move = new Quaternion()
  private right = new Vector3()
  private up = new Vector3()
  private matrix = new Matrix4()
  private rotation = new Quaternion()
  private track?: Circuit

  reset() {
    this.track = undefined
  }

  step(c: Circuit, distance: number, dt: number, surface?: Vector3) {
    this.target.set(0, 0, 0)
    if (surface) this.target.copy(surface)
    else
      for (let i = -8; i <= 8; i++) {
        const a = mod((distance + 8 + i * 5) / c.step, c.size)
        const j = Math.floor(a),
          f = a - j
        const weight = Math.exp(-0.5 * (i / 4) ** 2)
        this.target.addScaledVector(c.samples[j].n, weight * (1 - f))
        this.target.addScaledVector(c.samples[(j + 1) % c.size].n, weight * f)
      }
    this.target.normalize()
    if (this.track !== c) {
      this.track = c
      this.center.copy(this.target)
      this.up.copy(c.frame(0).ahead).projectOnPlane(this.center).normalize()
      this.right.crossVectors(this.up, this.center)
      this.rotation.setFromRotationMatrix(this.matrix.makeBasis(this.right, this.up, this.center)).invert()
    } else {
      this.target.lerp(this.center, Math.exp(-dt * 3.95)).normalize()
      this.move.setFromUnitVectors(this.target, this.center)
      this.rotation.multiply(this.move).normalize()
      this.center.copy(this.target)
    }
    return this.rotation
  }
}
