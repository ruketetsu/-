"use client";

import {Check, Palette, RotateCcw} from "lucide-react";
import {DEFAULT_THEME, themes, themeInfo, type Theme} from "../lib/ignat-themes";

export function AppearanceSettings({theme,choose,close,syncState,retry}:{theme:Theme;choose:(theme:Theme)=>void;close:()=>void;syncState:"saving"|"offline"|"synced"|"local";retry:()=>void}){
  const current=themeInfo(theme);
  return <div className="appearance">
    <div className="appearance-intro">
      <span className="appearance-icon"><Palette size={23}/></span>
      <div><h3>Твой учебный мир</h3><p>Выбери оформление прямо здесь. Все экраны сменят цвета и декоративный стиль сразу. Твой план, таймер и отметки останутся прежними.</p></div>
    </div>
    <div className="appearance-current"><span>Сейчас: <strong>{current.name}</strong></span><button type="button" className="button subtle" disabled={theme===DEFAULT_THEME} onClick={()=>choose(DEFAULT_THEME)}><RotateCcw size={16}/> Сбросить</button></div>
    <section aria-labelledby="standard-themes"><h4 id="standard-themes">Стандартные темы</h4>
      <div className="theme-grid standards">{themes.slice(0,2).map(t=><ThemeChoice key={t.id} item={t} theme={theme} choose={choose}/>)}</div>
    </section>
    <section aria-labelledby="gallery-themes"><div className="appearance-section-title"><h4 id="gallery-themes">Коллекция · 10 тем</h4><span>По твоим референсам</span></div>
      <p className="quiet appearance-caption">На карточках — реальные иллюстрации, которые используются в рабочем интерфейсе на ПК и телефоне.</p>
      <div className="theme-grid">{themes.slice(2).map(t=><ThemeChoice key={t.id} item={t} theme={theme} choose={choose}/>)}</div>
    </section>
    <footer className="appearance-footer"><div className="appearance-sync" role="status"><small>{syncState==="synced"?"Сохранено в аккаунте · на всех устройствах":syncState==="saving"?"Сохраняем в аккаунте…":syncState==="offline"?"Тема на этом устройстве. Синхронизируем при подключении.":"Выбери тему — она сохранится в аккаунте."}</small>{syncState==="offline"&&<button type="button" className="text-button" onClick={retry}>Повторить</button>}</div><button type="button" className="button primary" onClick={close}>Готово</button></footer>
  </div>
}
function ThemeChoice({item,theme,choose}:{item:typeof themes[number];theme:Theme;choose:(theme:Theme)=>void}){
  const selected=item.id===theme;
  const pictured="number" in item;
  return <button type="button" className={"theme-choice"+(selected?" is-selected":"")} onClick={()=>choose(item.id)} aria-pressed={selected} aria-label={item.name}>
    <div className={"theme-art-preview"+(pictured?" concept-preview":"")}>
      {pictured?<img src={"/theme-scenes/"+item.id+".webp"} width={508} height={303} alt="" loading="lazy" decoding="async"/>:<div className="theme-mini" style={{background:item.palette[0]}} aria-hidden="true"><div className="theme-mini-rail" style={{background:item.browserColor}}><b>Игнат.</b><i/><i/><i/><i/></div><div className="theme-mini-content" style={{color:item.id==="dark"?"#edf6ed":"#26362e"}}><b>Сегодня</b><div className="theme-mini-days">{[0,1,2,3,4].map(n=><i key={n} style={{background:n===2?item.palette[2]:item.palette[1]}}/>)}</div><div className="theme-mini-block" style={{background:item.palette[2]}}/><div className="theme-mini-rows" style={{background:item.palette[1]}}><i/><i/><i/></div></div></div>}
      {selected&&<span className="theme-selected" title="Активная тема"><Check size={18}/></span>}
    </div>
    <div className="theme-copy"><strong>{item.name}</strong><small>{item.description}</small><span className="theme-swatches" aria-hidden="true">{item.palette.map(c=><i key={c} style={{background:c}}/>)}</span></div>
  </button>
}
