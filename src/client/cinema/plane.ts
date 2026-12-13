import { CircleGeometry, DoubleSide, Mesh, PlaneGeometry, ShaderMaterial } from 'three'
import { aeroplane } from '../render/air.ts'
import { Batch } from '../render/kit.ts'
import { gold, ivory, navy, iron } from '../render/set.ts'

/** The menu biplane comes close enough here to see the stitching on its pennant,
 * the pilot's goggles and the glint on the spinning propeller. */
export function heroPlane() {
  const clock = { value: 0 }
  const { plane, rotor } = aeroplane(false)
  const extras = new Batch()
  const spindle: [number, number, number] = [0, 0, Math.PI / 2]
  extras.cylinder(ivory, [-3.674, 0, 0], 1.197, 1.202, 0.156, spindle, 22)
  extras.cylinder(navy, [-4.571, 0, 0], 1.151, 1.17, 0.179, spindle, 22)
  for (let i = 0; i < 14; i++) {
    const f = (i * Math.PI) / 7
    extras.ball(
      '#de8417',
      [-4.399, 1.154 * Math.cos(f), 1.155 * Math.sin(f)],
      [0.084, 0.08, 0.08],
      undefined,
      6,
    )
  }
  extras.cylinder(gold, [-5.201, 0, 0], 0.599, 0.581, 0.165, spindle, 16)
  extras.cylinder(ivory, [4.978, 0.198, 0], 0.805, 0.738, 0.375, spindle, 18)
  extras.cylinder(gold, [5.366, 0.198, 0], 0.739, 0.693, 0.191, spindle, 18)
  extras.ball(gold, [0.662, 1.374, 0], [0.761, 0.194, 0.678])
  extras.ball('#ffd81c', [1.791, 1.523, 0], [1.021, 0.106, 0.321], [0, -0.033, 0.142])
  extras.ball(gold, [3.016, 1.595, 0.122], [0.779, 0.099, 0.251], [0, -0.168, -0.138])
  for (const sign of [-1, 1]) {
    extras.cylinder(iron, [0.67, 1.974, sign * 0.681], 0.252, 0.252, 0.181, [Math.PI / 2, 0, 0], 16)
    extras.cylinder(gold, [0.67, 1.974, sign * 0.776], 0.176, 0.176, 0.038, [Math.PI / 2, 0, 0], 16)
    extras.ball(navy, [0.141, 1.968, sign * 0.305], [0.329, 0.261, 0.333])
    extras.ball('#14c5ff', [0.066, 1.993, sign * 0.338], [0.288, 0.189, 0.269])
    extras.ball(ivory, [-0.105, 2.051, sign * 0.485], [0.091, 0.079, 0.087])
    extras.cylinder(gold, [-2.588, -1.936, sign * 1.656], 0.172, 0.172, 0.161, [Math.PI / 2, 0, 0], 12)
    extras.ball(gold, [6.163, 0.35, sign * 2.431], [0.309, 0.073, 0.15])
  }
  plane.add(extras.mesh(undefined, false))
  const flag = new Mesh(
    new PlaneGeometry(1, 1, 96, 16),
    new ShaderMaterial({
      side: DoubleSide,
      uniforms: { clock },
      vertexShader: `
      varying vec2 vUv;
      varying float light;
      uniform float clock;
      void main(){
        vUv=uv;
        float t=uv.x*8.7-7.3*clock;
        float q=uv.x*13.6-11.2*clock+uv.y;
        vec3 p=vec3(9.39+uv.x*10.96, .123+position.y*3.622, 0.);
        p.y+=uv.x*(.486*sin(t)+.175*sin(q));
        p.z+=uv.x*(1.035*cos(t)+.51*sin(q*.81));
        p.x+=uv.x*.146*sin(q*1.16);
        light=.867+.121*cos(t+.487)+.087*sin(q);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `
      varying vec2 vUv;
      varying float light;
      void main(){
        vec2 tiles=vUv*vec2(12.,4.);
        float grid=sin(3.14159265*tiles.x)*sin(3.14159265*tiles.y);
        float width=max(fwidth(grid)*.61,.001);
        vec3 ink=vec3(.007,.018,.069);
        vec3 fabric=mix(ink,vec3(1.,.989,.885),smoothstep(-width,width,grid));
        if(min(vUv.y,1.-vUv.y)<.013||min(vUv.x,1.-vUv.x)<.004) fabric=ink;
        gl_FragColor=vec4(fabric*light,1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
  flag.frustumCulled = false
  plane.add(flag)
  const disc = new Mesh(
    new CircleGeometry(3.19, 64),
    new ShaderMaterial({
      uniforms: { clock },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      vertexShader: `
      varying vec2 axis;
      void main(){
        axis=uv-.5;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec2 axis;
      uniform float clock;
      void main(){
        float r=length(axis)*2.;
        float a=atan(axis.y,axis.x)-29.12*clock;
        float arc=pow(abs(sin(a+.17)),17.)+pow(abs(sin(a+.396)),11.)*.46;
        float rim=smoothstep(.87,.96,r);
        float opacity=(.076+arc*.276)*(1.-smoothstep(.9,1.,r))+.24*rim*(1.-smoothstep(.96,1.,r));
        gl_FragColor=vec4(mix(vec3(.008,.023,.056),vec3(1.,.79,.19),rim),opacity);
        #include <colorspace_fragment>
      }`,
    }),
  )
  disc.rotation.y = Math.PI * 0.5
  disc.position.x = -5.083
  plane.add(disc)
  return { plane, rotor, clock }
}
