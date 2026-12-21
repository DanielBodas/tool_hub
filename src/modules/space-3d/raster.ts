import type { Geometry } from "./geometry";
export type View = { az:number; el:number; zoom:number; cut:boolean; roof:boolean; x:number; y:number; low:boolean };
export const defaultView: View = { az:-2.32,el:.82,zoom:1,cut:true,roof:false,x:0,y:0,low:false };
export function renderer(canvas: HTMLCanvasElement, geometry:Geometry) {
  const context=canvas.getContext("2d",{alpha:true});
  if(!context) throw Error("Este navegador no permite utilizar el visor 3D.");
  const ctx: CanvasRenderingContext2D=context;
  const shadeCache=geometry.parts.map(part=>{
    const colors=new Uint32Array(part.normals.length/3);
    for(let i=0,j=0;i<colors.length;i++,j+=3){
      const nx=part.normals[j],ny=part.normals[j+1],nz=part.normals[j+2];
      const shade=.56+.37*Math.max(0,-.42*nx-.34*ny+.84*nz)+.12*Math.max(0,.76*nx+.29*ny+.57*nz);
      const [r,g,b]=part.color.map(v=>Math.min(255,Math.round(v*shade)));
      colors[i]=(255<<24)|(b<<16)|(g<<8)|r;
    }
    return colors;
  });
  let frame:ImageData|null=null,depth:Float32Array|null=null,pixels:Uint32Array|null=null;
  return function draw(v:View) {
    const cw=Math.max(1,canvas.clientWidth),ch=Math.max(1,canvas.clientHeight),ar=cw/ch,cap=v.low?600:1250;
    const dpr=Math.min(window.devicePixelRatio||1,cap/Math.max(cw,ch)),w=Math.max(1,Math.round(cw*dpr)),h=Math.max(1,Math.round(ch*dpr));
    if(!frame||canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;frame=ctx.createImageData(w,h);pixels=new Uint32Array(frame.data.buffer);depth=new Float32Array(w*h)}
    const pix=pixels!,zbuf=depth!;pix.fill(0);zbuf.fill(-Infinity);
    const s=h*v.zoom/Math.max(14.1,14.1/ar),ca=Math.cos(v.az),sa=Math.sin(v.az),ce=Math.cos(v.el),se=Math.sin(v.el);
    const x0=-sa*s,x1=ca*s,y0=se*ca*s,y1=se*sa*s,y2=-ce*s,z0=ce*ca,z1=ce*sa,z2=se;
    const ox=w/2+v.x*dpr,oy=h/2+v.y*dpr;
    for(let m=0;m<geometry.parts.length;m++){
      const part=geometry.parts[m], p=part.positions,n=part.normals,colors=shadeCache[m];
      if(part.roof&&!v.roof)continue;
      if(v.cut&&part.wall&&((part.axis===0&&part.center[0]*ca>.30)||(part.axis===1&&part.center[1]*sa>.30)))continue;
      for(let t=0,j=0,k0=0;t<colors.length;t++,j+=9,k0+=3){
        if(n[k0]*z0+n[k0+1]*z1+n[k0+2]*z2<=0)continue;
        const ax=p[j]*x0+p[j+1]*x1+ox,ay=p[j]*y0+p[j+1]*y1+p[j+2]*y2+oy,az=p[j]*z0+p[j+1]*z1+p[j+2]*z2;
        const bx=p[j+3]*x0+p[j+4]*x1+ox,by=p[j+3]*y0+p[j+4]*y1+p[j+5]*y2+oy,bz=p[j+3]*z0+p[j+4]*z1+p[j+5]*z2;
        const cx=p[j+6]*x0+p[j+7]*x1+ox,cy=p[j+6]*y0+p[j+7]*y1+p[j+8]*y2+oy,cz=p[j+6]*z0+p[j+7]*z1+p[j+8]*z2;
        const abx=bx-ax,aby=by-ay,acx=cx-ax,acy=cy-ay,area=abx*acy-aby*acx;
        if(Math.abs(area)<.001)continue;
        const l=Math.max(0,Math.floor(Math.min(ax,bx,cx))),r=Math.min(w-1,Math.ceil(Math.max(ax,bx,cx))),top=Math.max(0,Math.floor(Math.min(ay,by,cy))),bottom=Math.min(h-1,Math.ceil(Math.max(ay,by,cy)));
        if(l>r||top>bottom)continue;
        const inv=1/area,du=acy*inv,dv=-aby*inv,dyu=-acx*inv,dyv=abx*inv;
        const dzx=(bz-az)*du+(cz-az)*dv,dzy=(bz-az)*dyu+(cz-az)*dyv;
        let u0=((l+.5-ax)*acy-(top+.5-ay)*acx)*inv,v0=(abx*(top+.5-ay)-aby*(l+.5-ax))*inv,d0=az+u0*(bz-az)+v0*(cz-az);
        for(let y=top;y<=bottom;y++){
          let u=u0,q=v0,d=d0,k=y*w+l;
          for(let x=l;x<=r;x++,k++,u+=du,q+=dv,d+=dzx)if(u>=-.00001&&q>=-.00001&&u+q<=1.00001&&d>zbuf[k]){zbuf[k]=d;pix[k]=colors[t]}
          u0+=dyu;v0+=dyv;d0+=dzy;
        }
      }
    }
    ctx.putImageData(frame,0,0);
  };
}
