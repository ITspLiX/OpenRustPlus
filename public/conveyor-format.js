export const MAX_CONVEYOR_RULES=30;
export const CONVEYOR_CATEGORIES=[{id:0,name:'Weapons'},{id:1,name:'Construction'},{id:2,name:'Items'},{id:3,name:'Resources'},{id:4,name:'Clothing'},{id:5,name:'Tools'},{id:6,name:'Medical'},{id:7,name:'Food'},{id:8,name:'Ammo'},{id:9,name:'Traps'},{id:10,name:'Other'},{id:13,name:'Components'},{id:16,name:'Electrical'},{id:17,name:'Fun'}];
export const isConveyorShortname=value=>typeof value==='string'&&value.length<=128&&/^[a-z0-9][a-z0-9_.-]*(?: [a-z0-9][a-z0-9_.-]*)*$/.test(value);
const amount=(value,label)=>{const invalidType=value!=null&&typeof value!=='number'&&!(typeof value==='string'&&/^\d+$/.test(value));const n=Number(value??0);if(invalidType||!Number.isInteger(n)||n<0||n>1000000000)throw new Error(label+' must be a whole number from 0 to 1,000,000,000.');return n;};
export function normalizeConveyorRules(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>MAX_CONVEYOR_RULES)throw new Error('A conveyor needs 1–30 item/category rules.');
 const seen=new Set();
 return rows.map(row=>{
  if(!row||typeof row!=='object'||Array.isArray(row))throw new Error('Invalid conveyor rule.');
  const native=Object.hasOwn(row,'TargetItemName')||Object.hasOwn(row,'TargetCategory');
  const category=row[native?'TargetCategory':'categoryId']??null;
  if(category!==null&&typeof category!=='number'&&!(typeof category==='string'&&/^\d+$/.test(category)))throw new Error('Unknown Rust item category.');
  const categoryId=category===null?null:Number(category);
  if(categoryId!==null&&!CONVEYOR_CATEGORIES.some(c=>c.id===categoryId))throw new Error('Unknown Rust item category.');
  const short=String((native?row.TargetItemName:row.short)||'').trim();
  if(categoryId!==null&&short)throw new Error('Choose an item or category per row, not both.');
  if(categoryId===null&&!isConveyorShortname(short))throw new Error('Each item rule needs a Rust shortname.');
  const blueprint=native?row.IsBlueprint:row.isBlueprint;
  if(blueprint!==undefined&&typeof blueprint!=='boolean')throw new Error('IsBlueprint must be true or false.');
  const key=categoryId!==null?'category:'+categoryId:'item:'+short+':'+!!blueprint;
  if(seen.has(key))throw new Error('Duplicate item or category rule.');seen.add(key);
  const legacyMode=String(row.mode||'MAX').toUpperCase();
  if(!['MAX','BUFFER','MIN'].includes(legacyMode))throw new Error('Unknown legacy rule mode.');
  const max=amount(native?row.MaxAmountInOutput:row.max??(legacyMode==='MAX'?row.amount:0),'Max');
  const buffer=amount(native?row.BufferAmount:row.buffer??(legacyMode==='BUFFER'?row.amount:0),'Buffer');
  const min=amount(native?row.MinAmountInInput:row.min??(legacyMode==='MIN'?row.amount:0),'Min');
  return {itemId:Number.isInteger(row.itemId)?row.itemId:null,short,categoryId,item:categoryId!==null?CONVEYOR_CATEGORIES.find(c=>c.id===categoryId).name:String(row.item||short),max,buffer,min,isBlueprint:!!blueprint,keepLit:amount(row.keepLit,'Keep-lit')};
 });
}
export function gameConveyorFilter(filter){return normalizeConveyorRules(Array.isArray(filter)?filter:filter.rules).map(row=>({TargetCategory:row.categoryId,MaxAmountInOutput:row.max,BufferAmount:row.buffer,MinAmountInInput:row.min,IsBlueprint:row.isBlueprint,TargetItemName:row.short}));}
export function conveyorGameJson(filter){return JSON.stringify(gameConveyorFilter(filter),null,2);}
export function parseConveyorImport(input,name='Imported filter'){
 if(typeof input==='string'&&input.length>1000000)throw new Error('Filter imports are limited to 1 MB.');
 const data=typeof input==='string'?JSON.parse(input.replace(/^\uFEFF/,'')):input;
 if(Array.isArray(data))return {name,container:'large-box',slots:48,collection:'Imported',description:'',categories:[],perfectSmelting:false,rules:normalizeConveyorRules(data)};
 if(!data||data.format!=='openrustplus-conveyor-filter'||![1,2].includes(data.version)||!Array.isArray(data.rules))throw new Error('Choose a native Rust conveyor JSON array or an ORP backup.');
 return {...data,name:data.name||name,rules:normalizeConveyorRules(data.rules)};
}
