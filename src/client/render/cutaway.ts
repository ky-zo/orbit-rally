import { Mesh, Vector4, type Vector3, type Object3D, type Material } from 'three'
import { RADIUS, smooth } from '../../shared/data.ts'
import { coverDistance } from './sections.ts'
import type { Circuit } from '../../shared/circuit.ts'

// Look through a small patch of roof above the driver. Uniform coordinates
// are in view space, so this also works from off-axis and in Chase mode.
// It leaves the shadow of the structure on the lower deck.
export class Cutaway {
  private focus = { value: new Vector4() }
  private floor = { value: 0 }

  aim(c: Circuit, s: number, point: Vector3, height: number, exploring = false) {
    const size = exploring ? 7 : 9.5 * (1 - smooth(10, 21, coverDistance(c, s)))
    this.focus.value.set(point.x, point.y, point.z, size)
    this.floor.value = RADIUS + height + (exploring ? 0.35 : 3.25)
  }

  reset() {
    this.focus.value.w = 0
  }

  attach(...roots: Object3D[]) {
    const materials = new Set<Material>()
    for (const root of roots)
      root.traverse((o) => {
        if (o instanceof Mesh)
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m)
      })
    for (const material of materials) {
      const base = material.onBeforeCompile
      const key = material.customProgramCacheKey()
      material.customProgramCacheKey = () => 'cutaway/' + key
      material.onBeforeCompile = (shader, renderer) => {
        base.call(material, shader, renderer)
        shader.uniforms.uSight = this.focus
        shader.uniforms.uFloor = this.floor
        shader.vertexShader =
          'varying vec4 vRoof;\n' +
          shader.vertexShader.replace(
            '#include <project_vertex>',
            `
          #include <project_vertex>
          vRoof = vec4(mvPosition.xyz, length(position));`,
          )
        shader.fragmentShader =
          'varying vec4 vRoof; uniform vec4 uSight; uniform float uFloor;\n' +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
          if (uSight.w > .01 && vRoof.w > uFloor && vRoof.z > uSight.z) {
            vec2 ray = vRoof.xy * (uSight.z / vRoof.z) - uSight.xy;
            float r = length(ray) / uSight.w;
            if (r < 1.) {
              float stipple = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
              if (stipple > smoothstep(.58,1.,r)) discard;
              outgoingLight += vec3(.22,.36,.51) * (1. - smoothstep(.01,.085,abs(r-.91)));
            }
          }
          #include <opaque_fragment>`,
          )
      }
    }
  }
}
