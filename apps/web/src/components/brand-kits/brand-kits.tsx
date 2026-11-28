/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Brand kits in the interface: the library on the dashboard, the menu in the chat panel, and the
// pieces they share. A kit is what the agent follows whenever it makes anything: logo, colours,
// fonts, imagery and voice.

import { For, Show, createSignal } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { toast } from "somoto";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuGroupLabel,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  DashboardCardButton,
  DashboardCardMeta,
  DashboardCardPreview,
  DashboardViewSection,
} from "@/components/dashboard/shared";
import { cx } from "@/lib/cva";
import {
  applyBrandKit,
  brandKitPrompt,
  createBrandKits,
  createProjectBrandKit,
  hostOf,
  importBrandKit,
  removeBrandKit,
  webAddress,
  type BrandKitSummary,
} from "@/lib/brand-kits";
import { currentModel, pickAttachments, startChat } from "@/agent-chat";
import { projectRoute, useReturnHere } from "@/hooks/use-project-route";
import { createProject, projectKey } from "@/projects";

export function KitSwatches(props: { colors: [string, string][]; max?: number; class?: string }) {
  return (
    <span class={cx("flex items-center", props.class)} aria-hidden="true">
      <For each={props.colors.slice(0, props.max ?? 7)}>
        {([hex, role]) => (
          <i
            class="-ml-1 size-3.5 rounded-full border border-background first:ml-0"
            style={{ background: hex }}
            title={`${role || "colour"} ${hex}`}
          />
        )}
      </For>
    </span>
  );
}

/** The kit's logo on its own background colour, or its initial. */
export function KitLogo(props: { kit: BrandKitSummary; size?: number; class?: string }) {
  const background = () =>
    props.kit.colors.find(([, role]) => /background|surface/.test(role))?.[0] ?? props.kit.colors[0]?.[0] ?? "#1c1c1c";
  return (
    <span
      class={cx("grid shrink-0 place-items-center overflow-hidden rounded-md border border-border", props.class)}
      style={{ width: `${props.size ?? 20}px`, height: `${props.size ?? 20}px`, background: background() }}
    >
      <Show when={props.kit.logo} fallback={<b class="text-[10px] text-white mix-blend-difference">{props.kit.name.slice(0, 1).toUpperCase()}</b>}>
        {(src) => <img src={src()} alt="" class="size-[78%] object-contain" draggable={false} />}
      </Show>
    </span>
  );
}

/**
 * Starts a fresh project and hands the agent its first message there, as the home composer does:
 * the editor opens with the reply streaming in the chat.
 */
export function useStartProject() {
  const navigate = useNavigate();
  const returnHere = useReturnHere();
  return async (options: { text?: string; attachments?: string[]; kitId?: string }) => {
    const model = currentModel();
    if (options.text && !model) {
      toast("Connect an agent first", { description: "Settings → MCP & CLI sets up Claude Code or Codex." });
      return;
    }
    try {
      const project = await createProject();
      if (options.kitId) await applyBrandKit(options.kitId, project.dir);
      if (options.text && model) {
        await startChat({ project, text: options.text, attachments: options.attachments ?? [], model });
      }
      navigate(projectRoute(projectKey(project)), { state: returnHere() });
    } catch (error) {
      toast.error("Could not start the project", { description: (error as Error).message });
    }
  };
}

/** Picks a video file and returns its path, or null. */
async function pickVideo(): Promise<string | null> {
  const picked = await pickAttachments();
  const video = picked.find((entry) => /\.(mp4|m4v|mov|webm|mkv|avi)$/i.test(entry.path ?? entry.name ?? ""));
  if (picked.length && !video) toast("That isn't a video", { description: "Pick an MP4, MOV or WebM file." });
  return video?.path ?? null;
}

