// Node 24 ships a TypeScript syntax transform. Keep Web A's adapted sources as
// TypeScript under GPL and avoid a second compiler or generated source copy.
const {stripTypeScriptTypes}=require('node:module');
module.exports=function(source){return stripTypeScriptTypes(source,{mode:'transform',sourceMap:false});};
