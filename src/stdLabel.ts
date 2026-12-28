import { t } from "./i18n";
import { STD_LABEL, type StdKey, type StdNames } from "./model/stdNames";

/** The name shown for a standard plane or the origin: the user's own, else the default one in the interface language. */
export const stdLabel = (d: { stdNames?: StdNames } | null | undefined, k: StdKey) => d?.stdNames?.[k] ?? t(STD_LABEL[k]);
