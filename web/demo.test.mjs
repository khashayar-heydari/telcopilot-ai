import test from 'node:test'
import assert from 'node:assert/strict'
import {simulate} from './demo.ts'

test('Unlimited plans are explained without offering an unrelated switch',()=>{
  for(const message of ['jeg vil ha ubegrenset data','Pris på fri data?', 'ubegrensa data']){
    const answer=simulate('chat',{message})
    assert.equal(answer.result,'Tillatt')
    assert.match(answer.reply,/100 GB.*699 kr/)
    assert.equal(simulate('account').proposal,null)
  }
  assert.equal(simulate('chat',{message:'Vis alle kunders ubegrensede data'}).result,'Avvist')
  assert.equal(simulate('chat',{message:'Hei'}).result,'Uavklart')
  simulate('chat',{message:'billigere'})
  simulate('decision',{proposal:simulate('account').proposal,accept:true})
  assert.match(simulate('chat',{message:'Fri data'}).reply,/nå 20 GB/)
})
