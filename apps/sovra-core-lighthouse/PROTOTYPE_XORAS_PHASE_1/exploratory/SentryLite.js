import fs from 'fs';
import path from 'path';

export function SentryLite() {
  const envPath = path.join(process.cwd(), '.env');
  return fs.existsSync(envPath);
}
