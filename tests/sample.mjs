import {readFileSync,writeFileSync} from 'node:fs';
import {analyze} from '../public/engine.mjs';
import {render} from '../lib/report.js';
const [,resume,job]=readFileSync('public/app.mjs','utf8').match(/resume'\).value='([^']+)';\$\('job'\).value='([^']+)'/);
writeFileSync(process.argv[2],render(analyze(resume,job)));
