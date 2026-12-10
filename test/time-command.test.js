import test from 'node:test';
import assert from 'node:assert/strict';
import { formatGameTime,createCommands } from '../src/commands.js';

const settings = { data: { pollIntervalMs: 3000 } };
const rust = (connected, time, updatedAt) => ({ connected, s: { time, timeUpdatedAt: updatedAt } });

test('!time uses a recent Rust+ time sample and distinguishes day from night', () => {
  assert.match(formatGameTime(rust(true, { time: 12.5, sunrise: 7, sunset: 19 }, 100_000), settings, 101_000), /In-game 12:30 – day/);
  assert.match(formatGameTime(rust(true, { time: 22, sunrise: 7, sunset: 19 }, 100_000), settings, 101_000), /In-game 22:00 – night/);
});

test('!time gives an understandable message when status is absent, disconnected, or stale', () => {
  const missing = formatGameTime(rust(true, null, 0), settings, 101_000);
  assert.match(missing, /unavailable/);
  assert.match(formatGameTime(rust(false, { time: 12, sunrise: 7, sunset: 19 }, 100_000), settings, 101_000), /unavailable/);
  assert.match(formatGameTime(rust(true, { time: 12, sunrise: 7, sunset: 19 }, 0), settings, 101_000), /unavailable/);
  assert.match(formatGameTime(rust(true, { time: 12, sunrise: 7, sunset: 19 }, 1), settings, 100_000), /unavailable/);
});

test('!time reports real minutes to sunset using the supplied server cycle length',()=>{
 const t={time:18,sunrise:7,sunset:19,dayLengthMinutes:60};
 assert.match(formatGameTime(rust(true,t,100_000),settings,100_000),/sunset 19:00 – sunset in ~3 min$/);
 assert.match(formatGameTime(rust(true,{...t,dayLengthMinutes:120},100_000),settings,100_000),/sunset in ~5 min$/);
 assert.match(formatGameTime(rust(true,{...t,time:18.99},100_000),settings,100_000),/sunset in ~1 min$/);
});

test('!time advances a fresh sample and counts down to sunrise across midnight',()=>{
 const t={time:18,sunrise:7,sunset:19,dayLengthMinutes:60};
 assert.match(formatGameTime(rust(true,t,100_000),settings,130_000),/sunset in ~2 min$/);
 assert.match(formatGameTime(rust(true,{...t,time:23},100_000),settings,100_000),/night, sunrise 07:00 – daylight in ~20 min$/);
 assert.match(formatGameTime(rust(true,{...t,time:1},100_000),settings,100_000),/daylight in ~15 min$/);
});

test('!time never fabricates a countdown when cycle length or solar data is missing',()=>{
 for(const dayLengthMinutes of [undefined,0,NaN,Infinity,-1]){
  const message=formatGameTime(rust(true,{time:12,sunrise:7,sunset:19,dayLengthMinutes},100_000),settings,100_000);
  assert.match(message,/In-game 12:00 – day/);assert.match(message,/sunset countdown unavailable/);assert.doesNotMatch(message,/NaN|Infinity/);
 }
 for(const t of [{time:12,sunrise:7,sunset:NaN},{time:12,sunrise:19,sunset:19},{time:12,sunrise:7,sunset:25}])assert.match(formatGameTime(rust(true,t,100_000),settings,100_000),/currently unavailable/);
});

test('!time and !zeit deliver the sunset minutes through the actual game-chat command path',async()=>{
 const replies=[],r=rust(true,{time:12,sunrise:7,sunset:19,dayLengthMinutes:60},Date.now());
 Object.assign(r,{devices:[],isOwnEcho:()=>false,sendChat:message=>replies.push(message)});
 const commands=createCommands({data:{}},r,{data:{pollIntervalMs:3000,commandsEnabled:true,prefix:'!',disabledCommands:[],botTag:'[ORP]'}},{});
 await commands.handle({steamId:'a',name:'Alice',message:'!time'});
 await commands.handle({steamId:'b',name:'Bob',message:'!zeit'});
 assert.equal(replies.length,2);
 for(const message of replies){assert.match(message,/^\[ORP\] In-game 12:00 – day, sunset 19:00 – sunset in ~18 min$/);assert.ok(message.length<120);}
});
