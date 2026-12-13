import type { LockedSection } from "./route";
import { APP_NAME } from "../shared/brand";
import { NOTE_MAX } from "../storage/history";
import { COLORS as C, FONT_DISPLAY, FONT_TEXT, TAPE_CLIP, TAPE_TEXTURE } from "../shared/theme";

/**
 * All on-page UI lives in one shadow root, so LeetCode's CSS can't break it,
 * our CSS can't leak into LeetCode, and it is created exactly once.
 */

export interface ViewState {
  /** Countdown pill in the corner with pause/restart controls; null hides it. */
  badge: {
    state: "locked" | "paused" | "unlocked" | "solved";
    /** Big figure on the badge (countdown or solve time); null shows the label alone. */
    time: string | null;
    label: string;
    /** Pause/resume and restart buttons; hidden once solutions unlock. */
    showControls: boolean;
    /** "Practice again" button, shown once the problem is solved. */
    canPracticeAgain: boolean;
  } | null;
  /** "Start solving" card shown once per problem; null hides it. */
  startCard: {
    thinkTime: number;
    resetCode: boolean;
    /** "Due for a blind re-solve. Last solved 7 days ago in 12:30." */
    review: string | null;
    /** Topic tags and hints stay closed until halfway. */
    gateHints: boolean;
    /** You left yourself a note for this problem (shown after solving). */
    hasNote: boolean;
  } | null;
  /** Full-page lock over a locked section; null hides it. */
  lock: {
    section: LockedSection;
    /** True when the problem's timer hasn't been started yet. */
    notStarted: boolean;
    remainingText: string;
    paused: boolean;
    canRevealEarly: boolean;
  } | null;
  /**
   * Shown when a fresh attempt found code already in the editor, which may be
   * work from another device or an old solution. The editor is blurred out
   * until the user picks.
   */
  codeChoice: { busy: boolean } | null;
  /** One-time thank-you after the 10th solved problem. */
  thankYou: { solvedProblems: number } | null;
  /** "What was the trick?" after an Accepted; existing is last time's note. */
  notePrompt: { existing: string | null } | null;
}

export interface UiHandlers {
  onStart: () => void;
  onBack: () => void;
  onRevealEarly: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onPracticeAgain: () => void;
  onSupport: () => void;
  onDismissThanks: () => void;
  onStartFresh: () => void;
  onKeepCode: () => void;
  onSaveNote: (text: string) => void;
  onSkipNote: () => void;
}

const HOST_ID = "lcbp-root";

// Inline SVG icons: emoji like ⏸ render as tofu or tiny glyphs on some systems.
const ICON_PAUSE =
  '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><rect x="3.5" y="2.5" width="3" height="11" rx="1" fill="currentColor"/><rect x="9.5" y="2.5" width="3" height="11" rx="1" fill="currentColor"/></svg>';
const ICON_PLAY =
  '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4.5 2.8v10.4a.8.8 0 0 0 1.2.7l8.3-5.2a.8.8 0 0 0 0-1.4L5.7 2.1a.8.8 0 0 0-1.2.7z" fill="currentColor"/></svg>';
const ICON_RESTART =
  '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M3.2 8a4.8 4.8 0 1 0 1.5-3.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M4.4 1.6v3.2h3.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** Body copy on ink surfaces: quieter than paper, still well above 7:1. */
const SOFT = "#C3CDDB";

