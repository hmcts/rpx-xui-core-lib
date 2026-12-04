import { checkLaneContracts, evidenceContext } from './check-contracts.mjs';
import { verifyNativeJUnitReceipts } from './native-junit.mjs';

try {
  const context = evidenceContext(process.argv.slice(2));
  const count = checkLaneContracts(context.reportRoot, context.expected);
  verifyNativeJUnitReceipts(context.reportRoot, context.boundIdentity);
  console.log(`Provisional lane contracts passed: ${count}. Full test:all completion and acceptance have NOT been verified.`);
} catch (error) {
  console.error(`Provisional lane check failed: ${error.message}`);
  process.exitCode = 1;
}
