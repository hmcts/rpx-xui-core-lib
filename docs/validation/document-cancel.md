# Document Cancel ownership

These screenshots show real Angular document controls in the native paired-component test fixture, using synthetic document references. They illustrate button ownership, not application styling, backend cleanup or consumer acceptance.

Before: only the second field is uploading, but the old global-state template also enables Cancel on the first field's accepted document. The retained paired regression proves that clicking it clears mandatory reference values.

![Before: the idle accepted field also allows cancellation](document-cancel-before.png)

After: the accepted first field's Cancel button is disabled; the uploading second field retains its own Cancel action. The click handler checks the same owner-specific state. The existing global query, navigation guard and direct programmatic cancellation contracts remain unchanged.

![After: only the field owning an upload allows cancellation](document-cancel-after.png)

The executable regression and neighbouring lifecycle controls are in `tests/editor/document-control-probe.spec.ts`; the standard full local gate runs them in the native editor suite and the separately scoped packed harness.
