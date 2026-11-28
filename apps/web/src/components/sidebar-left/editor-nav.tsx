/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

import { Show, createSignal } from "solid-js";
import { Portal } from "solid-js/web";
import { useLocation, useNavigate } from "@solidjs/router";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ExportInspector, useSceneExport } from "@/components/sidebar-right/inspector/export";
import { DEFAULT_EXPORT_TEMPLATE_ID } from "@/components/sidebar-right/inspector/export-templates";
import { useExport } from "@/context/export";
import { useLayout } from "@/context/layout";
import { useActiveScene } from "@/engine/hooks";
import { useEditorApi } from "@/dapi";
import { isMacOSDesktop } from "@/projects";
import { formatBytes, formatDuration } from "@/utils/formatters";

import type { Entity } from "koota";
import type { ProjectRouteState } from "@/hooks/use-project-route";

/** Back to the dashboard, or wherever the project was opened from. */
export function useOpenDashboard() {
  const navigate = useNavigate();
  const location = useLocation<ProjectRouteState>();
  return () => {
    (document.activeElement as HTMLElement)?.blur?.();
    navigate(location.state?.returnTo ?? "/");
  };
}

/**
 * The editor's own controls at the left of its title bar: back to the dashboard, the two
 * layout toggles (timeline, panels), and Export.
 */
export function EditorNav() {
  const openDashboard = useOpenDashboard();
  const { toggleTimeline, toggleUI } = useLayout();

  return (
    <div class="relative z-30 flex items-center gap-1" style="-webkit-app-region: no-drag;">
      <Tooltip>
        <TooltipTrigger as={Button} variant="ghost" size="icon" class="text-muted-foreground" onClick={openDashboard} aria-label="Dashboard">
          <Icon name="arrow-left" />
        </TooltipTrigger>
        <TooltipContent shortcut="⇧⌘D">Dashboard</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger as={Button} variant="ghost" size="icon" class="text-muted-foreground" onClick={toggleTimeline} aria-label="Timeline">
          <Icon name="sidebar-timeline" />
        </TooltipTrigger>
        <TooltipContent>Timeline</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger as={Button} variant="ghost" size="icon" class="text-muted-foreground" onClick={toggleUI} aria-label="Panels">
          <Icon name="sidebar" />
        </TooltipTrigger>
        <TooltipContent>Panels</TooltipContent>
      </Tooltip>
      <ExportButton />
    </div>
  );
}

/** Export, with the active scene's settings (resolution, frame rate, format…) one click away. */
export function ExportButton() {
  const scene = useActiveScene();

  return (
    <Show
      when={scene()}
      keyed
      fallback={
        <Button variant="outline" class="ml-1 h-7 gap-1 px-2.5" disabled>
          Export
        </Button>
      }
    >
      {(entity) => <SceneExportButton scene={entity} />}
    </Show>
  );
}

function SceneExportButton(props: { scene: Entity }) {
  const { exportCurrentFrame, exportAllFrames, sceneCount } = useExport();
  const exp = useSceneExport(() => props.scene);
  const [open, setOpen] = createSignal(false);
  let anchor: HTMLDivElement | undefined;

  const toggle = () => {
    if (open()) return setOpen(false);
    // A scene with no settings yet starts from the default preset, as the inspector's "+" does.
    if (!exp.settings()) exp.applyTemplate(DEFAULT_EXPORT_TEMPLATE_ID);
    setOpen(true);
  };

  const run = () => {
    setOpen(false);
    exp.runExport();
  };

  return (
    <div ref={anchor} class="ml-1">
      <Button
        variant="outline"
        class="h-7 gap-1 px-2.5"
        classList={{ "bg-input": open() }}
        disabled={exp.exporting()}
        onClick={toggle}
      >
        {exp.exporting() ? "Exporting…" : "Export"}
      </Button>
      {/* In a portal: on Linux and Windows this button sits in the title bar, whose
          stacking (z-20) would otherwise put the panel under the side panels' headers. */}
      <Show when={open() && exp.settings()}>
        {(settings) => (
          <Portal>
            <ExportInspector
              settings={settings()}
              resolutionOptions={exp.resolutionOptions()}
              selectedResolution={exp.selectedResolution()}
              anchorRef={anchor}
              onClose={() => setOpen(false)}
              onSelectTemplate={exp.applyTemplate}
              onPatch={exp.patchSettings}
              footer={
                <div class="flex flex-col gap-2">
                  <div class="flex h-5 items-center justify-between">
                    <span class="text-base text-muted-foreground">Duration {formatDuration(exp.durationInSeconds())}</span>
                    <span class="text-base text-muted-foreground">File size {formatBytes(exp.estimatedFileSize())}</span>
                  </div>
                  <Button class="w-full" onClick={run} disabled={exp.exporting() || !exp.exportSupported()}>
                    Export video
                  </Button>
                  <Button
                    variant="secondary"
                    class="w-full"
                    onClick={() => {
                      setOpen(false);
                      void exportCurrentFrame();
                    }}
                  >
                    Export this frame as an image
                  </Button>
                  <Show when={sceneCount() > 1}>
                    <Button
                      variant="secondary"
                      class="w-full"
                      onClick={() => {
                        setOpen(false);
                        void exportAllFrames();
                      }}
                    >
                      Export every scene as an image ({sceneCount()})
                    </Button>
                  </Show>
                </div>
              }
            />
          </Portal>
        )}
      </Show>
    </div>
  );
}

/**
 * Where there's no title bar row (macOS, the web): the same controls at the top of the left
 * column, clear of the traffic lights.
 */
export function EditorNavHeader() {
  const { isDesktop, isFullscreen } = useEditorApi();
  const clearTrafficLights = () => isDesktop && isMacOSDesktop() && !isFullscreen();

  return (
    <div
      class="relative h-10 shrink-0 flex items-center border-b border-border pr-2"
      classList={{ "pl-20": clearTrafficLights(), "pl-1.5": !clearTrafficLights() }}
    >
      <EditorNav />
    </div>
  );
}
