import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

// CCPay's ExcelJS import must use its browser entry in browser-backed tests.
export default defineConfig({
  resolve: {
    alias: {
      exceljs: fileURLToPath(new URL('../../node_modules/exceljs/dist/exceljs.min.js', import.meta.url))
    }
  }
});
