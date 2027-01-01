// Development build only. The default Pages build does not include TDLib.
process.env.X32GRAM_EXPERIMENTAL_SECRET_CHATS='1';
require('./build.cjs');
