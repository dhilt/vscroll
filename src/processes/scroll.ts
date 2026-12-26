import { BaseProcessFactory, CommonProcess, ProcessStatus } from './misc/index';
import { Scroller } from '../scroller';
import { ScrollerWorkflow } from '../interfaces/index';

export default class Scroll extends BaseProcessFactory(CommonProcess.scroll) {
  static run(scroller: Scroller, _payload?: { event?: Event }): void {
    const { workflow, viewport, state, settings, logger } = scroller;
    const position = viewport.scrollPosition;

    if (Scroll.onSynthetic(scroller, position)) {
      return;
    }

    const { scroll } = state;
    scroll.eventTime = Date.now();
    const delay = settings.throttle - (scroll.eventTime - scroll.throttleTime);
    logger.log(() => ['scroll', position, delay > 0 ? `${delay}ms delay` : '0ms']);

    if (delay > 0) {
      if (scroll.scrollTimer === null) {
        scroll.scrollTimer = setTimeout(() => {
          logger.log(() => ['scroll timer', viewport.scrollPosition]);
          Scroll.onScroll(scroller, workflow);
        }, delay);
      }
      return;
    }

    if (scroll.scrollTimer !== null) {
      clearTimeout(scroll.scrollTimer);
    }
    Scroll.onScroll(scroller, workflow);
  }

  static onSynthetic(scroller: Scroller, position: number): boolean {
    const { scroll } = scroller.state;
    const synthPos = scroll.syntheticPosition;
    if (synthPos !== null) {
      if (scroll.syntheticFulfill) {
        scroll.syntheticPosition = null;
      }
      if (!scroll.syntheticFulfill || synthPos === position) {
        scroller.logger.log(() => [
          'skipping scroll',
          position,
          `[${scroll.syntheticFulfill ? '' : 'pre-'}synthetic]`
        ]);
        return true;
      }
      scroller.logger.log(() => [
        'synthetic scroll has been fulfilled:',
        position,
        position < synthPos ? '<' : '>',
        synthPos
      ]);
    }
    return false;
  }

  static onScroll(scroller: Scroller, workflow: ScrollerWorkflow): void {
    const { scroll, cycle } = scroller.state;
    scroll.scrollTimer = null;
    // Measure the next interval from the latest event, even if the timer ran late.
    scroll.throttleTime = scroll.eventTime;

    if (cycle.busy.get()) {
      scroller.logger.log(() => ['skipping scroll', '[pending]']);
      return;
    }

    workflow.call({ process: Scroll.process, status: ProcessStatus.next });
  }
}
