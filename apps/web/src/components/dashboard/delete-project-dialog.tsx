/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Show, createSignal } from "solid-js";
import { toast } from "somoto";
import { trashProject } from "./shared";
import { TRASH_UNAVAILABLE } from "@desktop/main-channels";

import type { ProjectInfo } from "@/projects";


type DeleteProjectDialogProps = {
  /** The projects being deleted; empty while the dialog is closed. */
  projects: ProjectInfo[];
  /** Asked for whenever the dialog should close, confirmed or not. */
  onClose(): void;
  /** The projects are gone (in the Trash, or deleted) — for the list that showed them to catch up. */
  onDeleted(projects: ProjectInfo[]): void;
};

/**
 * The confirmation a deletion of projects goes through. The view holds which
 * projects are pending and renders this on them; the delete itself, and being
 * unclosable while it runs, are the dialog's own.
 */
export function DeleteProjectDialog(props: DeleteProjectDialogProps) {
  const [deleting, setDeleting] = createSignal(false);
  // Projects the Trash refused (their drive has none): offered for permanent deletion instead.
  const [noTrash, setNoTrash] = createSignal<ProjectInfo[]>([]);
  const multiple = () => props.projects.length > 1;
  const close = () => {
    setNoTrash([]);
    props.onClose();
  };

  const run = async (projects: ProjectInfo[], permanent: boolean) => {
    if (projects.length === 0 || deleting()) return;

    setDeleting(true);
    const deleted: ProjectInfo[] = [];
    const refused: ProjectInfo[] = [];
    try {
      for (const project of projects) {
        try {
          await trashProject(project, permanent);
          deleted.push(project);
        } catch (e) {
          if (!permanent && (e as Error).message.includes(TRASH_UNAVAILABLE)) refused.push(project);
          else throw e;
        }
      }
    } catch (e) {
      toast.error("Failed to delete project", {
        description: (e as Error).message,
      });
    } finally {
      if (deleted.length > 0) props.onDeleted(deleted);
      setDeleting(false);
      if (refused.length > 0) setNoTrash(refused);
      else close();
    }
  };

  const description = () => {
    const refused = noTrash();
    if (refused.length > 0) {
      const what = refused.length > 1 ? `${refused.length} of these projects are` : `"${refused[0]!.displayName}" is`;
      return `${what} on a drive without a Trash, so ${refused.length > 1 ? "they" : "it"} can't be moved there. Delete permanently instead? This can't be undone.`;
    }
    return multiple()
      ? `${props.projects.length} projects will be moved to the Trash. You can restore them from there until the Trash is emptied.`
      : `"${props.projects[0]?.displayName ?? ""}" will be moved to the Trash. You can restore it from there until the Trash is emptied.`;
  };

  return (
    <AlertDialog
      open={props.projects.length > 0}
      onOpenChange={(open) => {
        if (!open && !deleting()) close();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {noTrash().length > 0 ? "Can't move to the Trash" : multiple() ? `Delete ${props.projects.length} projects` : "Delete project"}
          </AlertDialogTitle>
          <AlertDialogDescription>{description()}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button variant="secondary" disabled={deleting()} onClick={close}>
            Cancel
          </Button>
          <Show
            when={noTrash().length > 0}
            fallback={
              <Button variant="destructive" disabled={deleting()} onClick={() => void run(props.projects, false)}>
                {deleting() ? "Deleting..." : "Delete"}
              </Button>
            }
          >
            <Button variant="destructive" disabled={deleting()} onClick={() => void run(noTrash(), true)}>
              {deleting() ? "Deleting..." : "Delete permanently"}
            </Button>
          </Show>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
