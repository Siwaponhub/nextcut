import type { AskTheme } from "@/components/ui/useAsk";
import s from "./booth.module.css";

/** หน้าต่างถามในแอปลูกค้า (ธีมแมว/พาสเทล) */
export const boothAsk: AskTheme = {
  scrim: s.scrim,
  dialog: s.dialog,
  title: s.title,
  body: s.sub,
  btn: s.btn,
  primary: s.primary,
  danger: s.dangerBtn,
  input: s.askInput,
};
