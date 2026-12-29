import { bramble } from './bramble'
import * as T from 'three'
import { playNight } from '../sound'
import { EXTRA, snowAt, TREES } from './world/layout'
import type { Town } from './types'
import type { Puffs } from './snowfall'

/** All distances are town units. The tap ray uses the same camera as the orbit controls. */
export function playful(scene: T.Scene, camera: T.PerspectiveCamera, calm: boolean, puffs: Puffs) {
  const root = new T.Group()
  scene.add(root)
  const sphere = new T.SphereGeometry(1, 12, 8)
  const white = new T.MeshStandardMaterial({ color: '#fff3dc' })
  const animal = bramble()
  const { fox } = animal
  root.add(fox)
  function part(parent: T.Group, mat: T.Material, x:number,y:number,z:number, a:number,b:number,c:number, geo:T.BufferGeometry=sphere) {
    const mesh = new T.Mesh(geo,mat)
    mesh.position.set(x,y,z)
    mesh.scale.set(a,b,c)
    parent.add(mesh)
    return mesh
  }
  const ball = part(root,white,0,0,0,.086,.086,.086)
  ball.visible = false
  const vapour = Array.from({length:7}, () => {
    const mat = new T.MeshBasicMaterial({color:0xf4faff, transparent:true, opacity:0, depthWrite:false})
    const puff = part(root,mat,0,0,0,1,1,1)
    puff.visible = false
    return {mat,puff}
  })
  const to = new T.Vector3(EXTRA.x,snowAt(EXTRA.x,EXTRA.z)+.24,EXTRA.z)
  const from = new T.Vector3(), ray = new T.Raycaster()
  let until = -1, awake = 0, throwAt = -10, landed = true
  function tap(town: Town, x:number, y:number, clock:number) {
    ray.setFromCamera(new T.Vector2(x,y),camera)
    const hit = ray.intersectObjects([town.group,fox],true).find(({object:o}) =>
      o instanceof T.Mesh && o.visible && o.material.visible && !o.material.transparent)
    // The flame is translucent. Give it a finger-sized target, respecting nearer objects.
    const fire = town.group.children.find(child => child.visible && child.userData.action === 'fire')
    const onFire = fire && ray.ray.distanceToPoint(to) <= .32 &&
      (!hit || hit.distance + .32 >= ray.ray.origin.distanceTo(to))
    for (let o:T.Object3D|null=(onFire ? fire : hit?.object) ?? null;o;o=o.parent) {
      if (o.userData.action === 'bell') {
        town.toll()
        playNight('bell')
        return true
      }
      if (o.userData.action === 'wake') {
        until = clock + 4.5
        playNight('glitter',{gain:.36})
        return true
      }
      if (o.userData.tree !== undefined) {
        const tree = TREES[o.userData.tree as number]!
        o.userData.shaken = clock
        playNight('dig',{gain:.7})
        if (!calm) {
          for (const dir of [-1,0,1]) {
            puffs.snow(new T.Vector3(tree.x+dir*.12,snowAt(tree.x,tree.z)+tree.size*(.8-dir*.21),tree.z+.07),.68)
          }
        }
        return true
      }
      if (o.userData.action === 'fire') {
        if (clock - throwAt < .6) return true
        from.copy(camera.position).sub(to).normalize().multiplyScalar(2.2).add(to)
        from.y = to.y + .4
        from.addScaledVector(new T.Vector3().setFromMatrixColumn(camera.matrixWorld,0),.95)
        throwAt = clock
        landed = false
        playNight('lift',{gain:.55})
        return true
      }
    }
    return false
  }
  return { tap,
    step(time:number,dt:number,active:boolean) {
      root.visible = active
      const target = time < until ? 1 : 0
      awake += (target-awake)*(calm ? 1 : 1-Math.exp(-dt*(target ? 10 : 3)))
      animal.pose(time,awake,calm)
      const t = (time-throwAt)/.52
      ball.visible = !calm && t<1
      if (ball.visible) {
        ball.position.lerpVectors(from,to,t)
        ball.position.y += 3.2*t*(1-t)
      }
      if (t>=1 && !landed) {
        landed = true
        if (active) playNight('crackle',{gain:.46,rate:1.3})
      }
      for (const [i,{mat,puff}] of vapour.entries()) {
        const age = (time-throwAt-.52-i*.055)/1.05
        puff.visible = !calm && age>=0 && age<1
        if (!puff.visible) continue
        puff.position.copy(to)
        puff.position.x += .13*Math.sin(i*2.3+age*3)+age*.22
        puff.position.z += .1*Math.cos(i*2)
        puff.position.y += .98*age
        puff.scale.setScalar(.06+.17*age)
        mat.opacity = .41*(1-age)**2
      }
    },
    dispose() {
      root.removeFromParent()
      animal.dispose()
      for (const m of [sphere,white,...vapour.map(v=>v.mat)]) m.dispose()
    },
  }
}
