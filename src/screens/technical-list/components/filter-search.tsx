import { Cancel01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { createMemo, createSignal, createUniqueId, For, Show } from "solid-js";

import { IconButton } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { HugeiconsIcon } from "@/components/ui/hugeicons-icon";
import { t } from "@/utils/i18n-page";

import {
  activeTokens,
  applySearchToken,
  searchSuggestions,
  type ActiveToken,
  type SearchSuggestion,
} from "../search-tokens";
import { useSidebar } from "../sidebar-store";

const iconProps = { strokeWidth: 1.6 } as const;

const suggestionDescription = (suggestion: SearchSuggestion) => {
  const description =
    suggestion.kind === "type"
      ? t("technical_list.side_panel.token_type", [suggestion.value])
      : t(`technical_list.side_panel.token_${suggestion.kind}_${suggestion.value}`);
  return suggestion.exclude
    ? t("technical_list.side_panel.token_exclude", [description])
    : description;
};

export const FilterSearch = () => {
  const sidebar = useSidebar();
  const listboxId = createUniqueId();
  let input: HTMLInputElement | undefined;
  const [activeIndex, setActiveIndex] = createSignal(0);
  const [open, setOpen] = createSignal(false);
  const searchTerm = () => sidebar.filters().searchTerm;
  const lastWord = () => searchTerm().slice(searchTerm().lastIndexOf(" ") + 1);
  const tokens = createMemo(() => activeTokens(sidebar.filters()));
  const suggestions = createMemo(() =>
    open() ? searchSuggestions(lastWord(), sidebar.fieldTypes()) : [],
  );
  const optionId = (index: number) => `${listboxId}-${index}`;

  const commit = (word: string) => {
    const current = sidebar.filters();
    const next = applySearchToken(current, word, sidebar.fieldTypes());
    if (!next) return false;
    const rest = searchTerm().slice(0, searchTerm().lastIndexOf(" ") + 1);
    sidebar.setFilters({ ...next, searchTerm: rest, showOutside: current.showOutside });
    if (next.showOutside && !current.showOutside) void sidebar.showOutsideFields(true);
    setActiveIndex(0);
    return true;
  };

  const remove = (token: ActiveToken) => {
    sidebar.setFilters((current) => ({ ...current, ...token.reset }));
    input?.focus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const count = suggestions().length;
    if (event.key === "ArrowDown" && count) {
      setActiveIndex((activeIndex() + 1) % count);
    } else if (event.key === "ArrowUp" && count) {
      setActiveIndex((activeIndex() - 1 + count) % count);
    } else if ((event.key === "Enter" || event.key === "Tab") && count) {
      commit(suggestions()[activeIndex()]!.token);
    } else if (event.key === "Enter" || event.key === " ") {
      if (!commit(lastWord())) return;
    } else if (event.key === "Backspace" && !searchTerm() && tokens().length) {
      remove(tokens().at(-1)!);
    } else if (event.key === "Escape" && count) {
      // Escape closes the suggestions only, not the panel.
      event.stopPropagation();
      setOpen(false);
    } else {
      return;
    }
    event.preventDefault();
  };

  return (
    <div class="relative">
      <div
        class="input h-auto min-h-control w-full flex-wrap gap-1 py-1 pe-8 text-xs input-sm"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) {
            event.preventDefault();
            input?.focus();
          }
        }}
      >
        <HugeiconsIcon icon={Search01Icon} size={14} {...iconProps} class="shrink-0 text-ink-3" />
        <For each={tokens()}>
          {(token) => (
            <button
              type="button"
              class="ot-chip cursor-pointer"
              data-tone={token.exclude ? "error" : "primary"}
              aria-label={t("technical_list.side_panel.remove_filter", [token.token])}
              title={t("technical_list.side_panel.remove_filter", [token.token])}
              onClick={() => remove(token)}
            >
              {token.token}
              <HugeiconsIcon icon={Cancel01Icon} size={10} {...iconProps} />
            </button>
          )}
        </For>
        <input
          ref={(el) => (input = el)}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={suggestions().length > 0}
          aria-controls={listboxId}
          aria-activedescendant={suggestions().length ? optionId(activeIndex()) : undefined}
          placeholder={tokens().length ? undefined : t("technical_list.side_panel.search_hint")}
          aria-label={t("technical_list.side_panel.search_placeholder")}
          autocomplete="off"
          spellcheck={false}
          class="w-auto min-w-24 flex-1"
          value={searchTerm()}
          onInput={(event) => {
            sidebar.setFilter("searchTerm", event.currentTarget.value);
            setActiveIndex(0);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
        />
      </div>
      <Show when={searchTerm() || tokens().length}>
        <IconButton
          variant="ghost"
          size="xs"
          label={t("technical_list.side_panel.clear_search")}
          class="absolute inset-e-1.5 top-1/2 -translate-y-1/2 text-ink-3"
          icon={<HugeiconsIcon icon={Cancel01Icon} size={12} {...iconProps} />}
          onClick={() => {
            sidebar.resetFilters();
            input?.focus();
          }}
        />
      </Show>
      <div
        id={listboxId}
        role="listbox"
        aria-label={t("technical_list.side_panel.suggestions_label")}
        hidden={suggestions().length === 0}
        class="absolute inset-x-0 top-full z-10 mt-1 rounded-field border border-solid border-line bg-surface p-1 shadow-overlay"
      >
        <For each={suggestions()}>
          {(suggestion, index) => (
            <div
              id={optionId(index())}
              role="option"
              aria-selected={index() === activeIndex()}
              class={cx(
                "flex cursor-pointer items-center justify-between gap-2 rounded-sm px-2 py-1 text-xs",
                index() === activeIndex() ? "bg-primary-soft text-ink" : "text-ink-2",
              )}
              // Keeps the focus in the search box.
              onMouseDown={(event) => {
                event.preventDefault();
                commit(suggestion.token);
              }}
            >
              <code class="font-mono">{suggestion.token}</code>
              <span class="truncate text-ink-3">{suggestionDescription(suggestion)}</span>
            </div>
          )}
        </For>
        <p class="m-0 mt-1 border-t border-solid border-line-soft px-2 pt-1 text-ui text-ink-3">
          {t("technical_list.side_panel.suggestion_hint")}
        </p>
      </div>
    </div>
  );
};
