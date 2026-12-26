import { createSession, growthChoices, heatOf } from "./model.mjs";

// Releases are self-contained. Keep the saved simulation state language independent.
const gameLanguage = typeof document === "undefined" ? "ru" : document.documentElement.lang.split("-")[0];
const gameMessages = {
  "Автономия": {"en":"Autonomy","zh":"自主运行"},
  "Вернуть один ход": {"en":"Undo a move","zh":"撤销一步"},
  "Ветвь выросла на одну клетку.": {"en":"The branch grew by one cell.","zh":"分支长了一格。"},
  "Ветвь достигла края пластины.": {"en":"The branch reached the edge of the plate.","zh":"分支已到达晶板边缘。"},
  "Грани остывают.": {"en":"The facets are cooling.","zh":"晶面正在降温。"},
  "Думать": {"en":"Think","zh":"思考"},
  "Замкнуть кольцо": {"en":"Close the ring","zh":"闭合环路"},
  "Запиши два действия. Затем замкни верхнее кольцо.": {"en":"Record two actions, then close the top ring.","zh":"记录两个动作，然后闭合上环。"},
  "Звук вкл.": {"en":"Sound on","zh":"声音已开"},
  "Звук выкл.": {"en":"Sound off","zh":"声音已关"},
  "Импульс прошёл по кристаллу.": {"en":"A pulse passed through the crystal.","zh":"脉冲穿过了晶体。"},
  "К холодной жиле": {"en":"Reach the cool vein","zh":"伸向冷脉"},
  "Кольцо замкнулось. Смотри, что он повторит.": {"en":"The ring is closed. Watch what repeats.","zh":"环路已闭合。看看哪些动作会重复。"},
  "Компьютрониум": {"en":"Computronium","zh":"计算晶体"},
  "Кристалл выжил, но породил слишком мало мыслей.": {"en":"The crystal survived but produced too few thoughts.","zh":"晶体存活了，但产生的思绪太少。"},
  "Круг {0} из 3": {"en":"Loop {0} of 3","zh":"第 {0} 圈，共 3 圈"},
  "Мысли": {"en":"Thoughts","zh":"思绪"},
  "Назад на ход": {"en":"Step back","zh":"退一步"},
  "Новый кристалл": {"en":"New crystal","zh":"新晶体"},
  "Обучение": {"en":"Learning","zh":"学习"},
  "Остыть": {"en":"Cool","zh":"降温"},
  "Отпустить": {"en":"Let go","zh":"放手"},
  "Память": {"en":"Memory","zh":"记忆"},
  "Пара записана. Замкни кольцо или сначала дотянись до холода.": {"en":"Two actions recorded. Close the ring or reach the cool vein first.","zh":"已记录两个动作。闭合环路，或先连通冷脉。"},
  "Первая команда записана. Выбери ещё одну.": {"en":"First command recorded. Choose another.","zh":"已记录第一条指令。再选一条。"},
  "Первая привычка": {"en":"The First Habit","zh":"第一个习惯"},
  "Первый повтор": {"en":"First cycle","zh":"首次循环"},
  "Перегрев": {"en":"Overheated","zh":"过热"},
  "Привычка готова": {"en":"Habit formed","zh":"习惯已形成"},
  "Привычка готова. Отпусти кристалл на три круга.": {"en":"Habit formed. Let the crystal run for three cycles.","zh":"习惯已形成。让晶体自行运行三轮。"},
  "Расти": {"en":"Grow","zh":"生长"},
  "Сингулярность": {"en":"Singularity","zh":"奇点"},
  "Такт": {"en":"Beat","zh":"节拍"},
  "Твой ход": {"en":"Your turn","zh":"轮到你了"},
  "Теперь твой ход. Он станет третьей командой.": {"en":"Your turn. This will be the third command.","zh":"轮到你了。这将是第三条指令。"},
  "Тепло": {"en":"Heat","zh":"热量"},
  "Тишина": {"en":"Silence","zh":"寂静"},
  "Три круга без вмешательства.": {"en":"Three cycles without intervention.","zh":"让它独自运行三轮。"},
  "Три круга. Твой ритм живёт сам.": {"en":"Three cycles complete. Your pattern runs on its own.","zh":"三轮完成。你的节奏已能自行延续。"},
  "Удлинить ветвь": {"en":"Extend the branch","zh":"延长分支"},
  "Холод пошёл по ветви к ядру.": {"en":"Cooling flows along the branch to the core.","zh":"冷气沿着分支传到核心。"},
  "Ядро перегрелось. Измени один ход и посмотри, выживет ли оно.": {"en":"The core overheated. Change one move and see if it survives.","zh":"核心过热了。改一步，看看晶体能否存活。"},
  "∿ Думать": {"en":"∿ Think","zh":"∿ 思考"},
  "◌ Остыть": {"en":"◌ Cool","zh":"◌ 降温"}
};
function gameText(source) {
  return gameMessages[source]?.[gameLanguage] ?? source;
}


