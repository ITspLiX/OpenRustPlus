import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyDeployment } from './deploy-manifest.mjs';

try {
  const result = await verifyDeployment(process.argv[2] ? resolve(process.argv[2]) : resolve(dirname(fileURLToPath(import.meta.url)), '..'));
  console.log(`Verified ${result.files} deployment files against DEPLOY-MANIFEST.json.`);
} catch (error) {
  console.error(`Deployment verification failed: ${error.message}`);
  process.exitCode = 1;
}
