import test from "node:test";
import assert from "node:assert/strict";
import { canAnimateTitle, titleKeyframe, playTitleMotion, captureTitle, captureOutgoingWorkspace, playWorkspaceMotion, TITLE_MOTION_DURATION, TITLE_MOTION_EASING, type TitleSnapshot } from "./shared-title-motion.ts";

const source: TitleSnapshot = {
  x:63, y:329, width:114.2, height:17, text:"Espacio 3D", fontFamily:"system-ui",
  fontSize:"13.76px", fontWeight:"700", fontStyle:"normal", lineHeight:"17px",
  letterSpacing:"normal", color:"rgb(15, 23, 42)", textAlign:"left",
  whiteSpace:"normal", overflowWrap:"anywhere", wordBreak:"normal",
};
const destination: TitleSnapshot = { ...source, x:68, y:111, width:126.1, height:19, fontSize:"16px", fontWeight:"760", lineHeight:"19.2px" };
test("the title follows its measured start and end positions with no opacity fade", () => {
  assert.equal(titleKeyframe(source).transform, "translate3d(63px, 329px, 0)");
  assert.equal(titleKeyframe(destination).transform, "translate3d(68px, 111px, 0)");
  assert.equal(titleKeyframe(source).width, "115px");
  assert.equal(titleKeyframe(destination).fontSize, "16px");
  assert.equal(titleKeyframe(destination).opacity, undefined);
  assert.equal(TITLE_MOTION_DURATION, 650);
  assert.equal(TITLE_MOTION_EASING, "cubic-bezier(.42, 0, .35, 1)");
});
test("only the same non-hidden title moves; unchanged geometry skips animation", () => {
  assert.equal(canAnimateTitle(source, destination), true);
  assert.equal(canAnimateTitle(destination, source), true);
  assert.equal(canAnimateTitle(source, {...destination,text:"Calendario"}), false);
  assert.equal(canAnimateTitle(source, {...destination,width:0}), false);
  assert.equal(canAnimateTitle(null, destination), false);
  assert.equal(canAnimateTitle(source, source), false);
});
function mockBrowser(callback: (context: { target: HTMLElement; getMoving: () => HTMLElement | null; resolve: () => void; reject: () => void; frames: () => Keyframe[]; duration: () => number | undefined; start: () => number | undefined; easing: () => string | undefined }) => void | Promise<void>) {
  const priorWindow = Object.getOwnPropertyDescriptor(globalThis,"window");
  const priorDocument = Object.getOwnPropertyDescriptor(globalThis,"document");
  let moving: HTMLElement | null = null;
  let frames: Keyframe[] = [];
  let duration: number | undefined;
  let easing: string | undefined;
  let resolve!: () => void, reject!: () => void;
  const finished = new Promise<void>((yes,no) => {resolve=yes;reject=()=>no(Error("cancelled"));});
  const animation = {finished,playState:"running",cancel:reject,startTime:undefined as number | undefined};
  const bounds = {left:destination.x,top:destination.y,width:destination.width,height:destination.height};
  const target = {isConnected:true,textContent:destination.text,style:{opacity:""},getBoundingClientRect:()=>bounds,animate:()=>animation} as unknown as HTMLElement;
  const copy = {isConnected:true,className:"",style:{},textContent:"",setAttribute:()=>{},remove:()=>{moving=null;},getBoundingClientRect:()=>bounds,animate:(value:Keyframe[],opts:KeyframeAnimationOptions)=>{frames=value;duration=Number(opts.duration);easing=opts.easing;return animation;}} as unknown as HTMLElement;
  Object.defineProperty(globalThis,"window",{configurable:true,value:{getComputedStyle:()=>destination}});
  Object.defineProperty(globalThis,"document",{configurable:true,value:{timeline:{currentTime:42},createElement:()=>copy,body:{appendChild:(element:HTMLElement)=>{moving=element;}}}});
  return Promise.resolve().then(()=>callback({target,getMoving:()=>moving,resolve,reject,frames:()=>frames,duration:()=>duration,start:()=>animation.startTime,easing:()=>easing})).finally(()=>{
    if (priorWindow) Object.defineProperty(globalThis,"window",priorWindow); else Reflect.deleteProperty(globalThis,"window");
    if (priorDocument) Object.defineProperty(globalThis,"document",priorDocument); else Reflect.deleteProperty(globalThis,"document");
  });
}
test("a single visible copy moves and the real title is restored on completion", async () => {
  await mockBrowser(async c=>{
    assert.equal(captureTitle(c.target)?.text, source.text);
    const motion=playTitleMotion(source,c.target);
    assert.ok(motion);
    assert.equal(c.target.style.opacity,"0");
    assert.equal(c.getMoving()?.textContent,source.text);
    assert.equal(c.frames()[0].transform,titleKeyframe(source).transform);
    assert.equal(c.frames()[1].transform,titleKeyframe(destination).transform);
    assert.equal(c.duration(),TITLE_MOTION_DURATION);
    c.resolve(); await Promise.resolve();
    assert.equal(c.target.style.opacity,"");
    assert.equal(c.getMoving(),null);
    assert.equal(motion.snapshot(),null);
  });
});
test("interruptions restore the title and remove the temporary copy", async () => {
  await mockBrowser(async c=>{
    c.target.style.opacity=".9";
    const motion=playTitleMotion(source,c.target);
    assert.ok(motion?.snapshot());
    motion?.cancel(); await Promise.resolve();
    assert.equal(c.target.style.opacity,".9");
    assert.equal(c.getMoving(),null);
  });
});
test("unsupported animation APIs leave the real heading visible", async () => {
  await mockBrowser(c=>{
    Object.defineProperty(c.target,"animate",{value:undefined});
    assert.equal(playTitleMotion(source,c.target),null);
    assert.equal(c.target.style.opacity,"");
    assert.equal(c.getMoving(),null);
  });
});

