const $=id=>document.getElementById(id);
const history=[];let last='',mediaUrl=null,member=null;
async function api(path,body){
 const r=await fetch(path,body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const data=await r.json();if(!r.ok)throw Error(data.error||'Request failed.');return data;
}
function membership(data){
 const offer=data.monthlyOffer, link=$('monthly-checkout');
 $('monthly-price').textContent=offer?'US=member?.tier&&member.tier!=='free';
 $('membership').textContent=active?member.tier+' · '+member.dailyAiLimit+' AI requests/day · expires '+new Date(member.expiresAt).toLocaleString()+(data.enabled===false?' · service disabled':''):(data.enabled===false?'Free access · subscription activation not configured.':'Free access · no account required.');
 $('save').disabled=$('delete').disabled=!active;$('disconnect').disabled=!active;
}
async function refresh(loadScript=false){const d=await api('/api/membership');membership(d);if(loadScript&&d.script!==null)$('script').value=d.script;}
$('activate').addEventListener('submit',async e=>{e.preventDefault();try{await api('/api/membership',{op:'activate',code:$('code').value.trim()});$('code').value='';await refresh(true);}catch(e){$('membership').textContent=e.message;}});
$('disconnect').onclick=async()=>{try{await api('/api/membership',{op:'disconnect'});await refresh();}catch(e){$('membership').textContent=e.message;}};
async function scriptOp(op){try{await api('/api/membership',{op,script:$('script').value});$('script-status').textContent=op==='save-script'?'Saved to D1; visible for 24 hours.':'Synced script deleted. Local editor retained.';}catch(e){$('script-status').textContent=e.message;}}
$('save').onclick=()=>scriptOp('save-script');$('delete').onclick=()=>scriptOp('delete-script');
$('export').onclick=()=>{const url=URL.createObjectURL(new Blob([$('script').value],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='script.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
function clearMedia(){if(mediaUrl)URL.revokeObjectURL(mediaUrl);mediaUrl=null;$('preview').textContent='Select media to preview.';$('media').value='';}
$('clear-media').onclick=clearMedia;
$('media').onchange=()=>{const f=$('media').files[0];if(!f){clearMedia();return;}if(mediaUrl)URL.revokeObjectURL(mediaUrl);const type=f.type.split('/')[0];if(!['image','audio','video'].includes(type)){clearMedia();$('preview').textContent='Unsupported media type.';return;}mediaUrl=URL.createObjectURL(f);const el=document.createElement(type==='image'?'img':type);if(type!=='image')el.controls=true;el.src=mediaUrl;el.onerror=()=>$('preview').textContent='Browser cannot decode this media.';$('preview').replaceChildren(el);};
function message(role,content){const p=document.createElement('p');p.className='message';p.textContent=role+': '+content;$('chat').append(p);$('chat').scrollTop=$('chat').scrollHeight;}
$('copy').onclick=()=>{$('script').value=last.slice(0,20000);};
$('chat-form').onsubmit=async e=>{e.preventDefault();const prompt=$('prompt').value.trim();if(!prompt)return;const provider=$('provider').value;if(!provider)return;$('send').disabled=true;$('chat-status').textContent='Requesting AethexFlow Brain…';try{let messages=[...history.slice(-8),{role:'user',content:prompt}];while(messages.length>1&&messages.reduce((n,m)=>n+m.content.length,0)>24000)messages=messages.slice(2);const d=await api('/api/aethi-assistant',{provider,messages});history.push({role:'user',content:prompt},{role:'assistant',content:d.answer});if(history.length>8)history.splice(0,history.length-8);message('You',prompt);message('AethexFlow',d.answer);last=d.answer;$('copy').disabled=false;$('prompt').value='';$('chat-status').textContent='Reply ready · '+d.remaining+' requests remaining today.';}catch(e){$('chat-status').textContent=e.message;}finally{$('send').disabled=false;}};
refresh(true).catch(e=>$('membership').textContent=e.message);
api('/api/aethi-assistant').then(d=>{for(const p of d.providers){const o=document.createElement('option');o.value=p.id;o.textContent=p.label;$('provider').append(o);}$('send').disabled=!d.providers.length;if(!d.providers.length)$('chat-status').textContent='No hosted AI provider configured.';}).catch(e=>$('chat-status').textContent=e.message);
+(offer.priceUsdCents/100).toFixed(2)+' / month'+(offer.checkoutUrl?' · taxes may apply at checkout':' · checkout not enabled'):'Monthly price not configured.';
 link.hidden=!offer?.checkoutUrl;if(offer?.checkoutUrl)link.href=offer.checkoutUrl;else link.removeAttribute('href');
 member=data.member;const active=member?.tier&&member.tier!=='free';
 $('membership').textContent=active?member.tier+' · '+member.dailyAiLimit+' AI requests/day · expires '+new Date(member.expiresAt).toLocaleString()+(data.enabled===false?' · service disabled':''):(data.enabled===false?'Free access · subscription activation not configured.':'Free access · no account required.');
 $('save').disabled=$('delete').disabled=!active;$('disconnect').disabled=!active;
}
async function refresh(loadScript=false){const d=await api('/api/membership');membership(d);if(loadScript&&d.script!==null)$('script').value=d.script;}
$('activate').addEventListener('submit',async e=>{e.preventDefault();try{await api('/api/membership',{op:'activate',code:$('code').value.trim()});$('code').value='';await refresh(true);}catch(e){$('membership').textContent=e.message;}});
$('disconnect').onclick=async()=>{try{await api('/api/membership',{op:'disconnect'});await refresh();}catch(e){$('membership').textContent=e.message;}};
async function scriptOp(op){try{await api('/api/membership',{op,script:$('script').value});$('script-status').textContent=op==='save-script'?'Saved to D1; visible for 24 hours.':'Synced script deleted. Local editor retained.';}catch(e){$('script-status').textContent=e.message;}}
$('save').onclick=()=>scriptOp('save-script');$('delete').onclick=()=>scriptOp('delete-script');
$('export').onclick=()=>{const url=URL.createObjectURL(new Blob([$('script').value],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='script.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
function clearMedia(){if(mediaUrl)URL.revokeObjectURL(mediaUrl);mediaUrl=null;$('preview').textContent='Select media to preview.';$('media').value='';}
$('clear-media').onclick=clearMedia;
$('media').onchange=()=>{const f=$('media').files[0];if(!f){clearMedia();return;}if(mediaUrl)URL.revokeObjectURL(mediaUrl);const type=f.type.split('/')[0];if(!['image','audio','video'].includes(type)){clearMedia();$('preview').textContent='Unsupported media type.';return;}mediaUrl=URL.createObjectURL(f);const el=document.createElement(type==='image'?'img':type);if(type!=='image')el.controls=true;el.src=mediaUrl;el.onerror=()=>$('preview').textContent='Browser cannot decode this media.';$('preview').replaceChildren(el);};
function message(role,content){const p=document.createElement('p');p.className='message';p.textContent=role+': '+content;$('chat').append(p);$('chat').scrollTop=$('chat').scrollHeight;}
$('copy').onclick=()=>{$('script').value=last.slice(0,20000);};
$('chat-form').onsubmit=async e=>{e.preventDefault();const prompt=$('prompt').value.trim();if(!prompt)return;const provider=$('provider').value;if(!provider)return;$('send').disabled=true;$('chat-status').textContent='Requesting AethexFlow Brain…';try{let messages=[...history.slice(-8),{role:'user',content:prompt}];while(messages.length>1&&messages.reduce((n,m)=>n+m.content.length,0)>24000)messages=messages.slice(2);const d=await api('/api/aethi-assistant',{provider,messages});history.push({role:'user',content:prompt},{role:'assistant',content:d.answer});if(history.length>8)history.splice(0,history.length-8);message('You',prompt);message('AethexFlow',d.answer);last=d.answer;$('copy').disabled=false;$('prompt').value='';$('chat-status').textContent='Reply ready · '+d.remaining+' requests remaining today.';}catch(e){$('chat-status').textContent=e.message;}finally{$('send').disabled=false;}};
refresh(true).catch(e=>$('membership').textContent=e.message);
api('/api/aethi-assistant').then(d=>{for(const p of d.providers){const o=document.createElement('option');o.value=p.id;o.textContent=p.label;$('provider').append(o);}$('send').disabled=!d.providers.length;if(!d.providers.length)$('chat-status').textContent='No hosted AI provider configured.';}).catch(e=>$('chat-status').textContent=e.message);
