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
  const current=()=>simulate('chat',{message:'hvilken abonnement har jeg'}).reply
  assert.equal(current(),'Du har 100 GB til 699 kr i måneden.')
  assert.equal(simulate('account').proposal,null)
  simulate('chat',{message:'Hvilket abonnement er billigere?'})
  assert.match(current(),/100 GB/)
  simulate('decision',{proposal:simulate('account').proposal,accept:true})
  assert.equal(current(),'Du har 20 GB til 349 kr i måneden.')
  assert.match(simulate('chat',{message:'Fri data'}).reply,/nå 20 GB/)
})
