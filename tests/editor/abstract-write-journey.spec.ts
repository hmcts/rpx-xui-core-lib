import { AbstractFieldWriteJourneyComponent, Journey, MultipageComponentStateService } from '@hmcts/rpx-xui-core-lib/case/editor-source';
import { describe, expect, it, vi } from 'vitest';

class TestWriteJourney extends AbstractFieldWriteJourneyComponent {
  public pageChanges = 0;

  public constructor(state: MultipageComponentStateService) {
    super(state);
  }

  public advancePage(): void {
    this.nextPage();
  }

  public returnPage(): void {
    this.previousPage();
  }

  public onPageChange(): void {
    this.pageChanges++;
  }
}

function createChild(overrides: Partial<Journey> & { cachedFlagType?: unknown; subJourneyIndex?: number } = {}) {
  return {
    next: vi.fn(),
    previous: vi.fn(),
    hasNext: () => false,
    hasPrevious: () => false,
    isFinished: () => false,
    isStart: () => true,
    onPageChange: vi.fn(),
    journeyId: 'child',
    journeyPageNumber: 0,
    journeyStartPageNumber: 0,
    journeyEndPageNumber: 0,
    journeyPreviousPageNumber: 0,
    ...overrides
  } as Journey & { cachedFlagType?: unknown; subJourneyIndex?: number };
}

describe('AbstractFieldWriteJourneyComponent navigation contract', () => {
  it('initializes at the start page and restores the saved journey range', () => {
    const state = new MultipageComponentStateService();
    const saved = {
      journeyId: 'journey', journeyPageNumber: 3, journeyStartPageNumber: 1, journeyEndPageNumber: 5
    } as Journey;
    state.setJourneyState(saved);
    const journey = new TestWriteJourney(state);
    journey.journeyStartPageNumber = 2;

    journey.ngOnInit();

    expect(journey.journeyPageNumber).toBe(3);
    expect(journey.journeyStartPageNumber).toBe(1);
    expect(journey.journeyEndPageNumber).toBe(5);
    expect(journey.getId()).toBe('journey');
  });

  it('starts at the configured first page and saves state when destroyed', () => {
    const state = new MultipageComponentStateService();
    const save = vi.spyOn(state, 'setJourneyState');
    const journey = new TestWriteJourney(state);
    journey.journeyStartPageNumber = 2;
    journey.journeyEndPageNumber = 4;

    journey.ngOnInit();
    journey.ngOnDestroy();

    expect(journey.journeyPageNumber).toBe(2);
    expect(state.getJourneyCollection()).toContain(journey);
    expect(save).toHaveBeenCalledExactlyOnceWith(journey);
  });

  it('forwards Next to its child only while another page exists', () => {
    const journey = new TestWriteJourney(new MultipageComponentStateService());
    const child = createChild();
    journey.childJourney = child;
    journey.journeyStartPageNumber = 1;
    journey.journeyEndPageNumber = 2;
    journey.journeyPageNumber = 1;

    journey.next();
    journey.journeyPageNumber = 2;
    journey.next();

    expect(child.next).toHaveBeenCalledTimes(1);
  });

  it('returns within a nested flag selection before changing the parent page', () => {
    const journey = new TestWriteJourney(new MultipageComponentStateService());
    const child = createChild({ cachedFlagType: { id: 'parent' }, subJourneyIndex: 1 });
    journey.childJourney = child;
    journey.journeyStartPageNumber = 0;
    journey.journeyPageNumber = 2;

    journey.previous();

    expect(child.previous).toHaveBeenCalledOnce();
    expect(journey.journeyPageNumber).toBe(2);
    expect(journey.pageChanges).toBe(0);
  });

  it('returns to the previous parent page when no nested flag selection remains', () => {
    const journey = new TestWriteJourney(new MultipageComponentStateService());
    journey.childJourney = createChild({ cachedFlagType: { id: 'parent' }, subJourneyIndex: 0 });
    journey.journeyStartPageNumber = 1;
    journey.journeyPageNumber = 2;

    journey.previous();

    expect(journey.journeyPageNumber).toBe(1);
    expect(journey.pageChanges).toBe(1);
  });

  it('respects the interpreter hint while notifying the page owner on navigation', () => {
    const journey = new TestWriteJourney(new MultipageComponentStateService());
    journey.childJourney = createChild({ searchLanguageInterpreterHint: 'select-language' });
    journey.journeyStartPageNumber = 1;
    journey.journeyEndPageNumber = 3;
    journey.journeyPageNumber = 2;

    journey.returnPage();
    expect(journey.journeyPageNumber).toBe(2);
    expect(journey.pageChanges).toBe(1);
    journey.advancePage();

    expect(journey.journeyPageNumber).toBe(2);
    expect(journey.pageChanges).toBe(2);
    journey.childJourney.searchLanguageInterpreterHint = '';
    journey.returnPage();
    expect(journey.journeyPageNumber).toBe(1);
    expect(journey.pageChanges).toBe(3);
  });

  it('allows parent navigation before the child view has been initialized', () => {
    const journey = new TestWriteJourney(new MultipageComponentStateService());
    journey.journeyStartPageNumber = 1;
    journey.journeyEndPageNumber = 3;
    journey.journeyPageNumber = 2;

    journey.advancePage();
    journey.returnPage();

    expect(journey.journeyPageNumber).toBe(2);
    expect(journey.pageChanges).toBe(2);
  });

  it('updates parent pages only within the configured range', () => {
    const journey = new TestWriteJourney(new MultipageComponentStateService());
    journey.childJourney = createChild();
    journey.journeyStartPageNumber = 1;
    journey.journeyEndPageNumber = 2;
    journey.journeyPageNumber = 1;

    expect(journey.hasPrevious()).toBe(false);
    expect(journey.isStart()).toBe(true);
    journey.previous();
    journey.returnPage();
    expect(journey.journeyPageNumber).toBe(1);
    expect(journey.pageChanges).toBe(0);

    journey.advancePage();
    expect(journey.journeyPageNumber).toBe(2);
    expect(journey.hasNext()).toBe(false);
    expect(journey.isFinished()).toBe(true);
    journey.advancePage();
    expect(journey.journeyPageNumber).toBe(2);
    expect(journey.pageChanges).toBe(1);
  });
});