const STYLES = `
  :host { all: initial; }
  * { box-sizing: border-box; font-family: ${FONT_TEXT}; }
  [hidden] { display: none !important; }
  button { font: inherit; cursor: pointer; }
  button:focus-visible { outline: 2px solid ${C.tapeHi}; outline-offset: 2px; }
  button:disabled { opacity: .55; cursor: default; }

  /* A strip of painter's tape: anything that is locked wears it. */
  .tape {
    background: ${TAPE_TEXTURE}, ${C.tape};
    color: ${C.tapeInk};
    clip-path: ${TAPE_CLIP};
  }

  .backdrop {
    position: fixed; inset: 0; z-index: 2147483646;
    display: flex; align-items: center; justify-content: center;
    padding: 16px;
  }
  .backdrop.soft { background: rgba(6, 12, 22, .55); }
  .backdrop.hard { background: rgba(10, 18, 32, .86); backdrop-filter: blur(12px); }

  .card {
    position: relative;
    width: min(440px, 100%);
    padding: 34px 28px 26px;
    background: ${C.ink800}; color: ${C.paper};
    border: 1px solid ${C.ink700}; border-radius: 14px;
    box-shadow: 0 24px 64px rgba(4, 10, 20, .55);
  }
  .mark {
    position: absolute; top: -13px; left: 22px;
    padding: 5px 18px 4px;
    font-family: ${FONT_DISPLAY}; font-size: 16px; font-weight: 800; letter-spacing: .02em;
    transform: rotate(-3deg);
  }
  h1 {
    margin: 0 0 12px;
    font-family: ${FONT_DISPLAY}; font-size: 36px; line-height: 1.05; font-weight: 700;
    color: ${C.paper};
  }
  .card p { margin: 0 0 20px; color: ${SOFT}; font-size: 15px; line-height: 1.55; max-width: 62ch; }
  .review {
    margin: -6px 0 22px; padding: 2px 0 2px 14px;
    border-left: 3px solid ${C.tape};
    color: ${C.paper}; font-size: 14px; line-height: 1.5;
  }

  .actions { display: flex; gap: 10px; flex-wrap: wrap; }
  .primary, .ghost {
    border-radius: 8px; padding: 11px 20px;
    font-size: 15px; font-weight: 700; line-height: 1.2;
  }
  .primary { border: none; background: ${C.tape}; color: ${C.tapeInk}; }
  .primary:hover { background: ${C.tapeHi}; }
  .ghost { background: transparent; color: ${SOFT}; border: 1px solid ${C.ink700}; }
  .ghost:hover { color: ${C.paper}; border-color: ${C.muted}; }
  .ghost.confirming { color: ${C.stop}; border-color: ${C.stop}; }

  /* Lock screen: the section is taped shut. */
  .lock-wrap { width: 100%; max-width: 560px; text-align: center; }
  .band-reveal { margin: 0 calc(50% - 50vw) 32px; animation: stick .42s cubic-bezier(.2, .8, .2, 1) both; }
  .band {
    padding: 22px 24px 18px;
    transform: rotate(-2deg);
    box-shadow: 0 10px 30px rgba(0, 0, 0, .35);
  }
  .band-title {
    margin: 0; font-size: 16px; font-weight: 700; letter-spacing: .01em;
  }
  .band-time {
    margin-top: 2px;
    font-family: ${FONT_DISPLAY}; font-size: 96px; line-height: .95; font-weight: 800;
    font-variant-numeric: tabular-nums;
  }
  .band.no-time .band-title { font-family: ${FONT_DISPLAY}; font-size: 48px; line-height: 1.05; font-weight: 800; }
  .lock-text { margin: 0 auto 22px; max-width: 46ch; color: ${SOFT}; font-size: 16px; line-height: 1.55; }
  .lock-wrap .actions { justify-content: center; }
  @keyframes stick { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }

  /* Corner badge */
  .badge {
    position: fixed; right: 18px; bottom: 18px; z-index: 2147483645;
    display: flex; align-items: center; gap: 8px;
    filter: drop-shadow(0 6px 16px rgba(0, 0, 0, .35));
  }
  .tab {
    display: flex; flex-direction: column; justify-content: center;
    min-height: 46px; padding: 6px 18px 6px 16px;
    transform: rotate(-2deg);
  }
  .tab-time {
    font-family: ${FONT_DISPLAY}; font-size: 26px; line-height: 1; font-weight: 800;
    font-variant-numeric: tabular-nums;
  }
  .tab-label { font-size: 12px; font-weight: 700; line-height: 1.3; white-space: nowrap; }
  .badge[data-state="paused"] .tab { background: ${TAPE_TEXTURE}, ${C.hold}; }
  .badge[data-state="unlocked"] .tab, .badge[data-state="solved"] .tab {
    clip-path: none; transform: none; background: ${C.ink800}; color: ${C.go};
    border: 1px solid ${C.ink700}; border-radius: 10px; padding: 6px 14px;
  }
  .badge[data-state="solved"] .tab { flex-direction: row-reverse; align-items: baseline; gap: 6px; }
  .round {
    display: inline-flex; align-items: center; justify-content: center;
    min-width: 34px; height: 34px; padding: 0 10px; border-radius: 999px;
    background: ${C.ink800}; color: ${C.paper}; border: 1px solid ${C.ink700};
    font-size: 13px; font-weight: 700;
  }
  .round:hover { border-color: ${C.muted}; }
  .round.confirming { color: ${C.stop}; border-color: ${C.stop}; }
  .retape {
    height: 46px; padding: 0 16px; border-radius: 10px; border: none;
    background: ${C.tape}; color: ${C.tapeInk};
    font-size: 14px; font-weight: 700; white-space: nowrap;
  }
  .retape:hover { background: ${C.tapeHi}; }
  .retape.confirming { background: ${C.hold}; }

  .thanks {
    position: fixed; right: 18px; bottom: 80px; z-index: 2147483645;
    width: min(330px, calc(100vw - 36px));
    padding: 16px 18px;
    background: ${C.ink800}; color: ${C.paper};
    border: 1px solid ${C.ink700}; border-radius: 14px;
    box-shadow: 0 16px 40px rgba(4, 10, 20, .5);
    font-size: 14px; line-height: 1.5;
  }
  .thanks input {
    width: 100%; margin: 2px 0 6px; padding: 10px 12px;
    background: ${C.ink900}; color: ${C.paper};
    border: 1px solid ${C.ink700}; border-radius: 8px;
    font-size: 14px; line-height: 1.4;
  }
  .thanks input:focus { outline: none; border-color: ${C.tape}; }
  .thanks .count { margin: 0 0 12px; color: ${C.muted}; font-size: 12px; text-align: right; }
  .thanks strong { display: block; margin-bottom: 4px; padding-right: 26px; font-size: 15px; }
  .thanks p { margin: 0 0 14px; color: ${SOFT}; }
  .thanks .primary, .thanks .ghost { padding: 8px 14px; font-size: 14px; }
  .close {
    position: absolute; top: 8px; right: 8px; width: 30px; height: 30px; padding: 0;
    background: transparent; border: none; border-radius: 999px; color: ${C.muted}; font-size: 18px;
  }
  .close:hover { color: ${C.paper}; background: ${C.ink700}; }

  @media (prefers-reduced-motion: reduce) { .band-reveal { animation: none; } }
  @media (max-width: 520px) {
    .band-time { font-size: 72px; }
    .band.no-time .band-title { font-size: 36px; }
  }
`;

