import { refreshActiveTabs } from "@/services/debug-mode-service";
import { settingsService } from "@/services/settings-service";
import { odooShProjectUrl } from "@/utils/constants";

export const openInTab = (url: string) => {
  browser.tabs.update({ url });
  window.close();
};

export const openFavoriteInTab = (name: string) => openInTab(odooShProjectUrl(name));

export const openFavoriteInNewTab = (name: string) => {
  browser.tabs.create({ url: odooShProjectUrl(name), active: false });
};

export const toggleTechnicalList = async () => {
  await settingsService.toggle("showTechnicalList");
  await refreshActiveTabs();
};
