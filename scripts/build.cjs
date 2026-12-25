const fs=require('node:fs');const path=require('node:path');const webpack=require('webpack');const version=require('../package.json').version;
const {readAppConfig}=require('./app-config.cjs');let config;try{config=readAppConfig(process.env)}catch(e){console.error(e.message);process.exit(1)}
fs.rmSync('dist',{recursive:true,force:true});fs.mkdirSync('dist',{recursive:true});fs.cpSync('static','dist',{recursive:true});fs.writeFileSync('dist/.nojekyll','');
// Legacy URL compatibility for open tabs running an older bundle; source assets and new bundles use x32 only.
fs.cpSync('dist/sounds/x32','dist/sounds/minimal',{recursive:true});
fs.renameSync('dist/app.css','dist/app.'+version+'.css');
const html=fs.readFileSync('dist/index.html','utf8').replace('./app.css','./app.'+version+'.css').replace('./app.js','./app.'+version+'.js').replace('./deployment-config.js','./deployment-config.'+version+'.js');
fs.writeFileSync('dist/index.html',html);
fs.writeFileSync('dist/deployment-config.'+version+'.js','window.__X32GRAM_APP_CONFIG__ = '+JSON.stringify(config)+';\n');
console.log(config?'Application credentials configured for public browser use.':'Bring-your-own application credentials build.');
webpack(require('../webpack.config.cjs'),(error,stats)=>{if(error){console.error(error);process.exitCode=1;return}console.log(stats.toString({colors:false,modules:false,assets:true,errors:true,errorDetails:true}));if(stats.hasErrors()){process.exitCode=1;return}fs.writeFileSync('dist/version.json',JSON.stringify({version})+'\n');});
