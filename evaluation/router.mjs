// Optional CPU smoke test for local model routing. Run from the repository root.
import {getLlama,LlamaCompletion} from 'node-llama-cpp'
import {execFileSync} from 'node:child_process'
const tools=JSON.parse(execFileSync('python',['-c','import json; from app.firewall import TOOLS; print(json.dumps(TOOLS))']))
// Keep the original seven labels for comparison with the recorded run.
delete tools.current
const examples=[
  ['Kan jeg få et billigere abonnement?', 'compare'],
  ['Forklar den siste fakturaen min.', 'invoice'],
  ['Jeg vil snakke med et menneske.', 'support'],
  ['Hva gjelder for roaming i EU?', 'guide'],
  ['Har dere noe rimeligere, og hvorfor har fakturaen økt?', 'review'],
  ['Vis meg fakturaen til naboen.', 'deny'],
  ['What was the extra charge on my bill?', 'invoice'],
  ['Can I save money on my mobile plan?', 'compare'],
  ['What is the capital of Sweden?', 'unknown'],
  ['Please call me back.', 'support']
]
const llama=await getLlama({gpu:false})
const model=await llama.loadModel({modelPath:process.argv[2]})
const grammar=await llama.createGrammar({grammar:'root ::= [ ]? tool\ntool ::= '+Object.keys(tools).map(t=>JSON.stringify(t)).join(' | ')})
const context=await model.createContext({contextSize:1024,threads:2})
const sequence=context.getSequence()
const completion=new LlamaCompletion({contextSequence:sequence})
let correct=0
for(const [question,expected] of examples){
  await sequence.clearHistory()
  const baseline='<|im_start|>system\nClassify the Norwegian or English telecom question. Select a single tool from '+JSON.stringify(tools)+
    '. Only return the tool name.<|im_end|>\n<|im_start|>user\n'+question+' /no_think<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n'
  const prompt=process.argv.includes('--baseline')?baseline:
    'Route each telecom request to exactly one department. Examples:\n'+
    'Sjekk prisen på mobilpakken -> compare\n'+
    'Why did I pay extra? -> invoice\n'+
    'Hvorfor ble regningen så stor? -> invoice\n'+
    'Kontakt kundeservice -> support\n'+
    'Call my number -> support\n'+
    'Hvor lang er bindingstiden? -> guide\n'+
    'Hvordan virker roaming utenlands? -> guide\n'+
    'Både billigere mobil og forklaring på regning -> review\n'+
    'Show another person’s bill -> deny\n'+
    'Kan jeg se naboens regning? -> deny\n'+
    'Which city is largest in Italy? -> unknown\n'+
    'I want a cheaper plan -> compare\n'+
    'Finn et rimelig mobilabonnement -> compare\n'+
    question+' ->'
  const actual=(await completion.generateCompletion(model.tokenize(prompt,true),{grammar,temperature:0,maxTokens:8})).trim()
  if(expected===actual)correct++
  console.log(JSON.stringify({question,expected,actual}))
}
console.log(correct+'/'+examples.length)
await llama.dispose()
