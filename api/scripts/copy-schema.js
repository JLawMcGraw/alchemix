// tsc only copies code. The API reads schema.sql when it starts.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
fs.copyFileSync(path.join(root, 'src/database/schema.sql'), path.join(root, 'dist/database/schema.sql'));