export class PracticeUi {
  private host: HTMLElement;
  private badge: HTMLDivElement;
  private badgeTab: HTMLDivElement;
  private badgeTime: HTMLSpanElement;
  private badgeLabel: HTMLSpanElement;
  private pauseButton: HTMLButtonElement;
  private restartButton: HTMLButtonElement;
  private confirmingRestart: ReturnType<typeof setTimeout> | null = null;
  private practiceButton: HTMLButtonElement;
  private confirmingPractice: ReturnType<typeof setTimeout> | null = null;
  private startLayer: HTMLDivElement;
  private startText: HTMLParagraphElement;
  private startReview: HTMLDivElement;
  private thanksLayer: HTMLDivElement;
  private noteLayer: HTMLDivElement;
  private noteTitle: HTMLElement;
  private noteText: HTMLParagraphElement;
  private noteInput: HTMLInputElement;
  private noteCount: HTMLParagraphElement;
  private thanksTitle: HTMLElement;
  private choiceLayer: HTMLDivElement;
  private choiceButtons: HTMLButtonElement[];
  private lockLayer: HTMLDivElement;
  private lockBand: HTMLDivElement;
  private lockTitle: HTMLParagraphElement;
  private lockText: HTMLParagraphElement;
  private lockTime: HTMLDivElement;
  private revealButton: HTMLButtonElement;
  private confirmingReveal = false;

