// The tour for visitors who come from Puja's GitHub profile README.
//
// The README's terminal drawing (made by readmekit) links here with
// ?from=github. A visitor who arrives with that tag sees the same session
// continue on the real site: the commands from the drawing are typed out and
// run one by one. Anyone who opens the site any other way sees it unchanged.
//
// The drawing runs shell commands (about, git log, ls ~/projects,
// tail ~/.log, exit). The site's terminal has its own names for the same
// things, so the tour runs those: about, projects and log. git log and exit
// have nothing to match here and are left out.

export const TOUR_PARAM = 'from';
export const TOUR_SOURCE = 'github';
export const TOUR_COMMANDS = ['about', 'projects', 'log'];

// Timing, in milliseconds.
export const TOUR_TIMING = {
  startDelay: 1200, // let the boot text land first
  perChar: 70, // typing speed
  beforeEnter: 350, // pause on the finished command, as a person would
  betweenCommands: 2600, // time to read the output before the next one
};

// The commands to replay for this address, or null when it has no tour tag.
export function tourCommandsFor(href) {
  let url;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  const source = url.searchParams.get(TOUR_PARAM);
  return source && source.toLowerCase() === TOUR_SOURCE ? [...TOUR_COMMANDS] : null;
}

// The same address without the tour tag, so a copied or reloaded link
// doesn't replay the tour. Other parameters and the hash are kept.
export function withoutTourParam(href) {
  const url = new URL(href);
  url.searchParams.delete(TOUR_PARAM);
  const search = url.searchParams.toString();
  return `${url.pathname}${search ? `?${search}` : ''}${url.hash}`;
}

// Runs the tour. `type(text)` shows text in the prompt, `submit(command)` runs
// a command, and `onEnd(reason)` is called once, with 'finished' after the
// last command or 'stopped' when the returned stop function is called. After
// that nothing more is typed or run. With reducedMotion the commands run one
// after another without the letter-by-letter typing.
export function runTour({ commands, type, submit, onEnd, reducedMotion = false, timing = TOUR_TIMING, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let stopped = false;
  let timer = null;

  const end = (reason) => {
    if (stopped) return;
    stopped = true;
    onEnd?.(reason);
  };

  const later = (delay, step) => {
    timer = setTimer(() => {
      timer = null;
      if (!stopped) step();
    }, delay);
  };

  const runCommand = (index) => {
    if (index >= commands.length) {
      end('finished');
      return;
    }
    const command = commands[index];
    const enter = () => {
      submit(command);
      if (index + 1 >= commands.length) {
        end('finished');
      } else {
        later(timing.betweenCommands, () => runCommand(index + 1));
      }
    };

    if (reducedMotion) {
      enter();
      return;
    }

    const typeChar = (count) => {
      type(command.slice(0, count));
      if (count < command.length) {
        later(timing.perChar, () => typeChar(count + 1));
      } else {
        later(timing.beforeEnter, enter);
      }
    };
    typeChar(1);
  };

  later(timing.startDelay, () => runCommand(0));

  return () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
    end('stopped');
  };
}
