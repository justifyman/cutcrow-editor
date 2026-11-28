/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Cutcrow's onboarding: Cutcrow's crow (in sunglasses) asks which agent the user works with (or
// lets them skip and choose later), then gets that agent working: its install command to copy or
// "Install for me", then its own sign-in. Opened on the first launch, from an empty chat with no
// agent ready, and from Settings → General.

import {
  For,
  Index,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  onMount,
  type JSX,
} from "solid-js";
import { toast } from "somoto";
import {
  AGENT_CATALOG,
  agentEntry,
  type HarnessId,
  type HarnessInfo,
} from "@diffusionstudio/agent-chat";
import { MAIN_CHANNELS, type WindowsTool } from "@desktop/main-channels";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { HARNESS_LOGOS } from "@/agent-chat/model-picker";
import {
  chatState,
  ensureConnected,
  recheckHarnesses,
  setStoredModel,
} from "@/agent-chat/store";
import {
  copyText,
  installAgent,
  installCommand,
  installLogs,
  installingAgent,
  signInAgent,
  signInCommand,
} from "@/lib/agents-setup";
import { mainBridge } from "@/lib/ipc";
import { entitlement } from "@/lib/license";
import { ActivateForm } from "@/components/license/license";

import { finishOnboarding, onboardingOpen, openOnboarding } from "@/lib/onboarding";

import { PixelCrow, type CrowMood } from "./pixel-crow";

const open = onboardingOpen;
const finish = finishOnboarding;

/** Opens the onboarding again; kept here for what imported it from this file. */
export { openOnboarding };

const reducedMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

type Step = "pick" | "license" | "install" | "sign-in" | "done";

/** What the crow says when an agent is picked. */
const REACTIONS: Record<HarnessId, string> = {
  claude: "Claude Code! Excellent taste.",
  codex: "Codex. A classic.",
  cursor: "Cursor? Sharp choice.",
  opencode: "OpenCode, the open-source way.",
};

function statusOf(info: HarnessInfo | undefined): {
  text: string;
  tone: "ok" | "warn" | "off";
} {
  if (!info || info.status === "checking")
    return { text: "Checking…", tone: "off" };
  if (info.status === "ready") return { text: "Ready", tone: "ok" };
  if (info.status === "signed-out")
    return { text: "Installed, not signed in", tone: "warn" };
  if (info.status === "not-installed")
    return { text: "Not installed", tone: "off" };
  return { text: "Needs a look", tone: "warn" };
}

/** Text typed out a few characters at a time, starting again whenever it changes. */
function Typed(props: { text: string; onTyping?(typing: boolean): void }) {
  const [shown, setShown] = createSignal(0);
  createEffect(
    on(
      () => props.text,
      (text) => {
        if (reducedMotion()) {
          setShown(text.length);
          return;
        }
        setShown(0);
        props.onTyping?.(true);
        const timer = setInterval(() => {
          setShown((count) => {
            const next = Math.min(text.length, count + 2);
            if (next >= text.length) {
              clearInterval(timer);
              props.onTyping?.(false);
            }
            return next;
          });
        }, 28);
        onCleanup(() => clearInterval(timer));
      },
    ),
  );
  return (
    <>
      {props.text.slice(0, shown())}
      <Show when={shown() < props.text.length}>
        <span class="typing-caret" aria-hidden="true" />
      </Show>
    </>
  );
}

/** The agent's logo, in its own colours. */
function BrandTile(props: { id: HarnessId; size: "sm" | "lg" }) {
  return (
    <img
      src={HARNESS_LOGOS[props.id]}
      alt=""
      draggable={false}
      class="onboard-tile-mark shrink-0 object-contain"
      classList={{
        "size-9": props.size === "sm",
        "size-12": props.size === "lg",
      }}
    />
  );
}

/** A command to copy, in the editor's code style. */
function CommandBox(props: { command: string }) {
  return (
    <div class="flex items-center gap-2 rounded-md bg-accent py-1.5 pr-1.5 pl-3">
      <span class="font-mono text-[11px] text-primary select-none">$</span>
      <code
        class="min-w-0 flex-1 truncate font-mono text-[11px] text-foreground select-text"
        title={props.command}
      >
        {props.command}
      </code>
      <Button
        variant="ghost"
        size="small"
        class="text-muted-foreground"
        onClick={async () =>
          toast(
            (await copyText(props.command))
              ? "Copied"
              : "Couldn't copy: select it and copy it yourself",
          )
        }
      >
        <Icon name="copy" />
        Copy
      </Button>
    </div>
  );
}

const CONFETTI_COLORS = [
  "#ff4d2e",
  "#ff9a2e",
  "#4285F4",
  "#34A853",
  "#FBBC05",
  "#ffffff",
  "#9168C0",
];

/** Pixel confetti, once. */
function Confetti() {
  const pieces = Array.from({ length: 36 }, (_, index) => ({
    left: `${(index * 37) % 100}%`,
    color: CONFETTI_COLORS[index % CONFETTI_COLORS.length]!,
    delay: `${(index % 9) * 0.06}s`,
    fall: `${2.1 + ((index * 13) % 10) / 10}s`,
    drift: `${((index * 29) % 120) - 60}px`,
    spin: `${360 + ((index * 47) % 360)}deg`,
    size: index % 3 === 0 ? 10 : 7,
  }));
  return (
    <div
      class="pointer-events-none fixed inset-0 overflow-hidden"
      aria-hidden="true"
    >
      <For each={pieces}>
        {(piece) => (
          <span
            class="confetti-piece"
            style={{
              left: piece.left,
              background: piece.color,
              width: `${piece.size}px`,
              height: `${piece.size}px`,
              "--delay": piece.delay,
              "--fall": piece.fall,
              "--drift": piece.drift,
              "--spin": piece.spin,
            }}
          />
        )}
      </For>
    </div>
  );
}

export function Onboarding() {
  const [step, setStep] = createSignal<Step>("pick");
  const [picked, setPicked] = createSignal<HarnessId | null>(null);
  const [typing, setTyping] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  const entry = createMemo(() => (picked() ? agentEntry(picked()!) : null));
  const info = (id: HarnessId | null) =>
    chatState.harnesses.find((harness) => harness.id === id);

  // Node.js and Git, offered on Windows when they're missing (Claude Code runs its commands in Git
  // Bash there; Remotion and most agent CLIs need Node). Ticked by default; installed in the
  // background once the user moves on from this screen.
  const [toolsOffer, setToolsOffer] = createSignal<WindowsTool[]>([]);
  const [toolsWanted, setToolsWanted] = createSignal(true);
  const TOOL_NAMES: Record<WindowsTool, string> = { node: "Node.js", git: "Git" };
  const TOOL_SITES: Record<WindowsTool, string> = { node: "nodejs.org", git: "git-scm.com" };
  const toolsLabel = () => toolsOffer().map((tool) => TOOL_NAMES[tool]).join(" and ");
  const installToolsIfWanted = () => {
    const tools = toolsOffer();
    if (!tools.length || !toolsWanted()) return;
    const label = toolsLabel();
    setToolsOffer([]);
    toast(`Installing ${label}…`, { description: "Windows may ask for permission. You can carry on meanwhile." });
    void mainBridge
      .call(MAIN_CHANNELS.TOOLS_INSTALL, { tools })
      .then((result) => {
        if (result.ok) return void toast(`${label} ${tools.length > 1 ? "are" : "is"} installed`);
        for (const { tool, error } of result.failed) {
          toast.error(`Couldn't install ${TOOL_NAMES[tool]}`, {
            description: `${error} You can get it from ${TOOL_SITES[tool]}.`.trim(),
          });
        }
      })
      .catch(() => {});
  };

  onMount(() => {
    if (!window.desktop) return;
    void mainBridge
      .call(MAIN_CHANNELS.TOOLS_STATUS, undefined)
      .then((status) => setToolsOffer(status.missing))
      .catch(() => {});
    ensureConnected();
    void recheckHarnesses();
    // Back from installing or signing in in a terminal: look again.
    const onFocus = () => open() && void recheckHarnesses();
    window.addEventListener("focus", onFocus);
    onCleanup(() => window.removeEventListener("focus", onFocus));
  });

  // Opened (again): start at the beginning.
  createEffect(
    on(open, (isOpen) => {
      if (!isOpen) return;
      setStep("pick");
      setPicked(null);
      setFailed(false);
      void recheckHarnesses();
    }),
  );

  // Right after the agent is chosen (or skipped): a licence key if they have one, else the free
  // trial. Someone already licensed never sees it.
  const [afterLicense, setAfterLicense] = createSignal<() => void>(() => {});
  const toLicense = (next: () => void) => {
    if (entitlement()?.state === "licensed") return next();
    setAfterLicense(() => next);
    setStep("license");
  };

  /** Where the picked agent goes next, from what's known of it now. */
  const advance = () => {
    const current = info(picked());
    setFailed(false);
    if (!current || current.status === "not-installed")
      return setStep("install");
    if (current.status === "signed-out") return setStep("sign-in");
    setStep("done");
  };

  // Installed or signed in from a terminal (or by the button): move on by itself.
  createEffect(() => {
    const current = info(picked());
    if (
      step() === "install" &&
      current &&
      current.status !== "not-installed" &&
      current.status !== "checking" &&
      installingAgent() === null
    ) {
      setStep(
        current.status === "signed-out" ||
          agentEntry(current.id).chat === "text"
          ? "sign-in"
          : "done",
      );
    }
    if (
      step() === "sign-in" &&
      current?.status === "ready" &&
      agentEntry(current.id).chat === "full"
    )
      setStep("done");
  });

  /** What the crow says, step by step. */
  const line = createMemo((): string => {
    const chosen = entry();
    switch (step()) {
      case "pick":
        return chosen
          ? `${REACTIONS[chosen.id]} Hit Continue when you're ready.`
          : "Welcome to Cutcrow, you can edit with the AI agent you already use. Which one is yours?";
      case "license":
        return "Got a licence key? Paste it in. No key yet? Use everything free for 7 days.";
      case "install":
        if (installingAgent() === chosen?.id)
          return `Installing ${chosen!.label}… this can take a minute. I'll wait.`;
        if (failed())
          return `Hm, that didn't work. Try the command in a terminal, then tell me when it's done.`;
        return `${chosen?.label} isn't on this computer yet. Copy the command into a terminal, or I can install it for you.`;
      case "sign-in":
        return `Now sign in to ${chosen?.label}. Your password goes to ${chosen?.vendor}, not to me. I'm just a crow.`;
      default:
        return `${chosen?.label} is ready. Let's make something great!`;
    }
  });

  const mood = (): CrowMood =>
    step() === "done"
      ? "happy"
      : installingAgent() !== null
        ? "work"
        : typing()
          ? "talk"
          : "idle";

  const install = async () => {
    const chosen = entry();
    if (!chosen) return;
    setFailed(false);
    const result = await installAgent(chosen);
    if (!result.ok) {
      setFailed(true);
      toast.error(`Couldn't install ${chosen.label}`, {
        description: result.message,
      });
    }
  };

  const signIn = async () => {
    const chosen = entry();
    if (!chosen) return;
    try {
      const result = await signInAgent(chosen);
      toast(
        result.opened
          ? `Sign in to ${chosen.label} in the terminal that opened`
          : "Run the command shown in a terminal to sign in",
        {
          description: result.opened
            ? "Cutcrow checks again when you come back."
            : undefined,
        },
      );
    } catch (error) {
      toast.error(`Couldn't start ${chosen.label}'s sign-in`, {
        description: (error as Error).message,
      });
    }
  };

  const start = () => {
    const current = info(picked());
    const model = current?.defaultModel ?? current?.models[0]?.id;
    if (current && model) setStoredModel({ harness: current.id, model });
    finish();
  };

  return (
    <Show when={open()}>
      <div class="fixed inset-0 z-[48] flex items-center justify-center overflow-y-auto bg-background p-6">
        <div
          class="absolute inset-x-0 top-0 h-10"
          style="-webkit-app-region: drag;"
        />
        <Show when={step() === "done"}>
          <Confetti />
        </Show>
        <div class="flex w-full max-w-[560px] flex-col gap-6">
          {/* The crow, and what it says. */}
          {/* The crow, side on, holding its clapperboard up at what it says. */}
          <div class="flex items-start gap-3">
            {/* Three screen pixels to each of the art's 54, so every pixel is the same size. */}
            <PixelCrow
              class="relative h-auto w-[162px] shrink-0"
              mood={mood()}
              say={line()}
            />
            <div class="crow-bubble mt-8 ml-1 min-h-16 flex-1 bg-accent px-4 py-3">
              <p class="text-sm leading-5 text-foreground" aria-live="polite">
                <Typed text={line()} onTyping={setTyping} />
              </p>
            </div>
          </div>

          <Switch>
            <Match when={step() === "pick"}>
              <div class="onboard-step flex flex-col gap-5">
                <div class="grid grid-cols-2 gap-2">
                  <Index each={AGENT_CATALOG}>
                    {(agent, index) => {
                      const state = () => statusOf(info(agent().id));
                      return (
                        <button
                          type="button"
                          class="onboard-tile flex items-center gap-3 rounded-lg border p-3 text-left outline-none transition-[background-color,border-color,transform] duration-150 hover:-translate-y-0.5 hover:bg-accent focus-ring"
                          classList={{
                            "border-primary bg-accent": picked() === agent().id,
                            "border-border bg-accent/40":
                              picked() !== agent().id,
                          }}
                          style={{ "animation-delay": `${index * 45}ms` }}
                          aria-pressed={picked() === agent().id}
                          onClick={() => setPicked(agent().id)}
                          onDblClick={() => {
                            setPicked(agent().id);
                            installToolsIfWanted();
                            toLicense(advance);
                          }}
                        >
                          <BrandTile id={agent().id} size="sm" />
                          <span class="flex min-w-0 flex-col gap-0.5">
                            <span class="truncate text-xs font-450 text-foreground">
                              {agent().label}
                            </span>
                            <span class="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                              <span
                                class="size-1.5 shrink-0 rounded-full"
                                classList={{
                                  "bg-green-500": state().tone === "ok",
                                  "bg-amber-500": state().tone === "warn",
                                  "bg-muted-foreground/40":
                                    state().tone === "off",
                                }}
                              />
                              <span class="truncate">{state().text}</span>
                            </span>
                          </span>
                        </button>
                      );
                    }}
                  </Index>
                </div>
                <Show when={toolsOffer().length > 0}>
                  <label class="flex cursor-pointer items-center gap-2 self-start text-sm text-muted-foreground">
                    <input
                      type="checkbox"
                      class="size-4 cursor-pointer accent-primary"
                      checked={toolsWanted()}
                      onChange={(event) => setToolsWanted(event.currentTarget.checked)}
                    />
                    Install {toolsLabel()} (recommended)
                  </label>
                </Show>
                <div class="flex items-center justify-between gap-3">
                  <Button
                    variant="ghost"
                    class="text-muted-foreground"
                    onClick={() => {
                      installToolsIfWanted();
                      toLicense(finish);
                    }}
                  >
                    Skip, I'll choose later
                  </Button>
                  <Button
                    disabled={!picked()}
                    onClick={() => {
                      installToolsIfWanted();
                      toLicense(advance);
                    }}
                  >
                    Continue
                    <Icon name="arrow-right" />
                  </Button>
                </div>
              </div>
            </Match>

            <Match when={step() === "license"}>
              <div class="onboard-step flex flex-col gap-4">
                <div class="flex flex-col gap-1">
                  <h2 class="text-base font-450 text-foreground">Have a licence key?</h2>
                  <p class="text-xs text-muted-foreground">Paste it to activate Cutcrow on this computer.</p>
                </div>
                <ActivateForm onActivated={() => afterLicense()()} />
                <Footer onBack={() => setStep("pick")}>
                  <Button onClick={() => afterLicense()()}>
                    Use for free for 7 days
                    <Icon name="arrow-right" />
                  </Button>
                </Footer>
              </div>
            </Match>

            <Match when={step() === "install" && entry()}>
              {(chosen) => (
                <div class="onboard-step flex flex-col gap-4">
                  <StepTitle
                    id={chosen().id}
                    title={`Install ${chosen().label}`}
                  />
                  <Show
                    when={installCommand(chosen())}
                    fallback={
                      <p class="text-xs text-muted-foreground">
                        {chosen().label} has no installer for this system.{" "}
                        <button
                          type="button"
                          class="text-foreground underline-offset-2 hover:underline"
                          onClick={() =>
                            void mainBridge.call(
                              MAIN_CHANNELS.APP_OPEN_EXTERNAL,
                              { url: chosen().docs },
                            )
                          }
                        >
                          See how to install it
                        </button>
                        .
                      </p>
                    }
                  >
                    {(command) => <CommandBox command={command()} />}
                  </Show>
                  <Show when={(installLogs()[chosen().id] ?? []).length > 0}>
                    <pre class="max-h-40 overflow-y-auto rounded-md bg-accent p-2 font-mono text-[10px] leading-4 whitespace-pre-wrap text-muted-foreground select-text">
                      {(installLogs()[chosen().id] ?? []).join("\n")}
                    </pre>
                  </Show>
                  <Footer onBack={() => setStep("pick")}>
                    <Button
                      variant="ghost"
                      class="text-muted-foreground"
                      onClick={() => void recheckHarnesses()}
                    >
                      I've installed it
                    </Button>
                    <Show when={installCommand(chosen())}>
                      <Button
                        disabled={installingAgent() !== null}
                        onClick={() => void install()}
                      >
                        {installingAgent() === chosen().id
                          ? "Installing…"
                          : "Install for me"}
                      </Button>
                    </Show>
                  </Footer>
                </div>
              )}
            </Match>

            <Match when={step() === "sign-in" && entry()}>
              {(chosen) => (
                <div class="onboard-step flex flex-col gap-4">
                  <StepTitle
                    id={chosen().id}
                    title={`Sign in to ${chosen().label}`}
                  />
                  <CommandBox command={signInCommand(chosen())} />
                  <Show when={chosen().key}>
                    {(key) => (
                      <p class="text-xxs text-muted-foreground">
                        Rather pay as you go? Add your {key().name} in Settings
                        → Agents instead.
                      </p>
                    )}
                  </Show>
                  <Footer onBack={() => setStep("pick")}>
                    <Button
                      variant="ghost"
                      class="text-muted-foreground"
                      onClick={() =>
                        chosen().chat === "text"
                          ? setStep("done")
                          : void recheckHarnesses()
                      }
                    >
                      {chosen().chat === "text"
                        ? "It's signed in"
                        : "I've signed in"}
                    </Button>
                    <Button onClick={() => void signIn()}>Sign in</Button>
                  </Footer>
                </div>
              )}
            </Match>

            <Match when={step() === "done" && entry()}>
              {(chosen) => (
                <div class="onboard-step flex flex-col gap-4">
                  <StepTitle
                    id={chosen().id}
                    title={`${chosen().label} is ready`}
                  >
                    Open a project and ask it for anything in the chat: a launch
                    video, store screenshots, an ad. Switch agents any time in
                    Settings → Agents.
                  </StepTitle>
                  <Footer onBack={() => setStep("pick")}>
                    <Button onClick={start}>
                      Start making
                      <Icon name="arrow-right" />
                    </Button>
                  </Footer>
                </div>
              )}
            </Match>
          </Switch>
        </div>
      </div>
    </Show>
  );
}

function StepTitle(props: {
  id: HarnessId;
  title: string;
  children?: JSX.Element;
}) {
  return (
    <div class="flex items-center gap-3">
      <BrandTile id={props.id} size="lg" />
      <div class="flex min-w-0 flex-col gap-1">
        <h2 class="text-base font-450 text-foreground">{props.title}</h2>
        <Show when={props.children}>
          <p class="text-xs text-muted-foreground">{props.children}</p>
        </Show>
      </div>
    </div>
  );
}

function Footer(props: { onBack(): void; children: JSX.Element }) {
  return (
    <div class="flex items-center justify-between gap-3">
      <Button
        variant="ghost"
        class="text-muted-foreground"
        onClick={props.onBack}
      >
        <Icon name="arrow-left" />
        Back
      </Button>
      <div class="flex items-center gap-2">{props.children}</div>
    </div>
  );
}
