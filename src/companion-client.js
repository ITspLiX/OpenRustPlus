import RustPlus from '@liamcottle/rustplus.js';
import WebSocket from 'ws';
import protobuf from 'protobufjs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
export const COMPANION_ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Modern pairing notifications identify a companion socket, rather than an IP/app port.
export function pairingEndpoint(body) {
  if (COMPANION_ID.test(body?.id || '') && (!body.ip || !body.port)) return {companionId:body.id.toLowerCase(),ip:body.id.toLowerCase(),port:'companion'};
  if (typeof body?.ip!=='string' || !body.ip.trim() || /[\s/\\?#@]/.test(body.ip) || !/^\d+$/.test(String(body.port)) || Number(body.port)<1 || Number(body.port)>65535) throw new Error('Pairing notification has no valid server endpoint.');
  return {ip:body.ip,port:String(Number(body.port))};
}

export class CompanionClient extends RustPlus {
  #authToken; #generation=0; #openSocket;
  constructor(serverId,authToken,playerId,playerToken,openSocket=(...args)=>new WebSocket(...args)) {
    super(serverId,0,playerId,playerToken);
    if (!COMPANION_ID.test(serverId) || typeof authToken!=='string' || !authToken.trim()) throw new Error('Companion connection needs a paired server and an imported Rust account.');
    this.#authToken=authToken;
    this.#openSocket=openSocket;
  }
  connect() {
    const generation=++this.#generation;
    protobuf.load(require.resolve('@liamcottle/rustplus.js/rustplus.proto')).then(root=>{
      if(generation!==this.#generation)return;
      // Current companion replies omit default values (e.g. queuedPlayers=0, isOnline=false).
      // Preserve wire types/defaults while removing legacy proto2 presence requirements.
      const schema=root.toJSON();
      const defaults=node=>{if(node.fields&&node!==schema.nested.rustplus.nested.AppRequest)for(const field of Object.values(node.fields))if(field.rule==='required')field.rule='optional';for(const child of Object.values(node.nested||{}))defaults(child);};
      defaults(schema);
      root=protobuf.Root.fromJSON(schema).resolveAll();
      this.AppRequest=root.lookupType('AppRequest');this.AppMessage=root.lookupType('AppMessage');
      this.emit('connecting');
      const socket=this.#openSocket(`wss://companion-rust.facepunch.com/socket/${this.server}`,['rustplus.auth.v1',Buffer.from(this.#authToken).toString('base64url')],{handshakeTimeout:15000,followRedirects:false,maxPayload:32*1024*1024,perMessageDeflate:false});
      this.websocket=socket;
      socket.on('open',()=>{if(generation===this.#generation)this.emit('connected');});
      socket.on('error',error=>{if(generation===this.#generation)this.emit('error',new Error(/403/.test(error.message)?'Rust+ companion login expired or was rejected. Sign in again with Connect.':/404/.test(error.message)?'Rust+ companion server is unavailable. Pair it again in game.':'Could not connect to the Rust+ companion service.'));});
      socket.on('close',()=>{if(generation===this.#generation)this.emit('disconnected');});
      socket.on('message',bytes=>{
        if(generation!==this.#generation)return;
        try {
          const message=this.AppMessage.decode(bytes),seq=message.response?.seq;
          if(seq&&this.seqCallbacks[seq]){const callback=this.seqCallbacks[seq];delete this.seqCallbacks[seq];if(callback(message))return;}
          this.emit('message',message);
        } catch {this.emit('error',new Error('Invalid Rust+ companion response.'));}
      });
    }).catch(()=>{if(generation===this.#generation)this.emit('error',new Error('Could not initialize the Rust+ companion protocol.'));});
  }
  disconnect(){this.#generation++;super.disconnect();}
}
