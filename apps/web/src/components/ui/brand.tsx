/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

import { cx } from "@/lib/cva";

/** "cutcrow." in Bricolage Grotesque ExtraBold, the full stop in the brand orange. Sized by the font size around it. */
export function Wordmark(props: { class?: string }) {
  return (
    <span class={cx("font-brand font-extrabold tracking-[-0.02em]", props.class)} aria-label="Cutcrow">
      cutcrow<span class="text-brand">.</span>
    </span>
  );
}
