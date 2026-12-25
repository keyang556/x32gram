import {getCountries,getCountryCallingCode,parsePhoneNumberFromString} from 'libphonenumber-js/min';
const countries=getCountries();
// Telegram Android's countries.txt lists HK as Hong Kong and MO as Macau;
// preserve these short country names rather than CLDR's long SAR forms.
// Localized names are fixed before Intl sorting (no network/locale changes needed).
const shortNames=Object.freeze({
 en:{HK:'Hong Kong',MO:'Macau'},'zh-Hant':{HK:'香港',MO:'澳門'},
 'zh-Hans':{HK:'香港',MO:'澳门'},es:{HK:'Hong Kong',MO:'Macao'},
 ru:{HK:'Гонконг',MO:'Макао'},uk:{HK:'Гонконг',MO:'Макао'}
});
function namesFor(locale){
 const l=new Intl.Locale(locale);
 const key=l.language==='zh'?(l.script==='Hans'||['CN','SG'].includes(l.region)?'zh-Hans':'zh-Hant'):l.language;
 return shortNames[key]||shortNames.en;
}
export function countryOptions(locale='zh-TW'){
 const display=new Intl.DisplayNames([locale],{type:'region'});
 const collator=new Intl.Collator(locale),names=namesFor(locale);
 return countries.map(code=>({code,name:names[code]||display.of(code)||code,callingCode:getCountryCallingCode(code)})).sort((a,b)=>collator.compare(a.name,b.name));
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

export function matchCountries(rows,query){
 const needle=String(query||'').normalize('NFKC').trim().toLocaleLowerCase();
 if(!needle)return rows;const code=needle.replace(/^\+/,'');
 return rows.filter(r=>r.name.toLocaleLowerCase().includes(needle)||r.code.toLocaleLowerCase()===needle||(/^\d+$/.test(code)&&String(r.callingCode).startsWith(code)));
}
