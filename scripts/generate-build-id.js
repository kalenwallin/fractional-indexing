const fs = require('fs');
const path = require('path');

const buildId = Date.now().toString();
const buildInfo = {
  buildId,
  timestamp: new Date().toISOString()
};

const publicDir = path.join(__dirname, '..', 'public');
if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

fs.writeFileSync(
  path.join(publicDir, 'build-id.json'),
  JSON.stringify(buildInfo, null, 2)
);

console.log('Build ID generated:', buildId);
