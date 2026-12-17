import {focusSkill} from '../public/coach.mjs';
// Only generated English analysis fields enter this PDF. No external assets or active content.
export function validReport(r){
  const list=(x,n,f)=>Array.isArray(x)&&x.length<=n&&x.every(f);
  const term=x=>typeof x==='string'&&/^[a-z0-9+#. -]{1,96}$/.test(x);
  const years=x=>list(x,500,v=>Number.isInteger(v)&&v>=0&&v<=99);
  const shape=Number.isInteger(r?.score)&&r.score>=0&&r.score<=100&&
    list(r.entries,60,e=>term(e?.term)&&['preferred','required','unspecified'].includes(e.kind)&&typeof e.matched==='boolean')&&
    r.entries.length>0&&list(r.headings,3,x=>['experience','education','skills'].includes(x))&&
    years(r.experience?.requested)&&years(r.experience?.stated);
  if(!shape||new Set(r.entries.map(e=>e.term)).size!==r.entries.length)return false;
  let earned=0,total=0;
  for(const e of r.entries){
    const weight=e.kind==='required'?2:1;
    if(e.matched)earned+=weight;
    total+=weight;
  }
  return r.score===Math.round(100*earned/total);
}
const navy='0.065 0.15 0.25', teal='0.01 0.39 0.37', gray='0.28 0.36 0.44',
  pale='0.93 0.97 0.97',white='1 1 1', amber='0.63 0.28 0.06';
const esc=s=>String(s).replace(/[^ -~]/g,'?').replace(/[\\()]/g,'\\$&');
export function render(r){
  if(!validReport(r))throw Error('Invalid report');
  const pages=[];
  let page,y;
  const box=(x,t,w,h,c)=>page.push(`${c} rg ${x} ${792-t-h} ${w} ${h} re f`);
  const text=(x,t,s,size=11,c=navy,bold=false)=>page.push(
    `BT /${bold?'B':'R'} ${size} Tf ${c} rg ${x} ${792-t} Td (${esc(s)}) Tj ET`);
  function start(title){
    page=[];pages.push(page);
    box(0,0,612,64,navy);box(0,64,612,4,teal);
    text(42,40,'ApplyScore',21,white,true);text(398,38,'PROFESSIONAL REPORT',10,white,true);
    text(42,112,title,24,navy,true);y=137;
  }
  const matched=r.entries.filter(e=>e.matched).length;
  const rank={required:0,preferred:1,unspecified:2};
  const gaps=r.entries.filter(e=>!e.matched).sort((a,b)=>rank[a.kind]-rank[b.kind]);
  start('Your resume match');
  box(42,139,528,116,pale);
  text(60,199,r.score+'%',42,teal,true);text(60,226,'Weighted keyword match',11,teal,true);
  text(315,184,matched+' of '+r.entries.length+' terms found',18,navy,true);
  text(315,209,'Required terms count twice.',11,gray);
  text(315,228,'Other terms count once.',11,gray);
  box(42,255,528,5,'0.83 0.89 0.90');box(42,255,528*r.score/100,5,teal);
  const groups=[['required','REQUIRED'],['preferred','PREFERRED'],['unspecified','OTHER TERMS']];
  let points=0,possible=0;
  groups.forEach(([kind,title],i)=>{
    const group=r.entries.filter(e=>e.kind===kind);
    const found=group.filter(e=>e.matched).length;
    const weight=kind==='required'?2:1;
    points+=weight*found;possible+=weight*group.length;
    const x=42+i*179;
    box(x,276,170,58,'0.95 0.97 0.98');
    text(x+12,296,title,9,teal,true);
    text(x+12,319,group.length?found+' of '+group.length+' found':'None detected',12,navy,true);
  });
  const advice=!gaps.length?'Check each match for evidence.':gaps[0].kind==='required'?
    'Check missing required terms first.':'Review the missing terms in context.';
  text(42,356,points+' of '+possible+' weighted points earned. '+advice,10,gray);
  text(42,394,'Requirement review',17,navy,true);
  function headings(){
    box(42,y,528,25,navy);
    for(const [x,s] of [[54,'JOB TERM'],[340,'PRIORITY'],[470,'RESULT']])text(x,y+17,s,9,white,true);
    y+=25;
  }
  y=410;headings();
  r.entries.forEach((e,i)=>{
    const lines=e.term.match(/.{1,30}/g),h=15*lines.length+13;
    if(y+h>732){start('Requirement review / continued');headings()}
    if(i%2===0)box(42,y,528,h,'0.96 0.97 0.98');
    lines.forEach((s,j)=>text(54,y+18+j*15,s,10));
    text(340,y+18,e.kind==='unspecified'?'Unspecified':e.kind,10,gray);
    text(470,y+18,e.matched?'Found':'Review',10,e.matched?teal:amber,true);
    y+=h;
  });
  start('Your editing plan');
  function card(n,title,lines){
    box(42,y,528,114,pale);
    text(58,y+30,n,14,teal,true);text(94,y+30,title,15,navy,true);
    lines.forEach((s,i)=>text(58,y+55+17*i,s,10.5,gray));y+=126;
  }
  const top=gaps[0];
  const skill=focusSkill(r.entries);
  card('01',top?'Review the first missing term':'Verify each match',top?
    ['Review '+top.term.slice(0,45)+(top.term.length>45?'...':'')+' against your experience.',
     'If you have used it, describe where and what changed. Otherwise leave it out.',
     'Use the requirement table to check the remaining terms.']:
    ['Every extracted term appeared in your resume. Check the posting for context.',
     'A keyword alone does not demonstrate how well you performed a task.']);
  const missing=['experience','education','skills'].filter(h=>!r.headings.includes(h));
  card('02','Make your sections easy to find',[
    'Headings detected: '+(r.headings.join(', ')||'none')+'.',
    missing.length?'Check for clear headings for '+missing.join(', ')+'.':'Keep headings consistent across sections.',
    'Plain text cannot show the original layout. Review the exported resume visually.']);
  const years=a=>a.length?a.slice(0,6).join(', ')+(a.length>6?' ...':''):'none detected';
  card('03','Check experience requirements',[
    'Years mentioned in the job description: '+years(r.experience.requested),
    'Years mentioned in your resume: '+years(r.experience.stated),
    'These are text mentions. Verify actual dates and tenure before applying.']);
  card('04','Show a result you can support',[
    'Choose one bullet and name the task, the action you took and the outcome.',
    skill&&skill.term.length<30?'Draft: Used '+skill.term+' to [action], resulting in [verified outcome].':'Draft: Used [skill] to [action], resulting in [verified outcome].',
    'Replace each bracket with your own evidence. Omit numbers you cannot verify.']);
  text(42,678,'How to interpret this report',13,navy,true);
  text(42,701,'The score measures overlap with up to 60 extracted terms. It cannot predict hiring decisions.',10,gray);
  text(42,718,'Check synonyms, negation and requirements against the original posting.',10,gray);
  start('Turn keywords into evidence');
  text(42,143,'Use a prompt only when it fits your experience. Replace every bracket before applying.',11,gray);
  const prompts=new Map([
    ['active directory','Did you manage account access? Which permission did you check and why?'],
    ['microsoft 365','Which app did you support? How did you confirm that access was restored?'],
    ['cybersecurity','What risk did you identify? How did you document or escalate it?'],
    ['networking','What connection failed? Which test helped you narrow down the cause?'],
    ['windows','Which Windows issue did you diagnose? How did you confirm the fix?'],
    ['troubleshooting','How did you reproduce the issue and verify the result?'],
    ['sql','Which question did the query answer? How did you validate the data?'],
    ['python','What did your script automate? How did you check the output?']
  ]);
  const label=e=>e.term.length>42?e.term.slice(0,39)+'...':e.term;
  const picks=(gaps.length?gaps:r.entries.filter(e=>e.matched)).slice(0,3);
  text(42,183,gaps.length?'Questions for the terms you missed':'Check the evidence behind your matches',16,navy,true);
  picks.forEach((e,i)=>{
    const t=202+i*82;
    box(42,t,528,72,pale);box(42,t,4,72,teal);
    text(58,t+25,label(e),12,navy,true);
    text(467,t+25,e.kind.toUpperCase(),9,teal,true);
    text(58,t+50,prompts.get(e.term)||'Where did you use this? Identify a task, a decision and an observable result.',10.5,gray);
  });
  const base=202+picks.length*82+20;
  text(42,base,'Build one stronger bullet',17,navy,true);
  const chosen=skill&&skill.term.length<=28?skill.term:null;
  const drafts=new Map([
    ['Windows','Diagnosed [Windows issue] using [test] and confirmed [result] with [user or team].'],
    ['SQL','Queried [data source] with SQL to answer [question] and validated [finding].'],
    ['Python','Automated [task] in Python and checked [output] against [reference].'],
    ['networking','Isolated [networking issue] with [diagnostic step] and verified [connection status].'],
    ['troubleshooting','Resolved [issue] by troubleshooting [cause] and confirmed [outcome].']
  ]);
  text(42,base+26,chosen?'Start with a match from your resume.':'Choose a task you actually performed.',11,gray);
  box(42,base+44,528,75,navy);
  text(58,base+66,'DRAFT TO COMPLETE',9,white,true);
  text(58,base+94,drafts.get(chosen)||'Applied '+(chosen||'[skill]')+' to [task] and verified [outcome].',11,white);
  text(42,base+151,'Before you submit',13,teal,true);
  text(42,base+175,'Replace vague results with a real observation, such as a working login or a validated total.',10.5,gray);
  text(42,base+194,'Leave out any unsupported skill. Read the finished bullet once without the job posting.',10.5,gray);
  const objs=['','<< /Type /Catalog /Pages 2 0 R >>','',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'];
  const ids=[];
  pages.forEach((p,i)=>{
    page=p;box(42,746,528,1,pale);text(42,767,'ApplyScore  /  Application review  /  2.0',9,gray);
    text(518,767,(i+1)+' / '+pages.length,10,teal,true);
    const stream=p.join('\n')+'\n',id=objs.length;
    ids.push(id+' 0 R');
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents ${id+1} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
  });
  objs[2]=`<< /Type /Pages /Count ${pages.length} /Kids [${ids.join(' ')}] >>`;
  let doc='%PDF-1.4\n',xref='0000000000 65535 f \n';
  for(let i=1;i<objs.length;i++){
    xref+=String(doc.length).padStart(10,'0')+' 00000 n \n';
    doc+=i+' 0 obj\n'+objs[i]+'\nendobj\n';
  }
  return doc+`xref\n0 ${objs.length}\n${xref}trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${doc.length}\n%%EOF\n`;
}
