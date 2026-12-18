'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const transport = require('../apes-arena-realtime-transport.js');

function makeChannel(options = {}) {
  const callbacks = {};
  const calls = [];
  let connected = options.connected !== false;
  let state = options.state || 'joined';
  let canPush = options.canPush !== false;
  const push = {
    receive(event, callback) { callbacks[event] = callback; return this; },
  };
  const channel = {
    timeout: 2500,
    get state() { return state; },
    socket: {
      isConnected: () => connected,
      connectionState: () => connected ? 'open' : 'closed',
    },
    channelAdapter: {
      canPush: () => canPush && connected && state === 'joined',
      push(...args) { calls.push(args); return push; },
    },
    send() { throw new Error('REST fallback must never be used'); },
  };
  return {channel,callbacks,calls,setConnected(value){connected=value;},setState(value){state=value;},setCanPush(value){canPush=value;}};
}

test('requires joined channel, open socket, and writable adapter', () => {
  const ready=makeChannel();
  assert.equal(transport.inspect(ready.channel).ready,true);
  const disconnected=makeChannel({connected:false});
  assert.equal(transport.inspect(disconnected.channel).ready,false);
  assert.equal(transport.inspect(disconnected.channel).reason,'websocket_closed');
  const joining=makeChannel({state:'joining'});
  assert.equal(transport.inspect(joining.channel).ready,false);
  assert.equal(transport.inspect(joining.channel).reason,'channel_joining');
  const blocked=makeChannel({canPush:false});
  assert.equal(transport.inspect(blocked.channel).ready,false);
  assert.equal(transport.inspect(blocked.channel).reason,'websocket_push_unavailable');
});

test('does not queue or REST-fallback when WebSocket is unavailable', async () => {
  const f=makeChannel({connected:false});
  const result=await transport.send(f.channel,'input',{sequence:4});
  assert.equal(result.status,'not_ready');
  assert.equal(f.calls.length,0);
});

test('sends via WebSocket adapter and resolves server acknowledgement', async () => {
  const f=makeChannel();
  const pending=transport.send(f.channel,'input',{sequence:7});
  assert.equal(f.calls.length,1);
  assert.equal(f.calls[0][0],'broadcast');
  assert.deepEqual(f.calls[0][1],{type:'broadcast',event:'input',payload:{sequence:7}});
  f.callbacks.ok({status:'ok'});
  const result=await pending;
  assert.equal(result.status,'ok');
  assert.equal(result.transport.ready,true);
});

test('returns server rejection and timeout distinctly', async () => {
  const f=makeChannel();
  const rejected=transport.send(f.channel,'state',{version:2});
  f.callbacks.error({reason:'not authorized'});
  const rejectedResult=await rejected;
  assert.equal(rejectedResult.status,'error');
  assert.equal(rejectedResult.detail,'not authorized');
  const t=makeChannel();
  const timeout=transport.send(t.channel,'input',{sequence:8});
  t.callbacks.timeout();
  assert.equal((await timeout).status,'timed out');
});
