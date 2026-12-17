const topics={analysis:'Keyword analysis',writing:'Writing tools',upload:'File import',payment:'Checkout',refund:'Refund review',cancel:'Canceled checkout'};
export function feedback(topic,rating){
  if(!Object.prototype.hasOwnProperty.call(topics,topic)||!['Helpful','Needs work','Blocked'].includes(rating))return '';
  return ['ApplyScore 2.3 sandbox',topics[topic],rating].join(' · ');
}
export function receiptContent(){
  const subject='ApplyScore sandbox receipt';
  const title='Your report is unlocked';
  const lines=['Test payment verified. No money was collected.',
    'Professional report | USD 9.99 | One-time',
    'Return to ApplyScore in the original tab and select Generate and download PDF.',
    'Before closing the tab, open Recover on another device and export an encrypted receipt. Keep the passphrase separate.',
    'To restore, analyze the same inputs, enter your passphrase and open the saved .asreceipt file. This email cannot unlock the report.',
    'Need help? Open Help in ApplyScore. Never share your passphrase, receipt or card details.'];
  return {subject,text:['ApplyScore | SANDBOX',title,...lines].join('\n\n'),
    html:'<!doctype html><html lang="en"><body style="background:#f3f7f6;padding:16px">'+
    '<main style="max-width:520px;margin:auto;background:white;border-top:6px solid #00685e;padding:24px;color:#123336;font:16px/1.5 Arial,sans-serif">'+
    '<strong style="color:#00685e">ApplyScore &nbsp; / &nbsp; SANDBOX</strong><h1 style="font-size:25px">'+title+'</h1>'+
    lines.map(line=>'<p>'+line+'</p>').join('')+'</main></body></html>'};
}
export function receiptEmail(){
  const {subject,text,html}=receiptContent();
  const boundary='ApplyScore-preview-v23';
  const part=(type,body)=>['--'+boundary,'Content-Type: text/'+type+'; charset=UTF-8','',body.replaceAll('\n','\r\n')];
  return ['Subject: '+subject,'MIME-Version: 1.0','Content-Type: multipart/alternative; boundary="'+boundary+'"','',
    ...part('plain',text),...part('html',html),'--'+boundary+'--',''].join('\r\n');
}
