import {record,paymentHold,checkoutConflict} from './store.js';
import {stripe,hash as digest,paid,matchesPrice,hex,sessionId} from '../functions/api/_shared.js';

export async function checkAccess({id,secret,hash},env){
  if(!sessionId(id)||!hex(secret)||!hex(hash)) return {error:'INPUT',status:400};
  const query=new URLSearchParams();
  query.append('expand[]','line_items');
  query.append('expand[]','payment_intent.latest_charge');
  const s=await stripe(env,'/'+id+'?'+query);
  if(s.failure==='MISSING') return {paid:false,missing:true};
  if(s.failure) return {error:s.failure,status:502};
  const binding=await digest(secret);
  if(s.id===id && s.livemode===false && s.metadata?.binding===binding &&
     s.metadata.report_hash===hash && s.metadata.product==='applyscore-v12' &&
     matchesPrice(s,s.metadata.price_id) && s.payment_status==='unpaid'){
    const intent=s.payment_intent;
    const charge=intent?.latest_charge;
    if(charge?.disputed)return {paid:false,reason:'DISPUTE'};
    if(charge?.refunded || charge?.amount_refunded>0)return {paid:false,reason:'REFUND'};
    if(charge?.paid || ['processing','succeeded','requires_capture'].includes(intent?.status))
      return {paid:false,reason:'PROCESSING'};
    if(s.status==='complete'){
      const failed=s.payment_intent?.livemode===false &&
        ['requires_payment_method','canceled'].includes(s.payment_intent.status);
      return {paid:false,reason:failed?'FAILED':'PROCESSING'};
    }
    if(intent!=null && (intent.livemode!==false || !/^pi_[a-zA-Z0-9]+$/.test(intent.id) ||
       !(s.status==='expired'?['requires_payment_method','canceled']:
         ['requires_payment_method','requires_confirmation','requires_action']).includes(intent.status)))
      return {paid:false,reason:'REVIEW'};
    if(env.DB){
      try{
        if(await checkoutConflict(env.DB,await digest(id),intent?await digest(intent.id):null,s.status==='open'))
          return {paid:false,reason:'REVIEW'};
      }catch{return {error:'STORE',status:503}}
    }
    if(s.status==='open' && (env.CHECKOUT_MODE??'sandbox')!=='sandbox')
      return {paid:false,reason:'PAUSED'};
    if(s.status==='expired')return {paid:false,expired:true};
    if(s.status==='open' && typeof s.url==='string' && s.url.startsWith('https://checkout.stripe.com/'))
      return {paid:false,resume:s.url};
  }
  if(s.id!==id || s.livemode!==false || !paid(s,hash,binding) ||
    (s.metadata.product!=='applyscore-v11' && !matchesPrice(s,s.metadata.price_id)))
    return {paid:false};
  const intent=s.payment_intent;
  const charge=intent?.latest_charge;
  if(intent?.status!=='succeeded'||intent.livemode!==false||charge?.paid!==true||
     charge.livemode!==false||charge.amount!==999||charge.currency!=='usd'||
     typeof charge.refunded!=='boolean'||typeof charge.disputed!=='boolean'||
     !Number.isInteger(charge.amount_refunded)) return {error:'CHARGE_PENDING',status:503};
  if(typeof intent.id!=='string'||!/^pi_[a-zA-Z0-9]+$/.test(intent.id))
    return {error:'CHARGE_PENDING',status:503};
  if(env.DB){
    const sid=await digest(id),pi=await digest(intent.id);
    const blocked=charge.disputed||charge.refunded||charge.amount_refunded!==0;
    try{
      await record(env.DB,sid,pi,blocked?'blocked':'created');
      if(!blocked){
        if(await paymentHold(env.DB,sid,pi))return {paid:false,reason:'REVIEW'};
        await record(env.DB,sid,pi,'paid');
        // Catch webhook holds that arrived while verification was being recorded.
        if(await paymentHold(env.DB,sid,pi))return {paid:false,reason:'REVIEW'};
      }
    }catch{return {error:'STORE',status:503}}
  }
  if(charge.disputed) return {paid:false,reason:'DISPUTE'};
  if(charge.refunded||charge.amount_refunded!==0) return {paid:false,reason:'REFUND'};
  return {paid:true};
}
