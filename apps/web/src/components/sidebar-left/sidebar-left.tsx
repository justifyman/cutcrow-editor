/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { Assets } from "./assets";
import { ChatPanel, sidebarTab } from "@/agent-chat";
import { useLayout } from "@/context/layout";
import { useEditorApi } from "@/dapi";
import { createSignal, Show } from "solid-js";
import { toast } from "somoto";
import { Button } from "../ui/button";
import { badgeVariants } from "../ui/badge";
import { Icon } from "../ui/icon";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import { ProjectMenu, ProjectMenubar } from "./project-menu";
import { EditorNav, EditorNavHeader, useOpenDashboard } from "./editor-nav";
import { useProject } from "@/context/project";
import { cx } from "@/lib/cva";
import { hasTitleBar, isMacOSDesktop } from "@/projects";
import { WindowsTitleBar } from "../ui/windows-title-bar";

export function SidebarLeft() {
  return (
    <div class="flex flex-col h-full overflow-hidden">
      {/* Where there's a title bar row (Windows, Linux) it carries the menu and the name. */}
      <Show when={!hasTitleBar()}>
        <EditorNavHeader />
        <ProjectHeader />
      </Show>
      <div classList={{ contents: sidebarTab() === "assets", hidden: sidebarTab() === "chat" }}>
        <Assets />
      </div>
      <Show when={sidebarTab() === "chat"}>
        <ChatPanel />
      </Show>

    </div>
  );
}

type EditorTitleBarProps = {
  leftWidth: number;
  controlsWidth: number;
}

/**
 * The editor's title bar row (Windows, Linux): back to the dashboard, the layout toggles and
 * Export on the left; the project menu and name in the middle; the window's buttons on the right.
 */
export function EditorTitleBar(props: EditorTitleBarProps) {
  return (
    <WindowsTitleBar
      leftWidth={props.leftWidth}
      controlsWidth={props.controlsWidth}
      class="bg-background"
      left={<EditorNav />}
    >
      <div
        class="absolute left-1/2 top-1/2 flex max-w-[60%] -translate-x-1/2 -translate-y-1/2 items-center gap-1.5"
        style="-webkit-app-region: no-drag;"
      >
        <ProjectMenu compact />
        <ProjectMenubar class="flex shrink-0 items-center" />
        <span class="mx-1 h-4 w-px shrink-0 bg-border" aria-hidden="true" />
        <ProjectNameInput class="ml-0 w-auto min-w-8 max-w-full field-sizing-content text-center" />
        <DraftBadge />
      </div>
    </WindowsTitleBar>
  )
}

type ProjectNameInputProps = {
  class?: string;
}

/** The project name, renamed in place: Enter commits, Escape or blur reverts. */
function ProjectNameInput(props: ProjectNameInputProps) {
  const project = useProject();
  const [projectNameDraft, setProjectNameDraft] = createSignal<string | null>(null);

  const handleProjectNameInput = (event: InputEvent & { currentTarget: HTMLInputElement }) => {
    setProjectNameDraft(event.currentTarget.value);
  };

  const handleFocusNameInput = (event: FocusEvent & { currentTarget: HTMLInputElement }) => {
    setProjectNameDraft(project.name());
    event.currentTarget.select();
  };

  const handleBlurNameInput = () => {
    setProjectNameDraft(null);
  };

  const handleKeyDownNameInput = async (event: KeyboardEvent & { currentTarget: HTMLInputElement }) => {
    if (event.key === "Enter") {
      const input = event.currentTarget;
      const trimmedName = projectNameDraft()?.trim() ?? "";

      if (trimmedName.length > 0 && trimmedName !== project.name()) {
        try {
          await project.rename(trimmedName);
        } catch (e) {
          toast.error("Failed to rename project", { description: (e as Error).message });
        }
      }

      setProjectNameDraft(null);
      input.blur();
    }

    if (event.key === "Escape") {
      event.currentTarget.blur();
      setProjectNameDraft(null);
    }
  };

  return (
    <input
      type="text"
      value={projectNameDraft() ?? project.name()}
      onInput={handleProjectNameInput}
      onFocus={handleFocusNameInput}
      onBlur={handleBlurNameInput}
      onKeyDown={handleKeyDownNameInput}
      placeholder="Project name"
      class={cx("w-full bg-transparent focus-ring px-1 h-5 ml-1 rounded text-xs text-muted-foreground font-450 outline-none", props.class)}
    />
  )
}

/**
 * Marks a project that is still a draft: in the app's drafts folder until it
 * is saved somewhere. Clicking it saves, the same as ⌘S.
 */
function DraftBadge() {
  const project = useProject();

  const handleSave = async () => {
    try {
      await project.save();
    } catch (e) {
      toast.error("Failed to save project", { description: (e as Error).message });
    }
  };

  return (
    <Show when={project.draft()}>
      <Tooltip openDelay={600} placement="bottom">
        <TooltipTrigger
          as="button"
          type="button"
          onClick={handleSave}
          class={badgeVariants({
            variant: "secondary",
            class: "h-5 text-muted-foreground outline-none focus-ring hover:text-foreground",
          })}
        >
          Draft
        </TooltipTrigger>
        <TooltipContent shortcut={isMacOSDesktop() ? "⌘S" : "Ctrl+S"}>Save</TooltipContent>
      </Tooltip>
    </Show>
  );
}

type ProjectHeaderProps = {
  class?: string;
}

export function ProjectHeader(props: ProjectHeaderProps) {
  return (
    <div class={cx("h-12 shrink-0 flex items-center gap-1 pr-4 pl-2.5", props.class)}>
      <ProjectMenu />
      <div class="flex items-center w-full min-w-0 gap-1.5">
        <ProjectNameInput class="min-w-0" />
        <DraftBadge />
      </div>
    </div>
  )
}

export function FloatingProjectHeader() {
  const { isDesktop, isFullscreen } = useEditorApi();
  const { toggleUI } = useLayout();
  const openDashboard = useOpenDashboard();

  const belowTrafficLights = () => isDesktop && !hasTitleBar() && !isFullscreen();

  return (
    <div data-traffic-lights={belowTrafficLights()} class="h-10 rounded-lg border border-border shrink-0 flex items-center px-2 gap-1 fixed top-4 data-[traffic-lights=true]:top-10 left-4 z-30 bg-background shadow-lg">
      <Button variant="ghost" size="icon" class="text-muted-foreground" onClick={openDashboard} aria-label="Dashboard">
        <Icon name="arrow-left" />
      </Button>
      <ProjectMenu />
      <span class="text-xs text-muted-foreground font-450">Cutcrow</span>
      <Button variant="ghost" size="icon" class="text-muted-foreground ml-2" onClick={toggleUI}>
        <Icon name="sidebar" />
      </Button>
    </div>
  )
}
