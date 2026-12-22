import {
  Alert02Icon,
  ChartBarLineIcon,
  GithubIcon,
  Globe02Icon,
  InformationCircleIcon,
  Loading03Icon,
  Rocket01Icon,
  Settings02Icon,
  Tick01Icon,
  Wrench01Icon,
} from "@hugeicons/core-free-icons";

import "@/theme/index.css";
import { Show, For, createSignal, onCleanup } from "solid-js";

import { Alert } from "@/components/ui/alert";
import { Button, IconButton } from "@/components/ui/button";
import { HugeiconsIcon } from "@/components/ui/hugeicons-icon";
import { Panel } from "@/components/ui/panel";
import { useExtensionTheme } from "@/hooks/use-extension-theme";
import { t } from "@/services/i18n-service";
import { Logger } from "@/services/logger";
import { updateService } from "@/services/update-service";
import type { ActivationButtonState, ActivationMethod } from "@/types";
import { GITHUB_REPO_URL } from "@/utils/constants";

const iconMap: Record<string, typeof Wrench01Icon> = {
  "wrench-01": Wrench01Icon,
  "rocket-01": Rocket01Icon,
  "chart-bar-line": ChartBarLineIcon,
  "globe-02": Globe02Icon,
  "settings-02": Settings02Icon,
  "alert-02": Alert02Icon,
  "loading-03": Loading03Icon,
  "tick-01": Tick01Icon,
  github: GithubIcon,
};

const getIcon = (iconName?: string) => (iconName && iconMap[iconName]) || InformationCircleIcon;

const renderIcon = (iconName: string | undefined, size: number, extraClass?: string) => (
  <HugeiconsIcon icon={getIcon(iconName)} size={size} strokeWidth={1.8} class={extraClass} />
);

const getSectionIcon = (type: "info" | "warning" | "success") => {
  switch (type) {
    case "warning":
      return Alert02Icon;
    case "success":
      return Tick01Icon;
    default:
      return InformationCircleIcon;
  }
};

