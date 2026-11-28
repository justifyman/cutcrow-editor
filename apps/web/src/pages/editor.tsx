/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { AssetId, Library } from '@diffusionstudio/runtime';
import { authoredElement } from '@diffusionstudio/reconciler';
import { MAIN_CHANNELS } from '@desktop/main-channels';
import { mainBridge } from '@/lib/ipc';
import { insertImageSceneBeside, showScene } from '@/engine/new-scene';
import type { Entity } from 'koota';
import { addFlagAtPlayhead, clearProjectNotes, loadProjectNotes } from '@/lib/project-notes';
import { isInputTarget } from '@/utils';
import { Show, createMemo, createSignal, onMount } from "solid-js";
import { Canvas } from "@/components/canvas";
import { inspectorWidth, leftSidebarWidth, setPanelWidth } from "@/agent-chat";
import { Timeline, Layers } from "@/components/timeline";
import { Soundboard, Inspector } from "@/components/sidebar-right";
import { EditorTitleBar, FloatingProjectHeader, SidebarLeft } from "@/components/sidebar-left";
import { useLayout, MIN_TIMELINE_HEIGHT } from "@/context/layout";
import { useEditorApi } from "@/dapi";
import { RULER_HEIGHT } from "@/engine/timeline";
import { createEffect, onCleanup, untrack } from 'solid-js';
import { toast } from 'somoto';
import { useWorld } from '@diffusionstudio/koota-solid';
import { mount } from '@diffusionstudio/reconciler';
import { getDocumentEditor } from '@/engine/editor';
import { getEditHistory } from '@/engine/history';
import { setInspectEntries } from '@/engine/inspect';
import { attachLibrary, isLibraryFile } from '@/engine/library';
import { attachProjectConfig, isProjectConfigFile } from '@/engine/project-config';
import { loadProjectBundle, rememberProjectBundle } from '@/lib/db';
import { isCacheFile } from '@diffusionstudio/assets';
import { createEditWriter } from '@/projects/edits';
import { compileProject, hasTitleBar, refreshProject, watchProject } from '@/projects/host';
import { captureProjectCover } from '@/projects/cover';
import { useProject } from "@/context/project";
import { useEngineContext } from "@/engine";

import type { Mount } from '@diffusionstudio/reconciler';
import type { EditWriter } from '@/projects/edits';

const MIN_CANVAS_HEIGHT = 200;
/** The canvas keeps at least this much when a panel is dragged wider. */
const MIN_CANVAS_WIDTH = 320;

