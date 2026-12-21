import {json,endpoint,hash} from './_shared.js';
import {checkAccess} from '../../lib/access.js';
import {render,validReport} from '../../lib/report.js';

export const onRequestPost=endpoint(async (data,origin,env)=>{
  if(!validReport(data.report)||await hash(data.report)!==data.hash)
    return json({error:'INPUT'},400);
  const access=await checkAccess(data,env);
  if(!access.paid) return json({error:access.error||access.reason||'LOCKED'},access.status||403);
  return new Response(render(data.report),{headers:{
    'Content-Type':'application/pdf','Cache-Control':'private, no-store',
    'Content-Disposition':'attachment; filename="ApplyScore-professional.pdf"',
    'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
    'Cross-Origin-Resource-Policy':'same-origin','X-Frame-Options':'DENY'
  }});
},'report');