test("outgoing workspace and shared title start on exactly the same timeline", async () => {
  await mockBrowser(async c=>{
    let fadeFrames: Keyframe[] = [];
    let fadeOptions: KeyframeAnimationOptions = {};
    let resolveFade!: () => void;
    let rejectFade!: () => void;
    const finished = new Promise<void>((yes,no) => {resolveFade=yes;rejectFade=()=>no(Error("cancelled"));});
    const fade = {finished,playState:"running",cancel:rejectFade,startTime:undefined as number | undefined};
    let removed = false;
    let locked = false;
    const layer = {animate:(frames:Keyframe[],opts:KeyframeAnimationOptions)=>{fadeFrames=frames;fadeOptions=opts;return fade;}} as unknown as HTMLElement;
    const workspace = {setAttribute:()=>{locked=true;},removeAttribute:()=>{locked=false;}} as unknown as HTMLElement;
    const motion=playWorkspaceMotion({layer,workspace,restoreTitle:()=>assert.fail("shared title should move"),remove:()=>{removed=true;}}, source,c.target);
    assert.ok(motion);
    assert.equal(c.target.style.opacity,"0");
    assert.equal(locked,true);
    assert.equal(fade.startTime,c.start());
    assert.equal(fade.startTime,42);
    assert.equal(fadeOptions.duration,c.duration());
    assert.equal(fadeOptions.easing,c.easing());
    assert.deepEqual(fadeFrames,[{opacity:1},{opacity:0}]);
    assert.equal(removed,false);
    resolveFade(); await Promise.resolve();
    assert.equal(removed,true);
    assert.equal(locked,false);
    assert.equal(c.target.style.opacity,"");
    assert.equal(c.getMoving(),null);
  });
});
test("cancelling the crossfade always unlocks the real workspace", async () => {
  await mockBrowser(async c=>{
    let rejectFade!: () => void;
    const finished = new Promise<void>((_,no) => {rejectFade=()=>no(Error("cancelled"));});
    const fade={finished,playState:"running",cancel:rejectFade};
    let removed=false,locked=false;
    const layer={animate:()=>fade} as unknown as HTMLElement;
    const workspace={setAttribute:()=>{locked=true;},removeAttribute:()=>{locked=false;}} as unknown as HTMLElement;
    const motion=playWorkspaceMotion({layer,workspace,restoreTitle:()=>{},remove:()=>{removed=true;}},source,c.target);
    assert.ok(motion);
    motion.cancel(); await Promise.resolve();
    assert.equal(removed,true);
    assert.equal(locked,false);
    assert.equal(c.target.style.opacity,"");
  });
});
test("outgoing scene is inert and preserves scroll position without duplicating the title", () => {
  const priorDocument=Object.getOwnPropertyDescriptor(globalThis,"document");
  const priorInput=Object.getOwnPropertyDescriptor(globalThis,"HTMLInputElement");
  function node(scrollTop=0) {
    return {scrollTop,scrollLeft:0,style:{opacity:""},removeAttribute:()=>{},setAttribute:()=>{}};
  }
  const oldTitle=node(), oldList=node(87), copiedTitle=node(), copiedList=node();
  let appended=false, removed=false;
  const layer={
    style:{},inert:false,classList:{add:()=>{}},removeAttribute:()=>{},setAttribute:()=>{},
    querySelectorAll:()=>[copiedTitle,copiedList],remove:()=>{removed=true;}
  };
  const root={
    isConnected:true,animate:()=>{},getBoundingClientRect:()=>({left:0,top:40,width:390,height:750}),
    cloneNode:()=>layer,querySelectorAll:()=>[oldTitle,oldList]
  } as unknown as HTMLElement;
  Object.defineProperty(globalThis,"HTMLInputElement",{configurable:true,value:class {}});
  Object.defineProperty(globalThis,"document",{configurable:true,value:{body:{appendChild:()=>{appended=true;}}}});
  try {
    const outgoing=captureOutgoingWorkspace(root,oldTitle as unknown as HTMLElement);
    assert.ok(outgoing);
    assert.equal(layer.inert,true);
    assert.equal(appended,true);
    assert.equal(copiedList.scrollTop,87);
    assert.equal(copiedTitle.style.opacity,"0");
    assert.equal(oldTitle.style.opacity,"");
    assert.equal((layer.style as {opacity?:string}).opacity,"1");
    outgoing.restoreTitle();
    assert.equal(copiedTitle.style.opacity,"");
    outgoing.remove();
    assert.equal(removed,true);
  } finally {
    if (priorDocument) Object.defineProperty(globalThis,"document",priorDocument); else Reflect.deleteProperty(globalThis,"document");
    if (priorInput) Object.defineProperty(globalThis,"HTMLInputElement",priorInput); else Reflect.deleteProperty(globalThis,"HTMLInputElement");
  }
});