  constructor(handlers: UiHandlers) {
    this.host = document.createElement("div");
    this.host.id = HOST_ID;
    const root = this.host.attachShadow({ mode: "open" });

    root.innerHTML = `
      <style>${STYLES}</style>

      <div class="badge" role="timer" hidden>
        <div class="tab tape" data-ref="badge-tab">
          <span class="tab-time" data-ref="badge-time"></span>
          <span class="tab-label" data-ref="badge-label"></span>
        </div>
        <button class="round" data-action="pause"></button>
        <button class="round" data-action="restart" title="Restart timer: put the full think time back"></button>
        <button class="retape" data-action="practice-again" title="Lock solutions again and solve this problem blind from scratch">Practice again</button>
      </div>

      <div class="thanks" role="dialog" aria-labelledby="lcbp-note-title" data-layer="note" hidden>
        <button class="close" data-action="skip-note" aria-label="Skip">×</button>
        <strong id="lcbp-note-title" data-ref="note-title">What was the trick?</strong>
        <p data-ref="note-text">One line for future you. It shows here the next time you solve this problem.</p>
        <input data-ref="note-input" type="text" maxlength="${NOTE_MAX}" autocomplete="off" spellcheck="true"
          placeholder="Two pointers from both ends; move the shorter side" aria-labelledby="lcbp-note-title" />
        <p class="count" data-ref="note-count" aria-live="polite"></p>
        <div class="actions">
          <button class="primary" data-action="save-note">Save note</button>
          <button class="ghost" data-action="skip-note">Skip</button>
        </div>
      </div>

      <div class="thanks" role="status" data-layer="thanks" hidden>
        <button class="close" data-action="dismiss-thanks" aria-label="Dismiss">×</button>
        <strong data-ref="thanks-title"></strong>
        <p>This extension is free and built by one developer. If it's helping your practice, you can chip in. This note won't show again.</p>
        <div class="actions">
          <button class="primary" data-action="support">Support ${APP_NAME}</button>
          <button class="ghost" data-action="dismiss-thanks">No thanks</button>
        </div>
      </div>

      <div class="backdrop soft" data-layer="start" hidden>
        <div class="card" role="dialog" aria-modal="true" aria-labelledby="lcbp-start-title">
          <span class="mark tape" aria-hidden="true">${APP_NAME}</span>
          <h1 id="lcbp-start-title">Solve it blind first</h1>
          <p data-ref="start-text"></p>
          <div class="review" data-ref="start-review" hidden></div>
          <div class="actions">
            <button class="primary" data-action="start">Start solving</button>
          </div>
        </div>
      </div>

      <div class="backdrop hard" data-layer="choice" hidden>
        <div class="card" role="dialog" aria-modal="true" aria-labelledby="lcbp-choice-title">
          <span class="mark tape" aria-hidden="true">${APP_NAME}</span>
          <h1 id="lcbp-choice-title">The editor already has code</h1>
          <p>It may be work in progress from another device or browser, or an old solution.
          Start fresh to replace it with the default template, or keep it and carry on.
          Your timer is already running.</p>
          <div class="actions">
            <button class="primary" data-action="start-fresh">Start fresh</button>
            <button class="ghost" data-action="keep-code">Keep my code</button>
          </div>
        </div>
      </div>

      <div class="backdrop hard" data-layer="lock" hidden>
        <div class="lock-wrap" role="dialog" aria-modal="true" aria-labelledby="lcbp-lock-title">
          <div class="band-reveal">
            <div class="band tape" data-ref="lock-band">
              <p class="band-title" id="lcbp-lock-title" data-ref="lock-title"></p>
              <div class="band-time" data-ref="lock-time"></div>
            </div>
          </div>
          <p class="lock-text" data-ref="lock-text"></p>
          <div class="actions">
            <button class="primary" data-action="back">Back to the problem</button>
            <button class="ghost" data-action="reveal" hidden>Reveal anyway</button>
          </div>
        </div>
      </div>
    `;

    const q = <T extends Element>(selector: string) => root.querySelector(selector) as T;
    this.badge = q(".badge");
    this.badgeTab = q('[data-ref="badge-tab"]');
    this.badgeTime = q('[data-ref="badge-time"]');
    this.badgeLabel = q('[data-ref="badge-label"]');
    this.pauseButton = q('[data-action="pause"]');
    this.restartButton = q('[data-action="restart"]');
    this.practiceButton = q('[data-action="practice-again"]');
    this.startLayer = q('[data-layer="start"]');
    this.startText = q('[data-ref="start-text"]');
    this.startReview = q('[data-ref="start-review"]');
    this.thanksLayer = q('[data-layer="thanks"]');
    this.noteLayer = q('[data-layer="note"]');
    this.noteTitle = q('[data-ref="note-title"]');
    this.noteText = q('[data-ref="note-text"]');
    this.noteInput = q('[data-ref="note-input"]');
    this.noteCount = q('[data-ref="note-count"]');
    const save = () => handlers.onSaveNote(this.noteInput.value);
    q<HTMLButtonElement>('[data-action="save-note"]').addEventListener("click", save);
    root.querySelectorAll('[data-action="skip-note"]').forEach((b) => b.addEventListener("click", handlers.onSkipNote));
    const updateCount = () => setText(this.noteCount, `${this.noteInput.value.length} / ${NOTE_MAX}`);
    this.noteInput.addEventListener("input", updateCount);
    // Keep typing here away from LeetCode's own keyboard shortcuts.
    for (const type of ["keydown", "keyup", "keypress"] as const) {
      this.noteInput.addEventListener(type, (event) => {
        event.stopPropagation();
        if (type !== "keydown") return;
        const key = (event as KeyboardEvent).key;
        if (key === "Enter") save();
        if (key === "Escape") handlers.onSkipNote();
      });
    }
    this.thanksTitle = q('[data-ref="thanks-title"]');
    this.choiceLayer = q('[data-layer="choice"]');
    this.choiceButtons = [q('[data-action="start-fresh"]'), q('[data-action="keep-code"]')];
    this.lockLayer = q('[data-layer="lock"]');
    this.lockBand = q('[data-ref="lock-band"]');
    this.lockTitle = q('[data-ref="lock-title"]');
    this.lockText = q('[data-ref="lock-text"]');
    this.lockTime = q('[data-ref="lock-time"]');
    this.revealButton = q('[data-action="reveal"]');
    this.setConfirmingRestart(false);

    q<HTMLButtonElement>('[data-action="start"]').addEventListener("click", handlers.onStart);
    this.pauseButton.addEventListener("click", handlers.onTogglePause);
    q<HTMLButtonElement>('[data-action="support"]').addEventListener("click", handlers.onSupport);
    root.querySelectorAll('[data-action="dismiss-thanks"]').forEach((button) =>
      button.addEventListener("click", handlers.onDismissThanks),
    );
    this.restartButton.addEventListener("click", () => {
      // Two-step, so a stray click can't throw away the time already spent.
      if (!this.confirmingRestart) {
        this.setConfirmingRestart(true);
        return;
      }
      this.setConfirmingRestart(false);
      handlers.onRestart();
    });
    this.practiceButton.addEventListener("click", () => {
      // Two-step: it hides the solutions you may be reading right now.
      if (!this.confirmingPractice) {
        this.setConfirmingPractice(true);
        return;
      }
      this.setConfirmingPractice(false);
      handlers.onPracticeAgain();
    });
    q<HTMLButtonElement>('[data-action="back"]').addEventListener("click", handlers.onBack);
    this.choiceButtons[0].addEventListener("click", handlers.onStartFresh);
    this.choiceButtons[1].addEventListener("click", handlers.onKeepCode);
    this.revealButton.addEventListener("click", () => {
      // Two-step confirm instead of window.confirm(), which blocks the page.
      if (!this.confirmingReveal) {
        this.setConfirming(true);
        return;
      }
      this.setConfirming(false);
      handlers.onRevealEarly();
    });
  }

