import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

// CCPay's ExcelJS import must use its browser entry in browser-backed tests.
export default defineConfig({
  plugins: [{
    name: 'editor-browser-package-conditions',
    config: {
      order: 'post',
      handler(config) {
        // Angular Build 22.3.0 can merge Vitest's Node condition into browser resolution.
        if (config.resolve?.conditions) {
          config.resolve.conditions = config.resolve.conditions.filter(condition => condition !== 'node');
        }
      }
    }
  }],
  resolve: {
    alias: {
      exceljs: fileURLToPath(new URL('../../node_modules/exceljs/dist/exceljs.min.js', import.meta.url))
    }
  }
});
