
import {usageSnapshot} from './entitlements.mjs';
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const provider='lemon';
const base='https://api.lemonsqueezy.com/v1';
const stop=Date.parse('2027-03-31T00:00:00Z');
const modes=env=>({pro:env.LEMON_PRO_VARIANT_ID,enterprise:env.LEMON_ENTERPRISE_VARIANT_ID,pack:env.LEMON_PACK_VARIANT_ID});
const enabled=env=>env.BILLING_PROVIDER==='lemon' && Date.now()<stop && Boolean(env.LEMON_API_KEY&&env.LEMON_STORE_ID&&env.LEMON_WEBHOOK_SECRET);
const modeTest=env=>env.LEMON_TEST_MODE==='true';
const packSize=env=>{const n=Number(env.LEMON_PACK_CREDITS);return Number.isSafeInteger(n)&&n>0&&n<=100000000?n:0;};
const variants=env=>Object.entries(modes(env)).filter(([,v])=>typeof v==='string'&&/^\d+$/.test(v));
function kindFor(env,id){return variants(env).find(([,v])=>v===String(id))?.[0];}
async function lemon(env,path,options={}){
  const response=await fetch(base+path,{...options,signal:AbortSignal.timeout(15000),headers:{
    Accept:'application/vnd.api+json','Content-Type':'application/vnd.api+json',
    Authorization:'Bearer '+env.LEMON_API_KEY}});
  if(!response.ok) throw new Error('Billing provider unavailable');
  return (await response.json()).data;
}
const redirectURL=(env)=>{const url=new URL(env.BILLING_PUBLIC_ORIGIN);if(url.protocol!=='https:'||url.pathname!=='/'||url.search||url.hash||url.username||url.password)throw new Error('Invalid public origin');return new URL('/pricing/?checkout=returned',url).href;};
function safeURL(value){const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password)throw new Error('Invalid provider URL');return u.href;}
export async function billingStatus(env,account){
  const usage=await usageSnapshot(env,account);
  const active=await env.AETHI_DB.prepare("SELECT external_id FROM billing_subscriptions WHERE provider=? AND account_id=? AND status NOT IN ('expired','unpaid') ORDER BY updated_at DESC LIMIT 1").bind(provider,account).first();
  return json({usage,checkout_enabled:enabled(env),products:enabled(env)?variants(env).map(([kind])=>kind).filter(k=>k!=='pack'||packSize(env)>0):[],
    pack_credits:packSize(env),manage_available:Boolean(active&&enabled(env)),test_mode:modeTest(env)});
}
export async function checkout(request,env,account){
  if(!enabled(env))return json({error:'Checkout is not configured or the provider has retired.'},503);
  if(Number(request.headers.get('Content-Length')||0)>2048)return json({error:'Invalid request'},413);
  const raw=await request.text();if(raw.length>2048)return json({error:'Invalid request'},413);
  let kind;try{kind=JSON.parse(raw).kind;}catch{return json({error:'Invalid request'},400);}
  const variant=variants(env).find(([k])=>k===kind)?.[1];
  if(!variant||(kind==='pack'&&!packSize(env)))return json({error:'Product not configured'},400);
  if(kind!=='pack'){
    const active=await env.AETHI_DB.prepare("SELECT external_id FROM billing_subscriptions WHERE provider=? AND account_id=? AND status NOT IN ('expired','unpaid') AND (status!='cancelled' OR ends_at>?) LIMIT 1").bind(provider,account,Date.now()).first();
    if(active)return json({error:'Manage your existing subscription instead.',code:'manage_subscription'},409);
  }
  const intent=crypto.randomUUID();
  await env.AETHI_DB.prepare('INSERT INTO billing_checkout_intents(id,account_id,variant_id,kind,created_at) VALUES(?,?,?,?,?)').bind(intent,account,variant,kind,Date.now()).run();
  const data=await lemon(env,'/checkouts',{method:'POST',body:JSON.stringify({data:{type:'checkouts',
    attributes:{test_mode:modeTest(env),expires_at:new Date(Date.now()+3600000).toISOString(),
      checkout_data:{custom:{billing_intent:intent}},
      checkout_options:{embed:false},product_options:{redirect_url:redirectURL(env),enabled_variants:[Number(variant)]}},
    relationships:{store:{data:{type:'stores',id:String(env.LEMON_STORE_ID)}},variant:{data:{type:'variants',id:variant}}}}})});
  return json({url:safeURL(data.attributes.url)});
}
export async function portal(env,account){
  if(!enabled(env))return json({error:'Billing portal unavailable'},503);
  const row=await env.AETHI_DB.prepare("SELECT external_id FROM billing_subscriptions WHERE provider=? AND account_id=? ORDER BY updated_at DESC LIMIT 1").bind(provider,account).first();
  if(!row)return json({error:'No subscription found'},404);
  const data=await lemon(env,'/subscriptions/'+encodeURIComponent(row.external_id));
  return json({url:safeURL(data.attributes.urls.customer_portal)});
}
async function verify(raw,signature,secret){
  if(!/^[a-f0-9]{64}$/i.test(signature||'')||!secret)return false;
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  const bytes=Uint8Array.from(signature.match(/../g),b=>parseInt(b,16));
  return crypto.subtle.verify('HMAC',key,bytes,raw);
}
export async function webhook(request,env){
  // Keep webhook synchronization available even after checkout is disabled.
  if(!env.LEMON_WEBHOOK_SECRET||!env.LEMON_API_KEY||!env.LEMON_STORE_ID)return json({error:'Webhook not configured'},503);
  const reader=request.body?.getReader(); if(!reader)return json({error:'Missing payload'},400);
  const chunks=[];let length=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>262144){await reader.cancel();return json({error:'Payload too large'},413);}chunks.push(value);}}finally{reader.releaseLock();}
  const raw=new Uint8Array(length);let offset=0;for(const chunk of chunks){raw.set(chunk,offset);offset+=chunk.length;}
  if(!await verify(raw,request.headers.get('X-Signature'),env.LEMON_WEBHOOK_SECRET))return json({error:'Invalid signature'},401);
  let event;try{event=JSON.parse(new TextDecoder().decode(raw));}catch{return json({error:'Invalid JSON'},400);}
  const name=event.meta?.event_name, type=event.data?.type,id=String(event.data?.id??'');
  const subscription=type==='subscriptions'&&['subscription_created','subscription_updated','subscription_cancelled','subscription_resumed','subscription_expired','subscription_paused','subscription_unpaused','subscription_payment_success','subscription_payment_failed','subscription_plan_changed'].includes(name);
  const order=type==='orders'&&['order_created','order_refunded'].includes(name);
  if((!subscription&&!order)||!/^\d+$/.test(id))return json({received:true});
  // Re-fetch canonical object; stale deliveries cannot revert newer provider state.
  const resource=await lemon(env,'/'+type+'/'+id);
  const a=resource.attributes;
  if(String(a.store_id)!==String(env.LEMON_STORE_ID)||a.test_mode!==modeTest(env))return json({received:true});
  const variant=String(subscription?a.variant_id:a.first_order_item?.variant_id), kind=kindFor(env,variant);
  if(order&&kind!=='pack')return json({received:true});
  const table=subscription?'billing_subscriptions':'billing_credit_orders';
  const existing=await env.AETHI_DB.prepare('SELECT account_id FROM '+table+' WHERE provider=? AND external_id=?').bind(provider,id).first();
  const token=event.meta?.custom_data?.billing_intent;
  const intent=typeof token==='string'?await env.AETHI_DB.prepare('SELECT account_id,variant_id,kind FROM billing_checkout_intents WHERE id=?').bind(token).first():null;
  // Existing subscription can change plans via provider portal; first events require
  // an unguessable server-created checkout intent matching the purchased product.
  const account=existing?.account_id??(intent&&intent.variant_id===variant?intent.account_id:null);
  if(!account)return json({received:true,linked:false});
  const updated=Date.parse(a.updated_at);
  if(!Number.isFinite(updated))return json({error:'Invalid provider timestamp'},502);
  if(subscription){
    const tier=kind==='pro'||kind==='enterprise'?kind:'free';
    const ends=Date.parse(a.ends_at??'');
    await env.AETHI_DB.prepare(`INSERT INTO billing_subscriptions(provider,external_id,account_id,tier,status,ends_at,updated_at)
      VALUES(?,?,?,?,?,?,?) ON CONFLICT(provider,external_id) DO UPDATE SET tier=excluded.tier,status=excluded.status,
      ends_at=excluded.ends_at,updated_at=excluded.updated_at WHERE account_id=excluded.account_id AND updated_at<=excluded.updated_at`)
      .bind(provider,id,account,tier,a.status,Number.isFinite(ends)?ends:null,updated).run();
  }else{
    // One pack per paid order. Any full/partial refund revokes the pack.
    const credits=a.status==='paid'&&!a.refunded?packSize(env):0;
    await env.AETHI_DB.prepare(`INSERT INTO billing_credit_orders(provider,external_id,account_id,credits,updated_at)
      VALUES(?,?,?,?,?) ON CONFLICT(provider,external_id) DO UPDATE SET credits=excluded.credits,updated_at=excluded.updated_at
      WHERE account_id=excluded.account_id AND updated_at<=excluded.updated_at`).bind(provider,id,account,credits,updated).run();
  }
  return json({received:true});
}
