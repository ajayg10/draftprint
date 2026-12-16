import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { exportReceiptHtml } from '../src/receipt';
import { buildSimulatedSampleReceipt } from '../src/sample-receipt';

async function main() {
  const payload = await buildSimulatedSampleReceipt();
  const html = exportReceiptHtml(payload);
  const outPath = join(process.cwd(), 'sample-receipt.html');
  writeFileSync(outPath, html, 'utf8');
  console.log(
    `Wrote SIMULATED sample receipt to ${outPath} (Receipt ID: ${payload.receiptId}, Events: ${payload.events.length})`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
