import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
export function database(path=':memory:'){
  const sql=new DatabaseSync(path);
  sql.exec(readFileSync('migrations/001-sandbox.sql','utf8'));
  sql.exec(readFileSync('migrations/003-dispute-review.sql','utf8'));
  sql.exec(readFileSync('migrations/004-optional-receipts.sql','utf8'));
  return {
    sql,
    prepare(query){
      const stmt=sql.prepare(query);
      return {bind(...values){
        return {first:()=>stmt.get(...values),run:()=>stmt.run(...values)};
      }};
    },
    batch(stmts){
      sql.exec('BEGIN');
      try{for(const s of stmts)s.run();sql.exec('COMMIT')}
      catch(e){sql.exec('ROLLBACK');throw e}
    }
  };
}
