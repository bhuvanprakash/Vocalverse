import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveMix } from '../web/src/lib/audio/mix.ts'
import scene from '../content/platform-zero.json' with {type:'json'}
import takes from '../content/auditions.json' with {type:'json'}
test('unique cast, 30 scripts, 3 per actor, valid cue references',()=>{
 const ids = new Set(scene.actors.map(a=>a.id))
 assert.equal(ids.size,10)
 assert.equal(new Set(takes.map(t=>t.id)).size,30)
 for(const id of ids) assert.equal(takes.filter(t=>t.actor===id).length,3)
 for(const c of [...scene.intro,...scene.strike,...scene.miscast,...takes]) assert.ok(ids.has(c.actor))
})
test('solo isolates train, mute wins, original intact',()=>{
 const strips=scene.actors.map(s=>({...s,solo:s.id==='train'}))
 assert.deepEqual(resolveMix(strips).filter(s=>s.gain).map(s=>s.id),['train'])
 strips[0].mute=true
 assert.ok(resolveMix(strips).every(s=>!s.gain))
 assert.ok(resolveMix(scene.actors).every(s=>s.gain))
})
test('bound mixer inputs',()=>{
 assert.deepEqual(resolveMix([{...scene.actors[0],pan:5,gain:NaN}]),[{id:'train',gain:0,pan:1}])
})
