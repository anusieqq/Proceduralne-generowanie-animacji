import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Frame, Joint, Vec3 } from './types'

const rig: [Joint, Joint | null, Vec3][] = [
  ['spine',null,[0,0,0]], ['head','spine',[0,.56,0]],
  ['right_shoulder','spine',[-.24,.43,0]], ['right_elbow','right_shoulder',[0,-.32,0]],
  ['left_shoulder','spine',[.24,.43,0]], ['left_elbow','left_shoulder',[0,-.32,0]],
  ['right_hip',null,[-.13,0,0]], ['right_knee','right_hip',[0,-.43,0]], ['right_ankle','right_knee',[0,-.43,0]],
  ['left_hip',null,[.13,0,0]], ['left_knee','left_hip',[0,-.43,0]], ['left_ankle','left_knee',[0,-.43,0]],
]
const neutral: Frame = { time:0, root:[0,.94,0], yaw:0, joints:Object.fromEntries(rig.map(([j])=>[j,[0,0,0]])) as Record<Joint,Vec3>, contacts:[true,true], action:0 }

function buildScene(host: HTMLDivElement) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#111c28')
  scene.fog = new THREE.Fog('#111c28', 10, 28)
  const camera = new THREE.PerspectiveCamera(38,1,.1,80)
  camera.position.set(3.1,2.1,4.4)
  const renderer = new THREE.WebGLRenderer({ antialias:true, alpha:false })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.outputColorSpace = THREE.SRGBColorSpace
  host.appendChild(renderer.domElement)
  const controls = new OrbitControls(camera,renderer.domElement)
  controls.target.set(0,1.05,0)
  controls.enableDamping = true
  controls.minDistance = 1.8
  controls.maxDistance = 14
  controls.maxPolarAngle = Math.PI*.49
  const ambient = new THREE.HemisphereLight('#c3e3ff','#536371',2.2)
  scene.add(ambient)
  const key = new THREE.DirectionalLight('#e2f5ff',3.3)
  key.position.set(3,6,4)
  key.castShadow = true
  key.shadow.mapSize.set(2048,2048)
  key.shadow.camera.left=-7; key.shadow.camera.right=7
  key.shadow.camera.top=7; key.shadow.camera.bottom=-7
  key.shadow.bias=-.0003
  scene.add(key)
  const rim = new THREE.DirectionalLight('#63e5d2',2.4)
  rim.position.set(-4,3,-4); scene.add(rim)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.MeshStandardMaterial({color:'#162330',roughness:.96}))
  floor.rotation.x=-Math.PI/2; floor.receiveShadow=true; scene.add(floor)
  const grid = new THREE.GridHelper(40,80,'#385768','#293d4d')
  grid.position.y=.006
  const gm = grid.material as THREE.Material
  gm.transparent=true; gm.opacity=.65
  scene.add(grid)
  const root = new THREE.Group(); scene.add(root)
  const joints = {} as Record<Joint,THREE.Group>
  for (const [name,parent,offset] of rig) {
    const group = new THREE.Group()
    group.position.set(...offset)
    ;(parent ? joints[parent] : root).add(group)
    joints[name]=group
  }
  const shell = new THREE.MeshStandardMaterial({color:'#63b6ba', metalness:.55,roughness:.32})
  const dark = new THREE.MeshStandardMaterial({color:'#294a5c',metalness:.65,roughness:.3})
  const jointMat = new THREE.MeshStandardMaterial({color:'#a9e7df',metalness:.5,roughness:.28})
  const accent = new THREE.MeshStandardMaterial({color:'#c6f267',emissive:'#6d971a',emissiveIntensity:.3})
  const hands: Record<string,THREE.Group[]> = {right:[],left:[]}
  const path = new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:'#c6f267',transparent:true,opacity:.8}))
  scene.add(path)
  let pathFrames:Frame[] | null = null
  function mesh(parent:THREE.Object3D, geometry:THREE.BufferGeometry, mat:THREE.Material, pos:Vec3) {
    const m = new THREE.Mesh(geometry,mat); m.position.set(...pos); m.castShadow=true; parent.add(m); return m
  }
  mesh(joints.spine,new THREE.SphereGeometry(1,20,16),dark,[0,.02,0]).scale.set(.22,.15,.13)
  const chest = mesh(joints.spine,new THREE.SphereGeometry(1,24,18),shell,[0,.29,0])
  chest.scale.set(.245,.29,.135)
  mesh(joints.head,new THREE.SphereGeometry(1,24,18),shell,[0,.14,.015]).scale.set(.145,.185,.145)
  const visor = mesh(joints.head,new THREE.SphereGeometry(1,20,12),dark,[0,.16,.12])
  visor.scale.set(.116,.065,.045)
  for (const side of ['right','left'] as const) {
    const shoulder=joints[(side+'_shoulder') as Joint], elbow=joints[(side+'_elbow') as Joint]
    const hip=joints[(side+'_hip') as Joint], knee=joints[(side+'_knee') as Joint], ankle=joints[(side+'_ankle') as Joint]
    mesh(shoulder,new THREE.SphereGeometry(.081,16,12),jointMat,[0,0,0])
    mesh(shoulder,new THREE.CapsuleGeometry(.064,.19,6,14),shell,[0,-.16,0])
    mesh(elbow,new THREE.SphereGeometry(.063,16,12),dark,[0,0,0])
    mesh(elbow,new THREE.CapsuleGeometry(.055,.18,6,14),shell,[0,-.15,0])
    const palm = new THREE.Group(); palm.position.set(0,-.32,0); elbow.add(palm)
    mesh(palm,new THREE.SphereGeometry(1,16,12),jointMat,[0,-.055,0]).scale.set(.055,.075,.028)
    for (let f=0;f<5;f++) {
      const finger=new THREE.Group()
      const sign=side==='right'?-1:1
      finger.position.set(f===4?sign*-.052:(f-1.5)*.026, f===4?-.045:-.11, 0)
      if(f===4) finger.rotation.z=sign*-.55
      palm.add(finger); hands[side].push(finger)
      const length=f===4?.045:.052-Math.abs(f-1)*.005
      mesh(finger,new THREE.CapsuleGeometry(.010,length,4,8),shell,[0,-length/2-.006,0])
    }
    mesh(hip,new THREE.SphereGeometry(.087,16,12),jointMat,[0,0,0])
    mesh(hip,new THREE.CapsuleGeometry(.086,.26,6,16),shell,[0,-.215,0])
    mesh(knee,new THREE.SphereGeometry(.071,16,12),dark,[0,0,0])
    mesh(knee,new THREE.CapsuleGeometry(.065,.29,6,16),shell,[0,-.215,0])
    mesh(ankle,new THREE.SphereGeometry(1,18,12),dark,[0,-.035,.075]).scale.set(.072,.045,.155)
  }
  // Joint markers follow the rig hierarchy and can be toggled independently.
  const markers = new THREE.Group()
  scene.add(markers)
  const dots = rig.map(()=>mesh(markers,new THREE.SphereGeometry(.026,10,8),accent,[0,0,0]))
  const lines = rig.filter(([j,p])=>p || j.endsWith("_hip")).map(()=>{
    const g=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3()])
    const l=new THREE.Line(g,new THREE.LineBasicMaterial({color:'#c6f267'})); markers.add(l); return l
  })
  let lastRoot = new THREE.Vector3()
  let initialized = false
  function pose(a:Frame,b:Frame,alpha:number,showRig:boolean,frames:Frame[],showPath:boolean,onlyRig:boolean) {
    if (pathFrames!==frames) {
      path.geometry.dispose()
      path.geometry=new THREE.BufferGeometry().setFromPoints(frames.map(f=>new THREE.Vector3(f.root[0],.025,f.root[2])))
      pathFrames=frames
    }
    path.visible=showPath && frames.length>1
    root.traverse(obj=>{if(obj instanceof THREE.Mesh) obj.visible=!onlyRig})
    for(const side of ['right','left'] as const) {
      const curl=THREE.MathUtils.lerp(a.finger_curl?.[side]??.15,b.finger_curl?.[side]??.15,alpha)
      hands[side].forEach(f=>{f.rotation.x=-curl*2})
    }
    root.position.set(...a.root).lerp(new THREE.Vector3(...b.root),alpha)
    root.rotation.y=THREE.MathUtils.lerp(a.yaw,b.yaw,alpha)
    for (const [j] of rig) {
      const v=a.joints[j], w=b.joints[j]
      joints[j].rotation.set(...v.map((n,i)=>THREE.MathUtils.lerp(n,w[i],alpha)) as Vec3)
    }
    const focus=new THREE.Vector3(root.position.x,0,root.position.z)
    if (initialized) {
      const delta=focus.clone().sub(lastRoot)
      camera.position.add(delta); controls.target.add(delta)
    }
    lastRoot.copy(focus); initialized=true
    root.updateMatrixWorld(true)
    const points=rig.map(([j])=>joints[j].getWorldPosition(new THREE.Vector3()))
    dots.forEach((d,i)=>d.position.copy(points[i]))
    let lineIndex=0
    rig.forEach(([,p],i)=>{
      if (!p && !rig[i][0].endsWith("_hip")) return
      const line=lines[lineIndex++]
      const pos=line.geometry.getAttribute('position') as THREE.BufferAttribute
      const parentIndex=rig.findIndex(([j])=>j===(p??"spine"))
      pos.setXYZ(0,...points[parentIndex].toArray()); pos.setXYZ(1,...points[i].toArray()); pos.needsUpdate=true
      line.geometry.computeBoundingSphere()
    })
    markers.visible=showRig
  }
  const resize=()=>{
    const w=host.clientWidth,h=host.clientHeight
    if (!w || !h) return
    camera.aspect=w/h; camera.updateProjectionMatrix(); renderer.setSize(w,h)
  }
  const observer=new ResizeObserver(resize); observer.observe(host); resize()
  return { pose, controls, camera, renderer, scene, dispose() {
    observer.disconnect(); controls.dispose()
    scene.traverse(obj=>{
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
        obj.geometry.dispose()
        const mats=Array.isArray(obj.material)?obj.material:[obj.material]
        mats.forEach(m=>m.dispose())
      }
    })
    renderer.dispose(); renderer.domElement.remove()
  }, resetCamera(preset: string) {
    const offset = preset === 'front' ? new THREE.Vector3(0, .35, 5.3) : preset === 'top' ? new THREE.Vector3(0, 5.3, .01) : new THREE.Vector3(3.1,1.05,4.4)
    camera.position.copy(controls.target).add(offset)
    controls.update()
  }}
}

