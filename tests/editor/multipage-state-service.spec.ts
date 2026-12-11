import { describe, expect, it, vi } from 'vitest';
import { MultipageComponentStateService } from '../../projects/core-lib/case/editor-source/lib/shared/services/journey/multipage-component-state.service';

export const registered = true;

describe('Multipage journey state migration contract', () => {
  it('stores and resets journey collection, instigator and keyed journey state', () => {
    const service = new MultipageComponentStateService();
    const journey = { journeyId: 'flags', isFinished: () => false, next: vi.fn(), previous: vi.fn() };
    const instigator = { onFinalNext: vi.fn(), onFinalPrevious: vi.fn() };

    service.setJourneyCollection([journey] as never);
    service.addTojourneyCollection({ journeyId: 'links' } as never);
    service.setInstigator(instigator);
    service.setJourneyState(journey as never);
    expect(service.getJourneyCollection()).toHaveLength(2);
    expect(service.getJourneyCollectionMainObject()).toBe(journey);
    expect(service.getInstigator()).toBe(instigator);
    expect(service.getJourneyState(journey as never)).toBe(journey);

    service.resetJourneyCollection();
    service.resetJourneyState();
    expect(service.getJourneyCollection()).toEqual([]);
    expect(service.getJourneyState(journey as never)).toBeNull();

    service.setJourneyCollection([journey] as never);
    service.setJourneyState(journey as never);
    service.setInstigator(instigator);
    service.reset();
    expect(service.isAtStart).toBe(false);
    expect(service.getJourneyCollection()).toEqual([]);
    expect(service.getJourneyState(journey as never)).toBeNull();
    expect(service.getInstigator()).toBeNull();
  });

  it('routes next to the instigator when no journey remains or every journey is finished', () => {
    const service = new MultipageComponentStateService();
    const onFinalNext = vi.fn();
    service.setInstigator({ onFinalNext, onFinalPrevious: vi.fn() });

    service.next();
    expect(onFinalNext).toHaveBeenCalledTimes(1);
    service.setJourneyCollection([{ isFinished: () => true, next: vi.fn() }] as never);
    service.next();

    expect(onFinalNext).toHaveBeenCalledTimes(2);
  });

  it('advances only the first unfinished journey', () => {
    const service = new MultipageComponentStateService();
    const firstNext = vi.fn();
    const secondNext = vi.fn();
    service.setJourneyCollection([
      { isFinished: () => true, next: vi.fn() },
      { isFinished: () => false, next: firstNext },
      { isFinished: () => false, next: secondNext }
    ] as never);

    service.next();

    expect(firstNext).toHaveBeenCalledOnce();
    expect(secondNext).not.toHaveBeenCalled();
  });

  it('routes Previous to the instigator when empty or at the start of every journey', () => {
    const service = new MultipageComponentStateService();
    const onFinalPrevious = vi.fn();
    service.setInstigator({ onFinalNext: vi.fn(), onFinalPrevious });

    service.previous();
    expect(onFinalPrevious).toHaveBeenCalledTimes(1);
    service.setJourneyCollection([{ isStart: () => true, previous: vi.fn() }] as never);
    service.previous();

    expect(onFinalPrevious).toHaveBeenCalledTimes(2);
  });

  it('returns to the last journey that is not at its start', () => {
    const service = new MultipageComponentStateService();
    const firstPrevious = vi.fn();
    const lastPrevious = vi.fn();
    service.setJourneyCollection([
      { isStart: () => false, previous: firstPrevious },
      { isStart: () => false, previous: lastPrevious },
      { isStart: () => true, previous: vi.fn() }
    ] as never);

    service.previous();

    expect(lastPrevious).toHaveBeenCalledOnce();
    expect(firstPrevious).not.toHaveBeenCalled();
  });

  it('exposes the at-start state to journey owners', () => {
    const service = new MultipageComponentStateService();
    expect(service.isAtStart).toBe(false);
    service.isAtStart = true;
    expect(service.isAtStart).toBe(true);
  });
});
