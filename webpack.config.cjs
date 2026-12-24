const path=require('node:path');const version=require('./package.json').version;
module.exports={
 mode:'production',target:'web',entry:'./src/app.js',
 output:{filename:'app.'+version+'.js',chunkFilename:'chunk.[contenthash:12].js',path:path.resolve(__dirname,'dist'),clean:false,publicPath:'auto'},
 optimization:{minimize:true},performance:{hints:false}
};
