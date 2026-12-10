import fs from 'node:fs';
export const conveyorItems=JSON.parse(fs.readFileSync(new URL('./data/conveyor-items.json',import.meta.url),'utf8')).items;
export const conveyorItemById=new Map(conveyorItems.map(i=>[i.id,i]));
export const conveyorItemByShort=new Map(conveyorItems.map(i=>[i.short,i]));