export function Scene({ frames, time, fps, showRig, cameraReset, preset, trajectory, skeletonOnly }: { frames:Frame[]; time:number; fps:number; showRig:boolean; cameraReset:number; preset:string; trajectory:boolean; skeletonOnly:boolean }) {
  const host=useRef<HTMLDivElement>(null)
  const state=useRef({frames,time,fps,showRig,trajectory,skeletonOnly})
  state.current={frames,time,fps,showRig,trajectory,skeletonOnly}
  const reset=useRef(cameraReset)
  const presetRef=useRef(preset)
  presetRef.current=preset
  useEffect(()=>{
    if (!host.current) return
    const view=buildScene(host.current)
    let id=0
    const render=()=>{
      const s=state.current
      const index=Math.max(0,Math.min(s.frames.length-1,s.time*s.fps-1))
      const a=s.frames[Math.floor(index)] ?? neutral, b=s.frames[Math.ceil(index)] ?? a
      view.pose(a,b,index-Math.floor(index),s.showRig,s.frames,s.trajectory,s.skeletonOnly)
      if (reset.current!==stateReset.current) { view.resetCamera(presetRef.current); reset.current=stateReset.current }
      view.controls.update(); view.renderer.render(view.scene,view.camera)
      id=requestAnimationFrame(render)
    }
    render()
    return ()=>{ cancelAnimationFrame(id); view.dispose() }
  },[])
  const stateReset=useRef(cameraReset)
  stateReset.current=cameraReset
  return <div className="three-canvas" ref={host} aria-label="Interaktywna scena 3D. Przeciągnij, aby obrócić kamerę." />
}
