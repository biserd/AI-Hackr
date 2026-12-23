// Only fixed categories can leave the service. No messages, headers, IDs or URLs.
const known=new Set([
  'NOT_FOUND','CRAWL_DELAY_REQUIRED','TARGET_ERROR','TARGET_DENIED','TARGET_NOT_FOUND','TARGET_LIMIT','TARGET_UNAVAILABLE','TARGET_RESTRICTED','EMPTY_RESULT','ROBOTS_DISALLOWED','ROBOTS_UNAVAILABLE',
  'RATE_LIMITED','DAILY_LIMIT','LIMIT_EXCEEDED','ENGINE_UNAVAILABLE','RESULT_EXPIRED',
  'RESPONSE_TOO_LARGE','INTERRUPTED','CAPABILITY_UNAVAILABLE','CREDITS_EXHAUSTED',
  'INVALID_INPUT','UNSUPPORTED_OPTION','BILLING_REVIEW','REQUEST_IN_PROGRESS',
  'IDEMPOTENCY_CONFLICT','PROVIDER_INPUT','PROVIDER_FAILED','PROVIDER_TIMEOUT',
  'PROVIDER_LIMIT','NO_CRAWL_PAGES','CRAWL_CANCELLED','UNKNOWN'
]);
export function reason(value){
  return known.has(value)?value:'UNKNOWN';
}
export function targetReason(status){
  if(status===401||status===403)return 'TARGET_DENIED';
  if(status===404||status===410)return 'TARGET_NOT_FOUND';
  if(status===429)return 'TARGET_LIMIT';
  if(status>=500)return 'TARGET_UNAVAILABLE';
  return 'TARGET_ERROR';
}
const groups={
  http:[...known,'NOT_FOUND','AUTH_REQUIRED','ORIGIN_RESTRICTED','PREVIOUS_REQUEST_FAILED'],
  queue:['full','timeout','aborted'],
  auth:['missing','superseded','invalid_format','mismatch','expired','locked','throttled','delivery_failed'],
  alarm:['disconnected','storage','reconcile','crawl_retry'],
  mcp:[...known,'permission','tool_error'],
  admission:['CREDITS_EXHAUSTED','RATE_LIMITED','DAILY_LIMIT','BILLING_REVIEW','ENGINE_UNAVAILABLE']
};
export function problem(stage,category,{operation,channel,status,retries}={}){
  if(!Object.hasOwn(groups,stage)||!groups[stage].includes(category))return;
  const data={event:'aihackr_reliability',stage,category};
  if(['scrape','map','crawl','extract','account','rpc'].includes(operation))data.operation=operation;
  if(['rest','playground','mcp'].includes(channel))data.channel=channel;
  if(Number.isInteger(status)&&status>=400&&status<=599)data.status=status;
  if(Number.isInteger(retries)&&retries>=0&&retries<=5)data.retryBucket=retries;
  console.warn(JSON.stringify(data));
}
