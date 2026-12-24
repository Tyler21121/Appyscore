import {feedback} from './launch.mjs';
const topic=document.querySelector('#area'),rating=document.querySelector('#rating');
const output=document.querySelector('#feedbackText'),draft=document.querySelector('#draftMail');
const recipient=document.querySelector('a[href^="mailto:"]').href;
function update(){
  output.textContent=feedback(topic.value,rating.value);
  draft.href=recipient+'?subject=ApplyScore%20feedback&body='+encodeURIComponent(output.textContent);
}
topic.onchange=rating.onchange=update;
update();

export function resolution(code){
  const steps=new Map([
    ['pending',['Payment still processing','Wait and choose Restore purchase in the original tab. Do not pay again. If it stays pending, tell support the approximate time only.']],
    ['unexpected',['Unexpected charge','Stop checkout. This sandbox cannot collect money. Check the merchant in your bank app and contact your bank directly if you do not recognize the charge. Do not email any card information.']],
    ['privacy',['Privacy or deletion request','For local removal, choose Clear, then Forget saved receipts. Remove downloads separately. For a server record request, send only the request type first. Do not attach your resume or receipt.']],
    ['locked',['Report locked','Use the same browser and original inputs. Choose Restore purchase. If you saved an encrypted copy, choose Recover on another device.']],
    ['twice',['Duplicate payment review','Stop before paying again. Check whether both transactions completed. Request a review using only the approximate time and amount.']],
    ['refund',['Refund review','Sandbox payments collect no money. Ask support to check the payment status. A full or partial refund blocks new downloads.']],
    ['dispute',['Access hold','Ask support for a status review. A closed dispute may still need a manual decision. Keep your backup private.']],
    ['cancel',['Canceled checkout','Choose Restore purchase first. If there is an open checkout, Unlock can resume it.']]
  ]);
  return steps.get(code);
}
const issue=document.querySelector('#issue');
if(issue?.value){
  if(typeof issue.add==='function'){
    for(const code of ['pending','unexpected','privacy']){
      issue.add(new Option(resolution(code)[0],code));
    }
  }
  const draftLink=document.querySelector('#supportDraft');
  function help(){
    const choice=resolution(issue.value);
    if(!choice){draftLink.removeAttribute('href');document.querySelector('#nextStep').textContent='Choose a support topic.';return}
    const [subject,steps]=choice;
    document.querySelector('#nextStep').textContent=steps;
    draftLink.href=recipient+'?subject='+encodeURIComponent('ApplyScore | '+subject)+
      '&body='+encodeURIComponent('Please review this sandbox issue. '+subject+'. ApplyScore 2.9.');
  }
  issue.onchange=help;
  help();
}
