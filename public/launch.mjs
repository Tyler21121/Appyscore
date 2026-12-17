const topics={analysis:'Keyword analysis',writing:'Writing tools',upload:'File import',payment:'Checkout',refund:'Refund review',cancel:'Canceled checkout'};
export function feedback(topic,rating){
  if(!Object.prototype.hasOwnProperty.call(topics,topic)||!['Helpful','Needs work','Blocked'].includes(rating))return '';
  return ['ApplyScore 1.9.1 sandbox',topics[topic],rating].join(' · ');
}
export function receiptEmail(){
  return ['Subject: ApplyScore sandbox receipt','MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','',
    'Test payment verified. No money was collected.','Professional report | USD 9.99 | One-time',
    'No subscription was started. To restore, use your original inputs and saved receipt.',
    'For help, open Help in ApplyScore. Do not send receipt files or card information.',''].join('\r\n');
}
