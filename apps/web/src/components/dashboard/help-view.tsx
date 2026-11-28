/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { Icon } from "@/components/ui/icon";
import { CUTCROW_LINKS } from "@/lib/brand";

import {
  DashboardDividedStack,
  DashboardScrollView,
  DashboardSurfaceSection,
} from "./shared";

type DashboardHelpExternalRowProps = {
  label: string;
  href: string;
};

function DashboardHelpExternalRow(props: DashboardHelpExternalRowProps) {
  return (
    <div class="flex h-4 w-full items-center gap-4 rounded-md text-xs text-foreground outline-none focus-ring">
      <span class="min-w-0 flex-1 truncate text-left">
        {props.label}
      </span>
      <a href={props.href} target="_blank">
        <Icon name="external-link" class="text-foreground" />
      </a>
    </div>
  );
}

export function DashboardHelpView() {
  return (
    <DashboardScrollView>
      <DashboardSurfaceSection title="Resources">
        <DashboardDividedStack>
          <DashboardHelpExternalRow label="What's new" href={CUTCROW_LINKS.updates} />
          <DashboardHelpExternalRow label="Help and guides" href={CUTCROW_LINKS.help} />
          <DashboardHelpExternalRow label="cutcrow.com" href={CUTCROW_LINKS.site} />
        </DashboardDividedStack>
      </DashboardSurfaceSection>

      <DashboardSurfaceSection title="Support">
        <DashboardDividedStack>
          <DashboardHelpExternalRow label="Report issue" href={CUTCROW_LINKS.support} />
          <DashboardHelpExternalRow label="Contact support" href={CUTCROW_LINKS.support} />
        </DashboardDividedStack>
      </DashboardSurfaceSection>
    </DashboardScrollView>
  );
}
