import { render } from "solid-js/web";

import { useFavorites } from "@/hooks/use-favorites";
import { settingsLoaded } from "@/hooks/use-settings";
import { App } from "@/screens/popup/App";
import { initI18n } from "@/services/i18n-service";

await Promise.all([initI18n(), settingsLoaded(), useFavorites().loaded]);

// Not `visibility: hidden`, which would keep the search field from taking the focus.
document.body.style.opacity = "0";
render(() => <App />, document.body);

// The browser only requests the fonts a layout uses: without one, `ready` is already resolved.
document.body.getBoundingClientRect();
await document.fonts.ready;
document.body.style.opacity = "";
