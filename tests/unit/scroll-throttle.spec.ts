import { ScrollModel } from '../../src/classes/state/scroll';
import { CommonProcess, ProcessStatus } from '../../src/processes/misc';
import Scroll from '../../src/processes/scroll';
import { Scroller } from '../../src/scroller';

const setup = (throttle = 40) => {
  const calls: number[] = [];
  const scroll = new ScrollModel();
  const busy = jest.fn(() => false);
  const scroller = {
    settings: { throttle },
    viewport: { scrollPosition: 10 },
    state: { scroll, cycle: { busy: { get: busy } } },
    workflow: { call: () => calls.push(Date.now()) },
    logger: { log: jest.fn() }
  } as unknown as Scroller;
  const run = (after = 0) => {
    jest.advanceTimersByTime(after);
    Scroll.run(scroller);
  };
  return { run, calls, scroll, busy, scroller };
};

describe('Scroll throttling', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: 0 });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('keeps one deadline and anchors the next to the last real event', () => {
    const { run, calls, scroll } = setup();
    run();
    run(10);
    run(20);
    expect(jest.getTimerCount()).toBe(1);
    scroll.syntheticPosition = 10;
    scroll.syntheticFulfill = true;
    run(5);
    run(15);
    jest.runAllTimers();
    expect(calls).toEqual([0, 40, 70]);
  });

  it('handles consecutive events immediately with throttle disabled', () => {
    const { run, calls } = setup(0);
    run();
    run();
    expect(calls).toEqual([0, 0]);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('cancels a late timer without cancelling the adjustment', () => {
    const { run, calls, scroll } = setup();
    const cancel = jest.fn();
    scroll.cancelAnimation = cancel;
    run();
    run(10);
    jest.setSystemTime(45);
    run();
    jest.runAllTimers();
    expect(calls).toEqual([0, 45]);
    expect(cancel).not.toHaveBeenCalled();
  });

  it('checks busy at the deadline and retains the event time on skip', () => {
    const { run, calls, busy } = setup();
    run();
    run(10);
    busy.mockReturnValue(true);
    jest.advanceTimersByTime(30);
    busy.mockReturnValue(false);
    run(1);
    jest.runAllTimers();
    expect(calls).toEqual([0, 50]);
  });

  it('keeps the original workflow when interrupted during a delay', () => {
    const { run, scroller } = setup();
    run();
    run(10);
    const skip = jest.fn();
    scroller.workflow.call = skip;
    scroller.workflow = { ...scroller.workflow, call: jest.fn() };
    run(10);
    jest.runAllTimers();
    expect(skip).toHaveBeenCalledWith({
      process: CommonProcess.scroll,
      status: ProcessStatus.next
    });
    expect(scroller.workflow.call).not.toHaveBeenCalled();
  });

  it('cancels pending work on stop and starts fresh on reset', () => {
    const { run, calls, scroll } = setup();
    run();
    run(10);
    scroll.stop();
    expect(jest.getTimerCount()).toBe(0);
    run(5);
    expect(jest.getTimerCount()).toBe(1);
    scroll.reset();
    expect(jest.getTimerCount()).toBe(0);
    run();
    jest.runAllTimers();
    expect(calls).toEqual([0, 15]);
  });
});
