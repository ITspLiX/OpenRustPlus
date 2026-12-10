import dgram from 'node:dgram';

export function parseA2SPlayers(packet) {
  if (packet.length < 6 || packet.readInt32LE(0) !== -1 || packet[4] !== 0x44) throw new Error('Invalid A2S player response.');
  const count=packet[5],players=[];let offset=6;
  for(let i=0;i<count;i++){
    if(offset>=packet.length)throw new Error('Truncated A2S player record.');
    const index=packet[offset++],end=packet.indexOf(0,offset);
    if(end<0||end-offset>4096||end+9>packet.length)throw new Error('Truncated A2S player record.');
    const name=packet.toString('utf8',offset,end).replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,128);offset=end+1;
    const score=packet.readInt32LE(offset),duration=packet.readFloatLE(offset+4);offset+=8;
    if(!Number.isFinite(duration)||duration<0)throw new Error('Invalid A2S connection duration.');
    players.push({index,name,score,durationSeconds:Math.floor(duration)});
  }
  return players;
}

export function queryA2SPlayers(host,port,{timeoutMs=5000}={}){
  return new Promise((resolve,reject)=>{
    const socket=dgram.createSocket('udp4');let finished=false,challengeCount=0,splitId=null,total=0,parts=new Map();
    const done=(error,value)=>{if(finished)return;finished=true;clearTimeout(timer);try{socket.close();}catch{}error?reject(error):resolve(value);};
    const timer=setTimeout(()=>done(new Error('A2S query timed out. Check the UDP query port or server query restrictions.')),timeoutMs);
    const send=challenge=>{const request=Buffer.alloc(9);request.writeInt32LE(-1,0);request[4]=0x55;challenge.copy(request,5);socket.send(request,error=>{if(error)done(error);});};
    const accept=packet=>{
      if(packet.length>=9&&packet.readInt32LE(0)===-1&&packet[4]===0x41){if(++challengeCount>3)throw new Error('Too many A2S challenges.');send(packet.subarray(5,9));return;}
      done(null,parseA2SPlayers(packet));
    };
    socket.on('error',error=>done(error));
    socket.on('message',packet=>{try{
      if(packet.length<5)throw new Error('Invalid A2S packet.');
      if(packet.readInt32LE(0)!==-2){accept(packet);return;}
      if(packet.length<12)throw new Error('Truncated split A2S packet.');
      const id=packet.readUInt32LE(4),count=packet[8],index=packet[9];
      if(id&0x80000000)throw new Error('This server uses compressed A2S responses, which this player-list adapter does not support yet.');
      if(count<1||count>64||index>=count||(splitId!==null&&(splitId!==id||total!==count)))throw new Error('Invalid split A2S response.');
      splitId=id;total=count;parts.set(index,packet.subarray(12));
      if([...parts.values()].reduce((sum,part)=>sum+part.length,0)>1048576)throw new Error('A2S response is too large.');
      if(parts.size===total){accept(Buffer.concat(Array.from({length:total},(_,i)=>parts.get(i))));parts=new Map();splitId=null;}
    }catch(error){done(error);}});
    socket.connect(port,host,()=>send(Buffer.alloc(4,255)));
  });
}