const tile = .305;
const world = ([x,y,z]) => [x*tile, y*tile-.28, z*tile];
const marks = {think:"∿", cool:"◌", grow:"⑂"};
const names = {think:gameText("Думать"), cool:gameText("Остыть"), grow:gameText("Расти")};
const faces = [
  [[1,0,0],[0,1,0],[0,0,1]], [[-1,0,0],[0,0,1],[0,1,0]],
  [[0,1,0],[0,0,1],[1,0,0]], [[0,-1,0],[1,0,0],[0,0,1]],
  [[0,0,1],[1,0,0],[0,1,0]], [[0,0,-1],[0,1,0],[1,0,0]]
];

function crystalGeometry(THREE) {
  const positions=[], tones=[];
  const profile = [[.46,.46,.52],[.44,.49,.96],[.42,.48,.64],[.42,.40,.29],[.34,.40,.85],[.34,.33,.40],[.27,.33,.84],[.27,.30,.32],[.17,.30,.85],[.17,.27,.36],[0,.27,.56]];
  for (const [normal,u,v] of faces) {
    function ring(radius, depth) {
      return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b]) =>
        normal.map((n,i) => n*depth+(a*u[i]+b*v[i])*radius));
    }
    for (let layer=1; layer<profile.length; layer++) {
      const prev=profile[layer-1], next=profile[layer];
      const outer=ring(prev[0],prev[1]), inner=ring(next[0],next[1]);
      for (let side=0; side<4; side++) {
        const j=(side+1)%4;
        for (const p of [outer[side],outer[j],inner[j],outer[side],inner[j],inner[side]]) {
          positions.push(...p); tones.push(next[2]);
        }
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute("facet",new THREE.Float32BufferAttribute(tones,1));
  geo.computeVertexNormals();
  return geo;
}
const vertex = `
attribute float facet;
varying float f;
varying vec3 n;
varying vec3 viewDir;
varying vec3 signal;
varying vec3 local;
varying vec3 worldPos;
void main() {
  local=position; worldPos=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
  f=facet; signal=instanceColor;
  vec4 eye=modelViewMatrix * instanceMatrix * vec4(position,1.);
  viewDir=normalize(-eye.xyz);
  n=normalize(normalMatrix * mat3(instanceMatrix) * normal);
  gl_Position=projectionMatrix * eye;
}`;
const fragment = `
varying float f;
varying vec3 n;
varying vec3 viewDir;
varying vec3 signal;
varying vec3 local;
varying vec3 worldPos;
void main(){
  vec3 N=normalize(n), V=normalize(viewDir);
  float edge=pow(1.-abs(dot(N,V)),3.);
  vec3 R=reflect(-V,N);
  float sky=smoothstep(-.35,.93,R.y+worldPos.y*.17);
  float left=exp(-abs(R.x+R.y*.22+.35)*13.)*smoothstep(-.6,.4,R.y);
  float right=exp(-abs(R.y-R.z*.25-.24)*27.);
  float glint=pow(max(0.,dot(R,normalize(vec3(.6,.3,.74)))),14.);
  float etch=.91+.09*sin(dot(worldPos,vec3(133.,92.,22.)));
  vec3 metal=mix(vec3(.004,.006,.009),vec3(.027,.013,.009),signal.r);
  vec3 env=vec3(.16,.20,.24)*sky*.4 + vec3(.64,.74,.80)*left
    + vec3(.93,.65,.35)*right + vec3(.6,.51,.40)*glint;
  float ridge=smoothstep(.72,.98,f);
  vec3 color=(metal*(.28+f)+env*(.05+f*f*1.1)+vec3(.16,.21,.24)*edge)*etch;
  float copper=.23+.77*smoothstep(-.5,.65,sin(dot(worldPos,vec3(3.8,2.,4.2))));
  float depth=exp(-1.1*length(worldPos-vec3(0.,-.28,0.)));
  color+=copper*depth*vec3(.16,.045,.006)*(.23+f)*(1.+signal.r);
  color+=ridge*(vec3(.14,.12,.095)+vec3(.20,.065,.008)*signal.r);
  color+=signal.r*vec3(.12,.027,.001)*(.12+ridge);
  color+=signal.b*vec3(1.5,.56,.045)*(.23+ridge*.9);
  color+=signal.g*vec3(.014,.18,.25)*(.12+ridge);
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
}`;

export function createExperience({React, THREE, fiber}) {
  const h=React.createElement;
  const useStateOf=session => React.useSyncExternalStore(session.subscribe,session.getSnapshot,session.getSnapshot);

  const NEIGHBORS=[[1,0,0],[0,1,0],[0,0,1]];
  function crystalPieces(cells) {
    const occupied=new Set(cells.map(c=>c.pos.join(",")));
    const near=(p,delta,sign)=>occupied.has(p.map((n,i)=>n+delta[i]*sign).join(","));
    const pieces=[];
    const rail=(a,b,width,index,offset=[0,0,0])=>{
      const direction=a.map((n,i)=>b[i]-n);
      const pos=a.map((n,i)=>(n+b[i])/2+offset[i]);
      const dims=direction.map(n=>Math.abs(n)>.00001?Math.abs(n)+width*.24:width);
      pieces.push({pos,dims,index,type:"rail"});
    };
    for (const [i,c] of cells.entries()) {
      const p=world(c.pos);
      const joined=NEIGHBORS.map(d=>Number(near(c.pos,d,1))+Number(near(c.pos,d,-1)));
      const span=joined.map((count,axis)=>tile*(count===2?1.03:count===1?.94:(axis===1?.66:.75)));
      if (i===0) span.splice(0,3,tile*.84,tile*1.62,tile*.84);
      const level=p.map((n,axis)=>n+(i===0&&axis===1?tile*.19:0));
      pieces.push({pos:level,dims:span,index:i,type:"cell"});
      for (let axis=0;axis<3;axis++) {
        const d=NEIGHBORS[axis];
        if (near(c.pos,d,1)) {
          const end=p.map((n,k)=>n+tile*d[k]);
          rail(p,end,tile*.71,i);
          for (const side of [-1,1]) {
            const offset=[0,0,0];
            offset[(axis+1)%3]=tile*.36*side;
            offset[(axis+2)%3]=tile*.31;
            rail(p,end,tile*.065,i,offset);
          }
        }
      }
      // Nested hopper lamellae grow out of terminals, each on the same voxel.
      if (joined.reduce((a,b)=>a+b,0)===1 || i===0) {
        for(let j=1;j<=2;j++){
          const axis=joined.findIndex(n=>n>0);
          const side=near(c.pos,NEIGHBORS[axis],1)?-1:1;
          const pos=level.slice();
          pos[axis]+=side*tile*(.18+.10*j);
          const dims=span.map((v,k)=>k===axis?tile*.12:v*(.75-.13*j));
          pieces.push({pos,dims,index:i,type:"fin"});
        }
      }
    }
    return pieces;
  }
  function Crystal({state}) {
    const mesh=React.useRef(), age=React.useRef(0);
    const gear=React.useMemo(() => ({
      geo:crystalGeometry(THREE), material:new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment}),
      matrix:new THREE.Matrix4(), color:new THREE.Color()
    }),[]);
    React.useEffect(() => () => { gear.geo.dispose(); gear.material.dispose(); },[gear]);
    const shapeKey=state.cells.map(c=>c.pos.join(",")).join(";");
    const pieces=React.useMemo(()=>crystalPieces(state.cells),[shapeKey]);
    const coord=state.route.map(p => p.join(","));
    React.useLayoutEffect(() => {
      age.current=0;
      const inst=mesh.current;
      inst.count=pieces.length;
      pieces.forEach(({pos,dims,index},i) => {
        gear.matrix.makeScale(...dims).setPosition(...pos);
        inst.setMatrixAt(i,gear.matrix);
        inst.setColorAt(i,gear.color.setRGB(state.cells[index].heat/12,0,0));
      });
      inst.instanceMatrix.needsUpdate=true;
      inst.instanceColor.needsUpdate=true;
      inst.computeBoundingSphere();
    },[state,gear]);
    fiber.useFrame((frame,dt) => {
      if (!mesh.current) return;
      age.current+=dt;
      const t=age.current;
      const corePulse=.57+.20*Math.sin(frame.clock.elapsedTime*2.3);
      const speed=state.route.length ? state.route.length / .96 : 7;
      const active=state.last?.op === "think" || (state.phase === "rehearse" && state.beat===0);
      const values=state.cells.map(cell => {
        const [x,y,z]=cell.pos, isCore=!x&&!y&&!z;
        let dist=Math.abs(x)+Math.abs(y)+Math.abs(z);
        if (state.route.length) {
          const ringIndex=coord.indexOf(cell.pos.join(","));
          dist=ringIndex<0 ? 30+dist : ringIndex;
        }
        const pulse=active ? Math.max(0,1-Math.abs(t*speed-dist)/1.24) : 0;
        const cold=state.coldAge && cell.heat<=2 ? Math.min(1, state.coldAge*.22) : 0;
        return [Math.min(1,cell.heat/10),cold,Math.max(isCore?corePulse:0,pulse)];
      });
      pieces.forEach(({index,type},i)=>{
        const [hot,cold,flash]=values[index];
        gear.color.setRGB(hot,cold,type==="rail"?Math.max(flash,.22+.24*hot):flash);
        mesh.current.setColorAt(i,gear.color);
      });
      mesh.current.instanceColor.needsUpdate=true;
    });
    return h("instancedMesh",{ref:mesh,args:[gear.geo,gear.material,240],frustumCulled:false,dispose:null});
  }
  function Ghost({choice,session}) {
    const [hover,setHover]=React.useState(false);
    const edges=React.useMemo(() => {
      const box=new THREE.BoxGeometry(tile,tile,tile);
      const geometry=new THREE.EdgesGeometry(box); box.dispose();
      const points=geometry.getAttribute("position"), dashed=[];
      for (let i=0;i<points.count;i+=2) {
        const a=new THREE.Vector3().fromBufferAttribute(points,i);
        const b=new THREE.Vector3().fromBufferAttribute(points,i+1);
        for(let j=0;j<4;j++) {
          dashed.push(...a.clone().lerp(b,j/4).toArray(),...a.clone().lerp(b,(j+.63)/4).toArray());
        }
      }
      geometry.setAttribute("position",new THREE.Float32BufferAttribute(dashed,3));return geometry;
    },[]);
    React.useEffect(() => () => edges.dispose(),[edges]);
    const color=choice.id === "vein" ? "#65dfed" : "#ffe1a3";
    return h("group",{position:world(choice.pos)},
      h("mesh",{
        onPointerOver:e=>{e.stopPropagation();setHover(true);},
        onPointerOut:()=>setHover(false),
        onClick:e=>{e.stopPropagation(); if (choice.enabled) session.act({op:"grow",target:choice.id});}
      },h("boxGeometry",{args:[tile*1.1,tile*1.1,tile*1.1]}),
      h("meshBasicMaterial",{transparent:true,opacity:hover&&choice.enabled?.26:.035,color,depthWrite:false})),
      h("lineSegments",{geometry:edges},h("lineBasicMaterial",{color,transparent:true,opacity:choice.enabled?.90:.35,toneMapped:false})));
  }
  function Halo({pos,color,radius,intensity=1}) {
    const node=React.useRef();
    const map=React.useMemo(()=>{
      const n=64, data=new Uint8Array(n*n*4);
      for(let y=0;y<n;y++)for(let x=0;x<n;x++) {
        const d=Math.hypot((x+.5-n/2)/(n/2),(y+.5-n/2)/(n/2));
        const v=Math.pow(Math.max(0,1-d),3.8);
        const o=(y*n+x)*4;data[o]=255;data[o+1]=255;data[o+2]=255;data[o+3]=Math.round(v*255);
      }
      const tex=new THREE.DataTexture(data,n,n,THREE.RGBAFormat);
      tex.minFilter=tex.magFilter=THREE.LinearFilter;tex.needsUpdate=true;return tex;
    },[]);
    React.useEffect(()=>()=>map.dispose(),[map]);
    fiber.useFrame(({clock})=>{if(node.current)node.current.opacity=intensity*(.84+.16*Math.sin(clock.elapsedTime*2.1));});
    return h("sprite",{position:pos,scale:[radius,radius,1],renderOrder:5},
      h("spriteMaterial",{ref:node,map,color,opacity:intensity,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false}));
  }
  function Seed({heat}) {
    const base=-.28+tile*.53, pos=[0,base,0];
    return h("group",null,
      h("mesh",{position:pos,rotation:[0,Math.PI/4,0]},h("octahedronGeometry",{args:[.18,0]}),
        h("meshBasicMaterial",{color:heat>8?"#ff852a":"#ffac42",toneMapped:false})),
      h("mesh",{position:pos,rotation:[0,Math.PI/4,0]},h("octahedronGeometry",{args:[.191,0]}),
        h("meshBasicMaterial",{wireframe:true,color:"#fff0ae",toneMapped:false})),
      h("mesh",{position:[0,base+.13,0],rotation:[0,Math.PI/4,0]},h("octahedronGeometry",{args:[.066,0]}),
        h("meshBasicMaterial",{color:"#fffacd",toneMapped:false})),
      h(Halo,{pos:[0,base+.04,0],color:"#ff9619",radius:1.12,intensity:1.58}));
  }
  function Inlay({height}) {
    const ornament=React.useMemo(()=>{
      const positions=[], colors=[];
      const line=(a,b,color)=>{positions.push(...a,...b);const rgb=new THREE.Color(color);colors.push(rgb.r,rgb.g,rgb.b,rgb.r,rgb.g,rgb.b);};
      const trace=[[-1.34,1.0],[-.91,1.0],[-.71,.80],[-.41,.80],[-.21,.61],[.23,.61],[.38,.46],[.70,.46],[.92,.68],[1.34,.68]];
      for(let i=1;i<trace.length;i++) {
        const [x,z]=trace[i-1],[nx,nz]=trace[i];
        for(const side of [-1,0,1]) line([x,height,z+.018*side],[nx,height,nz+.018*side],side?"#24749a":"#a1f4ff");
        for(let k=0;k<7;k++) {
          const t=(k+.3)/7, xx=x+(nx-x)*t, zz=z+(nz-z)*t;
          const scale=.042+.031*Math.sin(i*6+k);
          for(const sign of [-1,1]) {
            line([xx,height,zz],[xx+scale*.64,height,zz+sign*scale],"#4fa5bd");
            line([xx+scale*.3,height,zz+sign*scale*.45],[xx+scale*.24,height,zz+sign*scale*.76],"#386777");
          }
        }
      }
      for(let i=0;i<33;i++){
        const a=-1.28+i*.08, length=i%4===0?.055:.02;
        line([a,height,1.24],[a,height,1.24-length],"#76674e");
        line([-1.28,height,a],[-1.28+length,height,a],"#586067");
      }
      const geo=new THREE.BufferGeometry();
      geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
      return new THREE.LineSegments(geo,new THREE.LineBasicMaterial({vertexColors:true,toneMapped:false}));
    },[height]);
    React.useEffect(()=>()=>{ornament.geometry.dispose();ornament.material.dispose();},[ornament]);
    return h("primitive",{object:ornament});
  }
  function Scene({session}) {
    const state=useStateOf(session);
    const plateY=-.28-2.5*tile;
    const choices=state.phase === "learn" || state.phase === "intervene" ? growthChoices(state) : [];
    const veinY=plateY+.013;
    const grid=React.useMemo(() => {
      const obj=new THREE.GridHelper(2.56,16,"#514d46","#303a40");
      obj.material.transparent=true;obj.material.opacity=.55; return obj;
    },[]);
    React.useEffect(() => () => {grid.geometry.dispose();grid.material.dispose();},[grid]);
    return h("group",null,
      h("mesh",{position:[0,plateY-.052,0]},h("boxGeometry",{args:[2.72,.1,2.62]}),h("meshBasicMaterial",{color:"#101a20"})),
      h("primitive",{object:grid,position:[0,plateY+.002,0]}),
      h(Inlay,{height:veinY}),
      h(Halo,{pos:[0,veinY+.022,.61],color:"#39cbe2",radius:.59,intensity:.80}),
      h("mesh",{position:[0,veinY,.61],rotation:[-Math.PI/2,0,0]},h("ringGeometry",{args:[.122,.136,48]}),h("meshBasicMaterial",{color:"#8ce9ed",side:THREE.DoubleSide})),
      h(Crystal,{state}),
      h(Seed,{heat:heatOf(state)}),
      ...choices.map(c=>h(Ghost,{key:c.id,choice:c,session})));
  }

  function Hud({session}) {
    const state=useStateOf(session);
    const [muted,setMuted]=React.useState(true);
    const audio=React.useRef(null);
    const [docHidden,setDocHidden]=React.useState(false);
    React.useEffect(()=>{
      const update=()=>{setDocHidden(document.hidden); session.pause(document.hidden);};
      update(); document.addEventListener("visibilitychange",update);
      return ()=>{document.removeEventListener("visibilitychange",update);};
    },[session]);
    React.useEffect(()=>()=>{if(audio.current) audio.current.close().catch(()=>{});},[]);
    React.useEffect(()=>{
      const ctx=audio.current;
      if (!ctx || muted || docHidden || !state.last || !state.turn) return;
      const osc=ctx.createOscillator(), volume=ctx.createGain();
      osc.type="sine"; osc.frequency.value={grow:196,think:392,cool:293.66}[state.last.op];
      volume.gain.setValueAtTime(.0001,ctx.currentTime);volume.gain.exponentialRampToValueAtTime(.055,ctx.currentTime+.012);
      volume.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+.31);
      osc.connect(volume);volume.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+.32);
      osc.onended=()=>{osc.disconnect();volume.disconnect();};
    },[state.turn,state.last,muted,docHidden]);
    function sound() {
      if (!audio.current) {
        const Ctx=window.AudioContext||window.webkitAudioContext;
        if (!Ctx) return;
        audio.current=new Ctx();
      }
      audio.current.resume().catch(()=>{});setMuted(!muted);
    }
    const manual=state.phase==="learn"||state.phase==="intervene";
    const ended=["won","lost","quiet"].includes(state.phase);
    const phases={learn:gameText("Обучение"),rehearse:gameText("Первый повтор"),intervene:gameText("Твой ход"),ready:gameText("Привычка готова"),auto:gameText("Автономия"),won:gameText("Сингулярность"),lost:gameText("Перегрев"),quiet:gameText("Тишина")};
    const tape=state.memory.length ? [...state.memory,state.third] : [...state.history];
    while (tape.length<3) tape.push(null);
    const btn=(label,onClick,details={})=>h("button",{type:"button",onClick,...details},label);
    const choices=growthChoices(state);
    return h("div",{className:"ctm-hud",lang:gameLanguage},
      h("style",null,STYLE),
      h("header",{className:"ctm-head"},
        h("div",null,h("strong",null,gameText("Компьютрониум")),h("span",{className:"ctm-subtitle"},gameText("Первая привычка"))),
        h("div",{className:"ctm-tools"},btn(muted?gameText("Звук выкл."):gameText("Звук вкл."),sound,{"aria-pressed":!muted}))),
      h("div",{className:"ctm-gauges"},
        h("span",null,gameText("Такт") + " ",h("b",null,String(state.turn).padStart(2,"0"))),
        h("span",null,gameText("Мысли") + " ",h("b",null,String(state.thoughts).padStart(2,"0"))),
        h("span",{className:heatOf(state)>=9?"ctm-hot":""},gameText("Тепло") + " ",h("b",null,heatOf(state)+" / 12"))),
      h("section",{className:"ctm-dock"},
        h("div",{className:"ctm-status"},h("strong",null,phases[state.phase]),h("span",{"aria-live":"polite"},state.phase==="auto"?gameText("Круг {0} из 3").replace("{0}",Math.min(3,Math.floor(state.beat/3)+1)):gameText(state.note))),
        h("div",{className:"ctm-memory","aria-label":gameText("Память")},h("small",null,gameText("Память")),...tape.map((a,i)=>h("span",{key:i,className:(a?"":"ctm-empty ")+((state.phase==="auto"||state.phase==="rehearse")&&state.beat%tape.length===i?"ctm-playing":"")},a?marks[a.op]+" "+names[a.op]:"· · ·"))),
        manual&&h("div",{className:"ctm-actions"},
          btn(gameText("∿ Думать"),()=>session.act({op:"think"})), btn(gameText("◌ Остыть"),()=>session.act({op:"cool"})),
          ...choices.map(c=>btn(gameText(c.name),()=>session.act({op:"grow",target:c.id}),{key:c.id,disabled:!c.enabled,className:c.id==="vein"?"ctm-cold":c.id==="bridge"?"ctm-bridge":""}))),
        state.phase==="ready"&&btn(gameText("Отпустить"),()=>session.act({op:"release"}),{className:"ctm-main"}),
        (ended||state.phase==="ready")&&h("div",{className:"ctm-actions"},btn(gameText("Вернуть один ход"),session.rewind,{disabled:!session.canRewind()}),btn(gameText("Новый кристалл"),session.reset)),
        state.phase==="learn"&&state.turn>0&&h("button",{className:"ctm-undo",onClick:session.rewind,type:"button"},gameText("Назад на ход"))));
  }
  return {Scene,Hud,createSession};
}

