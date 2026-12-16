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
