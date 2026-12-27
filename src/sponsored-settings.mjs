// Account-scoped official Telegram Premium advertiser setting.
// No local suppression, forged impressions, or automatic opt-in.
// https://core.telegram.org/api/business#telegram-ads
export function createSponsoredAccountAdapter({client,Api,selfId}){
 async function getSponsoredSetting(){
  const result=await client.invoke(new Api.users.GetFullUser({id:new Api.InputUserSelf()}));
  const user=result?.users?.find(row=>row?.className==='User'&&String(row.id)===String(selfId));
  if(!user||String(result?.fullUser?.id)!==String(selfId))throw Error('SPONSORED_SETTING_UNVERIFIED');
  const eligible=!!user.premium;
  return {eligible,enabled:eligible?!!result.fullUser.sponsoredEnabled:true};
 }
 async function setSponsoredSetting(enabled){
  if(typeof enabled!=='boolean')throw Error('SPONSORED_SETTING_INVALID');
  const before=await getSponsoredSetting();
  if(!before.eligible)throw Error('SPONSORED_SETTING_PREMIUM_REQUIRED');
  if(before.enabled!==enabled){
   // Never retry a mutation from the UI; after errors the account is read again.
   await client.invoke(new Api.account.ToggleSponsoredMessages({enabled}));
  }
  const after=await getSponsoredSetting();
  if(!after.eligible||after.enabled!==enabled)throw Error('SPONSORED_SETTING_UNVERIFIED');
  return after;
 }
 return {getSponsoredSetting,setSponsoredSetting};
}

export function createSponsoredSettingsUI({$,t,onChanged=()=>{}}){
 const toggle=$('sponsoredEnabled'),status=$('sponsoredSettingStatus');
 let adapter=null,state=null,pending=false,revision=0,key='登入後可查看贊助訊息設定。';
 function render(){
  toggle.disabled=pending||!state?.eligible;
  toggle.indeterminate=state===null;
  toggle.checked=!!state?.enabled;
  const value=t(key);if(status.textContent!==value)status.textContent=value;
 }
 function bind(next){
  if(next!==adapter){adapter=next;state=null;pending=false;revision++;key='登入後可查看贊助訊息設定。';}
  render();
 }
 function stateKey(){return state?.eligible
  ? adapter?.demo?'離線示範設定，不會變更任何 Telegram 帳號。':'設定會套用至您的 Telegram 帳號。'
  :'免費帳號無法關閉 Telegram 官方頻道贊助訊息。';}
 async function refresh(){
  const a=adapter;
  if(!a?.getSponsoredSetting||pending){render();return;}
  const rev=++revision;pending=true;key='正在查看贊助訊息設定…';render();
  try{const next=await a.getSponsoredSetting();if(rev!==revision||a!==adapter)return;state=next;key=stateKey();}
  catch{if(rev===revision){state=null;key='無法確認贊助訊息設定，請重新開啟此頁。';}}
  finally{if(rev===revision){pending=false;render();}}
 }
 toggle.addEventListener('change',async()=>{
  const a=adapter,enabled=toggle.checked;
  if(pending||!state?.eligible||!a?.setSponsoredSetting){render();return;}
  const rev=++revision,wasFocused=document.activeElement===toggle;
  pending=true;key='正在變更贊助訊息設定…';render();
  try{
   const next=await a.setSponsoredSetting(enabled);
   if(rev!==revision||a!==adapter)return;
   state=next;key=a.demo?'離線示範設定，不會變更任何 Telegram 帳號。':'已確認 Telegram 贊助訊息設定。';await onChanged(a);
  }catch{
   if(rev!==revision||a!==adapter)return;
   let actual=null;try{actual=await a.getSponsoredSetting();}catch{}
   if(rev!==revision||a!==adapter)return;state=actual;
   key='無法確認設定變更是否成功，請查看目前狀態。';
  }finally{
   if(rev===revision){pending=false;render();
    if(wasFocused&&!toggle.disabled&&toggle.getClientRects().length&&document.activeElement===document.body)toggle.focus();
   }
  }
 });
 return {bind,refresh,render};
}