const STYLE=`
.ctm-hud{box-sizing:border-box;position:absolute;inset:0;pointer-events:none;display:flex;flex-direction:column;justify-content:flex-start;color:#eee6cb;font:500 clamp(12px,1.3vw,16px)/1.35 system-ui,-apple-system,BlinkMacSystemFont,"Arial",sans-serif;text-shadow:0 1px 5px #000}
.ctm-hud *{box-sizing:border-box}.ctm-head,.ctm-gauges,.ctm-dock{background:#0a1116ed;background:linear-gradient(100deg,#090e13fa,#101817e8);backdrop-filter:blur(8px)}
.ctm-head{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #957c57;padding:8px max(12px,3vw);gap:8px}
.ctm-head{padding-right:max(60px,5vw)}.ctm-head strong{font-weight:650;font-size:clamp(16px,2.55vw,32px);letter-spacing:-.045em;color:#fff2ce}
.ctm-subtitle{color:#c8b99b;border-left:1px solid #826c47;padding-left:16px;margin-left:16px}
.ctm-tools,.ctm-actions,.ctm-memory{display:flex;gap:7px;flex-wrap:wrap;align-items:center}
.ctm-hud button{pointer-events:auto;appearance:none;font:inherit;color:#f3e5be;border:1px solid #ae946b;border-radius:4px;padding:8px 13px;background:#141719;min-height:38px;cursor:pointer;line-height:1.15;text-shadow:none}
.ctm-hud button:hover,.ctm-hud button:focus-visible{background:#353022;border-color:#ffe5ab;outline:1px solid #ffe5ab;outline-offset:2px}
.ctm-hud button:disabled{opacity:.42;cursor:default;outline:0}.ctm-tools button,.ctm-hud .ctm-undo{border-color:#514d40;font-size:12px;min-height:32px}
.ctm-gauges{display:flex;gap:15px;align-self:flex-start;margin:10px max(12px,3vw);padding:6px 12px;border:1px solid #514d40;border-radius:3px}
.ctm-gauges span{color:#b7b5a6}.ctm-gauges b{color:#ffeac6}.ctm-gauges .ctm-hot b{color:#ffaf58}
.ctm-dock{pointer-events:auto;position:absolute;bottom:0;left:0;right:0;border-top:1px solid #9c825e;padding:9px max(12px,3vw) max(10px,env(safe-area-inset-bottom));display:grid;grid-template-columns:auto 1fr;align-items:center;gap:8px 22px}
.ctm-status{grid-column:1 / -1;display:flex;align-items:baseline;gap:12px}.ctm-status strong{font-size:1.13em;white-space:nowrap;color:#ffdda1}.ctm-status span{color:#e0ddcc}
.ctm-memory small{font-size:.77em;color:#b5ac99;letter-spacing:.04em}.ctm-memory span{display:inline-block;padding:4px 8px;border-bottom:2px solid #8f7c58;color:#e7dabd;border-radius:1px}.ctm-memory .ctm-empty{color:#9f9784;border-color:#656056}.ctm-memory .ctm-playing{color:#fff6d9;border-color:#ffc468;background:#5b3e22}
.ctm-hud .ctm-bridge,.ctm-hud .ctm-main{color:#fff4d5;border-color:#ffbb63;background:#523a20}.ctm-hud .ctm-cold{color:#aff9ff;border-color:#589ba6}.ctm-hud .ctm-undo{width:max-content;color:#bfbba7}
@media(max-width:700px){.ctm-head{padding:5px 57px 5px 10px}.ctm-tools{gap:4px}.ctm-tools button{padding:5px 7px}.ctm-subtitle{display:none}.ctm-dock{display:flex;flex-wrap:wrap;gap:6px;padding:7px 10px max(8px,env(safe-area-inset-bottom));max-height:43%;overflow:auto}.ctm-status{width:100%;gap:6px;align-items:baseline}.ctm-gauges{margin:5px 10px;gap:12px;padding:4px 7px}.ctm-hud button{padding:6px 8px;min-height:34px}.ctm-memory span{padding:2px 5px}.ctm-actions{gap:5px}.ctm-hud .ctm-undo{min-height:28px}.ctm-memory{gap:3px}}
`;
