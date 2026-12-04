import { copyWithFeedback } from "@/utils/clipboard";
import { t } from "@/utils/i18n-page";

const COPY_BUTTON_CLASS = "x-odoo-sh-copy-build-url";
const GROUP_CLASSES = ["ms-0", "border-start-0"];

export const getBuildUrl = (connectUrl: string, withConnectPath: boolean): string =>
  withConnectPath ? connectUrl : new URL(connectUrl).origin;

const createCopyButton = (): HTMLButtonElement => {
  const button = document.createElement("button");
  button.type = "button";
  button.title = t("page_features.sh_build_url.copy_hint");
  const icon = document.createElement("i");
  icon.className = "fa fa-clone";
  icon.setAttribute("aria-hidden", "true");
  button.append(icon);
  button.addEventListener("click", (event) => {
    const connect = button.previousElementSibling;
    if (connect instanceof HTMLAnchorElement) {
      copyWithFeedback(getBuildUrl(connect.href, event.shiftKey), button);
    }
  });
  return button;
};

// Odoo.sh patches the color class of the Connect link when the build status changes.
const syncCopyButton = (connect: HTMLAnchorElement): void => {
  let button = connect.nextElementSibling;
  if (!button?.classList.contains(COPY_BUTTON_CLASS)) {
    button = createCopyButton();
    connect.after(button);
  }
  const btnClasses = [...connect.classList].filter((name) => name.startsWith("btn"));
  const className = [...btnClasses, ...GROUP_CLASSES, COPY_BUTTON_CLASS].join(" ");
  if (button.className !== className) button.className = className;
};

export const syncBuildUrlCopyButtons = (root: ParentNode): void => {
  for (const button of root.querySelectorAll(`.${COPY_BUTTON_CLASS}`)) {
    if (!button.previousElementSibling?.matches("a.o_build_connect")) button.remove();
  }
  for (const connect of root.querySelectorAll<HTMLAnchorElement>("a.o_build_connect[href]")) {
    syncCopyButton(connect);
  }
};
