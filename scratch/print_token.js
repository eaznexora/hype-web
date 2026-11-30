const path = require('path');
require(path.resolve('server/node_modules/dotenv')).config({ path: path.resolve('server/.env') });
const jwt = require(path.resolve('server/node_modules/jsonwebtoken'));
console.log('ADMIN_TOKEN=' + jwt.sign({ id: '6b051fba52b114aff40002cc', role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '7d' }));
