const topics = new Map([
  ['import','Reading a document'], ['checkout','Opening checkout'],
  ['return','Returning from Stripe'], ['restore','Restoring a receipt'],
  ['pdf','Downloading the PDF'], ['other','Other']
]);
export function summary(topic, date = new Date()) {
  const step = topics.get(topic) || 'Other';
  return ['ApplyScore 1.9.1 sandbox', 'Help requested at ' + date.toISOString(), 'Step — ' + step].join('\n');
}
if (typeof document !== 'undefined') {
  const field = document.querySelector('#topic');
  for (const [key,label] of topics) field.add(new Option(label,key));
  document.querySelector('#prepare').onclick = () => {
    document.querySelector('#summary').textContent = summary(field.value);
  };
  field.onchange = () => { document.querySelector('#summary').textContent = ''; };
}
