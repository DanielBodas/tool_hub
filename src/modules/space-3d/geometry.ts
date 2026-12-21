import { validateGlbHeader } from "./model.ts";

type Accessor = { bufferView?: number; byteOffset?: number; count: number; componentType: number; type: string; normalized?: boolean; sparse?: unknown };
type BufferView = { buffer?: number; byteOffset?: number; byteLength: number; byteStride?: number };
type Primitive = { attributes: Record<string, number>; indices?: number; material?: number; mode?: number; extensions?: Record<string, unknown> };
type Gltf = {
  accessors?: Accessor[]; bufferViews?: BufferView[]; buffers?: { uri?: string }[];
  meshes?: { name?: string; primitives: Primitive[] }[];
  nodes?: { name?: string; matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[]; mesh?: number; children?: number[] }[];
  materials?: { pbrMetallicRoughness?: { baseColorFactor?: number[]; baseColorTexture?: unknown } }[];
  scenes?: { nodes?: number[] }[]; scene?: number; extensionsRequired?: string[];
};
export type Part = { name: string; positions: Float32Array; normals: Float32Array; color: [number, number, number]; roof: boolean; wall: boolean; center: [number, number, number]; axis: 0 | 1 | 2 };
export type Geometry = { parts: Part[]; triangles: number; textured: boolean };
const identity = [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
function multiply(a: number[], b: number[]) {
  const out = Array<number>(16).fill(0);
  for (let c=0;c<4;c++) for(let r=0;r<4;r++) for(let k=0;k<4;k++) out[c*4+r]+=a[k*4+r]*b[c*4+k];
  return out;
}
function matrix(node: NonNullable<Gltf["nodes"]>[number]) {
  if(node.matrix?.length===16) return node.matrix;
  const [x,y,z,w] = node.rotation ?? [0,0,0,1], [sx,sy,sz] = node.scale ?? [1,1,1], [tx,ty,tz] = node.translation ?? [0,0,0];
  return [(1-2*(y*y+z*z))*sx,2*(x*y+z*w)*sx,2*(x*z-y*w)*sx,0,2*(x*y-z*w)*sy,(1-2*(x*x+z*z))*sy,2*(y*z+x*w)*sy,0,2*(x*z+y*w)*sz,2*(y*z-x*w)*sz,(1-2*(x*x+y*y))*sz,0,tx,ty,tz,1];
}
function transform(m: number[], x: number, y: number, z: number) {
  // glTF Y-up -> viewer Z-up (right-handed).
  return [m[0]*x+m[4]*y+m[8]*z+m[12], -(m[2]*x+m[6]*y+m[10]*z+m[14]), m[1]*x+m[5]*y+m[9]*z+m[13]];
}
function rgb(v: number) {const c=Math.max(0,Math.min(1,v));return Math.round(255*(c<=.00313?12.92*c:1.055*c**(1/2.4)-.055))}
export function parseGlb(buffer: ArrayBuffer): Geometry {
  const dv = new DataView(buffer);
  if (!validateGlbHeader(new Uint8Array(buffer), buffer.byteLength)) throw Error("El archivo no es un GLB 2.0 válido.");
  let gltf: Gltf | undefined, bin: DataView | undefined;
  for(let offset=12;offset+8<=buffer.byteLength;) {
    const len=dv.getUint32(offset,true), type=dv.getUint32(offset+4,true), start=offset+8;
    if(start+len>buffer.byteLength) throw Error("El GLB está incompleto.");
    if(type===0x4e4f534a) gltf=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,start,len)).trim()) as Gltf;
    if(type===0x004e4942) bin=new DataView(buffer,start,len);
    offset=start+len;
  }
  if(!gltf || !bin) throw Error("No se encontró la geometría incluida en el archivo.");
  if(gltf.buffers?.some(b=>b.uri) || gltf.extensionsRequired?.some(e=>e==="KHR_draco_mesh_compression"||e==="EXT_meshopt_compression")) throw Error("Usa GLB con geometría incluida y sin compresión Draco/Meshopt.");
  const accessors=gltf.accessors??[], views=gltf.bufferViews??[], meshes=gltf.meshes??[], nodes=gltf.nodes??[];
  const widths: Record<number,number>={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4};
  function accessor(index: number, components: number) {
    const a=accessors[index];
    if(!a || a.bufferView===undefined || a.sparse || !Number.isInteger(a.count) || a.count<0 || a.count>3_000_000) throw Error("Tipos de malla GLB no compatibles.");
    if((components===3&&a.type!=="VEC3")||(components===1&&a.type!=="SCALAR")) throw Error("Atributo GLB incorrecto.");
    const view=views[a.bufferView], width=widths[a.componentType];
    if(!view||!width||view.buffer&&view.buffer!==0) throw Error("Buffer GLB no válido.");
    const offset=(view.byteOffset??0)+(a.byteOffset??0),stride=view.byteStride??(width*components);
    if((a.count>0 && offset+(a.count-1)*stride+components*width>bin!.byteLength)||offset<0||stride<components*width) throw Error("Buffer GLB fuera de límites.");
    function at(i: number,c=0) {
      if(i<0||i>=a.count||!Number.isInteger(i)) throw Error("Índice de geometría no válido.");
      const p=offset+i*stride+c*width, b=bin!;
      let value=a.componentType===5126?b.getFloat32(p,true):a.componentType===5125?b.getUint32(p,true):
        a.componentType===5123?b.getUint16(p,true):a.componentType===5122?b.getInt16(p,true):a.componentType===5121?b.getUint8(p):b.getInt8(p);
      if(a.normalized) {
        const d:Record<number,number>={5120:127,5121:255,5122:32767,5123:65535,5125:4294967295,5126:1};
        value=Math.max(-1,value/d[a.componentType]);
      }
      return value;
    }
    return { count:a.count, at };
  }
  let triangles=0,textured=false;
  const parts: Part[]=[], allMin=[Infinity,Infinity,Infinity], allMax=[-Infinity,-Infinity,-Infinity];
  const visit=(index:number,parent:number[],ancestry:Set<number>)=>{
    if(ancestry.has(index)||ancestry.size>100||!nodes[index]) throw Error("Jerarquía del GLB no válida.");
    const node=nodes[index], w=multiply(parent,matrix(node)), stack=new Set(ancestry).add(index);
    if(node.mesh!==undefined){
      const mesh=meshes[node.mesh]; if(!mesh) throw Error("Malla GLB no encontrada.");
      for(const prim of mesh.primitives){
        if((prim.mode??4)!==4 || prim.attributes.POSITION===undefined) continue;
        if(prim.extensions?.KHR_draco_mesh_compression) throw Error("Exporta el GLB sin compresión Draco.");
        const pos=accessor(prim.attributes.POSITION,3), idx=prim.indices===undefined?undefined:accessor(prim.indices,1), length=idx?.count??pos.count;
        const count=Math.floor(length/3);
        if(triangles+count>350000) throw Error("El archivo supera 350.000 triángulos. Exporta una versión simplificada.");
        const positions=new Float32Array(count*9), normals=new Float32Array(count*3), min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
        const name=(node.name??mesh.name??"Malla").slice(0,100), pbr=gltf!.materials?.[prim.material??-1]?.pbrMetallicRoughness, c=pbr?.baseColorFactor??[.6,.65,.7,1];
        textured ||= !!pbr?.baseColorTexture;
        for(let i=0;i<length-length%3;i++){
          const v=idx?idx.at(i):i;
          const p=transform(w,pos.at(v,0),pos.at(v,1),pos.at(v,2));
          for(let k=0;k<3;k++){
            if(!Number.isFinite(p[k])) throw Error("Coordenadas GLB no válidas.");
            positions[i*3+k]=p[k];min[k]=Math.min(min[k],p[k]);max[k]=Math.max(max[k],p[k]);allMin[k]=Math.min(allMin[k],p[k]);allMax[k]=Math.max(allMax[k],p[k]);
          }
        }
        for(let i=0,j=0;i<count;i++,j+=9){
          const ax=positions[j+3]-positions[j],ay=positions[j+4]-positions[j+1],az=positions[j+5]-positions[j+2],bx=positions[j+6]-positions[j],by=positions[j+7]-positions[j+1],bz=positions[j+8]-positions[j+2];
          const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx,n=Math.hypot(nx,ny,nz)||1;
          normals.set([nx/n,ny/n,nz/n],i*3);
        }
        if(!count) continue;
        const dim=max.map((v,k)=>v-min[k]),center=min.map((v,k)=>(v+max[k])/2) as Part["center"];
        const axis=(dim[0]<=dim[1]&&dim[0]<=dim[2]?0:dim[1]<=dim[2]?1:2) as Part["axis"];
        parts.push({name,positions,normals,color:[rgb(c[0]),rgb(c[1]),rgb(c[2])],
          roof:/techo|ceiling|roof|falso techo/i.test(name),
          wall:axis!==2&&/pared|wall|lateral|paño|dintel|antepecho|retorno|espejo|ventana|puerta|marco|persiana|reja|carpinter/i.test(name),center,axis});
        triangles+=count;
      }
    }
    for(const child of node.children??[])visit(child,w,stack);
  };
  const scene=gltf.scenes?.[gltf.scene??0],children=new Set(nodes.flatMap(n=>n.children??[]));
  for(const node of scene?.nodes??nodes.map((_,i)=>i).filter(i=>!children.has(i)))visit(node,identity,new Set());
  if(!triangles) throw Error("El modelo no tiene superficies trianguladas visibles.");
  const center=allMin.map((v,k)=>(v+allMax[k])/2),extent=Math.max(...allMax.map((v,k)=>v-allMin[k]));
  if(!Number.isFinite(extent)||extent<=0)throw Error("El modelo tiene dimensiones inválidas.");
  const factor=10/extent;
  for(const part of parts){
    for(let i=0;i<part.positions.length;i++)part.positions[i]=(part.positions[i]-center[i%3])*factor;
    for(let k=0;k<3;k++)part.center[k]=(part.center[k]-center[k])*factor;
  }
  return {parts,triangles,textured};
}
