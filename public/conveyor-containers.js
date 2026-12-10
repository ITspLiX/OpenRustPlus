// Vanilla container facts. Advice only: modded servers can change stack sizes/capacity.
export const CONVEYOR_CONTAINERS=[
 ['small-box','Small Wooden Box',18],['large-box','Large Wooden Box',48],['tool-cupboard','Tool Cupboard',29],['locker','Locker compartment',14],['fridge','Fridge',48],['mini-fridge','Mini Fridge',18],['vending-machine','Vending Machine',30],['furnace','Furnace',3],['large-furnace','Large Furnace',7],['electric-furnace','Electric Furnace',2],['oil-refinery','Small Oil Refinery',2],['drop-box','Drop Box',12],['wall-cabinet','Electric Wall Cabinet',18],['horse-trough','Hitch & Trough',6],
 ['storage-barrel-b','Storage Barrel',48],['storage-barrel-c','Storage Barrel variant',48],['abyss-horizontal','Abyss Barrel horizontal',48],['abyss-vertical','Abyss Barrel vertical',48],['bamboo-barrel','Bamboo Barrel',48],['wicker-barrel','Wicker Barrel',48],['industrial-horizontal','Industrial Storage horizontal',48],['industrial-vertical','Industrial Storage vertical',48],['krieg-horizontal','Krieg Storage horizontal',48],['krieg-vertical','Krieg Storage vertical',48],['coffin','Coffin',48],['custom','Custom container',48]
];
export const KEEP_LIT_MAX={furnace:{wood:5,'metal.ore':4,'sulfur.ore':6,'hq.metal.ore':3},'large-furnace':{wood:5,'metal.ore':13,'sulfur.ore':24,'hq.metal.ore':7},'electric-furnace':{'metal.ore':5,'sulfur.ore':9,'hq.metal.ore':3},'oil-refinery':{wood:7,'crude.oil':4}};
const ore=['metal.ore','sulfur.ore','hq.metal.ore'];
export function containerSlotGroup(container,item){
 if(KEEP_LIT_MAX[container]){
  if(item.short==='wood'&&container!=='electric-furnace')return {id:'fuel',slots:container==='large-furnace'?2:1};
  if((container==='oil-refinery'?['crude.oil','can.beans.empty','can.tuna.empty','wolfmeat.cooked','humanmeat.cooked']:ore).includes(item.short))return {id:'input',slots:container==='large-furnace'?5:container==='oil-refinery'?1:2};
  return null;
 }
 if(container==='fridge'||container==='mini-fridge'||container==='horse-trough')return item.category==='Food'||(item.short==='botabag'&&container!=='horse-trough')?{id:'food',slots:container==='fridge'?48:container==='mini-fridge'?18:6}:null;
 if(container==='tool-cupboard'){
  if(['hammer','toolgun','building.planner','hosetool','wiretool','pipetool','spraycan','wallpaper.tool','boat.planner'].includes(item.short))return {id:'tools',slots:5};
  if(['gunpowder','sulfur','sulfur.ore','explosives','diesel_barrel','cctv.camera','targeting.computer'].includes(item.short))return null;
  return item.category==='Resources'?{id:'resources',slots:24}:null;
 }
 if(container==='locker'){
  if(['smallbackpack','largebackpack','kriegbackpack','parachute','diving.tank','diving.tank.double','wooden.shield','reinforced.wooden.shield','metal.shield','improvised.shield','twitchrivalsflag','minigunammopack'].includes(item.short))return {id:'backpack',slots:1};
  return item.category==='Attire'?{id:'clothing',slots:7}:{id:'belt',slots:6};
 }
 return {id:'main',slots:CONVEYOR_CONTAINERS.find(c=>c[0]===container)?.[2]||48};
}
export function conveyorCapacity(filter,catalogue){
 const messages=[],groups=new Map(),limits=[];
 for(const rule of filter.rules){
  if(rule.categoryId!=null){messages.push('Category '+rule.item+': capacity depends on the matching items.');continue;}
  const item=catalogue.find(i=>i.short===rule.short);if(!item){messages.push(rule.short+': stack size is unknown; retained unchanged.');continue;}
  const group=containerSlotGroup(filter.container,item);if(!group){messages.push(item.name+' is not accepted by this vanilla container.');continue;}
  const slots=group.id==='main'?Number(filter.slots)||group.slots:group.slots,stack=rule.isBlueprint?1:item.stackSize;
  limits.push({short:rule.short,isBlueprint:!!rule.isBlueprint,max:slots*stack});
  const total=groups.get(group.id)||{id:group.id,slots,used:0,unlimited:false};
  if(rule.max===0)total.unlimited=true;else total.used+=Math.ceil(rule.max/stack);groups.set(group.id,total);
 }
 for(const group of groups.values()){if(group.used>group.slots)messages.push(group.id+': selected Max values need '+group.used+' slots, but '+group.slots+' are available.');if(group.unlimited)messages.push(group.id+': unlimited rows prevent a fixed capacity estimate.');}
 return {groups:[...groups.values()],messages,limits};
}
