
import {planCommand} from './tasks.mjs';
const $=id=>document.getElementById(id);
const run=$('cloud-run'), status=$('cloud-status'), usage=$('cloud-usage'), output=$('cloud-result'), download=$('cloud-download');
let busy=false, connected=false, lastURL, active=true;
const taskURL='/api/aethi/tasks', billingURL='/api/aethi/billing';
async function request(path,options={}){
  const res=await fetch(path,{credentials:'same-origin',cache:'no-store',...options});
  let data;try{data=await res.json();}catch{throw new Error('Cloud service is not configured.');}
  return {res,data};
}
function showUsage(u){
  if(!u)return;
  const cap=(used,max)=>max===null?used+' / unlimited':used+' / '+max;
  usage.textContent=u.tier.toUpperCase()+' · '+u.remaining_credits+' credits · tasks '+cap(u.tasks_used,u.limits.tasks)+' · API '+cap(u.api_calls_used,u.limits.api)+(u.upgrade_prompt?' · Approaching your limit. View plans.':'');
}
function syncButton(){run.disabled=busy||!connected;}
async function refresh(){
  try{
    const {res,data}=await request(billingURL);
    connected=res.ok&&Boolean(data.usage);
    if(connected)showUsage(data.usage);
    else {
      usage.textContent=res.status===401?'Sign in for cloud tasks.':'Cloud billing is not available.';
      if(typeof data.signInPath==='string'&&/^\/(?!\/)[a-z0-9/_?=&%.-]+$/i.test(data.signInPath)){
        $('cloud-signin').href=data.signInPath;$('cloud-signin').hidden=false;
      }
    }
  }catch{connected=false;usage.textContent='Cloud service unavailable. Local tasks remain available.';}
  syncButton();
}
run.addEventListener('click',async()=>{
  if(busy||!connected)return;
  try{
    const command=$('command').value,input=$('input-data').value;
    if(planCommand(command).kind!=='arrange-data'||!input.trim())throw new Error('Choose a supported data command and attach CSV or JSON.');
    if(!window.confirm('Send this command and dataset to AethexFlow cloud for 1 credit?'))return;
    busy=true;syncButton();status.textContent='Submitting cloud task…';output.hidden=true;download.hidden=true;
    if(lastURL)URL.revokeObjectURL(lastURL);
    const {res,data}=await request(taskURL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({command,input})});
    showUsage(data.usage);
    if(!res.ok)throw new Error(data.error==='upgrade_required'?'Limit reached. Open Plans & credits.':data.error||'Submission failed.');
    const id=data.id;
    status.textContent='Queued · task '+id;
    // At most 18 status calls; API usage includes these reads.
    for(let i=0;i<18&&active;i++){
      await new Promise(resolve=>setTimeout(resolve,i<5?3000:10000));
      if(!active)return;
      const result=await request(taskURL+'/'+encodeURIComponent(id));
      if(!result.res.ok)throw new Error(result.data.error==='upgrade_required'?'API limit reached. Your task may still complete; task ID: '+id:result.data.error||'Unable to read task.');
      const t=result.data;
      if(t.status==='completed'){
        const r=t.result;
        output.textContent=r.output.slice(0,6000);output.hidden=false;
        lastURL=URL.createObjectURL(new Blob([r.output],{type:r.extension==='json'?'application/json':'text/csv'}));
        download.href=lastURL;download.download='aethi-cloud.'+r.extension;download.hidden=false;
        status.textContent='Cloud task completed.';return;
      }
      if(t.status==='failed')throw new Error(t.error||'Cloud task failed.');
      status.textContent=t.status+' · task '+id;
    }
    status.textContent='Task is still running. Keep this task ID: '+id;
  }catch(e){status.textContent=e.message||'Cloud request failed.';}
  finally{busy=false;syncButton();if(active)await refresh();}
});
window.addEventListener('pagehide',()=>{active=false;if(lastURL)URL.revokeObjectURL(lastURL);});
window.addEventListener('pageshow',()=>{active=true;});
refresh();
