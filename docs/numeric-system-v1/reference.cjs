'use strict';
// Proposal arithmetic only: NOT the shipped combat implementation or a full-run simulator.
const P=require('./proposal.json'),A=require('./load-current.cjs');
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function finite(v,name,min=-Infinity,max=Infinity){if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)throw Error('Invalid '+name);return v;}
function damage(s){
 const tier=s.tier??1,oc=s.oc??0,mastery=s.mastery??1;
 if(!Number.isInteger(tier)||tier<1||tier>4||!Number.isInteger(oc)||oc<0||!Number.isInteger(mastery)||mastery<1||mastery>5)throw Error('Invalid growth');
 if(oc>0&&s.endless===false)throw Error('Overclock outside endless');
 const role=s.role??'normal',enemyMaxHp=finite(s.enemyMaxHp??1e6,'enemyMaxHp',1),enemyHp=finite(s.enemyHp??enemyMaxHp,'enemyHp',0,enemyMaxHp);
 if(!['normal','elite','boss'].includes(role))throw Error('Invalid role');
 const base=finite(s.base??24,'base',0),hp=finite(s.playerMaxHp??100,'playerMaxHp',40),ratio=finite(s.hpRatio??0,'hpRatio',0,.07);
 const hpAdded=hp*ratio*Math.min(1.2,base/24),growth=P.damage.tierDamage[tier-1]*(1+.08*oc)*(1+.06*(mastery-1));
 const attackCoefficient=finite(s.coefficient??1,'coefficient',0),global=Math.max(.1,1+finite(s.outgoingBonus??0,'outgoingBonus')+(s.melee?.15:0));
 const crit=s.crit?2:1;
 let preTarget;if(s.derivedPreTarget!==undefined){preTarget=finite(s.derivedPreTarget,'derivedPreTarget',0);}else preTarget=(base+hpAdded)*growth*attackCoefficient*global*crit;
 const vulnerability=(s.vulnerabilities??[]).map(x=>finite(x,'vulnerability')).reduce((a,x)=>a+x,0)+(role!=='normal'?finite(s.bossBonus??0,'bossBonus',0):0);
 const targetAmp=Math.max(.1,1+Math.min(1,vulnerability));
 const ordinaryFactors=(s.defenseFactors??[]).map(x=>finite(x,'defenseFactor',0,1));
 const regularFactor=Math.max(.35,ordinaryFactors.reduce((a,x)=>a*x,1)),transition=s.transition?.15:1;
 let rounded=preTarget>0?Math.max(1,Math.round(preTarget*targetAmp*regularFactor*transition)):0;
 const cap=role==='boss'?Math.max(14,Math.round(enemyMaxHp*.045)):role==='elite'?Math.max(14,Math.round(enemyMaxHp*.07)):Infinity;
 const capped=Math.min(rounded,cap);
 let phaseLimited=capped;
 if(role==='boss'&&(s.phase===1||s.phase===2)){const threshold=Math.floor(enemyMaxHp*(s.phase===1?.7:.35));phaseLimited=Math.min(capped,Math.max(0,enemyHp-threshold));}
 const effective=Math.min(enemyHp,phaseLimited);
 return{base,hpAdded,growth,attackCoefficient,global,crit,preTarget,targetAmp,regularFactor,transition,rounded,cap:Number.isFinite(cap)?cap:null,capped,phaseLimited,effective,overkill:Math.max(0,phaseLimited-enemyHp),hitCapLoss:rounded-capped,phaseGateLoss:capped-phaseLimited};
}
function playerTaken(raw,armor,incomingBonuses=[]){finite(raw,'raw',0);finite(armor,'armor',0);const reduction=Math.min(.75,armor/(armor+18));return{raw,armor,reduction,amplification:Math.max(.1,1+incomingBonuses.reduce((s,x)=>s+finite(x,'incomingBonus'),0)),taken:raw>0?Math.max(1,Math.round(raw*Math.max(.1,1+incomingBonuses.reduce((s,x)=>s+x,0))*(1-reduction))):0};}
function oldPrice(base,n){finite(base,'basePrice',0);if(!Number.isInteger(n)||n<1)throw Error('Invalid wave');return Math.max(base,Math.round((base*(1+.13*(n-1))+2*(n-1))*1.046**Math.max(0,n-8)));}
function price(base,n){return n<=30?oldPrice(base,n):Math.round(oldPrice(base,30)*(1+.025*(n-30)));}
function ocPrice(weaponBase,n,level){finite(level,'level',0);return Math.round(price(Math.round(weaponBase*2.15),n)*(1+.04*level));}
function incomeTopUp(n,gross){finite(gross,'grossEligibleIncome',0);return n<31?0:Math.max(0,Math.round(.5*price(20,n))-gross);}
function enemy(kind,n,role='normal',hpOverride=1){
 const d=A.ENEMIES[kind];if(!d)throw Error('Unknown enemy');if(!Number.isInteger(n)||n<1)throw Error('Invalid wave');
 const isBoss=!!d.isBoss,isElite=role==='elite'||role==='lieutenant',wave=n<=30?n:30,w=wave-1,b=Math.floor((wave-1)/5),scale=A.getEndlessScaling(w,b);
 const waveHp=isBoss?1+.3*w:1+.22*w+.1*Math.max(0,w-2)**1.38;
 const baseHp=d.baseHp*waveHp*scale.hpMult*(isElite?12:1)*hpOverride;
 const baseD=d.damage*(1+.06*Math.min(w,9))*1.15*scale.dmgMult*(isElite?(role==='lieutenant'?1.25:1.45):1);
 const hExp=isBoss?2.5:isElite?2.2:2;
 return{kind,n,role,hp:Math.max(8,Math.round(baseHp*(n>30?(n/30)**hExp:1))),damage:Math.round(baseD*(n>30?(n/30)**1.6:1)),unroundedHpAnchor:baseHp,unroundedDamageAnchor:baseD};
}
class HealWindow{
 constructor(){this.history=[];this.lastCritAttempt=-Infinity;this.lastEventTime=-Infinity;}
 apply({time,hp,maxHp,amount,source='crit',weight=1,exempt=false}){
  finite(time,'time',0);finite(maxHp,'maxHp',40);finite(hp,'hp',0,maxHp);finite(amount,'amount',0);finite(weight,'weight',0,1);
  if(time<this.lastEventTime)throw Error('Healing events must be chronological');this.lastEventTime=time;
  this.history=this.history.filter(e=>e.time>time-1);
  if(hp===0)return{effective:0,reason:'dead'};
  const raw=amount*weight;
  if(exempt){const effective=Math.min(maxHp-hp,raw);return{effective,reason:'encounter-exempt',overheal:raw-effective};}
  if(source==='crit'&&time-this.lastCritAttempt<.1-1e-9)return{effective:0,reason:'shared-crit-icd'};
  if(source==='crit')this.lastCritAttempt=time;
  const sourceCap=source==='crit'?2+.02*maxHp:Infinity;
  const sourceUsed=this.history.filter(e=>e.source===source).reduce((a,e)=>a+e.effective,0),allUsed=this.history.reduce((a,e)=>a+e.effective,0);
  const castLimited=source==='skill'?Math.min(raw,.04*maxHp):raw;
  const afterSource=Math.min(castLimited,Math.max(0,sourceCap-sourceUsed));
  const afterCombined=Math.min(afterSource,Math.max(0,.06*maxHp-allUsed));
  const effective=Math.max(0,Math.min(maxHp-hp,afterCombined));
  if(effective>0)this.history.push({time,source,effective});
  return{effective,attempted:raw,sourceLimited:castLimited-afterSource,combinedLimited:afterSource-afterCombined,overheal:afterCombined-effective};
 }
}
module.exports={damage,playerTaken,oldPrice,price,ocPrice,incomeTopUp,enemy,HealWindow,clamp};
