import {
  Cancel01Icon,
  Delete02Icon,
  DragDropVerticalIcon,
  FloppyDiskIcon,
  PencilEdit01Icon,
  PlusSignIcon,
} from "@hugeicons/core-free-icons";
import { createSignal, createUniqueId, For, onCleanup, onMount, Show } from "solid-js";

import { Button } from "@/components/ui/button";
import { confirm } from "@/components/ui/confirm-dialog";
import { HugeiconsIcon } from "@/components/ui/hugeicons-icon";
import { Input } from "@/components/ui/input";
import { ToolButton } from "@/components/ui/tool-button";
import { t } from "@/services/i18n-service";
import type { CustomLink } from "@/types";
import { isHttpUrl } from "@/utils/custom-links";
import { createSortableList, reorderArray } from "@/utils/drag-drop";

const createLinkDraft = (link?: CustomLink) => {
  const [name, setName] = createSignal(link?.name ?? "");
  const [url, setUrl] = createSignal(link?.url ?? "");
  const [hasError, setHasError] = createSignal(false);

  return {
    name,
    setName,
    url,
    setUrl: (value: string) => {
      setUrl(value);
      setHasError(false);
    },
    hasError,
    isComplete: () => name().trim() !== "" && url().trim() !== "",
    validate: (): CustomLink | undefined => {
      const edited = { name: name().trim(), url: url().trim() };
      if (isHttpUrl(edited.url)) return edited;
      setHasError(true);
      return undefined;
    },
  };
};

type LinkDraft = ReturnType<typeof createLinkDraft>;

const UrlInput = (props: { draft: LinkDraft; id: string; label?: string }) => (
  <Input
    id={props.id}
    size="sm"
    fullWidth
    color={props.draft.hasError() ? "error" : undefined}
    aria-label={props.label}
    aria-invalid={props.draft.hasError()}
    aria-describedby={props.draft.hasError() ? `${props.id}-error` : undefined}
    placeholder="https://"
    spellcheck={false}
    value={props.draft.url()}
    onInput={(event) => props.draft.setUrl(event.currentTarget.value)}
  />
);

const UrlError = (props: { draft: LinkDraft; id: string }) => (
  <Show when={props.draft.hasError()}>
    <p id={`${props.id}-error`} class="text-note text-error-ink" role="alert">
      {t("options.favorites.link_incorrect")}
    </p>
  </Show>
);

const AddLinkForm = (props: { disabled: boolean; onSubmit: (link: CustomLink) => void }) => {
  const id = createUniqueId();
  const draft = createLinkDraft();
  let nameInput!: HTMLInputElement;

  const handleSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    const link = draft.validate();
    if (!link) return;
    props.onSubmit(link);
    draft.setName("");
    draft.setUrl("");
    nameInput.focus();
  };

  return (
    <form onSubmit={handleSubmit}>
      <fieldset
        disabled={props.disabled}
        class="flex flex-col gap-1.5"
        classList={{ "opacity-50": props.disabled }}
      >
        <div class="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div class="flex min-w-0 flex-col gap-1 sm:flex-1">
            <label class="text-note font-medium text-ink-2" for={`${id}-name`}>
              {t("options.links.name")}
            </label>
            <Input
              ref={(el) => (nameInput = el)}
              id={`${id}-name`}
              size="sm"
              fullWidth
              value={draft.name()}
              onInput={(event) => draft.setName(event.currentTarget.value)}
            />
          </div>
          <div class="flex min-w-0 flex-col gap-1 sm:flex-2">
            <label class="text-note font-medium text-ink-2" for={id}>
              {t("options.links.url")}
            </label>
            <UrlInput id={id} draft={draft} />
          </div>
          <Button type="submit" size="sm" color="primary" disabled={!draft.isComplete()}>
            <HugeiconsIcon icon={PlusSignIcon} size={14} strokeWidth={2} />
            {t("options.links.add")}
          </Button>
        </div>
        <UrlError id={id} draft={draft} />
      </fieldset>
    </form>
  );
};

const EditLinkForm = (props: {
  link: CustomLink;
  onSubmit: (link: CustomLink) => void;
  onCancel: () => void;
}) => {
  const id = createUniqueId();
  const draft = createLinkDraft(props.link);

  const handleSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    const link = draft.validate();
    if (link) props.onSubmit(link);
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    // Escape would also close the dialog around the list.
    event.preventDefault();
    props.onCancel();
  };

  return (
    <form
      class="flex min-w-0 flex-1 flex-col gap-1"
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
    >
      <div class="flex items-center gap-2">
        <div class="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row">
          <div class="min-w-0 sm:flex-1">
            <Input
              ref={(el) => queueMicrotask(() => el.focus())}
              size="sm"
              fullWidth
              aria-label={t("options.links.name")}
              value={draft.name()}
              onInput={(event) => draft.setName(event.currentTarget.value)}
            />
          </div>
          <div class="min-w-0 sm:flex-2">
            <UrlInput id={id} draft={draft} label={t("options.links.url")} />
          </div>
        </div>
        <div class="flex flex-none items-center gap-2">
          <ToolButton
            type="submit"
            size="sm"
            label={t("common.save")}
            icon={<HugeiconsIcon icon={FloppyDiskIcon} size={15} strokeWidth={1.8} />}
            disabled={!draft.isComplete()}
          />
          <ToolButton
            size="sm"
            label={t("common.cancel")}
            icon={<HugeiconsIcon icon={Cancel01Icon} size={15} strokeWidth={1.8} />}
            onClick={() => props.onCancel()}
          />
        </div>
      </div>
      <UrlError id={id} draft={draft} />
    </form>
  );
};

