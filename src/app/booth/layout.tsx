import { boothFontVars } from "../boothFonts";
import shell from "./shell.module.css";

export default function BoothLayout({ children }: LayoutProps<"/booth">) {
  return <div className={`${boothFontVars} ${shell.shell}`}>{children}</div>;
}
