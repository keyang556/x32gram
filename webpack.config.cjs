const path=require('node:path');
module.exports={
 mode:'production',target:'web',entry:'./src/app.js',
 output:{filename:'app.js',path:path.resolve(__dirname,'dist'),clean:false,publicPath:'auto'},
 optimization:{minimize:true},performance:{hints:false}
};
