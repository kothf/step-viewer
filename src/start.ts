// The page's first script: what every other module reads as it loads comes first (the keyboard layout, the desktop app's
// settings from its config folder, the interface language with its texts), then the app itself.
// Nothing in src/ may use `await` at the top level of a module: WebKit (the Linux app, Safari) now and then never went on
// after one in a module that others wait for, and the page stood there drawn but dead (1.1064.0, tests/unit/startScript.test.ts).
import "./keyLayout";
import "./userConfig";
import { langReady } from "./i18n";

// The page's "load" event can come before the app's script has run; `data-started` on <html> says that it has.
void langReady().then(() => import("./main")).then(() => { document.documentElement.dataset.started = ""; });
