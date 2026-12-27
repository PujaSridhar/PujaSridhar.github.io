import { useEffect, useRef, useState } from 'react';
import { COMMAND_NAMES, PROMPT_TEXT, RESUME_URL, THEMES } from './constants/terminal.js';
import { portfolioData } from '../portfolio-data.js';
import { GuiView } from './components/GuiView.jsx';
import { SiteHeader } from './components/SiteHeader.jsx';
import { TerminalEntry } from './components/TerminalEntry.jsx';
import { useAnimatedNetwork } from './hooks/useAnimatedNetwork.js';
import { useAudio } from './hooks/useAudio.js';
import {
  getBootEntry,
  buildDiagnosticsHtml,
  buildManPageHtml,
  buildThemeAppliedHtml,
  buildThemeListHtml,
  getCommandEntries,
} from './utils/terminalContent.js';
import { getFollowScrollTop, makeCommandEntry, makeComponentEntry, makeOutputEntry, parseMarkdown } from './utils/terminalHelpers.js';
import { applyTheme, getSavedTheme } from './utils/themeUtils.js';
import { saveSiteSession, takeSiteSessionToRestore } from './utils/siteSession.js';
import { runTour, tourCommandsFor, withoutTourParam } from './utils/readmeTour.js';
import { OWN_MODEL_DOWNLOAD, OWN_MODEL_ID, browserDownloadContext, describeDownload, engineFallbackAnswer, loadOwnModel, shouldWarnBeforeDownload } from './utils/cogsworthLocal.js';

function getSharedPrefix(matches) {
  return matches.reduce((prefix, command) => {
    let nextPrefix = prefix;
    while (!command.startsWith(nextPrefix) && nextPrefix) {
      nextPrefix = nextPrefix.slice(0, -1);
    }
    return nextPrefix;
  }, matches[0]);
}

