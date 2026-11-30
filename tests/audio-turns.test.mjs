import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createAudio} from '../src/audio/turns.mjs'

function speechFixture() {
  let instance
  class Recognizer {
    processLocally = false
    constructor() { instance = this }
    start() {}
    abort() {}
    stop() { this.onend?.() }
  }
  const events = []
  const issues = []
  const adapter = createAudio({host:{SpeechRecognition:Recognizer}, onState() {}, onIssue:m => issues.push(m)})
  const view = {locale:'en', actions:['CHOOSE','REPEAT','END'],
    choices:[{id:'can', label:'Watering can', aliases:['the little watering can']}]}
  return {adapter, events, issues, get instance() { return instance },
    listen:() => adapter.listen(view, {REPEAT:['again'], END:['stop']}, false, e => events.push(e))}
}
const final = (transcript, confidence = 1) => ({results:[Object.assign([{transcript, confidence}], {isFinal:true})]})

test('a pause, paraphrase and repeated final produce one choice; late callbacks expire', () => {
  const f = speechFixture()
  f.listen()
  assert.equal(f.instance.processLocally, true)
  const stale = f.instance.onresult
  f.instance.onresult(final('the little'))
  f.instance.onend()
  f.instance.onresult(final('watering can'))
  f.instance.onresult(final('watering can'))
  f.adapter.finish()
  stale(final('again'))
  assert.deepEqual(f.events, [{type:'CHOOSE',payload:{choiceId:'can'}}])
})

test('repeat, uncertain input, stop and silence complete independently', () => {
  const f = speechFixture()
  for (const [words, certainty] of [['again',1],['watering can',0.4],['stop',1],['',1]]) {
    f.listen()
    f.instance.onresult(final(words, certainty))
    f.adapter.finish()
  }
  assert.deepEqual(f.events.map(e => e.type), ['REPEAT','UNKNOWN','END','SILENCE'])
})

test('touch or finish invalidates a pending speech callback and releases a late microphone', async () => {
  const f = speechFixture()
  f.listen()
  const late = f.instance.onresult
  f.adapter.cancel()
  late(final('stop'))
  assert.deepEqual(f.events, [])
  let release, stopped = false
  const media = createAudio({host:{MediaRecorder:class {}, navigator:{mediaDevices:{
    getUserMedia:() => new Promise(r => { release = r })}}}, onState() {}, onIssue() {}})
  const pending = media.record(() => assert.fail('cancelled recording became a draft'))
  media.cancel()
  release({getTracks:() => [{stop:() => { stopped = true }}]})
  await pending
  assert.ok(stopped)
})

test('dictation streams interim text, finishes cleanly, and requests local recognition by default', () => {
  let recognition
  class Recognizer {
    processLocally = false
    constructor() { recognition = this }
    start() {}
    stop() { this.onend?.() }
    abort() {}
  }
  const states = [], transcripts = [], issues = []
  const audio = createAudio({host:{SpeechRecognition:Recognizer}, onState:state => states.push(state), onIssue:message => issues.push(message)})
  audio.dictate('en-US', false, text => transcripts.push(text))
  assert.equal(recognition.processLocally, true)
  recognition.onresult({results:[Object.assign([{transcript:'Write a note', confidence:0.9}], {isFinal:false})]})
  assert.equal(transcripts.at(-1), 'Write a note')
  audio.stopDictation()
  assert.equal(states.at(-1), 'idle')
  assert.equal(transcripts.at(-1), 'Write a note')
  assert.deepEqual(issues, [])
})

test('dictation requires consent when local speech recognition is unavailable', () => {
  let started = false
  class RemoteOnlyRecognizer {
    start() { started = true }
    abort() {}
  }
  const states = [], issues = []
  const audio = createAudio({host:{SpeechRecognition:RemoteOnlyRecognizer}, onState:state => states.push(state), onIssue:message => issues.push(message)})
  audio.dictate('en', false, () => assert.fail('unapproved transcript was emitted'))
  assert.equal(started, false)
  assert.equal(states.at(-1), 'unavailable')
  assert.match(issues[0], /caregiver permission/)
})

test('denying microphone access leaves playback storage untouched', async () => {
  const states = [], issues = []
  const media = createAudio({host:{MediaRecorder:class {},navigator:{mediaDevices:{
    getUserMedia:async () => { throw Error('denied') }}}}, onState:s => states.push(s), onIssue:m => issues.push(m)})
  await media.record(() => assert.fail('permission denial produced a clip'))
  assert.equal(states.at(-1),'unavailable')
  assert.equal(issues.length,1)
})

test('a no-speech interruption after a final answer preserves the answer', () => {
  const f = speechFixture()
  f.listen()
  f.instance.onresult(final('watering can'))
  f.instance.onend()
  f.instance.onerror({error:'no-speech'})
  assert.deepEqual(f.events, [{type:'CHOOSE',payload:{choiceId:'can'}}])
})
