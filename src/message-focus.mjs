// Desktop has one selected message and its controls in sequential focus order.
// Mobile retains all independent native controls for swipe navigation.
export function messageTabIndex({mobile=false,selected=false}={}){return mobile||selected?0:-1;}
export function applyMessageTabStops(row,{mobile=false,selected=false}={}){
 const tabIndex=messageTabIndex({mobile,selected});
 for(const element of row.querySelectorAll('.message-focus,.message-voice,.message-video,.message-download,.message-original,.message-link,.message-poll,.message-reactions,.message-rich-toggle,.message-spoiler-toggle,.message-spoiler-text:not([hidden]),.message-options'))element.tabIndex=tabIndex;
}
export function orderMessageControls(row){
 const options=row.querySelector('.message-options');
 // Insert the trailing independent controls before the menu, preserving
 // the options node and its keyboard focus.
 while(options?.nextElementSibling)row.insertBefore(options.nextElementSibling,options);
}
