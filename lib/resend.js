import {receiptContent} from '../public/launch.mjs';

// No caller-controlled recipient, content, sender or destination.
export async function simulateDelivery(env,key){
  if(env.CHECKOUT_MODE!=='sandbox'||env.RECEIPT_DELIVERY!=='resend-test'||
     !env.RESEND_API_KEY?.trim()||!/^[a-f0-9]{64}$/.test(key))throw Error('Mail configuration');
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('applyscore/mail/'+key));
  const token=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
  const response=await fetch('https://api.resend.com/emails',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),
    headers:{Authorization:'Bearer '+env.RESEND_API_KEY.trim(),'Content-Type':'application/json',
      'Idempotency-Key':'sandbox/'+token},
    body:JSON.stringify({from:'ApplyScore <onboarding@resend.dev>',to:['delivered@resend.dev'],...receiptContent()})
  });
  if(!response.ok)throw Error('Mail rejected');
  const data=await response.json();
  if(typeof data?.id!=='string'||!data.id.trim())throw Error('Mail acknowledgement missing');
}