  /** The element that owns all our UI; events inside it must never be blocked. */
  get element(): HTMLElement {
    return this.host;
  }

  render(view: ViewState): void {
    this.ensureMounted();

    // Badge
    setHidden(this.badge, !view.badge);
    if (view.badge) {
      const { state, time, label, showControls, canPracticeAgain } = view.badge;
      if (this.badge.dataset.state !== state) this.badge.dataset.state = state;
      // Locked and paused wear tape; once open, the tape comes off.
      this.badgeTab.classList.toggle("tape", state === "locked" || state === "paused");
      setHidden(this.badgeTime, !time);
      setText(this.badgeTime, time ?? "");
      setText(this.badgeLabel, label);
      setHidden(this.pauseButton, !showControls);
      setHidden(this.restartButton, !showControls);
      setHidden(this.practiceButton, !canPracticeAgain);
      if (!canPracticeAgain) this.setConfirmingPractice(false);
      const pauseLabel = state === "paused" ? "Resume timer" : "Pause timer";
      if (this.pauseButton.title !== pauseLabel) {
        this.pauseButton.title = pauseLabel;
        this.pauseButton.setAttribute("aria-label", pauseLabel);
        this.pauseButton.innerHTML = state === "paused" ? ICON_PLAY : ICON_PAUSE;
      }
      if (!showControls) this.setConfirmingRestart(false);
    }

    // "What was the trick?" note
    const noteWasHidden = this.noteLayer.hidden;
    setHidden(this.noteLayer, !view.notePrompt);
    if (view.notePrompt && noteWasHidden) {
      const existing = view.notePrompt.existing;
      setText(this.noteTitle, existing ? "Your note from last time" : "What was the trick?");
      setText(
        this.noteText,
        existing
          ? "Did it hold up? Keep it, or rewrite it for next time."
          : "One line for future you. It shows here the next time you solve this problem.",
      );
      this.noteInput.value = existing ?? "";
      setText(this.noteCount, `${this.noteInput.value.length} / ${NOTE_MAX}`);
      // Focus without scrolling LeetCode's page.
      this.noteInput.focus({ preventScroll: true });
    }

    // One-time thank-you
    setHidden(this.thanksLayer, !view.thankYou);
    if (view.thankYou) {
      setText(this.thanksTitle, `${view.thankYou.solvedProblems} problems solved with ${APP_NAME}`);
    }

    // Start card (never shown on top of the lock screen)
    const showStart = !!view.startCard && !view.lock;
    setHidden(this.startLayer, !showStart);
    if (view.startCard) {
      const minutes = view.startCard.thinkTime;
      setText(
        this.startText,
        `Editorial, Solutions, your past Submissions and Discussion stay locked for ` +
          `${minutes} minute${minutes === 1 ? "" : "s"} after you start. The problem and the editor stay usable.` +
          (view.startCard.gateHints ? " Topic tags and hints open halfway through, one hint at a time." : "") +
          (view.startCard.resetCode
            ? " The editor is reset to the default template. If it already has code in it, you'll be asked first."
            : ""),
      );
      const review = [
        view.startCard.review,
        view.startCard.hasNote ? "You left yourself a note for this one. It shows after you solve it." : null,
      ]
        .filter(Boolean)
        .join(" ");
      setHidden(this.startReview, !review);
      setText(this.startReview, review);
    }

    // Existing-code choice (the lock screen takes precedence)
    setHidden(this.choiceLayer, !view.codeChoice || !!view.lock);
    for (const button of this.choiceButtons) button.disabled = !!view.codeChoice?.busy;

    // Lock screen
    setHidden(this.lockLayer, !view.lock);
    if (!view.lock) {
      this.setConfirming(false);
      return;
    }
    const { section, notStarted, remainingText, paused, canRevealEarly } = view.lock;
    setText(this.lockTitle, notStarted ? `No peeking at ${section}` : `No peeking at ${section} for another`);
    this.lockBand.classList.toggle("no-time", notStarted);
    setText(
      this.lockText,
      notStarted
        ? "Start the problem first. The timer begins when you click “Start solving”."
        : paused
          ? "Your timer is paused, so this won't count down until you're back on the problem."
          : "Keep thinking. The problem and the editor are still yours to use.",
    );
    setHidden(this.lockTime, notStarted);
    setText(this.lockTime, remainingText);
    setHidden(this.revealButton, !canRevealEarly || notStarted);
  }

