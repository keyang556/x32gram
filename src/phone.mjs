import {getCountries,getCountryCallingCode,parsePhoneNumberFromString} from 'libphonenumber-js/min';
const countries=getCountries();
export function countryOptions(locale='zh-TW'){
 const display=new Intl.DisplayNames([locale],{type:'region'});
 const collator=new Intl.Collator(locale);
 return countries.map(code=>({code,name:display.of(code)||code,callingCode:getCountryCallingCode(code)})).sort((a,b)=>collator.compare(a.name,b.name));
}
export function defaultCountry(locales=[]){
 for(const locale of locales){
  try{const region=new Intl.Locale(locale).region;if(region&&countries.includes(region))return region;}catch{}
 }
 return 'TW';
}
export function normalizePhone(number,country){
 const normalized=String(number||'').normalize('NFKC').trim();
 if(!normalized||!/^\+?[0-9()\s.-]+$/.test(normalized))return null;
 try{const parsed=parsePhoneNumberFromString(normalized,{defaultCountry:country,extract:false});return parsed?.isPossible()&&!parsed.ext?parsed.number:null}catch{return null;}
}
