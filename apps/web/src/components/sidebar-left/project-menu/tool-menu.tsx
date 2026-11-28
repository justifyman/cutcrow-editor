/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { CLOUD_AI } from "@/lib/cloud";
import { Show } from "solid-js";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuGroup,
} from "@/components/ui/dropdown-menu";
import { usePromptInput } from "@/context/prompt-input";
import { useWorld } from "@diffusionstudio/koota-solid";
import { Tool, ToolType } from "@diffusionstudio/runtime";

export function ToolMenu() {
  const { setPromptInputOpen } = usePromptInput();
  const world = useWorld();
  const setTool = (value: ToolType) => world.set(Tool, { value });

  return (
    <>
      <Show when={CLOUD_AI}>
        <DropdownMenuGroup>
          <DropdownMenuItem onSelect={() => setPromptInputOpen(true)}>
            Generate with AI...
          </DropdownMenuItem>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />
      </Show>

      <DropdownMenuGroup>
        <DropdownMenuItem onSelect={() => setTool(ToolType.SCENE)}>
          Scene
          <DropdownMenuShortcut action="tool-scene">F</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setTool(ToolType.TEXT)}>
          Text
          <DropdownMenuShortcut action="tool-text">T</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setTool(ToolType.RECT)}>
          Rectangle
          <DropdownMenuShortcut action="tool-rect">R</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setTool(ToolType.ELLIPSE)}>
          Ellipse
          <DropdownMenuShortcut action="tool-ellipse">O</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setTool(ToolType.POLYGON)}>
          Polygon
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setTool(ToolType.BRUSH)}>
          Pen
          <DropdownMenuShortcut>P</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setTool(ToolType.PEN)}>
          Vector pen
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setTool(ToolType.OBJECT_MASK)}>
          Object Mask
          <DropdownMenuShortcut action="tool-object-mask">M</DropdownMenuShortcut>
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </>
  );
}
