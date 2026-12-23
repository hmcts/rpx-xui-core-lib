import assert from 'node:assert/strict';
import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import ts from 'typescript';
import { preparePackedWorkspace } from '../../editor/packed-workspace.mjs';
import { probeLoading } from '../../editor/selective-loading-lib.mjs';
import { entryDeclaration } from '../entry-declaration.mjs';

export async function verifyToolkitPublicContracts({ root, consumer: installedConsumer, installed, evidence, run }) {
  // The full Toolkit API needs its optional writer/integration peers, unlike the selective consumer.
  const consumer = await preparePackedWorkspace(root, installedConsumer);
  try {
    const manifest = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'));
    const fixture = 'toolkit-public-contract-types.ts';
    await cp(join(root, 'tests/package', fixture), join(consumer, fixture));
    const compiler = join(consumer, 'node_modules/typescript/bin/tsc');
    // The Toolkit UI contracts use Angular's bundler resolution. Node entry points have independent strict checks.
    await run('toolkit-public-contract-types-bundler', [compiler, '--strict', '--skipLibCheck', 'false',
      '--noEmit', '--target', 'ES2022', '--module', 'ESNext', '--moduleResolution', 'bundler',
      '--preserveSymlinks', '--types', 'node', '--lib', 'ES2022,DOM,ESNext.Disposable,ESNext.Float16', fixture], consumer);
    const editorDeclarationPath = join(installed, entryDeclaration(manifest, './case/editor-source'));
    const editorDeclaration = ts.createSourceFile(editorDeclarationPath,
      await readFile(editorDeclarationPath, 'utf8'), ts.ScriptTarget.Latest, true);
    const observableImport = editorDeclaration.statements.find(statement =>
      ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier) && statement.moduleSpecifier.text === 'rxjs' &&
      statement.importClause?.namedBindings && ts.isNamedImports(statement.importClause.namedBindings) &&
      statement.importClause.namedBindings.elements.some(element => element.name.text === 'Observable'));
    assert.ok(observableImport, 'Packed case-editor submit types must import Observable from rxjs');
    assert.ok(!editorDeclaration.statements.some(statement =>
      ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier) && statement.moduleSpecifier.text === 'rxjs-compat'),
    'Packed case-editor declarations must not depend on rxjs-compat');
    const runtime = 'toolkit-public-contract-runtime.mjs';
    await cp(join(root, 'tests/package/toolkit-public-contract/runtime.mjs'), join(consumer, runtime));
    await run('toolkit-public-contract-runtime', [runtime], consumer);

    for (const [entry, selector] of [['editor-source', 'ccd-workbasket-filters'], ['workbasket-filters', 'rpx-workbasket-filters']]) {
      const path = join(installed, entryDeclaration(manifest, `./case/${entry}`));
      const source = ts.createSourceFile(path, await readFile(path, 'utf8'), ts.ScriptTarget.Latest, true);
      const component = source.statements.find(node => ts.isClassDeclaration(node) && node.name?.text === 'WorkbasketFiltersComponent');
      assert.ok(component && ts.isClassDeclaration(component), `${entry} must declare its public workbasket component`);
      const declaration = component.members.find(member => member.name?.getText(source) === 'ɵcmp');
      assert.ok(declaration && ts.isPropertyDeclaration(declaration) && declaration.type && ts.isTypeReferenceNode(declaration.type),
        `${entry} must retain its compiled workbasket component metadata`);
      const [ , declaredSelector, , inputs, outputs ] = declaration.type.typeArguments;
      assert.ok(ts.isLiteralTypeNode(declaredSelector) && ts.isStringLiteral(declaredSelector.literal));
      assert.equal(declaredSelector.literal.text, selector);
      for (const { fields, expected } of [{ fields: inputs, expected: ['defaults', 'jurisdictions'] }, { fields: outputs, expected: ['onApply', 'onReset'] }]) {
        assert.ok(ts.isTypeLiteralNode(fields));
        for (const name of expected) {
          const field = fields.members.find(member => member.name?.getText(source).replaceAll('"', '') === name);
          assert.ok(field && ts.isPropertySignature(field) && field.type, `${entry} must expose ${name}`);
          let alias = field.type;
          if (ts.isTypeLiteralNode(alias)) {
            const property = alias.members.find(member => member.name?.getText(source).replaceAll('"', '') === 'alias');
            assert.ok(property && ts.isPropertySignature(property) && property.type, `${entry} must declare the ${name} template alias`);
            alias = property.type;
          }
          assert.ok(alias && ts.isLiteralTypeNode(alias) && ts.isStringLiteral(alias.literal));
          assert.equal(alias.literal.text, name, `${entry} must preserve the ${name} template alias`);
        }
      }
    }
    const testing = await probeLoading(installed, 'fesm2022/hmcts-rpx-xui-core-lib-case-testing.mjs', 'createCaseEventTrigger');
    assert.ok(!testing.editorSource && !testing.mediaViewer && !testing.payment && !testing.ngxEditor,
      'The published test helpers must not load editor writers, payment or Media Viewer');
    const editor = await probeLoading(installed, 'fesm2022/hmcts-rpx-xui-core-lib-case-editor-source.mjs', 'CaseEditorModule');
    assert.ok(!editor.coreEntries.includes('@hmcts/rpx-xui-core-lib/case/testing'),
      'Production editor imports must not load test support');
    const code = await readFile(join(installed, 'fesm2022/hmcts-rpx-xui-core-lib-case-editor-source.mjs'), 'utf8');
    assert.doesNotMatch(code, /caseMessagesMockData|class TestRouteSnapshotBuilder|const createCaseEventTrigger\s*=/,
      'Fixture implementations must stay out of the production editor entry');
    await writeFile(join(evidence, 'toolkit-public-contract-graphs.json'), JSON.stringify({ testing, editor }, null, 2) + '\n');
  } finally {
    await rm(consumer, { recursive: true, force: true });
  }
}
