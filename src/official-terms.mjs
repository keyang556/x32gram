// Matching short UI labels reviewed against Telegram's public translation platform:
// https://translations.telegram.org/zh-hant/weba/general/ (LoginSelectCountryTitle)
// https://translations.telegram.org/zh-hant/android/login/ (Country, PhoneNumber)
// https://translations.telegram.org/zh-hant/webk/general/ (Chat.Input.Attach.Document)
// https://translations.telegram.org/zh-hant/android/private_chats/ViewChatList
// Keep x32gram-specific warnings and help text in its own catalog.
const country = Object.freeze({
 'en':'Country','zh-Hant':'國家','zh-Hans':'国家','es':'País','ru':'Страна','uk':'Країна'
});
const countryHelp = Object.freeze({
 'en':'Choose the country of your phone number.',
 'zh-Hant':'選擇電話號碼所屬的國家。',
 'zh-Hans':'选择电话号码所属的国家。',
 'es':'Selecciona el país de tu número de teléfono.',
 'ru':'Выберите страну своего номера телефона.',
 'uk':'Виберіть країну свого номера телефону.'
});
export function reviewedTerm(key,locale,value){
 if(key==='國家／地區與國碼（必填）'||key==='國家')return country[locale];
 if(key==='選擇手機號碼所屬的國家或地區。'||key==='選擇電話號碼所屬的國家。')return countryHelp[locale];
 if(locale==='zh-Hant'){
  // Apply terminology consistently to the product-owned label/help variants.
  // Called only for known catalog entries, before adding user-provided text.
  if(key==='文件')return '檔案';
  if(key==='相片')return '照片';
  if(key==='封存的聊天室')return '封存的聊天';
  return value.replaceAll('聊天列表','聊天室清單').replaceAll('訊息列表','訊息清單');
 }
 return value;
}
