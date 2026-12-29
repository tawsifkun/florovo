import * as T from 'three'
import parts from './bramble.json'
import { snowAt } from './world/layout'

// Blender mesh batches. Each vertex stores little-endian signed XYZ in
// ten-thousandths of a model unit, followed by three sRGB bytes.
function geometry([vertices, triangles]: string[]) {
  const decode = (s: string) => new DataView(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer)
  const v = decode(vertices), t = decode(triangles)
  const positions = new Float32Array(v.byteLength / 3), colours = new Float32Array(positions.length)
  const indices = new Uint16Array(t.byteLength / 2)
  const tint = new T.Color()
  for (let i = 0; i < v.byteLength; i += 9) {
    for (let k = 0; k < 3; k++) positions[i/3+k] = v.getInt16(i+k*2, true) / 10000
    tint.setRGB(v.getUint8(i+6)/255, v.getUint8(i+7)/255, v.getUint8(i+8)/255, T.SRGBColorSpace)
    tint.toArray(colours, i/3)
  }
  for (let i = 0; i < indices.length; i++) indices[i] = t.getUint16(i*2, true)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(positions, 3))
  g.setAttribute('color', new T.BufferAttribute(colours, 3))
  g.setIndex(new T.BufferAttribute(indices, 1))
  g.computeVertexNormals()
  return g
}

export function bramble() {
  const fox = new T.Group()
  const coat = new T.MeshStandardMaterial({ vertexColors:true, roughness:.83 })
  // Keep the coat readable in the shade behind the houses.
  coat.color.setRGB(1.65,1.48,1.3)
  const mesh = (name: keyof typeof parts) => {
    const m = new T.Mesh(geometry(parts[name]),coat)
    m.castShadow = m.receiveShadow = true
    return m
  }
  const body = mesh('Cinnamon'), head = mesh('Bramble')
  const asleep = mesh('Dreaming'), curious = mesh('Curious')
  head.add(asleep,curious)
  const drift = new T.Mesh(new T.SphereGeometry(1,20,10),new T.MeshStandardMaterial({color:0xe6efff}))
  drift.scale.set(1.92,.64,1.61)
  drift.position.set(-.1,-.49,.14)
  drift.receiveShadow = true
  fox.add(body,head,drift)
  fox.userData.action = 'wake'
  fox.scale.setScalar(.202)
  fox.position.set(-.64,snowAt(-.64,-2.34)-.022,-2.34)
  fox.rotation.set(0,-2.84,0)
  // The snow falls away toward the rim of the bowl.
  const tilt = Math.atan((snowAt(-.64,-2.17)-snowAt(-.64,-2.51))/.34)
  fox.rotateX(tilt*.46)
  function pose(time:number, awake:number, calm:boolean) {
    const breathe = calm ? 0 : .023*Math.sin(time*2.4)
    body.scale.y = 1+breathe
    head.position.set(.46,1.305+breathe+.205*awake,.23-.05*awake)
    head.rotation.set(-.245-.23*awake,.12+(calm ? 0 : awake*.38*Math.sin(time*2)), -.13+.19*awake)
    curious.visible = awake>.37 && (calm || Math.cos(time*3.4)<.986)
    asleep.visible = !curious.visible
  }
  pose(0,0,true)
  return {fox,pose,dispose(){
    for(const m of [body,head,asleep,curious]) m.geometry.dispose()
    drift.geometry.dispose()
    drift.material.dispose()
    coat.dispose()
  }}
}
