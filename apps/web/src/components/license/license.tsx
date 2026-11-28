/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Cutcrow's licence screens (not part of Diffusion Studio's MPL-covered code): the
// screen that locks the app when the trial is over, the trial's card in the dashboard sidebar, and
// Settings → Licence. See lib/license.ts and apps/desktop/src/license.ts.

import { For, Match, Show, Switch, createEffect, createSignal } from "solid-js";
import { toast } from "somoto";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { TextField, TextFieldInput } from "@/components/ui/text-field";
import { DashboardDividedStack, DashboardInfoActionRow, DashboardScrollView, DashboardSurfaceSection } from "@/components/dashboard/shared";
import { LICENSE_GATE_ATTR, closeOpenLayers } from "@/lib/license-guard";
import { PLANS, activateLicense, oneTimePrice, buyLicense, deactivateLicense, entitlement, licenseError, openPurchases } from "@/lib/license";

const KEY_HELP = "Your key is in your Gumroad receipt, and at app.gumroad.com/library. A Cutcrow 2 key works here too.";

/** The two ways to buy, side by side. */
function Plans() {
  return (
    <div class="grid w-full grid-cols-2 gap-2">
      <For each={PLANS}>
        {(plan) => (
          <div class="flex flex-col gap-3 rounded-lg bg-accent p-3">
            <div class="flex flex-col gap-0.5">
              <p class="text-xl font-450 leading-6 text-foreground">
                {plan.price} <span class="text-xs font-normal text-muted-foreground">{plan.per}</span>
              </p>
              <p class="text-xs text-muted-foreground">{plan.note}</p>
            </div>
            <Button variant={plan.plan === "one-time" ? "default" : "secondary"} class="w-full" onClick={() => void buyLicense(plan.plan)}>
              {plan.plan === "one-time" ? "Buy once" : "Subscribe"}
            </Button>
          </div>
        )}
      </For>
    </div>
  );
}

