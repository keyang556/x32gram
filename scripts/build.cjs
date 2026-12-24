const fs=require('node:fs');const path=require('node:path');const webpack=require('webpack');
const {readAppConfig}=require('./app-config.cjs');let config;try{config=readAppConfig(process.env)}catch(e){console.error(e.message);process.exit(1)}
fs.rmSync('dist',{recursive:true,force:true});fs.mkdirSync('dist',{recursive:true});fs.cpSync('static','dist',{recursive:true});fs.writeFileSync('dist/.nojekyll','');
fs.writeFileSync('dist/deployment-config.js','window.__X32GRAM_APP_CONFIG__ = '+JSON.stringify(config)+';\n');
console.log(config?'Application credentials configured for public browser use.':'Bring-your-own application credentials build.');
webpack(require('../webpack.config.cjs'),(error,stats)=>{if(error){console.error(error);process.exitCode=1;return}console.log(stats.toString({colors:false,modules:false,assets:true,errors:true,errorDetails:true}));if(stats.hasErrors())process.exitCode=1;});
