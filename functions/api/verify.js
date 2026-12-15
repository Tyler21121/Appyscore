import {json,endpoint} from './_shared.js';
import {checkAccess} from '../../lib/access.js';

export const onRequestPost=endpoint(async (data,origin,env)=>{
  const {status=200,...result}=await checkAccess(data,env);
  return json(result,status);
},'verify');