export const App = () => {
  const currentVersion = browser.runtime.getManifest().version;
  const updateInfo = updateService.getUpdateInfo(currentVersion);
  const [buttonStates, setButtonStates] = createSignal<Record<number, ActivationButtonState>>({});
  const setButtonState = (index: number, state: ActivationButtonState | undefined) =>
    setButtonStates((previous) => {
      const next = { ...previous };
      if (state) next[index] = state;
      else delete next[index];
      return next;
    });

  useExtensionTheme();

  let errorTimer: number | undefined;
  onCleanup(() => clearTimeout(errorTimer));

  const openOptions = () => browser.runtime.openOptionsPage();

  const runCustomHandler = async (method: ActivationMethod, index: number) => {
    try {
      await method.customHandler?.((state) => setButtonState(index, state));
    } catch (error) {
      Logger.error("Error executing custom handler:", error);
      setButtonState(index, { text: t("update.error"), icon: "alert-02", disabled: true });
      errorTimer = window.setTimeout(() => setButtonState(index, undefined), 3000);
    }
  };

  const handleActivationMethodClick = (method: ActivationMethod, index: number) => {
    switch (method.action) {
      case "openSettings":
        openOptions();
        break;
      case "openUrl":
        if (method.url) {
          browser.tabs.create({ url: method.url });
          window.close();
        }
        break;
      case "custom":
        void runCustomHandler(method, index);
        break;
    }
  };

  return (
    <div class="flex min-h-screen items-center justify-center bg-canvas px-4 py-8 text-ink">
      <Panel class="w-full max-w-xl p-6 shadow-pop sm:p-8">
        <div class="flex flex-col gap-6">
          <div class="flex flex-col gap-2">
            <h1 class="flex flex-wrap items-baseline gap-x-3 text-2xl font-medium">
              {updateInfo.title || t("update.title")}
              <span class="font-mono text-sm font-normal text-ink-3">
                {updateInfo.updateVersion || currentVersion}
              </span>
            </h1>
            <Show when={updateInfo.description}>
              <p class="text-sm text-pretty text-ink-2">{updateInfo.description}</p>
            </Show>
          </div>

          <Show when={updateInfo.mainFeature}>
            <Panel class="bg-surface-2 p-4">
              <div class="flex items-center gap-4">
                <div class="text-ink-3">{renderIcon(updateInfo.mainFeature!.icon, 18)}</div>
                <div class="flex-1">
                  <h2 class="text-lg font-medium">{updateInfo.mainFeature!.title}</h2>
                  <p class="text-sm text-ink-2">{updateInfo.mainFeature!.description}</p>
                </div>
              </div>
            </Panel>
          </Show>

          <Show when={updateInfo.activationMethods && updateInfo.activationMethods.length > 0}>
            <div class="flex flex-col gap-3">
              <h2 class="text-sm font-medium text-ink-2">{t("update.how_to_activate")}</h2>
              <div class="flex flex-col gap-2">
                <For each={updateInfo.activationMethods ?? []}>
                  {(method, index) => {
                    const currentState = () => buttonStates()[index()];
                    const displayText = () => currentState()?.text || method.text;
                    const displayIconName = () => currentState()?.icon || method.icon;
                    const isDisabled = () => currentState()?.disabled || false;
                    const isClickable = () => !!method.action && !isDisabled();
                    const iconExtraClass = () =>
                      displayIconName()?.startsWith("loading") ? "animate-spin" : undefined;

                    return (
                      <Show
                        when={isClickable()}
                        fallback={
                          <div
                            class={`flex items-center gap-3 rounded-lg border border-line bg-surface-2 px-4 py-3 text-sm ${isDisabled() ? "opacity-60" : ""}`}
                          >
                            {renderIcon(displayIconName(), 16, iconExtraClass())}
                            <span>{displayText()}</span>
                          </div>
                        }
                      >
                        <Button
                          variant="outline"
                          color="primary"
                          block
                          class="justify-start gap-3"
                          disabled={isDisabled()}
                          onClick={() => handleActivationMethodClick(method, index())}
                        >
                          {renderIcon(displayIconName(), 16, iconExtraClass())}
                          <span>{displayText()}</span>
                        </Button>
                      </Show>
                    );
                  }}
                </For>
              </div>
            </div>
          </Show>

          <Show when={updateInfo.customSections && updateInfo.customSections.length > 0}>
            <div class="flex flex-col gap-3">
              <For each={updateInfo.customSections ?? []}>
                {(section) => (
                  <Alert
                    color={section.type}
                    variant="soft"
                    icon={
                      <HugeiconsIcon
                        icon={getSectionIcon(section.type)}
                        size={18}
                        strokeWidth={1.8}
                      />
                    }
                    title={section.title}
                  >
                    <div class="text-sm text-ink-2" innerHTML={section.content} />
                  </Alert>
                )}
              </For>
            </div>
          </Show>

          <Show when={updateInfo.notes.length > 0}>
            <div class="flex flex-col gap-2">
              <h2 class="text-sm font-medium text-ink-2">{t("update.whats_new")}</h2>
              <ul class="border-t border-line text-sm text-ink">
                <For each={updateInfo.notes}>
                  {(note) => <li class="border-b border-line py-2.5">{note}</li>}
                </For>
              </ul>
            </div>
          </Show>

          <div class="flex flex-wrap items-center gap-3">
            <Button color="primary" class="gap-2" onClick={openOptions}>
              <HugeiconsIcon icon={Settings02Icon} size={16} strokeWidth={1.8} />
              {t("update.open_settings")}
            </Button>
            <Button
              variant="link"
              onClick={() =>
                browser.tabs.create({ url: `${GITHUB_REPO_URL}/releases/tag/v${currentVersion}` })
              }
            >
              {t("update.changelog")}
            </Button>
            <IconButton
              variant="ghost"
              class="ms-auto"
              label={t("update.github")}
              icon={<HugeiconsIcon icon={GithubIcon} size={18} strokeWidth={1.8} />}
              onClick={() => browser.tabs.create({ url: GITHUB_REPO_URL })}
            />
          </div>
        </div>
      </Panel>
    </div>
  );
};
