const fs=require('node:fs');const path=require('node:path');const webpack=require('webpack');
fs.rmSync('dist',{recursive:true,force:true});fs.mkdirSync('dist',{recursive:true});fs.cpSync('static','dist',{recursive:true});fs.writeFileSync('dist/.nojekyll','');
webpack(require('../webpack.config.cjs'),(error,stats)=>{if(error){console.error(error);process.exitCode=1;return}console.log(stats.toString({colors:false,modules:false,assets:true,errors:true,errorDetails:true}));if(stats.hasErrors())process.exitCode=1;});
