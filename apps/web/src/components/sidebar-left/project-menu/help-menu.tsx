/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuGroup,
} from "@/components/ui/dropdown-menu";
import { CUTCROW_LINKS } from "@/lib/brand";

export function HelpMenu() {
  return (
    <>
      <DropdownMenuGroup>
        <DropdownMenuItem as="a" href={CUTCROW_LINKS.updates} target="_blank">
          What’s new
        </DropdownMenuItem>
        <DropdownMenuItem as="a" href={CUTCROW_LINKS.help} target="_blank">
          Help and guides
        </DropdownMenuItem>
      </DropdownMenuGroup>

      <DropdownMenuSeparator />

      <DropdownMenuGroup>
        <DropdownMenuItem as="a" href={CUTCROW_LINKS.support} target="_blank">
          Report issue
        </DropdownMenuItem>
        <DropdownMenuItem as="a" href={CUTCROW_LINKS.support} target="_blank">
          Contact support
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </>
  );
}