/** Dashboard → Brand kits: the library, and the three ways to add a kit. */
export function DashboardBrandKitsView() {
  const [kits] = createBrandKits();
  const start = useStartProject();
  const [asking, setAsking] = createSignal(false);
  const [site, setSite] = createSignal("");

  const fromSite = () => {
    const url = webAddress(site());
    if (!url) return toast("That doesn't look like a web address");
    setAsking(false);
    setSite("");
    void start({ text: `${brandKitPrompt(url)}\n\nThen tell me what you'd make first for its launch.` });
  };

  const fromVideo = async () => {
    const path = await pickVideo();
    if (path) void start({ text: brandKitPrompt(path), attachments: [path] });
  };

  const importJson = async () => {
    try {
      const id = await importBrandKit();
      if (id) toast.success("Brand kit added to your library");
    } catch (error) {
      toast.error("Could not import the brand kit", { description: (error as Error).message });
    }
  };

  const remove = async (kit: BrandKitSummary) => {
    try {
      await removeBrandKit(kit.id);
      toast(`Removed “${kit.name}”`, { description: "Projects that use it keep their own copy." });
    } catch (error) {
      toast.error("Could not remove the brand kit", { description: (error as Error).message });
    }
  };

  return (
    <div class="flex min-h-0 flex-1 flex-col">
    {/* Where there's a title bar row, the window's buttons sit at the top right: this view starts below them. */}
    <div class="hidden h-8 shrink-0 [[data-titlebar]_&]:block" style="-webkit-app-region: drag;" />
    <DashboardViewSection
      title="Brand kits"
      controls={
        <div class="flex shrink-0 items-center gap-1.5">
          <Button variant="secondary" onClick={() => void importJson()}>
            Import .json
          </Button>
          <Button variant="secondary" onClick={() => void fromVideo()}>
            From a video
          </Button>
          <Button onClick={() => setAsking(true)}>From a website</Button>
        </div>
      }
    >
      <Show when={asking()}>
        <form
          class="col-span-full mx-1.5 flex items-center gap-2 rounded-xl border border-border bg-accent p-2"
          onSubmit={(event) => {
            event.preventDefault();
            fromSite();
          }}
        >
          <Icon name="external-link" class="text-muted-foreground" />
          <input
            autofocus
            value={site()}
            onInput={(event) => setSite(event.currentTarget.value)}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === "Escape") setAsking(false);
            }}
            placeholder="Your website or app's address, e.g. yourproduct.com"
            aria-label="Website address"
            class="h-7 min-w-0 flex-1 bg-transparent px-1 text-xs text-foreground outline-none placeholder:text-muted-foreground"
          />
          <Button type="submit" disabled={!site().trim()}>
            Read the brand
          </Button>
          <Button type="button" variant="ghost" size="icon" class="text-muted-foreground" onClick={() => setAsking(false)} aria-label="Cancel">
            <Icon name="close-remove" />
          </Button>
        </form>
      </Show>

      <Show
        when={kits().length > 0}
        fallback={
          <div class="col-span-full flex flex-col items-center gap-2 px-6 py-16 text-center">
            <Icon name="brand-kit" class="size-8 text-muted-foreground" />
            <p class="text-xs font-450 text-foreground">No brand kits yet</p>
            <p class="max-w-90 text-xs text-muted-foreground">
              Paste your website and your agent measures its logo, colours, fonts and voice; or pull them from a video; or import a
              brand.json. Every launch video, ad and screenshot follows the kit.
            </p>
          </div>
        }
      >
        <For each={kits()}>
          {(kit) => (
            <DashboardCardButton onDoubleClick={() => void start({ kitId: kit.id })}>
              <DashboardCardPreview class="flex items-center justify-center" >
                <div
                  class="absolute inset-0"
                  style={{ background: kit.colors.find(([, role]) => /background/.test(role))?.[0] ?? kit.colors[0]?.[0] ?? "#1c1c1c" }}
                />
                <KitLogo kit={kit} size={56} class="relative border-0 shadow-sm" />
                <KitSwatches colors={kit.colors} class="absolute bottom-2 left-2" />
              </DashboardCardPreview>
              <div class="flex items-start gap-2 px-1.5">
                <div class="min-w-0 flex-1">
                  <DashboardCardMeta
                    title={kit.name}
                    subtitle={[kit.sourceUrl ? hostOf(kit.sourceUrl) : "", kit.fonts.slice(0, 2).join(", ")].filter(Boolean).join(" · ") || kit.tagline}
                  />
                </div>
                <DropdownMenu placement="bottom-end">
                  <DropdownMenuTrigger
                    as={Button}
                    variant="ghost"
                    size="icon"
                    class="text-muted-foreground opacity-0 group-hover:opacity-100 data-[expanded]:opacity-100"
                    aria-label={`${kit.name}: more`}
                    onClick={(event: MouseEvent) => event.stopPropagation()}
                  >
                    <Icon name="more-three-dots" />
                  </DropdownMenuTrigger>
                  <DropdownMenuPortal>
                    <DropdownMenuContent class="w-52">
                      <DropdownMenuItem onSelect={() => void start({ kitId: kit.id })}>New project with this kit</DropdownMenuItem>
                      <Show when={kit.sourceUrl}>
                        <DropdownMenuItem as="a" href={kit.sourceUrl} target="_blank">
                          Open {hostOf(kit.sourceUrl)}
                        </DropdownMenuItem>
                      </Show>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem class="text-destructive" onSelect={() => void remove(kit)}>
                        Remove from library
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenuPortal>
                </DropdownMenu>
              </div>
            </DashboardCardButton>
          )}
        </For>
      </Show>
    </DashboardViewSection>
    </div>
  );
}

