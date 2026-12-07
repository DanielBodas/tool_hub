'use strict';
const seed=()=>({next:12,groups:[{id:1,name:'Salario',weight:1},{id:2,name:'Bienestar',weight:1},{id:3,name:'Carrera',weight:1}],concepts:[
{id:4,g:1,name:'Salario fijo',kind:'number',unit:'€/año',low:45000,high:85000,weight:1,personal:50},
{id:5,g:2,name:'Vacaciones',kind:'mixed',unit:'días/año',low:20,high:30,weight:1,personal:50},
{id:6,g:2,name:'Desplazamiento',kind:'commute',unit:'€/año',low:3000,high:0,weight:1,personal:50,rate:.25},
{id:7,g:3,name:'Crecimiento',kind:'personal',unit:'',low:0,high:10,weight:1,personal:100}],offers:[
{id:8,name:'Puesto actual',v:{4:{n:60000},5:{n:27,p:9},6:{km:12,min:25,days:110,p:8},7:{p:6}}},
{id:9,name:'Oferta de ejemplo',v:{4:{n:69000},5:{n:23,p:6},6:{km:30,min:45,days:160,p:4},7:{p:9}}}]});
const has=(x)=>typeof x==='number'&&Number.isFinite(x);
const mean=(a)=>{const w=a.reduce((n,x)=>n+x.w,0);return w?a.reduce((n,x)=>n+x.score*x.w,0)/w:null};
const annual=(c,v)=>has(v.km)&&has(v.days)?v.km*2*v.days*c.rate:null;
function scoreConcept(c,v={}){
 const x=c.kind==='commute'?annual(c,v):v.n;
 const a=has(x)&&c.low!==c.high?Math.max(0,Math.min(100,(x-c.low)/(c.high-c.low)*100)):null;
 const b=has(v.p)&&v.p>=0&&v.p<=10?v.p*10:null;
 const w=c.kind==='number'?0:c.kind==='personal'?1:c.personal/100;
 return (w<1&&a===null)||(w>0&&b===null)?null:(a??0)*(1-w)+(b??0)*w;
}
function result(s,o){
 let missing=0, optional=0;const gs=s.groups.map(g=>{
 const entries=s.concepts.filter(c=>c.g===g.id&&c.weight>0&&g.weight>0).map(c=>({score:scoreConcept(c,o.v[c.id]),w:c.weight,optional:!!c.optional}));
 missing+=entries.filter(a=>a.score===null&&!a.optional).length;
 optional+=entries.filter(a=>a.score===null&&a.optional).length;
 return {...g,score:mean(entries.filter(a=>a.score!==null)),active:entries.length};
 });
 return {gs,missing,optional,score:mean(gs.filter(g=>g.score!==null).map(g=>({score:g.score,w:g.weight})))};
}
export {seed,has,annual,scoreConcept,result};
