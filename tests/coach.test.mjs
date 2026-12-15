import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze} from '../public/engine.mjs';
import {breakdown,improve,letter} from '../public/coach.mjs';
import {render} from '../lib/report.js';
import {readFileSync} from 'node:fs';
const r=analyze('Python SQL','Required: Python Windows\nPreferred: SQL');
test('explains weighted match by priority without changing analysis',()=>{
  const before=JSON.stringify(r);
  const [a,b,c]=breakdown(r.entries);
  assert.equal(a.percent,50);
  assert.equal(b.percent,100);
  assert.equal(c.percent,null);
  assert.equal(a.points+b.points,3);
  assert.equal(a.possible+b.possible,5);
  assert.equal(r.score,60);
  assert.equal(JSON.stringify(r),before);
});
test('bullet uses supplied facts and preserves verified metrics',()=>{
  const out=improve('Responsible for resolving 42 SQL tickets',r.entries);
  assert.match(out,/^Resolved 42 SQL tickets\./);
  assert.match(out,/Python/);
  assert.doesNotMatch(out,/windows|\d+%/i);
});
test('no invented outcomes or invented employers',()=>{
  assert.equal(improve('  ',r.entries),'');
  const out=letter({},r.entries);
  assert.match(out,/\[Company\]/);
  assert.match(out,/using Python/);
  assert.doesNotMatch(out,/windows|\d/i);
});
test('letter uses editable first-person evidence without adding qualifications',()=>{
  const out=letter({name:'Alex',role:'Analyst',company:'Example',interest:'I value open data.',evidence:'I validated 17 SQL reports'},r.entries);
  assert.match(out,/Analyst position at Example/);
  assert.match(out,/I validated 17 SQL reports\./);
  assert.ok(out.endsWith('Alex'));
  assert.doesNotMatch(out,/\[|python/i);
});
test('PDF reconciles weighted points and missing categories',()=>{
  assert.match(render(r),/3 of 5 weighted points earned/);
  assert.match(render(r),/None detected/);
});
test('page controls have unique IDs and all linked labels resolve',()=>{
  const html=readFileSync('public/index.html','utf8');
  const ids=[...html.matchAll(/ id="([^"]+)"/g)].map(x=>x[1]);
  assert.equal(ids.length,new Set(ids).size);
  for(const [,id] of html.matchAll(/ for="([^"]+)"/g))assert.ok(ids.includes(id),id);
});
test('job titles are not offered as tools in the writing prompt',()=>{
  const sample=analyze('IT support specialist Windows','IT support specialist Windows');
  assert.match(render(sample),/Used Windows to/);
  assert.doesNotMatch(letter({},sample.entries),/using it support specialist/);
});