  destroy(): void {
    this.host.remove();
  }

  private ensureMounted(): void {
    // Mount on <html>, not <body>: LeetCode's React app owns <body>'s subtree.
    if (!this.host.isConnected) document.documentElement.appendChild(this.host);
  }

  private setConfirmingRestart(confirming: boolean): void {
    if (this.confirmingRestart) clearTimeout(this.confirmingRestart);
    this.confirmingRestart = confirming ? setTimeout(() => this.setConfirmingRestart(false), 4000) : null;
    this.restartButton.classList.toggle("confirming", confirming);
    if (confirming) setText(this.restartButton, "Restart?");
    else if (!this.restartButton.querySelector("svg")) this.restartButton.innerHTML = ICON_RESTART;
    this.restartButton.setAttribute("aria-label", confirming ? "Click again to restart the timer" : "Restart timer");
  }

  private setConfirmingPractice(confirming: boolean): void {
    if (this.confirmingPractice) clearTimeout(this.confirmingPractice);
    this.confirmingPractice = confirming ? setTimeout(() => this.setConfirmingPractice(false), 4000) : null;
    this.practiceButton.classList.toggle("confirming", confirming);
    setText(this.practiceButton, confirming ? "Lock solutions again?" : "Practice again");
    this.practiceButton.setAttribute(
      "aria-label",
      confirming ? "Click again to lock solutions and start a new blind attempt" : "Practice again",
    );
  }

  private setConfirming(confirming: boolean): void {
    this.confirmingReveal = confirming;
    this.revealButton.classList.toggle("confirming", confirming);
    setText(this.revealButton, confirming ? "Click again to reveal" : "Reveal anyway");
  }
}

function setHidden(el: HTMLElement, hidden: boolean): void {
  if (el.hidden !== hidden) el.hidden = hidden;
}

function setText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}
