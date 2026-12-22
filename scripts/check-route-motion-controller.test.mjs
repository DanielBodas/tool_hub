/** Deterministic integration test of the actual controller, not only its policy.
 * A minimal DOM/animation clock lets it run without a browser installation.
 * The separate check-route-motion.mjs provides real-browser smoke coverage. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  beginHubRouteMotion, getHubRouteTitle, subscribeHubRouteTitle,
  findVisibleHeaderTitle,
} from "../src/lib/hub-route-motion.ts";

test("the controller animates a title before a slow server route, preserves the branded splash, and animates back", async () => {
  let now=0, nextFrame=0;
  const frames=new Map(), animations=[];
  const names=["window","document","performance","requestAnimationFrame","cancelAnimationFrame","getComputedStyle",
    "HTMLInputElement","HTMLTextAreaElement","HTMLSelectElement","HTMLCanvasElement","HTMLIFrameElement","HTMLVideoElement","HTMLAudioElement"];
  const originals=new Map(names.map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
  const rect=(x,y,width,height)=>({left:x,top:y,right:x+width,bottom:y+height,width,height});
  class Element {
    constructor(tag,bounds=rect(0,0,390,844),text=""){
      this.tag=tag;this.bounds=bounds;this.textContent=text;this.children=[];this.parentElement=null;
      this.attributes=new Map();this.dataset={};this.style={opacity:"",setProperty(k,v){this[k]=v;}};
      this.className="";this.scrollTop=0;this.scrollLeft=0;this.inert=false;
    }
    get isConnected(){return this===doc.body||!!this.parentElement?.isConnected;}
    getBoundingClientRect(){return this.bounds;}
    getClientRects(){return this.isConnected?[this.bounds]:[];}
    setAttribute(k,v){this.attributes.set(k,String(v));if(k.startsWith("data-"))this.dataset[k.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=String(v);}
    hasAttribute(k){return this.attributes.has(k);}
    removeAttribute(k){this.attributes.delete(k);if(k.startsWith("data-"))delete this.dataset[k.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())];}
    append(...elements){elements.forEach(element=>this.appendChild(element));}
    appendChild(element){element.parentElement=this;this.children.push(element);return element;}
    remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(e=>e!==this);this.parentElement=null;}
    clear(){for(const child of [...this.children])child.remove();}
    matches(q){if(q==="*")return true;if(q.startsWith("."))return this.className.split(" ").includes(q.slice(1));if(q.startsWith("["))return this.hasAttribute(q.slice(1,-1));return this.tag===q;}
    querySelectorAll(q){return this.children.flatMap(e=>[...(e.matches(q)?[e]:[]),...e.querySelectorAll(q)]);}
    querySelector(q){return this.querySelectorAll(q)[0]??null;}
    cloneNode(deep){const copy=new Element(this.tag,this.bounds,this.textContent);copy.className=this.className;Object.assign(copy.style,this.style);for(const [k,v] of this.attributes)copy.setAttribute(k,v);if(deep)for(const e of this.children)copy.appendChild(e.cloneNode(true));return copy;}
    scrollIntoView(){}
    animate(keyframes,options){
      let resolve,reject;const finished=new Promise((yes,no)=>{resolve=yes;reject=no;});
      const a={element:this,keyframes,options,startTime:now,playState:"running",finished,
        finish(){this.playState="finished";resolve();},cancel(){this.playState="idle";reject(Error("cancelled"));}};
      animations.push(a);return a;
    }
  }
  const doc={body:new Element("body"),documentElement:new Element("html"),
    timeline:{get currentTime(){return now;}},createElement:tag=>new Element(tag),
    querySelector:q=>doc.body.querySelector(q),
    getElementById:id=>doc.body.querySelectorAll("*").find(e=>e.attributes.get("id")===id)??null};
  const media={matches:false,addEventListener(){},removeEventListener(){}};
  const style=e=>({fontFamily:"system-ui",fontSize:e.tag==="h2"?"16px":"12px",fontWeight:"750",fontStyle:"normal",
    lineHeight:"20px",letterSpacing:"normal",color:"black",textAlign:"left",whiteSpace:"normal",overflowWrap:"normal",wordBreak:"normal",
    paddingLeft:"0px",paddingRight:"0px",visibility:"visible",display:"block"});
  const globals={document:doc,window:{innerWidth:390,innerHeight:844,matchMedia:()=>media,getComputedStyle:style,addEventListener(){},removeEventListener(){}},
    performance:{now:()=>now},getComputedStyle:style,
    requestAnimationFrame:cb=>{frames.set(++nextFrame,cb);return nextFrame;},cancelAnimationFrame:id=>frames.delete(id)};
  for(const name of names)Object.defineProperty(globalThis,name,{configurable:true,value:globals[name]??class {}});
  const header=new Element("header",rect(0,0,390,72));header.setAttribute("data-hub-path","/dashboard");
  const main=new Element("main",rect(0,72,390,772));main.setAttribute("id","app-workspace");
  const content=new Element("div",rect(0,72,390,772));content.className="tool-opening-content";
  doc.body.append(header,main);main.append(content);
  function card(){
    content.clear();
    const dashboard=new Element("section",rect(0,72,390,400));dashboard.setAttribute("data-hub-dashboard","");dashboard.setAttribute("data-hub-dashboard-ready","true");
    const title=new Element("h2",rect(20,180,120,20),"Espacio 3D");title.setAttribute("data-hub-tool-title","space-3d");title.setAttribute("data-hub-title-kind","card");
    dashboard.append(title);content.append(dashboard);return title;
  }
  function toolHeader(){
    if(header.querySelector("[data-hub-tool-title]"))return;
    const h=new Element("span",rect(143,43,105,14),"Espacio 3D");h.setAttribute("data-hub-tool-title","space-3d");h.setAttribute("data-hub-title-kind","header");
    header.append(h);
  }
  const unsubscribe=subscribeHubRouteTitle(()=>{if(header.dataset.hubPath==="/dashboard"){if(getHubRouteTitle())toolHeader();else header.clear();}});
  const phase=()=>doc.documentElement.dataset.hubRouteMotion;
  const currentAnimation=className=>animations.findLast(a=>a.element.className===className);
  async function advance(time){
    now=time;
    for(const animation of animations)if(animation.playState==="running"&&now>=animation.startTime+animation.options.duration)animation.finish();
    await Promise.resolve();
    const callbacks=[...frames.values()];frames.clear();callbacks.forEach(cb=>cb(now));await Promise.resolve();
  }
  try{
    beginHubRouteMotion("space-3d","open",card());
    assert.equal(getHubRouteTitle(),"space-3d");assert.equal(header.dataset.hubPath,"/dashboard");assert.equal(phase(),"waiting");
    await advance(230);
    assert.equal(phase(),"opening-splash");
    assert.ok(currentAnimation("hub-moving-title"),"the moving title must actually be animated");
    assert.equal(currentAnimation("hub-moving-title").startTime,currentAnimation("hub-route-scene").startTime);
    assert.ok(main.hasAttribute("data-route-splash"),"the original splash must appear during title motion");
    await advance(950);
    assert.equal(doc.body.querySelector(".hub-moving-title"),null);
    assert.equal(doc.body.querySelector(".hub-route-scene"),null);
    assert.ok(main.hasAttribute("data-route-splash"));
    assert.equal(findVisibleHeaderTitle("space-3d").style.opacity,"");
    // Real route arrives well beyond the old 3.2-second cancellation.
    await advance(3500);
    header.setAttribute("data-hub-path","/tools/space-3d");content.clear();main.setAttribute("data-opening-held","");
    await advance(3600);
    assert.equal(phase(),"retaining");assert.ok(main.hasAttribute("data-route-splash"));
    main.removeAttribute("data-opening-held");await advance(4200);await advance(4300);
    assert.equal(main.hasAttribute("data-route-splash"),false);
    await advance(4700);
    assert.equal(phase(),undefined);assert.equal(getHubRouteTitle(),null);assert.equal(doc.body.querySelector(".hub-route-scene"),null);
    // Return direction also survives >3.2 s, and title and full scene share a clock.
    beginHubRouteMotion("space-3d","back",findVisibleHeaderTitle("space-3d"));
    await advance(8500);assert.equal(phase(),"waiting");
    header.setAttribute("data-hub-path","/dashboard");header.clear();const target=card();
    await advance(8510);await advance(8600);assert.equal(phase(),"animating");
    assert.equal(currentAnimation("hub-moving-title").startTime,currentAnimation("hub-route-scene").startTime);
    assert.equal(target.style.opacity,"0");await advance(9300);
    assert.equal(target.style.opacity,"");assert.equal(phase(),undefined);
    // A redirect cleans any optimistic title and retained DOM.
    beginHubRouteMotion("space-3d","open",target);
    await advance(9550);assert.equal(phase(),"opening-splash");
    header.setAttribute("data-hub-path","/login");await advance(9600);
    assert.equal(phase(),undefined);assert.equal(doc.body.querySelector(".hub-route-scene"),null);assert.equal(getHubRouteTitle(),null);assert.equal(main.hasAttribute("data-route-splash"),false);
  }finally{
    unsubscribe();
    for(const [name,descriptor] of originals){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else Reflect.deleteProperty(globalThis,name);}
  }
});
