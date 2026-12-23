import { createSignal, createUniqueId, Show, type JSX } from "solid-js";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { LinksEditor } from "@/screens/options/components/links-editor";
import { TaskIdText } from "@/screens/options/components/task-id-text";
import { favoritesService } from "@/services/favorites-service";
import { t } from "@/services/i18n-service";
import type { Favorite } from "@/types";
import { isUrlOrEmpty } from "@/utils/constants";
import { favoriteLabel } from "@/utils/favorites";

const Section = (props: { title: string; description: JSX.Element; children: JSX.Element }) => (
  <section class="flex flex-col gap-3 border-line-soft not-first:border-t not-first:pt-4">
    <header>
      <h4 class="text-body font-medium text-ink">{props.title}</h4>
      <p class="text-note text-pretty text-ink-3">{props.description}</p>
    </header>
    {props.children}
  </section>
);

const TaskLinkForm = (props: { favorite: Favorite }) => {
  const id = createUniqueId();
  const savedLink = () => props.favorite.taskLink ?? "";
  const [draft, setDraft] = createSignal(savedLink());
  const [hasError, setHasError] = createSignal(false);

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    const taskLink = draft().trim();
    if (!isUrlOrEmpty(taskLink)) {
      setHasError(true);
      return;
    }
    await favoritesService.setProjectTaskUrl(props.favorite.name, taskLink);
    setDraft(taskLink);
  };

  return (
    <form class="flex flex-col gap-1" onSubmit={handleSubmit}>
      <label class="text-note font-medium text-ink-2" for={id}>
        {t("options.settings.task_link_label")}
      </label>
      <div class="flex gap-2">
        <Input
          id={id}
          size="sm"
          class="min-w-0 flex-1"
          color={hasError() ? "error" : undefined}
          aria-invalid={hasError()}
          aria-describedby={hasError() ? `${id}-error` : undefined}
          placeholder={t("options.favorites.task_link_placeholder")}
          spellcheck={false}
          value={draft()}
          onInput={(event) => {
            setDraft(event.currentTarget.value);
            setHasError(false);
          }}
        />
        <Button type="submit" size="sm" color="primary" disabled={draft().trim() === savedLink()}>
          {t("common.save")}
        </Button>
      </div>
      <Show when={hasError()}>
        <p id={`${id}-error`} class="text-note text-error-ink" role="alert">
          {t("options.favorites.link_incorrect")}
        </p>
      </Show>
    </form>
  );
};

export const FavoriteLinksModal = (props: { favorite: Favorite; onClose: () => void }) => (
  <Modal
    open
    size="xl"
    onClose={props.onClose}
    title={t("options.links.project_title", [favoriteLabel(props.favorite)])}
  >
    <div class="mt-4 flex flex-col gap-4">
      <Section
        title={t("options.links.branches_section")}
        description={<TaskIdText text={t("options.links.branches_desc")} />}
      >
        <TaskLinkForm favorite={props.favorite} />
      </Section>
      <Section
        title={t("options.links.popup_section")}
        description={t("options.links.project_desc")}
      >
        <LinksEditor
          links={props.favorite.links ?? []}
          onChange={(links) => favoritesService.setProjectLinks(props.favorite.name, links)}
        />
      </Section>
    </div>
  </Modal>
);
