// Joins the content, the prompts and the server into worker.js, the one file that goes to Cloudflare.
import { readFileSync, writeFileSync } from 'node:fs';
const read = p => readFileSync(new URL(p, import.meta.url), 'utf8').trim();
writeFileSync(new URL('worker.js', import.meta.url), read('worker.src.js').replace('//#CONTENT', () => read('../ai/content.js').replace(/\/\* Everyday Rewards case study \*\/[\s\S]*/, '').trim() + '\n\n' + read('prompts.js') + '\n\n' + read('../ai/ask/rules.js').replace(/^export .*$/m, '').trim()) + '\n');
