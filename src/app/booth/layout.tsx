import { boothFontVars } from "../boothFonts";

export default function BoothLayout({ children }: LayoutProps<"/booth">) {
  return <div className={boothFontVars}>{children}</div>;
}
