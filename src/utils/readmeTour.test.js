import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TOUR_COMMANDS, TOUR_TIMING, runTour, tourCommandsFor, withoutTourParam } from './readmeTour.js';

describe('tourCommandsFor', () => {
  it('replays the README commands for visitors from GitHub', () => {
    expect(tourCommandsFor('https://pujasridhar.github.io/?from=github')).toEqual(['about', 'projects', 'log']);
  });

  it('ignores case in the tag', () => {
    expect(tourCommandsFor('https://pujasridhar.github.io/?from=GitHub')).toEqual(TOUR_COMMANDS);
  });

  it('gives no tour to anyone else', () => {
    expect(tourCommandsFor('https://pujasridhar.github.io/')).toBeNull();
    expect(tourCommandsFor('https://pujasridhar.github.io/?from=linkedin')).toBeNull();
    expect(tourCommandsFor('not a url')).toBeNull();
  });

  it('only offers commands the terminal knows', async () => {
    const { COMMAND_NAMES } = await import('../constants/terminal.js');
    TOUR_COMMANDS.forEach((command) => expect(COMMAND_NAMES).toContain(command));
  });
});

describe('withoutTourParam', () => {
  it('removes the tag and keeps the rest of the address', () => {
    expect(withoutTourParam('https://pujasridhar.github.io/?from=github')).toBe('/');
    expect(withoutTourParam('https://pujasridhar.github.io/?x=1&from=github#top')).toBe('/?x=1#top');
  });
});

describe('runTour', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const totalTime = (commands) =>
    TOUR_TIMING.startDelay +
    commands.reduce((sum, c) => sum + (c.length - 1) * TOUR_TIMING.perChar + TOUR_TIMING.beforeEnter, 0) +
    (commands.length - 1) * TOUR_TIMING.betweenCommands;

  it('types each command letter by letter, then runs it, in order', () => {
    const typed = [];
    const submitted = [];
    const onEnd = vi.fn();
    runTour({ commands: ['ab', 'cd'], type: (t) => typed.push(t), submit: (c) => submitted.push(c), onEnd });

    vi.advanceTimersByTime(TOUR_TIMING.startDelay - 1);
    expect(typed).toEqual([]);
    vi.advanceTimersByTime(totalTime(['ab', 'cd']));
    expect(typed).toEqual(['a', 'ab', 'c', 'cd']);
    expect(submitted).toEqual(['ab', 'cd']);
    expect(onEnd).toHaveBeenCalledOnce();
    expect(onEnd).toHaveBeenCalledWith('finished');
  });

  it('stops typing and running the moment it is stopped', () => {
    const typed = [];
    const submitted = [];
    const onEnd = vi.fn();
    const stop = runTour({ commands: ['about', 'log'], type: (t) => typed.push(t), submit: (c) => submitted.push(c), onEnd });

    vi.advanceTimersByTime(TOUR_TIMING.startDelay + TOUR_TIMING.perChar);
    expect(typed).toEqual(['a', 'ab']);
    stop();
    vi.advanceTimersByTime(60_000);
    expect(typed).toEqual(['a', 'ab']);
    expect(submitted).toEqual([]);
    expect(onEnd).toHaveBeenCalledWith('stopped');
    stop();
    expect(onEnd).toHaveBeenCalledOnce();
  });

  it('skips the typing for visitors who ask for reduced motion', () => {
    const type = vi.fn();
    const submitted = [];
    runTour({ commands: ['about', 'log'], type, submit: (c) => submitted.push(c), reducedMotion: true });

    vi.advanceTimersByTime(TOUR_TIMING.startDelay);
    expect(submitted).toEqual(['about']);
    vi.advanceTimersByTime(TOUR_TIMING.betweenCommands);
    expect(submitted).toEqual(['about', 'log']);
    expect(type).not.toHaveBeenCalled();
  });
});
