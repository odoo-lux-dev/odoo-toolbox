import { ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { For, Show } from "solid-js";

import { BrandLogo } from "@/components/shared/brand-logo";
import { HugeiconsIcon } from "@/components/ui/hugeicons-icon";
import { useSettings } from "@/hooks/use-settings";
import { TabLink } from "@/screens/popup/components/tab-link";
import { t } from "@/services/i18n-service";

export const Header = () => {
  const settings = useSettings();

  return (
    <header
      data-slot="popup-header"
      class="flex min-h-14.5 flex-none items-center gap-2.25 border-b border-topbar-line bg-topbar px-3.25 py-2.5 text-topbar-content"
    >
      <BrandLogo size={30} class="flex-none ring-1 ring-topbar-line" />
      <div class="flex min-w-0 flex-1 flex-col">
        <strong class="font-display text-title/tight font-semibold">Odoo Toolbox</strong>
        <Show when={settings().popupLinks.length > 0}>
          <nav
            aria-label={t("popup.links")}
            class="-ms-1 mt-0.5 flex max-h-24 flex-wrap gap-x-2.5 overflow-y-auto ps-1"
          >
            <For each={settings().popupLinks}>
              {(link) => (
                <TabLink
                  href={link.url}
                  title={link.url}
                  class="-mx-1 inline-flex max-w-full items-center gap-0.5 rounded-tight px-1 py-0.5 text-note/tight font-medium opacity-85 transition duration-150 ease-theme hover:bg-topbar-content/14 hover:opacity-100"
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
          </nav>
        </Show>
      </div>
    </header>
  );
};
