import { SHELL_CONTRACT_VERSION } from "@access/shared";

export const BUILD_COMMIT = import.meta.env.VITE_BUILD_COMMIT || "";
export const BUILD_DATE = import.meta.env.VITE_BUILD_DATE || "";
export const BUILD_ID = import.meta.env.VITE_BUILD_ID || BUILD_COMMIT.slice(0, 12) || "dev";
export const CONTRACT_VERSION = SHELL_CONTRACT_VERSION;
