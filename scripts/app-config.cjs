// The app API credentials are meant for the browser client, not server secrets.
// Building with these values intentionally publishes them to the JS bundle.
function readAppConfig(env){
 const raw=(env.TELEGRAM_API_ID||'').trim(),hash=(env.TELEGRAM_API_HASH||'').trim();
 if(!raw&&!hash){
  if(env.REQUIRE_APP_CREDENTIALS==='true')throw Error('Both TELEGRAM_API_ID and TELEGRAM_API_HASH Actions secrets are required for the official build.');
  return null;
 }
 const apiId=Number(raw);
 if(!/^[0-9]+$/.test(raw)||!Number.isSafeInteger(apiId)||apiId<=0||apiId>2147483647||! /^[0-9a-fA-F]{32}$/.test(hash))throw Error('Invalid or incomplete Telegram application credentials. Check both Actions secrets.');
 return {apiId,apiHash:hash};
}
module.exports={readAppConfig};