type BrandKitMenuProps = {
  /** The open project's folder. */
  dir: string | null;
  /** Puts a message (and files) in the chat box, for the user to send. */
  onPrompt(text: string, attachments: string[]): void;
  class?: string;
};

/** The chat panel's brand kit button: the project's kit, and the ways to give it one. */
export function BrandKitMenu(props: BrandKitMenuProps) {
  const [kits] = createBrandKits();
  const [current] = createProjectBrandKit(() => props.dir);
  const [asking, setAsking] = createSignal(false);
  const [site, setSite] = createSignal("");

  const apply = async (kit: BrandKitSummary) => {
    if (!props.dir) return;
    try {
      await applyBrandKit(kit.id, props.dir);
      toast.success(`This project follows “${kit.name}” now`);
    } catch (error) {
      toast.error("Could not use that brand kit", { description: (error as Error).message });
    }
  };

  const importJson = async () => {
    try {
      const id = await importBrandKit();
      const kit = id ? kits().find((k) => k.id === id) : null;
      if (id && props.dir) {
        await applyBrandKit(id, props.dir);
        toast.success(`This project follows “${kit?.name ?? "the imported kit"}” now`);
      }
    } catch (error) {
      toast.error("Could not import the brand kit", { description: (error as Error).message });
    }
  };

  const fromVideo = async () => {
    const path = await pickVideo();
    if (path) props.onPrompt(brandKitPrompt(path), [path]);
  };

  return (
    <DropdownMenu placement="bottom-end" onOpenChange={(open) => !open && setAsking(false)}>
      <Tooltip>
        <TooltipTrigger
          as={DropdownMenuTrigger}
          class={cx(
            "flex h-7 shrink-0 items-center gap-1 rounded-md px-1 text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-ring data-[expanded]:bg-accent",
            props.class,
          )}
          aria-label="Brand kit"
          style="-webkit-app-region: no-drag;"
        >
          <Show when={current()} fallback={<Icon name="brand-kit" />}>
            {(kit) => (
              <>
                <KitLogo kit={kit()} size={18} />
                <KitSwatches colors={kit().colors} max={3} />
              </>
            )}
          </Show>
        </TooltipTrigger>
        <TooltipContent>{current() ? `Brand kit: ${current()!.name}` : "Brand kit"}</TooltipContent>
      </Tooltip>
      <DropdownMenuPortal>
        <DropdownMenuContent class="w-64">
          <DropdownMenuGroup>
            <DropdownMenuGroupLabel>
              {current() ? `This project follows ${current()!.name}` : "Your agent follows the project's brand kit"}
            </DropdownMenuGroupLabel>
            <For each={kits()}>
              {(kit) => (
                <DropdownMenuItem onSelect={() => void apply(kit)}>
                  <KitLogo kit={kit} size={18} />
                  <span class="min-w-0 flex-1 truncate">{kit.name}</span>
                  <KitSwatches colors={kit.colors} max={4} />
                </DropdownMenuItem>
              )}
            </For>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <Show
            when={asking()}
            fallback={
              <DropdownMenuGroup>
                <DropdownMenuItem
                  closeOnSelect={false}
                  onSelect={() => setAsking(true)}
                >
                  From a website…
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void fromVideo()}>From a video…</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void importJson()}>Import a brand.json…</DropdownMenuItem>
              </DropdownMenuGroup>
            }
          >
            <form
              class="flex items-center gap-1 p-1"
              onSubmit={(event) => {
                event.preventDefault();
                const url = webAddress(site());
                if (!url) return toast("That doesn't look like a web address");
                props.onPrompt(brandKitPrompt(url), []);
                setSite("");
                setAsking(false);
              }}
            >
              <input
                autofocus
                value={site()}
                onInput={(event) => setSite(event.currentTarget.value)}
                onKeyDown={(event) => event.stopPropagation()}
                placeholder="yourproduct.com"
                aria-label="Website address"
                class="h-7 min-w-0 flex-1 rounded-md bg-input px-2 text-xs text-foreground outline-none placeholder:text-muted-foreground"
              />
              <Button type="submit" size="small" disabled={!site().trim()}>
                Read
              </Button>
            </form>
          </Show>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenu>
  );
}
