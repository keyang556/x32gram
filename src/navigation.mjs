export function nextIndex(key,index,length) {
  if(!length) return -1;
  const n={ArrowUp:index-1,ArrowDown:index+1,Home:0,End:length-1,PageUp:index-10,PageDown:index+10}[key];
  return n===undefined ? null : Math.min(length-1,Math.max(0,n));
}
export function stableSelection(items,old,defaultLast=true) {
  if(items.some(x=>String(x.id)===String(old))) return String(old);
  return items.length ? String(items[defaultLast?items.length-1:0].id) : null;
}
