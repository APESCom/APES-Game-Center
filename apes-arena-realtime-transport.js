(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.ApesArenaRealtimeTransport=api;
})(typeof window!=='undefined'?window:globalThis,function(){
 'use strict';
 function describe(value){
  if(typeof value==='string')return value.replace(/\s+/g,' ').slice(0,120);
  if(value&&typeof value==='object'){
   const detail=value.reason||value.error||value.message;
   if(typeof detail==='string')return detail.replace(/\s+/g,' ').slice(0,120);
  }
  return '';
 }
 function inspect(channel){
  if(!channel)return {ready:false,channelState:'missing',socketConnected:false,socketState:'unavailable',adapterCanPush:false,reason:'channel_missing',label:'WS missing / channel missing'};
  let channelState='unavailable',socketConnected=false,socketState='unavailable',adapterCanPush=false;
  try{channelState=String(channel.state||'unavailable')}catch(_){}
  const socket=channel.socket;
  if(socket&&typeof socket.isConnected==='function'){
   try{socketConnected=socket.isConnected()===true}catch(_){}
  }
  if(socket&&typeof socket.connectionState==='function'){
   try{socketState=String(socket.connectionState()||'unknown')}catch(_){socketState='error'}
  }else socketState=socketConnected?'open':'closed';
  const adapter=channel.channelAdapter;
  if(adapter&&typeof adapter.canPush==='function'){
   try{adapterCanPush=adapter.canPush()===true}catch(_){}
  }
  const ready=channelState==='joined'&&socketConnected&&adapterCanPush;
  let reason='';
  if(channelState!=='joined')reason='channel_'+channelState;
  else if(!socketConnected)reason='websocket_'+socketState;
  else if(!adapterCanPush)reason='websocket_push_unavailable';
  const label=(socketConnected?'WS OPEN':'WS DOWN')+' ('+socketState+') / Channel '+channelState+' / push '+(adapterCanPush?'ready':'blocked');
  return {ready,channelState,socketConnected,socketState,adapterCanPush,reason,label};
 }
 function send(channel,event,payload,timeout){
  const before=inspect(channel);
  if(!before.ready)return Promise.resolve({status:'not_ready',detail:before.reason||'websocket_not_ready',transport:before});
  let push;
  try{
   // This adapter path is pinned to the verified supabase-js version and bypasses send() REST fallback.
   push=channel.channelAdapter.push('broadcast',{type:'broadcast',event,payload},Number(timeout)||Number(channel.timeout)||10000);
  }catch(error){
   return Promise.resolve({status:'error',detail:describe(error),transport:inspect(channel),before});
  }
  return new Promise(resolve=>{
   let settled=false;
   const finish=(status,response)=>{
    if(settled)return;
    settled=true;
    resolve({status,detail:describe(response),transport:inspect(channel),before});
   };
   try{
    push.receive('ok',response=>finish('ok',response));
    push.receive('error',response=>finish('error',response));
    push.receive('timeout',response=>finish('timed out',response));
   }catch(error){finish('error',error);}
  });
 }
 return Object.freeze({inspect,send});
});
