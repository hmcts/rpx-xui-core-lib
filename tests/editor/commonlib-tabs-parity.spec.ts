import { MatTabChangeEvent } from '@angular/material/tabs';
import { TabComponent } from '@hmcts/rpx-xui-core-lib/ui/tabs';
import { describe, expect, it } from 'vitest';

describe('CommonLib TabComponent migration contract', () => {
  it('forwards the selected tab change event unchanged', () => {
    const component = new TabComponent();
    const event = { index: 1 } as MatTabChangeEvent;
    let emitted: MatTabChangeEvent | undefined;
    const subscription = component.tabChange.subscribe(value => emitted = value);

    component.tabChanged(event);

    expect(emitted).toBe(event);
    subscription.unsubscribe();
  });
});