export function EditorPage() {
  const { uiVisible, timelineMinimized, timelineHeight, setTimelineHeight } = useLayout();
  const { isDesktop, isFullscreen } = useEditorApi();
  const [resizing, setResizing] = createSignal(false);
  const project = useProject();
  const world = useWorld();
  const engine = useEngineContext();

  // Everything below holds the folder's path — the watcher, the library, the
  // writer — and is torn down with the editor.
  createEffect(() => {
    const dir = project.dir();
    if (!dir) return;

    let mounted: Mount | undefined;
    let mountedCode: string | undefined;
    let writer: EditWriter | undefined;
    let unlisten: (() => void) | undefined;
    let disposed = false;
    let generation = 0;

    // The library first: a mounted project's `src` values name its assets.
    const library = attachLibrary(world, dir);
    // The project's own settings (package.json `diffusion`), next to the scene.
    const config = attachProjectConfig(world, dir);

    const unmount = (): void => {
      // Before the entities go: what the editor changed is still owed to the
      // file, whatever happens to the scene that showed it.
      unlisten?.();
      unlisten = undefined;
      writer?.dispose();
      writer = undefined;
      mounted?.dispose();
      mounted = undefined;
      mountedCode = undefined;
      // The entries hold the dead mount's signals; the inspector must not.
      setInspectEntries(world, []);
    };

    /** Puts `code` on the stage, unless it is what is there already. */
    const applyBundle = (code: string): void => {
      if (code === mountedCode) return;
      // The old render goes first: there is only one stage per world.
      unmount();
      mounted = mount(code, world);
      mountedCode = code;
      // The `@inspect` variables this mount declared, for the inspector.
      setInspectEntries(world, mounted.inspect);
      // The rendered scene knows which element every entity came from, so
      // from here on an edit in the editor can find its way back.
      writer = createEditWriter(dir, world);
      const editor = getDocumentEditor(world);
      unlisten = editor.onEdit((edit) => writer?.push(edit));
      // A mount comes from the file: edits recorded against the document it
      // replaced cannot be replayed against this one.
      getEditHistory(world).reset();
    };

    const loadProject = async (): Promise<void> => {
      const current = ++generation;
      const compiling = compileProject(dir);
      const loading = library.load();

      // First open only: the bundle the last session mounted, straight from
      // the app's database, goes on the stage while the compile chews
      // through the sources — unless the compile wins the race outright. A
      // bundle the sources have outgrown can fail against today's assets;
      // the compile that is already running replaces it either way.
      if (current === 1) {
        // Neither arm may reject: the loser would be an unhandled rejection,
        // and the compile's real failure is dealt with below.
        const cached = await Promise.race([
          Promise.all([loadProjectBundle(untrack(project.id)), loading])
            .then(([code]) => code, () => null),
          compiling.then(() => null, () => null),
        ]);
        if (disposed || current !== generation) return;
        if (cached && mountedCode === undefined) {
          try {
            applyBundle(cached);
          } catch {
            // The compile lands next, with a toast of its own if it must.
          }
        }
      }

      const [result] = await Promise.all([compiling, loading]);
      if (disposed || current !== generation) return;

      // A broken edit keeps the last good render on the canvas.
      if (!result.ok) {
        console.error('[projects] compile failed:', result.error);
        toast.error('Project failed to compile', { description: result.error });
        return;
      }

      try {
        applyBundle(result.code);
        // What an export renders a second time, and the next open's head
        // start (see `rememberProjectBundle`) — recorded only once it has
        // actually mounted, so the record never runs ahead of the canvas.
        rememberProjectBundle(untrack(project.id), result.code).catch((error) =>
          console.error('[projects] could not save the bundle', error));
      } catch (error) {
        console.error('[projects] render failed:', error);
        toast.error('Project failed to render', { description: (error as Error).message });
      }
    };

    const load = (): void => {
      loadProject().catch((error) => {
        console.error('[projects] load failed:', error);
        toast.error('Project failed to load', { description: (error as Error).message });
      });
    };

    load();
    void loadProjectNotes(dir);

    // Cutcrow: an image an agent made gets a scene of its own beside the others. Given a moment
    // first, for the library to take the file in and for the agent's own JSX to land: an image
    // it already used somewhere is left where it put it.
    const pendingImages = new Set<string>();
    let imageTimer: ReturnType<typeof setTimeout> | undefined;
    const placeImages = async (): Promise<void> => {
      const paths = [...pendingImages];
      pendingImages.clear();
      const placed: Entity[] = [];
      for (const path of paths) {
        // By its path, or through the library's resolver: the library keeps one entry per
        // content, so an image saved twice under two names is found under the first.
        const find = async () => {
          const lib = world.get(Library);
          const found = lib?.get(path) ?? lib?.bySource(`assets/${path}`);
          if (found) return found;
          // Only an entry the library really holds: a stand-in it makes up for a stray path
          // would leave the scene with an image it can't show.
          const resolved = await lib?.resolve(path).catch(() => undefined);
          return resolved && lib?.get(resolved.path) ? resolved : undefined;
        };
        let asset = await find();
        for (let tries = 0; !asset && tries < 20 && !disposed; tries++) {
          await new Promise((resolve) => setTimeout(resolve, 500));
          asset = await find();
        }
        if (disposed || !asset || asset.type !== 'IMAGE') continue;
        const used = [...world.query(AssetId)].some(
          (entity) => entity.get(AssetId)?.value === asset!.id || authoredElement(entity)?.props.src === asset!.path,
        );
        if (used) continue;
        const name = (asset.path.split('/').pop() ?? 'Image').replace(/\.[^.]+$/, '');
        const scene = insertImageSceneBeside(world, asset, name);
        if (scene) placed.push(scene);
      }
      const last = placed[placed.length - 1];
      if (last) {
        toast(placed.length === 1 ? 'New scene for the agent\'s image' : `${placed.length} new scenes for the agent's images`, {
          description: 'Beside your other scenes.',
          action: { label: 'Show', onClick: () => showScene(world, last) },
        });
      }
    };
    const stopImages = mainBridge.handle(MAIN_CHANNELS.PROJECTS_IMAGE_ADDED, (event) => {
      if (event.dir !== dir) return;
      pendingImages.add(event.path);
      clearTimeout(imageTimer);
      imageTimer = setTimeout(() => void placeImages(), 2500);
    });

    // A burst arrives as the whole set of files it touched, so a checkout that
    // rewrites the library and the sources at once reloads both — reading only
    // the last path of a burst would answer for one of them and drop the rest.
    const unwatch = watchProject(dir, (paths) => {
      const changed = paths.filter((path) => !isCacheFile(path));
      if (changed.some(isLibraryFile)) library.load();
      // The flags: an agent (or a hand edit) changed them on disk.
      if (changed.includes("flags.json")) void loadProjectNotes(dir);

      const source = changed.filter((path) => !isLibraryFile(path));
      if (!source.length) return;
      // package.json is the config and the record (`main`, `displayName`)
      // in one, so a hand edit to it reloads both; the app's own config
      // writes never reach here (main keeps them from the watcher).
      if (source.some(isProjectConfigFile)) {
        config.load();
        project.refresh();
      }
      load();
    });

    onCleanup(() => {
      disposed = true;
      captureProjectCover(dir, engine.snapshot());
      refreshProject(dir);
      unwatch();
      unmount();
      config.dispose();
      library.dispose();
      clearProjectNotes();
      clearTimeout(imageTimer);
      stopImages();
    });
  });

  // ⇧M drops a flag at the playhead for the agent, as the timeline's flag button does.
  const flagKey = (event: KeyboardEvent) => {
    if (!event.shiftKey || event.metaKey || event.ctrlKey || event.altKey || event.key.toLowerCase() !== "m") return;
    if (isInputTarget(event)) return;
    event.preventDefault();
    void addFlagAtPlayhead(world);
  };
  onMount(() => window.addEventListener("keydown", flagKey));
  onCleanup(() => window.removeEventListener("keydown", flagKey));

  // The left column follows the sidebar's tab (264 px on Media, 340 px on
  // Chat) and animates between the two — except on load, where the stored
  // tab is read before first paint and the transition only comes on after
  // the first frame. Toggling `uiVisible` changes the track count, which
  // Chromium does not interpolate, so that still snaps as before.
  const [animateColumns, setAnimateColumns] = createSignal(false);
  onMount(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    requestAnimationFrame(() => requestAnimationFrame(() => setAnimateColumns(true)));
  });

  const timelineStyles = createMemo(() => {
    if (!uiVisible()) return;

    const height = timelineMinimized() ? RULER_HEIGHT : timelineHeight();

    return {
      'grid-template-columns': `${leftSidebarWidth()}px 1px 1fr 1px ${inspectorWidth()}px`,
      'grid-template-rows': `1fr 1px ${height}px`,
      ...(animateColumns() && !panelDrag() ? { transition: 'grid-template-columns 200ms ease-out' } : {}),
    };
  });

  // Cutcrow: the side panels resize by their edges, like the timeline by its top. Double-click
  // puts one back to its default width.
  const [panelDrag, setPanelDrag] = createSignal<'left' | 'inspector' | null>(null);
  const handlePanelResize = (panel: 'left' | 'inspector') => (e: PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const start = panel === 'left' ? leftSidebarWidth() : inspectorWidth();
    const other = () => (panel === 'left' ? inspectorWidth() : leftSidebarWidth());
    setPanelDrag(panel);
    document.body.style.cursor = 'ew-resize';

    const handleMove = (ev: PointerEvent) => {
      const delta = panel === 'left' ? ev.clientX - startX : startX - ev.clientX;
      const room = window.innerWidth - other() - MIN_CANVAS_WIDTH - 2;
      setPanelWidth(panel, Math.min(room, start + delta));
    };
    const handleEnd = () => {
      setPanelDrag(null);
      document.body.style.cursor = '';
      document.removeEventListener('pointermove', handleMove);
      document.removeEventListener('pointerup', handleEnd);
    };
    document.addEventListener('pointermove', handleMove);
    document.addEventListener('pointerup', handleEnd);
  };
  const PanelEdge = (props: { panel: 'left' | 'inspector' }) => (
    <div class="bg-border-strong relative">
      <div
        class="absolute inset-y-0 -left-[3px] z-20 w-[7px] cursor-ew-resize group"
        onPointerDown={handlePanelResize(props.panel)}
        onDblClick={() => setPanelWidth(props.panel, null)}
        title="Drag to resize · double-click to reset"
      >
        <div
          class="absolute inset-y-0 left-[3px] w-px transition-colors group-hover:bg-primary"
          classList={{ 'bg-primary': panelDrag() === props.panel }}
        />
      </div>
    </div>
  );

  const handleResizeStart = (e: PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startY = e.clientY;
    const startHeight = timelineHeight();
    setResizing(true);

    const handleMove = (ev: PointerEvent) => {
      const deltaY = startY - ev.clientY;
      const maxHeight = Math.max(
        MIN_TIMELINE_HEIGHT,
        window.innerHeight - MIN_CANVAS_HEIGHT - 1,
      );
      const next = Math.max(MIN_TIMELINE_HEIGHT, Math.min(maxHeight, startHeight + deltaY));
      setTimelineHeight(next);
    };

    const handleEnd = () => {
      setResizing(false);
      document.removeEventListener('pointermove', handleMove);
      document.removeEventListener('pointerup', handleEnd);
    };

    document.addEventListener('pointermove', handleMove);
    document.addEventListener('pointerup', handleEnd);
  };

  return (
    <div
      class="bg-sidebar h-screen w-full overflow-hidden grid pt-(--titlebar-height)"
      classList={{
        'grid-cols-[1fr]': !uiVisible(),
        'grid-rows-[1fr]': !uiVisible(),
      }}
      style={timelineStyles()}
    >
      <EditorTitleBar leftWidth={leftSidebarWidth() + 1} controlsWidth={inspectorWidth() + 1} />
      <Show when={isDesktop && !hasTitleBar() && !isFullscreen()}>
        <div class="fixed top-0 left-0 right-0 h-10 z-20" style="-webkit-app-region: drag;" />
      </Show>
      <Show when={uiVisible()}>
        <SidebarLeft />
        <PanelEdge panel="left" />
      </Show>
      <Canvas />
      <Show when={uiVisible()}>
        <PanelEdge panel="inspector" />
        <Inspector />
      </Show>
      <Show when={uiVisible()}>
        <div class="col-span-full bg-border-strong relative">
          <Show when={!timelineMinimized()}>
            <div
              class="absolute left-0 right-0 -top-px h-0.75 z-10 cursor-ns-resize group"
              onPointerDown={handleResizeStart}
            >
              <div
                class="absolute left-0 right-0 top-px h-px transition-colors group-hover:bg-primary"
                classList={{ 'bg-primary': resizing() }}
              />
            </div>
          </Show>
        </div>
      </Show>
      <Show when={uiVisible()}>
        <Layers />
        <div class="bg-border-strong" />
      </Show>
      <Show when={uiVisible()}>
        <Timeline />
      </Show>
      <Show when={uiVisible()}>
        <div class="bg-border-strong" />
        <Show when={!timelineMinimized()}>
          <Soundboard />
        </Show>
      </Show>
      {/* The Windows title bar stays up with the UI hidden and offers the same. */}
      <Show when={!uiVisible() && !hasTitleBar()}>
        <FloatingProjectHeader />
      </Show>
    </div>
  );
}
