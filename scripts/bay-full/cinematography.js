// Offline camera track. Use the three-dimensional geometry and coordinates of
// the classroom atlas without running a real-time screen recorder.
import * as T from 'three'
import { topography,loadField } from '../../src/components/lesson/bay/spatial/field'
import { clock,clear } from '../../src/components/lesson/bay/spatial/light'
import { cameraFor,flightPath,makeLayer } from '../../src/components/lesson/bay/spatial/layers'

const shots=['bridge','bridge','bridge','railGz','railGz','szZs','szZs','airAll','hengqin','bridge']
export async function setup(w,h){
  const canvas=document.createElement('canvas')
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,preserveDrawingBuffer:true})
  renderer.setSize(w,h)
  renderer.setClearColor(0x030d19,1)
  const world=new T.Scene(), camera=new T.PerspectiveCamera(38,16/9,1,4200)
  const light=clock(),ground=topography(await loadField(),false,true)
  world.add(ground.mesh)
  light.size.value.set(w,h)
  ground.uniforms.delta.value=-1
  let current=-1, group, home, path
  const ease=x=>x*x*(3-2*x)
  return function shot(index,x){
    if(index!==current){
      if(group){world.remove(group.group);clear(group.group)}
      const state={type:'transit',path:shots[index],overview:!index||index===9,step:0,marks:[],replay:0}
      home=cameraFor(state)
      path=flightPath(state)
      group=makeLayer(state,light)
      world.add(group.group)
      current=index
    }
    const f=.4*x+.6*ease(x)
    let view={...home,yaw:home.yaw+(.5-f)*.48,range:home.range*(1.18-.31*f)}
    if(!index||index===9) {
      view.pitch=.66+f*.17
      view.range=(index===9?865+320*f:1140-310*f)
    } else if(index===2||index===4||index===6) {
      const a=index===2?.065:index===4?.4:.44
      view=path(a+f*(index===2?.34:index===4?.25:.4))
      view.range*=index===4?.75:.86
      view.pitch*=.91
    } else if(index===8){view.range*=.9}
    const {x:lon,y,z,range,pitch,yaw}=view
    const d=Math.cos(pitch)*range
    camera.position.set(lon+Math.sin(yaw)*d,y+Math.sin(pitch)*range,z+Math.cos(yaw)*d)
    camera.lookAt(lon,y,z)
    camera.updateMatrixWorld(true)
    ground.uniforms.lift.value=T.MathUtils.clamp(range/790,.36,1)
    ground.uniforms.center.value.set(lon,z)
    ground.uniforms.radius.value=range*.68
    light.now.value=x*6+1+index*2
    light.appear.value=1
    for(const tick of group.ticks) tick(light.now.value,camera,true)
    renderer.render(world,camera)
    return canvas.toDataURL('image/jpeg',.966).split(',')[1]
  }
}
