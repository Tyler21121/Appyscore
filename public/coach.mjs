// All writing inputs stay in this module and the browser. No network calls.
const clean=s=>String(s??'').trim().replace(/\s+/g,' ');
const sentence=s=>/[.!?]$/.test(s)?s:s+'.';
export function breakdown(entries){
  return ['required','preferred','unspecified'].map(kind=>{
    const rows=entries.filter(e=>e.kind===kind);
    const matched=rows.filter(e=>e.matched).length;
    const total=rows.length;
    return {kind,matched,total,points:matched*(kind==='required'?2:1),
      possible:total*(kind==='required'?2:1),percent:total?Math.round(100*matched/total):null};
  });
}
export function focusSkill(entries){
  const matches=entries.filter(e=>e.matched&&!/\b(?:specialist|engineer|nurse|analyst|manager|coordinator|assistant|developer|director|technician|administrator|consultant|officer)\b/i.test(e.term));
  const skill=matches.find(e=>e.kind==='required')||matches[0];
  if(!skill)return;
  const names=new Map([['windows','Windows'],['microsoft 365','Microsoft 365'],['sql','SQL'],['python','Python'],['active directory','Active Directory'],['c#','C#'],['aws','AWS'],['go','Go']]);
  return {...skill,term:names.get(skill.term)||skill.term};
}
export function improve(raw,entries){
  const line=clean(raw).replace(/^[-•*]\s*/,'');
  if(!line)return '';
  const weak=/^(?:i (?:was )?)?(?:responsible for|tasked with|duties included|worked on)\s+/i;
  const action=line.replace(weak,'').replace(/^i\s+/i,'');
  const verb=action.match(/^(managing|supporting|resolving|building|maintaining|developing|creating|analyzing|training|handling|tracking|leading|improving)\b/i);
  const verbs={managing:'Managed',supporting:'Supported',resolving:'Resolved',building:'Built',maintaining:'Maintained',developing:'Developed',creating:'Created',analyzing:'Analyzed',training:'Trained',handling:'Handled',tracking:'Tracked',leading:'Led',improving:'Improved'};
  const draft=/\bwith\b.+\bexperience\.?$/i.test(action)&&!verb&&!weak.test(line)?'[Action verb] [task] using '+(focusSkill(entries)?.term||'[skill]')+' to [verified result]':verb?verbs[verb[0].toLowerCase()]+action.slice(verb[0].length):
    weak.test(line)?'[Action verb] '+action:action.charAt(0).toUpperCase()+action.slice(1);
  const suggestion=focusSkill(entries.filter(e=>!line.toLowerCase().includes(e.term)));
  const cues=[];
  if(!/\d/.test(line))cues.push('Add a verified number or observable outcome if available.');
  if(suggestion)cues.push('If relevant to this task, explain how you used '+suggestion.term+'.');
  cues.push('Confirm the tense, ownership and result before using this wording.');
  return sentence(draft)+'\n\n'+cues.join(' ');
}
export function letter({name,role,company,evidence,interest},entries){
  const job=clean(role)||'[Role]',employer=clean(company)||'[Company]';
  const example=clean(evidence);
  const preferred=focusSkill(entries);
  const focus=preferred?' using '+preferred.term:'';
  const reason=clean(interest)||'[Explain one specific reason you want to join this organization]';
  return ['Dear Hiring Team,',
    'I am applying for the '+job+' position at '+employer+'. '+sentence(reason),
    sentence(example||'[Describe one task you completed'+focus+' and its verified result]'),
    'I would welcome the chance to discuss how this experience could support your team at '+employer+'. Thank you for considering my application.',
    'Sincerely,\n'+(clean(name)||'[Your name]')].join('\n\n');
}
