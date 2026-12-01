
const $=id=>document.getElementById(id), root='/api/aethi/billing';
const buttons=[...document.querySelectorAll('[data-product]')];
let state=null,busy=false;
function controls(){
  for(const b of buttons)b.disabled=busy||!state?.checkout_enabled||!state.products.includes(b.dataset.product)||(b.dataset.product!=='pack'&&state.manage_available);
  $('manage').disabled=busy||!state?.manage_available;
}
async function api(path,body){
  const r=await fetch(root+path,{credentials:'same-origin',cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  let data;try{data=await r.json();}catch{throw new Error('Billing service is not configured.');}return {r,data};
}
async function load(){
  try{
    const {r,data}=await api('');
    if(!r.ok){
      $('billing-status').textContent=r.status===401?'Sign in to view your credits and subscription.':data.error||'Billing unavailable.';
      if(typeof data.signInPath==='string'&&/^\/(?!\/)[a-z0-9/_?=&%.-]+$/i.test(data.signInPath)){$('billing-signin').href=data.signInPath;$('billing-signin').hidden=false;}
      return;
    }
    state=data;const u=data.usage;
    $('billing-status').textContent=u.tier.toUpperCase()+' plan'+(data.test_mode?' · TEST MODE':'')+(data.checkout_enabled?'':' · Checkout currently unavailable');
    $('usage-detail').hidden=false;
    $('usage-text').textContent=u.remaining_credits+' credits remaining ('+u.monthly_credits_remaining+' monthly + '+u.purchased_credits_remaining+' purchased). Today: '+u.tasks_used+' tasks, '+u.api_calls_used+' API calls.';
    $('credit-meter').value=u.monthly_credit_limit?100*(1-u.monthly_credits_remaining/u.monthly_credit_limit):100;
    $('usage-warning').hidden=!u.upgrade_prompt;
    if(data.pack_credits)$('pack-label').textContent=data.pack_credits+' credits per pack. Purchased credits carry forward; daily plan limits still apply.';
    if(new URLSearchParams(location.search).has('checkout'))$('billing-status').textContent+=' · Checkout returned. Access changes only after verified payment confirmation. Refresh this page to see updates.';
  }catch(e){$('billing-status').textContent=e.message;}finally{controls();}
}
async function redirect(path,body){
  if(busy)return;busy=true;controls();
  try{
    const {r,data}=await api(path,body);
    if(!r.ok)throw new Error(data.error||'Billing unavailable.');
    const url=new URL(data.url);if(url.protocol!=='https:')throw new Error('Invalid checkout URL.');
    location.assign(url.href);
  }catch(e){$('billing-status').textContent=e.message;busy=false;controls();}
}
buttons.forEach(b=>b.addEventListener('click',()=>redirect('/checkout',{kind:b.dataset.product})));
$('manage').addEventListener('click',()=>redirect('/portal',{}));
load();