/** A key field and its Activate button. */
export function ActivateForm(props: { onActivated?(): void }) {
  const [key, setKey] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  const submit = async (event?: Event) => {
    event?.preventDefault();
    if (!key().trim() || busy()) return;
    setBusy(true);
    setError(null);
    try {
      await activateLicense(key());
      setKey("");
      toast.success("Cutcrow is activated on this computer. Thank you!");
      props.onActivated?.();
    } catch (thrown) {
      setError(licenseError(thrown));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form class="flex w-full flex-col gap-1.5" onSubmit={submit}>
      <div class="flex w-full items-center gap-2">
        <TextField class="min-w-0 flex-1" value={key()} onChange={setKey}>
          <TextFieldInput
            placeholder="XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX"
            aria-label="Licence key"
            spellcheck={false}
            autocomplete="off"
            class="font-mono text-xs"
          />
        </TextField>
        <Button type="submit" variant="secondary" disabled={busy() || !key().trim()}>
          {busy() ? "Checking…" : "Activate"}
        </Button>
      </div>
      <Show when={error()} fallback={<p class="text-xxs text-muted-foreground">{KEY_HELP}</p>}>
        <p class="text-xxs text-destructive" role="alert">{error()}</p>
      </Show>
    </form>
  );
}

/** Covers the app once the trial is over (or a key stopped working), until a key is activated. */
export function LicenseGate() {
  const lock = () => {
    const now = entitlement();
    return now?.state === "locked" ? now : null;
  };
  const trialOver = () => lock()?.reason.startsWith("Your 7-day trial") ?? false;
  // When the lock comes on, close anything left open behind it and put the cursor in the key field.
  let field: HTMLDivElement | undefined;
  createEffect(() => {
    if (!lock()) return;
    closeOpenLayers();
    queueMicrotask(() => field?.querySelector("input")?.focus());
  });

  return (
    <Show when={lock()}>
      {(now) => (
        // Above every dialog, menu and picker (the font picker is z-[10000]), so nothing opened before the lock shows over it.
        <div ref={field} {...{ [LICENSE_GATE_ATTR]: "" }} class="fixed inset-0 z-[10002] flex items-center justify-center overflow-y-auto bg-background p-6">
          <div class="absolute inset-x-0 top-0 h-10" style="-webkit-app-region: drag;" />
          <div class="flex w-full max-w-100 flex-col items-center gap-5 text-center">
            <Icon name="cutcrow-logo-large" />
            <div class="flex flex-col gap-1.5">
              <h2 class="text-xl font-450 text-foreground">{trialOver() ? "Your free trial has ended" : "Cutcrow needs a licence"}</h2>
              <p class="text-xs text-muted-foreground">
                {trialOver() ? "" : `${now().reason} `}Pick a plan to keep going. Your projects are safe on this computer and open again as soon as Cutcrow is activated.
              </p>
            </div>
            <Plans />
            <div class="flex w-full flex-col gap-2 text-left">
              <p class="text-xs text-foreground">Already bought Cutcrow? Enter your licence key.</p>
              <ActivateForm />
            </div>
          </div>
        </div>
      )}
    </Show>
  );
}

/** The trial's days in the dashboard sidebar, with the way to buy. */
export function LicenseTrialCard(props: { onBuy(): void }) {
  const trial = () => {
    const now = entitlement();
    return now?.state === "trial" ? now : null;
  };

  return (
    <Show when={trial()}>
      {(now) => (
        <div class="flex w-full shrink-0 flex-col gap-3 rounded-md bg-accent p-3">
          <div class="flex w-full flex-col gap-1">
            <p class="text-xs font-450 text-foreground">
              Free trial: {now().daysLeft} {now().daysLeft === 1 ? "day" : "days"} left
            </p>
            <p class="text-xs text-muted-foreground">Everything is unlocked. Then it's $9 a month, or {oneTimePrice()} once.</p>
          </div>
          <Button variant="secondary" class="w-full" onClick={props.onBuy}>
            Buy Cutcrow
          </Button>
        </div>
      )}
    </Show>
  );
}

const PLAN_NAMES = { monthly: "Monthly ($9 a month)", "one-time": "One-time" } as const;

/** Settings → Licence. */
export function DashboardLicenseView() {
  const [removing, setRemoving] = createSignal(false);
  const licensed = () => {
    const now = entitlement();
    return now?.state === "licensed" ? now : null;
  };

  const remove = async () => {
    setRemoving(true);
    try {
      await deactivateLicense();
      toast.success("The licence key was removed from this computer.");
    } catch (thrown) {
      toast.error(licenseError(thrown));
    } finally {
      setRemoving(false);
    }
  };

  return (
    <DashboardScrollView>
      <DashboardSurfaceSection title="Licence">
        <Switch>
          <Match when={licensed()}>
            {(now) => (
              <DashboardDividedStack>
                <DashboardInfoActionRow
                  title="Cutcrow is activated"
                  description={[PLAN_NAMES[now().plan], now().email].filter(Boolean).join(" · ")}
                  action={<span class="font-mono text-xs text-muted-foreground">{now().key}</span>}
                />
                <DashboardInfoActionRow
                  title="Manage your purchase"
                  description={now().plan === "monthly" ? "Cancel the subscription or change its card on Gumroad." : "Your receipt and key are in your Gumroad library."}
                  action={
                    <Button variant="secondary" onClick={() => void openPurchases()}>
                      Open Gumroad
                    </Button>
                  }
                />
                <DashboardInfoActionRow
                  title="Remove from this computer"
                  description="For moving Cutcrow to another computer: a key works on three. Email cutcrow.support@gmail.com if you need one freed up."
                  action={
                    <Button variant="secondary" disabled={removing()} onClick={remove}>
                      Remove key
                    </Button>
                  }
                />
              </DashboardDividedStack>
            )}
          </Match>
          <Match when={entitlement()?.state === "development"}>
            <p class="text-xs text-muted-foreground">
              This is a development build, so nothing is locked. Packaged builds have a 7-day trial, then need a key.
            </p>
            <ActivateForm />
          </Match>
          <Match when={entitlement()}>
            {(now) => (
              <div class="flex flex-col gap-4">
                <p class="text-xs text-muted-foreground">
                  {(() => {
                    const state = now();
                    if (state.state === "trial") return `You're on the free trial, with everything unlocked: ${state.daysLeft} of 7 days left.`;
                    return state.state === "locked" ? state.reason : "";
                  })()}
                </p>
                <Plans />
                <div class="flex flex-col gap-2">
                  <p class="text-xs text-foreground">Already bought Cutcrow? Enter your licence key.</p>
                  <ActivateForm />
                </div>
              </div>
            )}
          </Match>
        </Switch>
      </DashboardSurfaceSection>
    </DashboardScrollView>
  );
}