export const LinksEditor = (props: {
  links: CustomLink[];
  onChange: (links: CustomLink[]) => Promise<void>;
}) => {
  const [editedIndex, setEditedIndex] = createSignal<number>();
  const handles: HTMLButtonElement[] = [];

  const isEditing = () => editedIndex() !== undefined;

  const save = (links: CustomLink[]) => {
    setEditedIndex(undefined);
    return props.onChange(links);
  };

  const sortable = createSortableList({
    type: "custom-link",
    onReorder: (from, to, position) => {
      if (!isEditing()) void save(reorderArray(props.links, from, to, position));
    },
  });

  const remove = async (index: number) => {
    const confirmed = await confirm({
      title: t("options.links.delete_title"),
      message: t("options.links.delete_desc", [props.links[index].name]),
      confirmText: t("common.delete"),
      variant: "danger",
    });
    if (confirmed) await save(props.links.filter((_, i) => i !== index));
  };

  // Each change recreates the rows, which drops the keyboard focus.
  const focusHandle = (index: number) => requestAnimationFrame(() => handles[index]?.focus());

  const move = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= props.links.length) return;
    await save(reorderArray(props.links, index, target, direction < 0 ? "before" : "after"));
    focusHandle(target);
  };

  const saveEdited = async (index: number, edited: CustomLink) => {
    await save(props.links.map((other, i) => (i === index ? edited : other)));
    focusHandle(index);
  };

  const cancelEditing = (index: number) => {
    setEditedIndex(undefined);
    focusHandle(index);
  };

  const handleKeyDown = (event: KeyboardEvent, index: number) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    void move(index, event.key === "ArrowUp" ? -1 : 1);
  };

  return (
    <div class="flex flex-col gap-3">
      <Show when={props.links.length > 0}>
        <ul class="overflow-hidden rounded-field border border-line">
          <For each={props.links}>
            {(link, index) => {
              let row: HTMLLIElement | undefined;
              let handle: HTMLButtonElement | undefined;
              const item = sortable.useItem(index);
              onMount(() => {
                if (!row || !handle) return;
                handles[index()] = handle;
                onCleanup(item.attach(row, handle));
              });
              const dropEdge = () => {
                const target = sortable.dropTarget();
                return target?.index === index() ? target.edge : undefined;
              };

              return (
                <li
                  ref={(el) => (row = el)}
                  class="relative border-line-soft bg-surface not-first:border-t"
                  classList={{
                    "opacity-40": item.isDragging(),
                    "opacity-50": isEditing() && editedIndex() !== index(),
                  }}
                >
                  <div class="flex min-h-row items-center gap-2 px-2.5 py-1.5">
                    <button
                      ref={(el) => (handle = el)}
                      type="button"
                      class="grid h-target-sm w-4.5 flex-none cursor-grab place-items-center rounded-tight text-ink-4 hover:text-ink active:cursor-grabbing"
                      aria-label={t("options.favorites_list.reorder", [link.name])}
                      title={t("options.favorites_list.reorder", [link.name])}
                      disabled={isEditing()}
                      onKeyDown={(event) => handleKeyDown(event, index())}
                    >
                      <HugeiconsIcon icon={DragDropVerticalIcon} size={14} strokeWidth={2} />
                    </button>
                    <Show
                      when={editedIndex() === index()}
                      fallback={
                        <>
                          <span class="flex min-w-0 flex-1 flex-col">
                            <span class="truncate text-body font-medium text-ink">{link.name}</span>
                            <span class="truncate font-mono text-meta text-ink-3" title={link.url}>
                              {link.url}
                            </span>
                          </span>
                          <ToolButton
                            size="sm"
                            label={t("options.links.edit_item", [link.name])}
                            icon={
                              <HugeiconsIcon icon={PencilEdit01Icon} size={15} strokeWidth={1.8} />
                            }
                            disabled={isEditing()}
                            onClick={() => setEditedIndex(index())}
                          />
                          <ToolButton
                            size="sm"
                            tone="error"
                            label={t("options.links.delete_item", [link.name])}
                            icon={<HugeiconsIcon icon={Delete02Icon} size={15} strokeWidth={1.8} />}
                            disabled={isEditing()}
                            onClick={() => remove(index())}
                          />
                        </>
                      }
                    >
                      <EditLinkForm
                        link={link}
                        onSubmit={(edited) => saveEdited(index(), edited)}
                        onCancel={() => cancelEditing(index())}
                      />
                    </Show>
                  </div>
                  <Show when={dropEdge()}>
                    {(edge) => (
                      <div
                        class="absolute inset-x-0 h-0.5 bg-accent"
                        classList={{ "top-0": edge() === "top", "bottom-0": edge() === "bottom" }}
                      />
                    )}
                  </Show>
                </li>
              );
            }}
          </For>
        </ul>
      </Show>
      <AddLinkForm disabled={isEditing()} onSubmit={(link) => save([...props.links, link])} />
    </div>
  );
};
