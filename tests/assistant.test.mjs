import test from 'node:test'
import assert from 'node:assert/strict'
import {afterWake, foregroundListener} from '../src/audio/assistant.mjs'

test('custom wake phrase matches whole words and keeps the command', () => {
  assert.equal(afterWake('Okay, Garden! Play my game.', 'okay garden'), 'play my game')
  assert.equal(afterWake('Hey apple', 'Hey App'), null)
})

test('duplicate starts share recognition and permission loss invalidates callbacks', () => {
  const instances = [], heard = [], issues = []
  class Recognition {
    processLocally = false
    start() { instances.push(this) }
    abort() {}
  }
  const listener = foregroundListener({host:{SpeechRecognition:Recognition},
    options:() => ({ready:true, locale:'en-IN', cloudConsent:false}),
    heard:text => heard.push(text), issue:message => issues.push(message)})
  listener.start()
  listener.start()
  const [mic] = instances
  assert.equal(mic.processLocally, true)
  const callback = mic.onresult
  const event = {results:[Object.assign([{transcript:'hello',confidence:1}], {isFinal:true})]}
  callback(event)
  callback(event)
  mic.onerror({error:'not-allowed'})
  callback(event)
  listener.resume()
  assert.deepEqual(heard, ['hello'])
  assert.match(issues[0], /not-allowed/)
  assert.equal(instances.length, 1)
})
