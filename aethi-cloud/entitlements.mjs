
export const TASK_COST = Object.freeze({simple:1, apk:10, automation:5});
export const PLANS = Object.freeze({
  free:{tasks:5, api:100, apk:false, priority:false, customModels:false},
  pro:{tasks:50, api:1000, apk:true, priority:false, customModels:false},
  enterprise:{tasks:null, api:null, apk:true, priority:true, customModels:true}
});
const periods = () => { const now = new Date().toISOString(); return [now.slice(0,10),now.slice(0,7)]; };
function integer(value, fallback) {
  if (value === undefined || value === '') return fallback;
  const n=Number(value);
  if (!Number.isSafeInteger(n)||n<0||n>100000000) throw new Error('Invalid billing quota configuration');
  return n;
}
export const allowance = env => [integer(env.BILLING_FREE_MONTHLY_CREDITS,150),
  integer(env.BILLING_PRO_MONTHLY_CREDITS,1500),integer(env.BILLING_ENTERPRISE_MONTHLY_CREDITS,10000)];
const tierSQL = "COALESCE((SELECT tier FROM billing_active_tiers WHERE account_id = ?),'free')";
const creditsSQL = "CASE tier WHEN 'enterprise' THEN ? WHEN 'pro' THEN ? ELSE ? END";
const balanceSQL = `WITH entitlement AS (SELECT ${tierSQL} AS tier),
quota AS (SELECT tier,${creditsSQL} AS allowance FROM entitlement),
usage AS (SELECT COUNT(CASE WHEN day=? AND refunded=0 THEN 1 END) AS tasks,
COALESCE(SUM(CASE WHEN month=? AND refunded=0 THEN monthly_cost ELSE 0 END),0) AS spent,
COALESCE(SUM(CASE WHEN refunded=0 THEN pack_cost ELSE 0 END),0) AS pack_spent
FROM billing_usage WHERE account_id=?),
orders AS (SELECT COALESCE(SUM(credits),0) AS grants FROM billing_credit_orders WHERE account_id=?),
balance AS (SELECT tier,allowance,tasks,spent,MAX(0,allowance-spent) AS monthly,
MAX(0,grants-pack_spent) AS packs FROM quota,usage,orders)`;
function balanceArgs(env,account,day,month) {
  const [free,pro,enterprise]=allowance(env);
  return [account,enterprise,pro,free,day,month,account,account];
}
export async function usageSnapshot(env,account) {
  const [day,month]=periods();
  const [balance,api]=await env.AETHI_DB.batch([
    env.AETHI_DB.prepare(balanceSQL+' SELECT * FROM balance').bind(...balanceArgs(env,account,day,month)),
    env.AETHI_DB.prepare('SELECT calls FROM billing_api_daily WHERE account_id=? AND day=?').bind(account,day)
  ]);
  const row=balance.results[0], plan=PLANS[row.tier], calls=api.results[0]?.calls??0;
  return {tier:row.tier, limits:plan, tasks_used:row.tasks, api_calls_used:calls,
    monthly_credit_limit:row.allowance, monthly_credits_remaining:row.monthly,
    purchased_credits_remaining:row.packs, remaining_credits:row.monthly+row.packs,
    upgrade_prompt:row.spent>=row.allowance*.8 || (plan.tasks!==null&&row.tasks>=plan.tasks*.8) ||
      (plan.api!==null&&calls>=plan.api*.8), day, month};
}
// Every authenticated task endpoint request counts, including status reads.
export async function countApiCall(env,account) {
  const [day]=periods();
  const row=await env.AETHI_DB.prepare(`INSERT INTO billing_api_daily(account_id,day,calls)
    SELECT ?,?,1 WHERE 1
    ON CONFLICT(account_id,day) DO UPDATE SET calls=calls+1
    WHERE calls < CASE ${tierSQL} WHEN 'enterprise' THEN 9223372036854775807 WHEN 'pro' THEN 1000 ELSE 100 END
    RETURNING calls`).bind(account,day,account).first();
  return Boolean(row);
}
// The conditional reservation and task insert are one D1 transaction.
// No client-supplied tier, price, task type or credit amount is trusted.
export async function reserveTask(env,account,id,kind,command,input,time) {
  const cost=TASK_COST[kind]; if (!cost) throw new Error('Unsupported billable task');
  const [day,month]=periods();
  const [reservation]=await env.AETHI_DB.batch([
    env.AETHI_DB.prepare(balanceSQL+`
      INSERT INTO billing_usage(id,account_id,tier,kind,cost,monthly_cost,pack_cost,day,month,created_at)
      SELECT ?,?,tier,?,?,MIN(monthly,?),?-MIN(monthly,?),?,?,? FROM balance
      WHERE (tier='enterprise' OR tasks < CASE tier WHEN 'pro' THEN 50 ELSE 5 END)
        AND (? != 'apk' OR tier != 'free') AND monthly+packs>=?
      RETURNING tier`).bind(...balanceArgs(env,account,day,month),id,account,kind,cost,cost,cost,cost,day,month,time,kind,cost),
    env.AETHI_DB.prepare(`INSERT INTO aethi_tasks(id,account_id,command,input,status,created_at,updated_at)
      SELECT id,account_id,?,?,'queued',?,? FROM billing_usage WHERE id=?`)
      .bind(command,input,time,time,id)
  ]);
  return reservation.results[0]?.tier??null;
}
export async function refundUnqueued(env,id) {
  await env.AETHI_DB.batch([
    env.AETHI_DB.prepare("UPDATE billing_usage SET refunded=1 WHERE id=? AND EXISTS (SELECT 1 FROM aethi_tasks WHERE id=? AND status='queued')").bind(id,id),
    env.AETHI_DB.prepare("UPDATE aethi_tasks SET status='failed',error='The task could not be queued.',input=NULL,updated_at=? WHERE id=? AND status='queued'").bind(Date.now(),id)
  ]);
}
export const limitResponse = async (env,account,reason='task_or_credit_limit') =>
  Response.json({error:'upgrade_required',reason,usage:await usageSnapshot(env,account),upgrade_url:'/pricing/'},
    {status:429,headers:{'Cache-Control':'no-store'}});