function triggerResumeDownload(url) {
  const link = document.createElement('a');
  link.href = url;
  link.download = 'PujaSridhar_Resume.pdf';
  link.target = '_blank';
  link.rel = 'noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

const INTERACTIVE_IN_OUTPUT = 'a, button, input, select, textarea, label, [role="button"], .shell-demo, .thread-demo, .alloc-demo';

function isCoarsePointer() {
  return typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
}

export default function App() {
  // Coming back from the blog (or any page) with the back button picks up the
  // terminal where the visitor left it instead of rebooting.
  const [restored] = useState(() => takeSiteSessionToRestore());
  const [terminalHistory, setTerminalHistory] = useState(() => restored?.history ?? [getBootEntry()]);
  const [commandHistory, setCommandHistory] = useState(() => restored?.commandHistory ?? []);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [inputValue, setInputValue] = useState('');
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('darkMode') === 'true');
  const [currentTheme, setCurrentTheme] = useState(() => getSavedTheme());
  const [terminalMode, setTerminalMode] = useState(() => restored?.terminalMode ?? true);
  const [activeTab, setActiveTab] = useState(() => restored?.activeTab ?? 'About');
  const [showGuiHint, setShowGuiHint] = useState(() => localStorage.getItem('guiHintSeen') !== 'true');
  // Visitors from the GitHub profile README (?from=github) get its commands
  // replayed. Read once, so the tag being removed from the address below
  // doesn't change it.
  const [tourCommands] = useState(() => (restored ? null : tourCommandsFor(window.location.href)));
  const terminalRef = useRef(null);
  const followOutputRef = useRef(true);
  const restoringScrollRef = useRef(Boolean(restored));
  const inputRef = useRef(null);
  const handleSubmitRef = useRef(null);
  const tourDoneRef = useRef(false);
  const canvasRef = useRef(null);
  const conversationHistoryRef = useRef(Array.isArray(restored?.conversation) ? restored.conversation : []);
  const sessionStateRef = useRef(null);
  const activeRequestRef = useRef(null);
  // Puja's own fine-tuned model, once a visitor opts in with "cogsworth --model on".
  const ownModelRef = useRef(null);
  const sessionStartedAtRef = useRef(Date.now());
  const currentYear = new Date().getFullYear();
  const { initAudio, playSound, playTypingSound } = useAudio();

  const footerHtml = `&copy; ${currentYear} Puja Sridhar. All rights reserved. | <a href="${RESUME_URL}" class="link">View Resume</a>`;
  const guiFooterHtml = `&copy; ${currentYear} Puja Sridhar. All rights reserved. | <a href="${RESUME_URL}" class="link">View Full Resume</a>`;

  useAnimatedNetwork(canvasRef);

  useEffect(() => {
    document.body.classList.toggle('dark', darkMode);
    localStorage.setItem('darkMode', String(darkMode));
  }, [darkMode]);

  useEffect(() => {
    applyTheme(currentTheme, darkMode);
  }, [currentTheme, darkMode]);

  useEffect(() => {
    if (terminalMode) {
      inputRef.current?.focus();
    }
  }, [terminalMode]);

  useEffect(() => {
    if (!showGuiHint) return undefined;
    const timeout = setTimeout(() => {
      setShowGuiHint(false);
      localStorage.setItem('guiHintSeen', 'true');
    }, 10000);
    return () => clearTimeout(timeout);
  }, [showGuiHint]);

  // Follow new output: on every new entry, and again whenever the output grows
  // afterwards (a WASM demo finishing its load, a streamed Cogsworth answer),
  // until the visitor scrolls the terminal themselves.
  useEffect(() => {
    followOutputRef.current = !restoringScrollRef.current;
  }, [terminalHistory.length]);

  useEffect(() => {
    const terminal = terminalRef.current;
    if (!terminalMode || !terminal) {
      return undefined;
    }

    const follow = () => {
      if (!followOutputRef.current) {
        return;
      }
      const commands = terminal.querySelectorAll('[data-entry-type="command"]');
      const lastCommand = commands[commands.length - 1];
      terminal.scrollTop = getFollowScrollTop({
        scrollHeight: terminal.scrollHeight,
        clientHeight: terminal.clientHeight,
        commandTop: lastCommand ? lastCommand.offsetTop : null,
      });
    };

    const stopFollowing = () => {
      followOutputRef.current = false;
    };
    // Once the visitor presses anything in the output (a demo button, a block),
    // stop moving the view under their pointer. Clickable commands are the
    // exception: they add a new entry, which turns following back on.
    const stopFollowingOnPress = (event) => {
      if (!event.target.closest?.('[data-cmd]')) {
        stopFollowing();
      }
    };

    follow();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(follow) : null;
    const output = terminal.querySelector('#output');
    if (observer && output) {
      observer.observe(output);
    }
    terminal.addEventListener('wheel', stopFollowing, { passive: true });
    terminal.addEventListener('touchmove', stopFollowing, { passive: true });
    terminal.addEventListener('pointerdown', stopFollowingOnPress, { passive: true });

    return () => {
      observer?.disconnect();
      terminal.removeEventListener('wheel', stopFollowing);
      terminal.removeEventListener('touchmove', stopFollowing);
      terminal.removeEventListener('pointerdown', stopFollowingOnPress);
    };
  }, [terminalHistory, terminalMode]);

  // Put the visitor back where they had scrolled to before they left.
  useEffect(() => {
    if (!restored) return;
    followOutputRef.current = false;
    if (restored.terminalMode !== false && terminalRef.current) {
      terminalRef.current.scrollTop = restored.terminalScroll ?? terminalRef.current.scrollHeight;
    } else {
      const gui = document.getElementById('gui-mode');
      if (gui) gui.scrollTop = restored.guiScroll ?? 0;
    }
    restoringScrollRef.current = false;
  }, [restored]);

  sessionStateRef.current = { history: terminalHistory, commandHistory, terminalMode, activeTab };

  // Save the page as it stands when the visitor leaves, so it can be resumed.
  useEffect(() => {
    const save = () => {
      saveSiteSession({
        ...sessionStateRef.current,
        conversation: conversationHistoryRef.current,
        terminalScroll: terminalRef.current?.scrollTop,
        guiScroll: document.getElementById('gui-mode')?.scrollTop,
      });
    };
    window.addEventListener('pagehide', save);
    return () => window.removeEventListener('pagehide', save);
  }, []);

  useEffect(() => {
    const handleWindowKeyDown = (event) => {
      if (event.metaKey || event.altKey || !terminalMode) {
        return;
      }

      if (event.ctrlKey) {
        return;
      }

      if (document.activeElement === inputRef.current) {
        return;
      }

      // Don't steal focus if user is typing in a nested demo
      if (document.activeElement?.closest('.shell-demo, .thread-demo, .alloc-demo')) {
        return;
      }

      inputRef.current?.focus();
    };

    window.addEventListener('keydown', handleWindowKeyDown);
    return () => window.removeEventListener('keydown', handleWindowKeyDown);
  }, [terminalMode]);

  async function answerWithOwnModel(userInput) {
    const requestId = crypto.randomUUID();
    const history = conversationHistoryRef.current;
    const setEntry = (html) =>
      setTerminalHistory((previous) => previous.map((entry) => (entry.id === requestId ? { ...entry, html } : entry)));

    setTerminalHistory((previous) => [
      ...previous,
      { id: requestId, type: 'output', html: `<span class="command">[RUNNING PUJA'S MODEL IN YOUR BROWSER...]</span>` },
    ]);

    let text;
    let note;
    try {
      const result = await ownModelRef.current.reply(userInput, history);
      text = result.text;
      note = result.source === 'model'
        ? "answered by Puja's fine-tuned model"
        : "answered by the engine: the model's reply wasn't fully backed by the portfolio";
    } catch (error) {
      console.error('Own model failed:', error);
      text = await engineFallbackAnswer(userInput);
      note = 'answered by the engine: the model failed to run';
    }
    conversationHistoryRef.current = [...history, { role: 'user', text: userInput }, { role: 'assistant', text }];
    setEntry(`${parseMarkdown(text)}<br><span class="dim">(${note})</span>`);
  }

  async function requestAssistant(userInput) {
    if (ownModelRef.current) {
      return answerWithOwnModel(userInput);
    }

    const requestId = crypto.randomUUID();
    const abortController = new AbortController();
    const isDevelopment = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    const apiBaseUrl = isDevelopment ? '' : 'https://puja-sridhar-github-io.vercel.app';

    activeRequestRef.current = { id: requestId, controller: abortController };

    setTerminalHistory((previous) => [
      ...previous,
      {
        id: requestId,
        type: 'output',
        html:
          `<span class="command">[COMPUTING EMBEDDINGS...]</span><br>` +
          `Loading context from Pinecone and the chat history...`,
      },
    ]);

    const nextConversationHistory = [...conversationHistoryRef.current, { role: 'user', text: userInput }];
    conversationHistoryRef.current = nextConversationHistory;

    try {
      const response = await fetch(`${apiBaseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: abortController.signal,
        body: JSON.stringify({
          prompt: userInput,
          conversationHistory: nextConversationHistory.slice(0, -1),
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const updateAssistantEntry = (content) => {
        setTerminalHistory((previous) =>
          previous.map((entry) => (entry.id === requestId ? { ...entry, html: content } : entry))
        );
      };

      updateAssistantEntry('');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let fullResponseText = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) {
          break;
        }

        const chunk = decoder.decode(value, { stream: true });
        fullResponseText += chunk;
        updateAssistantEntry(parseMarkdown(fullResponseText));

        if (chunk.trim() !== '') {
          playTypingSound();
        }
      }

      if (!fullResponseText.trim()) {
        throw new Error('Empty response');
      }

      conversationHistoryRef.current = [...nextConversationHistory, { role: 'assistant', text: fullResponseText }];
    } catch (error) {
      if (error.name === 'AbortError') {
        setTerminalHistory((previous) =>
          previous.map((entry) =>
            entry.id === requestId ? { ...entry, html: "<span class='command'>^C</span> Request cancelled." } : entry
          )
        );
        return;
      }

      console.error('AI Fetch Error:', error);
      // The server couldn't be reached (or answered nothing): answer in the browser with the engine.
      let html = "<span class='error'>Error: the assistant timed out or could not connect.</span>";
      try {
        const text = await engineFallbackAnswer(userInput);
        conversationHistoryRef.current = [...nextConversationHistory, { role: 'assistant', text }];
        html = parseMarkdown(text);
      } catch (fallbackError) {
        console.error('Browser fallback failed:', fallbackError);
      }
      setTerminalHistory((previous) =>
        previous.map((entry) => (entry.id === requestId ? { ...entry, html } : entry))
      );
    } finally {
      if (activeRequestRef.current?.id === requestId) {
        activeRequestRef.current = null;
      }
    }
  }

  function getRuntimeDiagnostics() {
    // performance.memory is a non-standard, Chrome-only API; undefined elsewhere.
    const memory = performance.memory;
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const uptimeSeconds = Math.round((Date.now() - sessionStartedAtRef.current) / 1000);

    return {
      timestamp: new Date(),
      uptimeSeconds,
      memory: memory
        ? {
            usedJSHeapSize: memory.usedJSHeapSize,
            totalJSHeapSize: memory.totalJSHeapSize,
            jsHeapSizeLimit: memory.jsHeapSizeLimit,
          }
        : null,
      connection: connection
        ? {
            effectiveType: connection.effectiveType,
            downlink: connection.downlink,
            rtt: connection.rtt,
            saveData: connection.saveData,
          }
        : null,
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
        devicePixelRatio: window.devicePixelRatio,
      },
      screen: {
        width: window.screen.width,
        height: window.screen.height,
      },
      location: {
        host: window.location.host || 'local file',
        protocol: window.location.protocol,
      },
      mode: terminalMode ? 'terminal' : 'gui',
      theme: THEMES[currentTheme]?.name || currentTheme,
      colorScheme: darkMode ? 'dark' : 'light',
      historyEntries: terminalHistory.length,
      commandHistoryEntries: commandHistory.length,
      activeRequest: Boolean(activeRequestRef.current),
    };
  }

  function getDiagnosticsEntry() {
    return makeOutputEntry(buildDiagnosticsHtml(getRuntimeDiagnostics()));
  }

  function handleSysCommand(subcommand) {
    const normalizedSubcommand = subcommand.trim().toLowerCase();

    if (normalizedSubcommand === '--alloc') {
      return [makeComponentEntry('alloc')];
    }

    if (normalizedSubcommand === '--threads') {
      return [makeComponentEntry('threads')];
    }

    if (normalizedSubcommand === '--shell') {
      return [makeComponentEntry('shell')];
    }

    if (!normalizedSubcommand || normalizedSubcommand === '--help') {
      return getCommandEntries('sys --help');
    }

    return getCommandEntries(`sys ${normalizedSubcommand}`);
  }

  function recordCommand(userInput) {
    setCommandHistory((previous) => [userInput, ...previous]);
    setHistoryIndex(-1);
    setInputValue('');
  }

  function handleModelCommand(action, confirmed = false) {
    const say = (html) => setTerminalHistory((previous) => [...previous, makeOutputEntry(html)]);

    if (action === 'off') {
      ownModelRef.current = null;
      say("Back to the default assistant. Type <span class=\"command\">cogsworth --model on</span> to switch again.");
      return;
    }

    if (action !== 'on') {
      say(
        `Puja fine-tuned her own small language model (Qwen2.5 0.5B, LoRA) on her portfolio. It runs entirely in your ` +
          `browser, so it's a one-time ${OWN_MODEL_DOWNLOAD} download, and on a laptop each reply takes a few seconds.<br>` +
          `Every reply is checked against the portfolio, and the engine answers instead when it isn't backed by it.<br>` +
          (ownModelRef.current ? `It's on now. Type <span class="command">cogsworth --model off</span> to switch back.` : `Type <span class="command">cogsworth --model on</span> to try it.`)
      );
      return;
    }

    if (ownModelRef.current) {
      say("Puja's model is already answering. Ask anything.");
      return;
    }

    if (!confirmed && shouldWarnBeforeDownload(browserDownloadContext())) {
      say(
        `Heads up: the model is a ${OWN_MODEL_DOWNLOAD} download and runs slowly on phones, so it's best tried on a laptop over Wi-Fi.<br>` +
          `To download it here anyway, type <span class="command">cogsworth --model on --anyway</span>.`
      );
      return;
    }

    const progressId = crypto.randomUUID();
    const setProgress = (html) =>
      setTerminalHistory((previous) => previous.map((entry) => (entry.id === progressId ? { ...entry, html } : entry)));
    setTerminalHistory((previous) => [...previous, { id: progressId, type: 'output', html: `Loading Puja's model (${OWN_MODEL_DOWNLOAD})...` }]);

    loadOwnModel({ onProgress: (event) => { const line = describeDownload(event); if (line) setProgress(line); } })
      .then((responder) => {
        ownModelRef.current = responder;
        setProgress("Puja's model is loaded and answering in your browser. Ask anything, or type <span class=\"command\">cogsworth --model off</span> to switch back.");
      })
      .catch((error) => {
        console.error('Could not load the model:', error);
        setProgress("<span class='error'>Couldn't load the model in this browser.</span> The default assistant is still answering.");
      });
  }

  function handleSubmit(rawInput = inputValue, { fromTour = false } = {}) {
    const userInput = rawInput.trim();
    if (!userInput) {
      return;
    }

    // The tour runs before the visitor has touched the page, and browsers
    // only allow sound after they have, so it stays quiet.
    if (!fromTour) {
      initAudio();
      playSound(440, 'square', 0.08, 0.2);
    }

    const normalizedFullInput = userInput.toLowerCase();
    const [commandToken, ...args] = userInput.split(/\s+/);
    const normalizedInput = COMMAND_NAMES.includes(normalizedFullInput) ? normalizedFullInput : commandToken.toLowerCase();
    let commandEntries;

    const modelMatch = OWN_MODEL_ID && normalizedFullInput.match(/^cogsworth\s+--model(?:\s+(on|off)(\s+--anyway)?)?$/);
    if (modelMatch) {
      recordCommand(userInput);
      setTerminalHistory((previous) => [...previous, makeCommandEntry(userInput)]);
      handleModelCommand(modelMatch[1], Boolean(modelMatch[2]));
      return;
    }

    if (normalizedFullInput === 'diagnostics') {
      recordCommand(userInput);
      setTerminalHistory((previous) => [...previous, makeCommandEntry(userInput), getDiagnosticsEntry()]);
      return;
    }

    // `download resume` is a quiet alias: not listed in help, kept for anyone who types it.
    if (normalizedFullInput === 'download resume') {
      triggerResumeDownload(RESUME_URL);
      recordCommand(userInput);
      setTerminalHistory((previous) => [
        ...previous,
        makeCommandEntry(userInput),
        makeOutputEntry(
          `Downloading...<br>Direct link: <a href="${RESUME_URL}" class="link">PujaSridhar_Resume.pdf</a>`
        ),
      ]);
      return;
    }

    if (normalizedFullInput === 'theme --list') {
      recordCommand(userInput);
      setTerminalHistory((previous) => [
        ...previous,
        makeCommandEntry(userInput),
        makeOutputEntry(buildThemeListHtml()),
      ]);
      return;
    }

    const themeMatch = normalizedFullInput.match(/^theme\s+(\S+)$/);
    if (themeMatch) {
      const themeKey = themeMatch[1];
      recordCommand(userInput);

      if (THEMES[themeKey]) {
        setCurrentTheme(themeKey);
        setTerminalHistory((previous) => [
          ...previous,
          makeCommandEntry(userInput),
          makeOutputEntry(buildThemeAppliedHtml(themeKey)),
        ]);
      } else {
        setTerminalHistory((previous) => [
          ...previous,
          makeCommandEntry(userInput),
          makeOutputEntry(
            `Theme <span class="command">${themeKey}</span> not found.<br>` +
              `Type <span class="command">theme --list</span> to see available themes.`
          ),
        ]);
      }
      return;
    }

    if (/^sys(?:\s|$)/.test(normalizedFullInput)) {
      commandEntries = handleSysCommand(normalizedFullInput.slice(3).trim());
    } else if (/^projects(?:\s|$)/.test(normalizedFullInput)) {
      commandEntries = getCommandEntries(normalizedFullInput);
    } else if (normalizedInput === 'man') {
      const joinedSubject = args.join(' ').trim().toLowerCase();
      const subject = joinedSubject || args[0]?.toLowerCase();
      commandEntries = [makeOutputEntry(buildManPageHtml(subject || 'man'))];
    } else {
      commandEntries = getCommandEntries(normalizedInput);
    }

    recordCommand(userInput);

    if (normalizedInput === 'clear') {
      conversationHistoryRef.current = [];
      setTerminalHistory([getBootEntry()]);
      return;
    }

    setTerminalHistory((previous) => [...previous, makeCommandEntry(userInput), ...(commandEntries ?? [])]);

    if (!commandEntries) {
      // Don't bill API quota on obvious non-questions: HTML tags, single chars, pure symbols
      const looksLikeQuestion = userInput.trim().length > 3 && !/^<[^>]+>/.test(userInput) && /[a-zA-Z]/.test(userInput);
      if (looksLikeQuestion) {
        void requestAssistant(userInput);
      } else {
        setTerminalHistory((prev) => [
          ...prev,
          makeOutputEntry(`<span style="color:var(--color-error)">command not found: ${userInput.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</span> — type <span class="command">help</span> to see available commands.`),
        ]);
      }
    }

  }

  handleSubmitRef.current = handleSubmit;

  // The GitHub README tour: type and run its commands, and hand the terminal
  // over the moment the visitor presses a key, clicks, taps or scrolls.
  useEffect(() => {
    if (!tourCommands) return undefined;
    // Drop the tag from the address, so a copied or reloaded link starts fresh.
    window.history.replaceState(window.history.state, '', withoutTourParam(window.location.href));
    if (!terminalMode || tourDoneRef.current) return undefined;

    const interruptions = ['keydown', 'pointerdown', 'wheel', 'touchstart'];
    let typing = false;
    const removeListeners = () => {
      interruptions.forEach((name) => window.removeEventListener(name, takeOver, true));
    };
    const stop = runTour({
      commands: tourCommands,
      reducedMotion: Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
      type: (text) => {
        typing = true;
        setInputValue(text);
      },
      submit: (command) => {
        typing = false;
        handleSubmitRef.current?.(command, { fromTour: true });
      },
      onEnd: (reason) => {
        removeListeners();
        if (reason === 'finished') tourDoneRef.current = true;
      },
    });
    function takeOver() {
      tourDoneRef.current = true;
      // Clear a half-typed command so the visitor starts from an empty prompt.
      if (typing) setInputValue('');
      typing = false;
      stop();
    }
    interruptions.forEach((name) => window.addEventListener(name, takeOver, { capture: true, passive: true }));

    return () => {
      removeListeners();
      stop();
    };
  }, [tourCommands, terminalMode]);

  function handleKeyDown(event) {
    initAudio();

    if (event.ctrlKey && event.key.toLowerCase() === 'c') {
      event.preventDefault();

      if (activeRequestRef.current) {
        activeRequestRef.current.controller.abort();
        setInputValue('');
        setHistoryIndex(-1);
        return;
      }

      if (inputValue) {
        setTerminalHistory((previous) => [
          ...previous,
          makeCommandEntry(inputValue),
          makeOutputEntry('<span class="command">^C</span>'),
        ]);
        setCommandHistory((previous) => [inputValue, ...previous]);
      } else {
        setTerminalHistory((previous) => [...previous, makeOutputEntry('<span class="command">^C</span>')]);
      }

      setInputValue('');
      setHistoryIndex(-1);
      return;
    }

    if (event.key === 'Tab') {
      event.preventDefault();
      const trimmedInput = inputValue.trim().toLowerCase();
      const [commandToken, ...args] = trimmedInput.split(/\s+/);

      if (commandToken === 'man') {
        const subjectInput = args.join(' ').trim();

        if (!subjectInput) {
          setInputValue('man ');
          return;
        }

        const subjectMatches = COMMAND_NAMES.filter((command) => command.startsWith(subjectInput));

        if (subjectMatches.length === 1) {
          setInputValue(`man ${subjectMatches[0]}`);
        } else if (subjectMatches.length > 1) {
          setInputValue(`man ${getSharedPrefix(subjectMatches)}`);
          setTerminalHistory((previous) => [
            ...previous,
            makeOutputEntry(subjectMatches.map((command) => `<span class="command">${command}</span>`).join('&nbsp;&nbsp;')),
          ]);
        }
        return;
      }

      if (commandToken === 'theme') {
        const subjectInput = args.join(' ').trim().toLowerCase();
        const themeOptions = ['--list', ...Object.keys(THEMES)];

        if (!subjectInput) {
          setInputValue('theme ');
          return;
        }

        const subjectMatches = themeOptions.filter((option) => option.startsWith(subjectInput));

        if (subjectMatches.length === 1) {
          setInputValue(`theme ${subjectMatches[0]}`);
        } else if (subjectMatches.length > 1) {
          setInputValue(`theme ${getSharedPrefix(subjectMatches)}`);
          setTerminalHistory((previous) => [
            ...previous,
            makeOutputEntry(subjectMatches.map((option) => `<span class="command">${option}</span>`).join('&nbsp;&nbsp;')),
          ]);
        }
        return;
      }

      if (commandToken === 'contact') {
        const subjectInput = args.join(' ').trim().toLowerCase();
        const contactOptions = ['--schedule'];

        if (!subjectInput) {
          setInputValue('contact ');
          return;
        }

        const subjectMatches = contactOptions.filter((option) => option.startsWith(subjectInput));

        if (subjectMatches.length === 1) {
          setInputValue(`contact ${subjectMatches[0]}`);
        } else if (subjectMatches.length > 1) {
          setInputValue(`contact ${getSharedPrefix(subjectMatches)}`);
          setTerminalHistory((previous) => [
            ...previous,
            makeOutputEntry(subjectMatches.map((option) => `<span class="command">contact ${option}</span>`).join('&nbsp;&nbsp;')),
          ]);
        }
        return;
      }

      if (commandToken === 'projects') {
        const projectNames = portfolioData.projects.map((project) => project.slug);
        const subjectInput = args.join(' ').trim().toLowerCase();

        if (!subjectInput) {
          setInputValue('projects ');
          return;
        }

        const subjectMatches = projectNames.filter((name) => name.startsWith(subjectInput));

        if (subjectMatches.length === 1) {
          setInputValue(`projects ${subjectMatches[0]}`);
        } else if (subjectMatches.length > 1) {
          setInputValue(`projects ${getSharedPrefix(subjectMatches)}`);
          setTerminalHistory((previous) => [
            ...previous,
            makeOutputEntry(
              subjectMatches.map((name) => `<span class="command">projects ${name}</span>`).join('&nbsp;&nbsp;')
            ),
          ]);
        }
        return;
      }

      const matches = COMMAND_NAMES.filter((command) => command.startsWith(trimmedInput));

      if (matches.length === 1) {
        setInputValue(matches[0]);
      } else if (matches.length > 1) {
        setInputValue(getSharedPrefix(matches));
        setTerminalHistory((previous) => [
          ...previous,
          makeOutputEntry(matches.map((command) => `<span class="command">${command}</span>`).join('&nbsp;&nbsp;')),
        ]);
      }
      return;
    }

    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSubmit();
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHistoryIndex((currentIndex) => {
        if (currentIndex < commandHistory.length - 1) {
          const nextIndex = currentIndex + 1;
          setInputValue(commandHistory[nextIndex]);
          return nextIndex;
        }

        return currentIndex;
      });
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHistoryIndex((currentIndex) => {
        if (currentIndex > 0) {
          const nextIndex = currentIndex - 1;
          setInputValue(commandHistory[nextIndex]);
          return nextIndex;
        }

        setInputValue('');
        return -1;
      });
      return;
    }

    playSound(880, 'sine', 0.08, 0.2);
  }

  return (
    <>
      <canvas id="network-canvas" ref={canvasRef}></canvas>
      <div id="scanlines"></div>

      <div className="terminal-container w-full max-w-4xl mx-auto">
        <SiteHeader
          darkMode={darkMode}
          onToggleTheme={() => setDarkMode((current) => !current)}
          onToggleView={() => {
            setTerminalMode((current) => !current);
            setShowGuiHint(false);
            localStorage.setItem('guiHintSeen', 'true');
          }}
          terminalMode={terminalMode}
          highlightToggle={showGuiHint}
        />

        {terminalMode ? (
          <div
            id="terminal"
            ref={terminalRef}
            className="w-full rounded-lg shadow-2xl shadow-stone-500/20 p-4 flex flex-col"
            onClick={(event) => {
              initAudio();
              const runTarget = event.target.closest?.('[data-cmd]');
              if (runTarget) {
                // Clickable command: run it as if typed. On touch screens, leave the
                // input unfocused so the tap doesn't pop up the on-screen keyboard.
                event.preventDefault();
                handleSubmit(runTarget.dataset.cmd);
                if (!isCoarsePointer()) {
                  inputRef.current?.focus({ preventScroll: true });
                }
                return;
              }
              // Leave focus alone when a demo's own control or a link was pressed:
              // focusing the prompt would jump the view to the bottom and, on
              // phones, pop up the keyboard.
              if (event.target.closest?.(INTERACTIVE_IN_OUTPUT)) {
                return;
              }
              inputRef.current?.focus({ preventScroll: true });
            }}
            onKeyDown={(event) => {
              const runTarget = event.target.closest?.('[data-cmd]');
              if (runTarget && (event.key === 'Enter' || event.key === ' ')) {
                event.preventDefault();
                handleSubmit(runTarget.dataset.cmd);
                inputRef.current?.focus();
              }
            }}
          >
            <div id="output" className="flex-grow" aria-live="polite" aria-atomic="false" aria-label="Terminal output">
              {terminalHistory.map((entry) => (
                <TerminalEntry
                  key={entry.id}
                  entry={entry}
                  onShellExit={() => {
                    window.setTimeout(() => {
                      inputRef.current?.focus();
                    }, 0);
                  }}
                />
              ))}
            </div>

            <div id="input-line" className="prompt-line-wrapper mt-4 flex-shrink-0">
              <span className="prompt-live text-lg">{PROMPT_TEXT}</span>
              <input
                id="terminal-input"
                ref={inputRef}
                className="text-lg"
                type="text"
                spellCheck="false"
                autoComplete="off"
                value={inputValue}
                onChange={(event) => setInputValue(event.target.value)}
                onKeyDown={handleKeyDown}
              />
            </div>

            <div id="footer" dangerouslySetInnerHTML={{ __html: footerHtml }} />
          </div>
        ) : (
          <GuiView activeTab={activeTab} onTabChange={setActiveTab} footerHtml={guiFooterHtml} />
        )}
      </div>
    </>
  );
}
