import { ArrowRight01Icon, ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { For, Show } from "solid-js";

import { Avatar } from "@/components/ui/avatar";
import { HugeiconsIcon } from "@/components/ui/hugeicons-icon";
import { TabLink } from "@/screens/popup/components/tab-link";
import { t } from "@/services/i18n-service";
import type { CustomLink, Favorite } from "@/types";
import { odooShProjectUrl } from "@/utils/constants";
import { favoriteLabel } from "@/utils/favorites";

const ProjectLinks = (props: { project: string; links: CustomLink[] }) => (
  <div
    role="group"
    aria-label={t("options.links.project_title", [props.project])}
    class="mt-0.5 flex flex-wrap gap-x-2.5"
  >
    <For each={props.links}>
      {(link) => (
        <TabLink
          href={link.url}
          title={link.url}
          class="relative -mx-1 inline-flex max-w-full items-center gap-0.5 rounded-tight px-1 py-0.5 text-note/tight font-medium text-accent-strong transition-colors duration-150 ease-theme hover:bg-accent-soft"
        >
          <span class="truncate">{link.name}</span>
          <HugeiconsIcon
            icon={ArrowUpRight01Icon}
            size={11}
            strokeWidth={2}
            class="flex-none rtl:-scale-x-100"
          />
        </TabLink>
      )}
    </For>
  </div>
);

export const ProjectItem = (props: { favorite: Favorite }) => {
  const label = () => favoriteLabel(props.favorite);

  return (
    <li class="border-line-soft not-first:border-t">
      <div
        class="ot-row group relative has-[[role=group]_a:hover]:bg-transparent"
        data-interactive=""
      >
        <Avatar name={label()} colorKey={props.favorite.name} />
        <div class="flex min-w-0 flex-1 flex-col">
          <TabLink
            href={odooShProjectUrl(props.favorite.name)}
            title={props.favorite.name}
            class="truncate text-body/tight font-medium text-ink outline-none after:absolute after:inset-0 focus-visible:after:outline-(length:--ot-focus-width) focus-visible:after:-outline-offset-(--ot-focus-width) focus-visible:after:outline-accent"
          >
            {label()}
          </TabLink>
          <Show
            when={props.favorite.links?.length}
            fallback={
              <Show when={label() !== props.favorite.name}>
                <span class="mt-0.5 truncate font-mono text-meta/tight text-ink-3">
                  {props.favorite.name}
                </span>
              </Show>
            }
          >
            <ProjectLinks project={label()} links={props.favorite.links!} />
          </Show>
        </div>
        <span class="flex-none -translate-x-0.75 text-ink-3 opacity-0 transition duration-150 ease-theme group-has-focus-visible:translate-x-0 group-has-focus-visible:opacity-100 group-[:hover:not(:has([role=group]_a:hover))]:translate-x-0 group-[:hover:not(:has([role=group]_a:hover))]:opacity-100 rtl:translate-x-0.75 rtl:-scale-x-100">
          <HugeiconsIcon icon={ArrowRight01Icon} size={15} strokeWidth={2} />
        </span>
      </div>
    </li>
  );
};
