import {DatabaseSync} from 'node:sqlite';
import {statSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
export function compare(a,b){
  const x=statSync(a),y=statSync(b);
  if(x.dev===y.dev && x.ino===y.ino) throw Error('Separate copies required');
  const db=[];
  try {
    for(const file of [a,b]){
      const d=new DatabaseSync(file,{readOnly:true}); db.push(d);
      d.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON');
      if(d.prepare('PRAGMA integrity_check').get().integrity_check!=='ok' ||
        d.prepare('PRAGMA foreign_key_check').get()) throw Error('Integrity failed');
    }
    const tables=['orders','notices','dispute_events','dispute_reviews','limits'];
    if(db.some(d=>d.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='receipt_delivery'").get()))
      tables.push('receipt_delivery');
    for(const table of [...tables,'payment_history','dispute_queue']){
      const [l,r]=db.map(d=>{
        const columns=d.prepare('SELECT * FROM '+table+' LIMIT 0').columns().map(c=>c.name);
        const order=columns.map((_,i)=>i+1).join(',');
        return {columns,rows:d.prepare('SELECT * FROM '+table+' ORDER BY '+order).all()};
      });
      if(!isDeepStrictEqual(l,r)) throw Error('Mismatch '+table);
    }
    if(!db[0].prepare('SELECT 1 FROM orders').get()) throw Error('Empty drill');
  } finally {for(const d of db)d.close()}
}
if(import.meta.main){
  try {compare(...process.argv.slice(2));console.log('Application rows match. Hosted recovery still requires evidence.')}
  catch {console.error('Comparison failed. Check distinct paths, schema, integrity and records privately.');process.exitCode=1}
}
