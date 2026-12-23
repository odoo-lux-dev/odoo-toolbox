import { Link01Icon } from "@hugeicons/core-free-icons";

import { useSettings } from "@/hooks/use-settings";
import { LinksEditor } from "@/screens/options/components/links-editor";
import { OptionCard, type SettingCard } from "@/screens/options/components/option-card";
import { t } from "@/services/i18n-service";
import { settingsService } from "@/services/settings-service";

const PopupLinksCard = () => {
  const settings = useSettings();
  return (
    <OptionCard
      card={PopupLinksOption}
      wide
      icon={Link01Icon}
      description={t("options.links.desc")}
      keywords="popup link shortcut runbot odoo.sh url"
    >
      <LinksEditor
        links={settings().popupLinks}
        onChange={(links) => settingsService.set("popupLinks", links)}
      />
    </OptionCard>
  );
};

export const PopupLinksOption: SettingCard = {
  id: "popup-links",
  title: "options.links.title",
  Component: PopupLinksCard,
};
