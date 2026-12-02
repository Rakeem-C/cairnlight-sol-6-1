import fs from 'node:fs/promises';import path from 'node:path';import {createHash} from 'node:crypto';
const label=(process.argv[2]||'candidate').replace(/[^a-z0-9-]/gi,'-');
const sources={};for(const file of (await fs.readdir('src')).filter(f=>/\.(js|css)$/.test(f)).sort()){sources[`src/${file}`]=createHash('sha256').update(await fs.readFile(path.join('src',file))).digest('hex');}
for(const file of ['index.html','package.json','package-lock.json'])sources[file]=createHash('sha256').update(await fs.readFile(file)).digest('hex');
const identity=createHash('sha256').update(JSON.stringify(sources)).digest('hex');const result={label,identity,capturedAt:new Date().toISOString(),sources};await fs.mkdir('qa',{recursive:true});await fs.writeFile(`qa/candidate-${label}.json`,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({label,identity,file:`qa/candidate-${label}.json`}));
