import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createAudio} from '../src/audio/turns.mjs'

function fixture(hostname, fetch) {
  const spoken = [], issues = []
  const host = {location:{hostname},fetch,SpeechSynthesisUtterance:class {constructor(text) {this.text = text}},
    speechSynthesis:{getVoices:() => [{localService:true,lang:'en'}],speak:message => spoken.push(message.text),cancel() {}}}
  const adapter = createAudio({host,getFamilyVoice:() => ({sample:'reference'}),onState() {},onIssue:message => issues.push(message)})
  return {adapter,spoken,issues}
}
test('hosted games keep the reference private and use the device voice', () => {
  const f = fixture('example.com', () => assert.fail('Reference left the device'))
  f.adapter.speak('Hello','en')
  assert.deepEqual(f.spoken,['Hello'])
})
test('unconfigured local model falls back and reports the switch', async () => {
  const f = fixture('localhost', async (url,options) => {
    assert.equal(url,'/api/family-speech')
    assert.deepEqual(JSON.parse(options.body),{text:'Hello',language:'en',sample:'reference'})
    return new Response(null,{status:503})
  })
  f.adapter.speak('Hello','en')
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(f.spoken,['Hello'])
  assert.equal(f.issues.length,1)
})
test('navigation cancels pending family speech and suppresses stale fallback', async () => {
  let resolveRequest, signal
  const f = fixture('127.0.0.1', (_,options) => {
    signal = options.signal
    return new Promise(resolve => {resolveRequest = resolve})
  })
  f.adapter.speak('First prompt','en')
  f.adapter.cancel()
  assert.ok(signal.aborted)
  resolveRequest(new Response(null,{status:503}))
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(f.spoken,[])
  assert.deepEqual(f.issues,[])
})
