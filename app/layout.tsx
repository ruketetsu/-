import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./ignat-themes.css";
import "./ignat-appearance.css";
import {themes,THEME_KEY} from "../lib/ignat-themes";

export const metadata: Metadata = {
  title: "Игнат · Подготовка к ЕГЭ 2027",
  description: "Адаптивный учебный планировщик ЕГЭ 2027: календарь до 19 июня, карта знаний, практика, таймер и пробники.",
  icons: { icon: "/favicon.svg", apple:"/ignat-192.png" },
  manifest: "/manifest.webmanifest",
  appleWebApp:{capable:true,title:"Игнат"},
};

export const viewport:Viewport={themeColor:"#172f27",width:"device-width",initialScale:1};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Apply a whitelisted, device-local preference before hydration; no data or API calls.
  const bootstrap="(function(){try{var t=localStorage.getItem("+JSON.stringify(THEME_KEY)+");if("+JSON.stringify(themes.map(x=>x.id))+".indexOf(t)>=0){document.documentElement.dataset.theme=t}}catch(e){}})()";
  return <html lang="ru" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:bootstrap}}/></head><body>{children}</body></html>;
}
