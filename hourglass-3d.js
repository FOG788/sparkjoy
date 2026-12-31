import * as T from './vendor/three.module.min.js';

const model = globalThis.SparkJoyHourglassMath;
const tau = 2 * Math.PI;
const radius = p => 1.56 * model.chamberRadius(p);
const height = 2.34;

export function createHourglassRenderer(canvas, {mobile} = {}) {
  const renderer = new T.WebGLRenderer({canvas, alpha:true, antialias:true});
  const camera = new T.OrthographicCamera(-3,3,4,-4,.1,40);
  camera.position.set(0,2.8,16);
  camera.lookAt(0,0,0);
  const scene = new T.Scene();
  const body = new T.Group();
  scene.add(body);
  const sides = mobile ? 48 : 80;
  const metal = (color, shine=70) => new T.MeshPhongMaterial({
    color, shininess:shine, specular:0xffedc4
  });
  const gold = metal(0xe29a36);
  const bronze = metal(0x824021);
  const enamel = metal(0x101c42,35);
  const gem = new T.MeshPhongMaterial({color:0x2afaff, flatShading:true,
    emissive:0x00819e, specular:0xffffff, shininess:14});
  const light = new T.MeshBasicMaterial({color:0xffedab});
  const glow = new T.MeshBasicMaterial({color:0x67faff});
  function mesh(geometry, material, y=0, x=0, z=0, parent=body) {
    const obj = new T.Mesh(geometry,material);
    obj.position.set(x,y,z);
    parent.add(obj);
    return obj;
  }
  function ring(y,r,w,material,parent=body) {
    mesh(new T.TorusGeometry(r,w,10,sides),material,y,0,0,parent).rotation.x=Math.PI/2;
  }
  function beam(x,y,z,color,power) {
    const lamp = new T.DirectionalLight(color,power);
    lamp.position.set(x,y,z);
    scene.add(lamp);
  }
  scene.add(new T.HemisphereLight(0xcceaff,0x925140,1.25));
  beam(-4,6,3,0xffdb98,2.4);
  beam(4,1,2,0x92dcff,1.5);
  beam(1,3,-4,0xffb659,3);

  // Mirrored stepped crowns, engraved minute marks and faceted stones.
  const tick = new T.BoxGeometry(.028,.12,.025);
  const jewel = new T.OctahedronGeometry(1);
  const topCrown=new T.Group(), bottomCrown=new T.Group();
  body.add(topCrown,bottomCrown);
  for(const [sign,crown] of [[1,topCrown],[-1,bottomCrown]]){
    const disk = (y,outer,inner,h,material) =>
      mesh(new T.CylinderGeometry(outer,inner,h,sides),material,sign*y,0,0,crown).rotation.z=sign<0?Math.PI:0;
    disk(2.58,2.13,1.49,.38,bronze);
    disk(2.88,2.18,2.18,.32,enamel);
    disk(3.15,1.84,2.22,.23,gold);
    disk(3.31,1.72,1.82,.14,enamel);
    for(const [y,r,w,mat] of [[2.4,1.51,.07,gold],[2.53,1.76,.035,light],
      [2.71,2.12,.085,gold],[2.78,2.18,.016,glow],[3.04,2.19,.056,gold],
      [3.17,2.04,.018,light],[3.37,1.71,.05,gold],[3.39,1.4,.026,glow]]){
      ring(sign*y,r,w,mat,crown);
    }
    for(let i=0;i<72;i++){
      const a=i*tau/72;
      const mark=mesh(tick,i%3?bronze:light,sign*2.91,2.185*Math.sin(a),2.185*Math.cos(a),crown);
      mark.rotation.y=a;
      if(i%3) mark.scale.y=.55;
    }
    // A larger origin stone marks the start of each revolution.
    for(let i=0;i<12;i++){
      const socket=new T.Group();
      socket.rotation.y=i*tau/12;
      socket.position.y=sign*2.88;
      const size=i===0?1.16:.8;
      socket.scale.set(size,size,1);
      crown.add(socket);
      mesh(jewel,gold,0,0,2.2,socket).scale.set(.32,.36,.14);
      mesh(jewel,gem,0,0,2.265,socket).scale.set(.22,.265,.16);
    }
  }
  // Keep the pillars fixed while the crowns rotate.
  for(const x of [-1.85,1.85]){
    mesh(new T.CylinderGeometry(.115,.115,5.3,20),gold,0,x);
    mesh(new T.CylinderGeometry(.037,.037,4.4,12),enamel,0,x,.114);
    for(const y of [-2.25,-1.98,1.98,2.25]) {
      mesh(new T.CylinderGeometry(.19,.19,.12,24),bronze,y,x);
      mesh(new T.CylinderGeometry(.20,.20,.045,24),light,y,x);
    }
    mesh(jewel,gold,0,x,.11).scale.set(.24,.53,.13);
    mesh(jewel,gem,0,x,.18).scale.set(.155,.4,.14);
  }
  // Fresnel edge and narrow softbox reflections leave the centre clear.
  const glass = new T.ShaderMaterial({
    transparent:true, depthWrite:false,
    vertexShader:`varying vec3 n;
      void main(){ n=normalMatrix*normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec3 n;
      void main(){
        vec3 v=normalize(n);
        float edge=pow(1.-abs(v.z),2.);
        float band=pow(max(0.,1.-abs(v.x+.66)),19.)+.65*pow(max(0.,1.-abs(v.x-.82)),34.);
        gl_FragColor=vec4(mix(vec3(.17,.64,1.),vec3(.97,1.,1.),min(1.,edge+band)),.065+.87*edge+.5*band);
      }`
  });
  const shell=[];
  for(let i=-64;i<=64;i++) shell.push(new T.Vector2(radius(Math.abs(i)/64)+.065,i*height/64));
  mesh(new T.LatheGeometry(shell,sides),glass);
  ring(0,.234,.045,gold);
  ring(.055,.24,.015,light);
  ring(-.055,.24,.015,light);

  // Build one cumulative volume table and update the lathe vertices in place.
  const volume=[0];
  const steps=1024;
  for(let i=1;i<=steps;i++) volume.push(volume[i-1]+radius((i-.5)/steps)**2);
  function boundary(fraction){
    const goal=volume[steps]*fraction;
    let lo=0,hi=steps;
    while(hi-lo>1){
      const mid=(hi+lo)>>1;
      if(volume[mid]<goal) lo=mid; else hi=mid;
    }
    return (lo+(goal-volume[lo])/(volume[hi]-volume[lo]))/steps;
  }
  const sand = new T.MeshPhongMaterial({vertexColors:true,emissive:0x733000,shininess:9,specular:0xffbf54});
  function chamber(sign){
    const rows=26;
    const profile=Array.from({length:rows+1},(_,i)=>new T.Vector2(1,i));
    const g=new T.LatheGeometry(profile,sides);
    const obj=mesh(g,sand);
    obj.frustumCulled=false;
    const pos=g.attributes.position;
    const colors=new T.Float32BufferAttribute(new Float32Array(3*pos.count),3);
    for(let i=0;i<pos.count;i++){
      const grain=.58+.42*Math.random();
      colors.setXYZ(i,grain,grain*.47,grain*.048);
    }
    g.setAttribute('color',colors);
    return (fill)=>{
      obj.visible=fill>0;
      const surface=boundary(sign>0?fill:1-fill);
      const peak=sign<0?Math.min(.27,(1-surface)*2):0;
      if(fill>0){
        for(let i=0;i<=sides;i++){
          const a=tau*i/sides;
          const sin=Math.sin(a),cos=Math.cos(a);
          for(let j=0;j<=rows;j++){
            const t=Math.max(0,Math.min(1,(j-1)/(rows-2)));
            const p=sign>0?t*surface:1-t*(1-surface);
            const r=j===0||j===rows?0:radius(p);
            pos.setXYZ(i*(rows+1)+j,r*sin,sign*p*height+(j===rows?peak:0),r*cos);
          }
        }
        pos.needsUpdate=true;
        g.computeVertexNormals();
      }
      return sign*surface*height+peak;
    };
  }
  const upper=chamber(1), lower=chamber(-1);
  const count=mobile?72:132;
  const particles=new T.BufferGeometry();
  const xyz=new T.Float32BufferAttribute(new Float32Array(count*3),3);
  particles.setAttribute('position',xyz);
  const grains=new T.Points(particles,new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{size:{value:4}},
    vertexShader:`uniform float size;void main(){
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      gl_PointSize=size;
    }`,
    fragmentShader:`void main(){
      float d=length(gl_PointCoord-.5);
      gl_FragColor=vec4(mix(vec3(1.,1.,.85),vec3(1.,.54,.03),smoothstep(.1,.46,d)),1.-smoothstep(.28,.5,d));
    }`
  }));
  grains.frustumCulled=false;
  body.add(grains);
  const stream=mesh(new T.CylinderGeometry(.026,.012,1,10),light);
  const spark=mesh(new T.SphereGeometry(.085,12,8),light);
  const gate=model.createCompletionGate();
  let floor=-height, previous=-1, kick=0, finish=-Infinity, moving=false;
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h) return;
    const dpr=Math.min(window.devicePixelRatio||1,2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w,h,false);
    const half=Math.max(4,2.55*h/w);
    camera.top=half; camera.bottom=-half;
    camera.right=half*w/h; camera.left=-camera.right;
    camera.updateProjectionMatrix();
    grains.material.uniforms.size.value=Math.max(2.3,w*.014)*dpr;
  }
  function render({ratio,flowEnabled,timeSec:t,effects,reduced}){
    const animate=effects&&!reduced;
    if(!animate || ratio===0){finish=-Infinity;kick=0;}
    if(gate.update(ratio)&&animate) finish=t;
    if(Math.abs(ratio-previous)>.0007 || (ratio!==previous&&(ratio===0||ratio===1))){
      upper((1-ratio)*model.DEFAULTS.sandFraction);
      floor=lower(ratio*model.DEFAULTS.sandFraction);
      previous=ratio;
    }
    const falling=flowEnabled&&animate&&ratio>0&&ratio<1;
    grains.visible=stream.visible=spark.visible=falling;
    if(falling){
      stream.scale.y=-floor;
      stream.position.y=floor/2;
      spark.position.y=floor;
      for(let i=0;i<count;i++){
        const u=(t*(1.7+i%7*.08)+i*.618034)%1;
        const splash=i%5===0;
        const r=splash ? .31*u:.02+.063*(i%9)/9;
        const y=splash?floor+.48*u*(1-u):floor*(.16*u+.84*u*u);
        xyz.setXYZ(i,r*Math.sin(i*31),y,r*Math.cos(i*31));
      }
      xyz.needsUpdate=true;
    }
    const pulse=Math.max(0,1-(t-finish)/1.25);
    gem.emissiveIntensity=1+4*pulse+kick;
    // Positive Y rotation is counterclockwise when viewed from above.
    const turn=animate ? tau*model.clampRatio(ratio) : 0;
    topCrown.rotation.y=turn;
    bottomCrown.rotation.y=-turn;
    body.rotation.z=kick*.019*Math.sin(30*t);
    kick*=.83;
    if(kick<.001) kick=0;
    moving=kick>0||pulse>0;
    renderer.render(scene,camera);
  }
  resize();
  return {
    render,resize,needsAnimation:()=>moving,
    impulse(amount){kick=Math.min(1,kick+amount);},
    dispose(){
      const resources=new Set();
      scene.traverse(obj=>{if(obj.geometry){resources.add(obj.geometry);resources.add(obj.material);}});
      resources.forEach(resource=>resource.dispose());
      renderer.dispose();
    }
  };
}
