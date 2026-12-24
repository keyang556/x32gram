const path=require('node:path');const version=require('./package.json').version;
module.exports={
 mode:'production',target:'web',entry:'./src/app.js',
 output:{filename:'app.'+version+'.js',chunkFilename:'chunk.[contenthash:12].js',path:path.resolve(__dirname,'dist'),clean:false,publicPath:'auto'},
 module:{rules:[{test:/\.ts$/,include:path.resolve(__dirname,'src/calls/weba'),use:path.resolve(__dirname,'scripts/typescript-loader.cjs')}]},
 optimization:{minimize:true},performance:{hints:false}
};
