import { create } from "zustand";

/*
  Where the editor is looking: the page or one of the project's emails, which block is
  selected, and Desktop or Phone. Not saved: a reload opens the page, as before emails.
*/
export type Workspace = "page" | "email" | "sheets" | "social" | "tracker" | "campaign" | "hub";

interface EmailUi {
  workspace: Workspace;
  emailId: string | null;
  sheetId: string | null;
  graphicId: string | null;
  selected: string | null;
  view: "desktop" | "phone";
  /** On Home: the projects, or the brand library. */
  homeView: "projects" | "brand";
  set: (patch: Partial<Omit<EmailUi, "set">>) => void;
}

let guard: ((uid: string) => boolean) | null = null;
/** Lets "who else is here" refuse a block a teammate holds, without this file knowing about it. */
export const setUiSelectGuard = (fn: (uid: string) => boolean) => {
  guard = fn;
};

export const useEmailUi = create<EmailUi>((set) => ({
  workspace: "page",
  emailId: null,
  sheetId: null,
  graphicId: null,
  selected: null,
  view: "desktop",
  homeView: "projects",
  set: (patch) => {
    // A block a teammate holds is not selected; the rest of the change still applies
    if (typeof patch.selected === "string" && guard && !guard(patch.selected)) {
      const rest = { ...patch };
      delete rest.selected;
      set(rest);
      return;
    }
    set(patch);
  },
}));
