// Assemble a Worker with static client assets. Build web/dist in demo mode first.
import {execFileSync} from 'node:child_process'
import {cpSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
const output=resolve(process.argv[2]||'worker-dist')
const hosting=JSON.parse(readFileSync(process.argv[3]||'.openai/hosting.json','utf8'))
if (!hosting.project_id)throw Error('Missing site ID')
delete hosting.static
hosting.d1='DB'
mkdirSync(output+'/server',{recursive:true})
cpSync('web/dist',output+'/client',{recursive:true})
cpSync('drizzle',output+'/.openai/drizzle',{recursive:true})
writeFileSync(output+'/.openai/hosting.json',JSON.stringify(hosting))
execFileSync('web/node_modules/.bin/esbuild',['server/index.mjs','--bundle','--format=esm',
  '--platform=browser','--target=es2022','--outfile='+output+'/server/index.js'])
