import type { AskTheme } from "@/components/ui/useAsk";
import s from "./admin.module.css";

/** หน้าต่างถามในหลังร้าน */
export const adminAsk: AskTheme = {
  scrim: s.scrim,
  dialog: s.dialog,
  title: s.h2,
  body: s.muted,
  btn: s.btn,
  primary: s.primary,
  danger: `${s.danger} ${s.dangerSolid}`,
  input: s.askInput,
  actions: s.askActions,
};
