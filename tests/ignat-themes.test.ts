import assert from "node:assert/strict";
import {test} from "node:test";
import {existsSync,readFileSync} from "node:fs";
import {themes,isTheme,resolveTheme,themeInfo} from "../lib/ignat-themes";
import {actionSchema, emptyWorkspace, applyAction, allAgenda} from "../lib/ignat-core";
test("all ten concepts and both original themes remain selectable",()=>{
  assert.equal(themes.length,12);
  assert.equal(new Set(themes.map(t=>t.id)).size,12);
  assert.deepEqual(themes.flatMap(t=>"number" in t?[t.number]:[]),[1,2,3,4,5,6,7,8,9,10]);
  for(const theme of themes){
    assert.equal(resolveTheme(theme.id),theme.id);
    assert.equal(themeInfo(theme.id).name,theme.name);
    if("number" in theme)assert(existsSync("public/theme-scenes/"+theme.id+".webp"));
  }
});
test("invalid or missing preference falls back to original light theme",()=>{
  for(const value of ["broken",null,undefined,{},123,""]){assert.equal(isTheme(value),false);assert.equal(resolveTheme(value),"light")}
  assert.equal(resolveTheme("dark"),"dark");
});

test("all additional themes reference local artwork and preserve basic text contrast",()=>{
  const css=readFileSync("app/ignat-themes.css","utf8");
  const light=(hex:string)=>{
    const color=hex.length===4?hex.slice(1).split("").map(c=>c+c).join(""):hex.slice(1);
    const rgb=[0,2,4].map(i=>parseInt(color.slice(i,i+2),16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
    return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
  };
  const contrast=(a:string,b:string)=>(Math.max(light(a),light(b))+.05)/(Math.min(light(a),light(b))+.05);
  for(const theme of themes.slice(2)){
    const block=css.match(new RegExp("html\\[data-theme="+theme.id+"\\]\\{([^}]+)\\}"))?.[1];
    assert.ok(block,theme.id);
    assert.ok(existsSync("public/theme-scenes/"+theme.id+".webp"),theme.id);
    const colors=Object.fromEntries([...block.matchAll(/--([a-z0-9-]+):\s*(#[a-f0-9]{6}|#[a-f0-9]{3})(?![a-f0-9])/gi)].map(m=>[m[1],m[2]]));
    for(const [foreground,background] of [["ink","white"],["muted","white"],["muted-2","white"],["pine","white"],["rail-ink","rail"],["rail-muted","rail"],["hero-ink","hero-bg"],["hero-muted","hero-bg"],["hero-button-ink","hero-button"]]){
      assert.ok(colors[foreground]&&colors[background],theme.id+" "+foreground);
      assert.ok(contrast(colors[foreground],colors[background])>=4.5,theme.id+" "+foreground+"/"+background);
    }
  }
});

test("custom themes share one full-opacity artwork on desktop and mobile, separate from study copy",()=>{
  const css=readFileSync("app/ignat-themes.css","utf8");
  const component=readFileSync("app/ignat.tsx","utf8");
  const gallery=readFileSync("app/ignat-appearance.tsx","utf8");
  assert.match(component,/className="theme-hero-art" aria-hidden="true"/);
  assert.match(component,/className="hero-copy"/);
  assert.match(css,/\.theme-hero-art\{display:none\}/);
  assert.match(css,/\.daily-hero:before\{display:none\}/);
  assert.match(css,/background:var\(--art\) center center\/cover no-repeat;opacity:1;pointer-events:none/);
  assert.match(css,/\.theme-hero-art\{order:-1/);
  assert.match(gallery,/src=\{"\/theme-scenes\/"/);
  assert.doesNotMatch(gallery,/theme-previews/);
});
test("appearance choice is validated, account-owned and does not alter study data",()=>{
  const state=emptyWorkspace();
  const before=JSON.stringify(allAgenda(state));
  assert.equal(actionSchema.safeParse({type:"appearance",theme:"not-a-theme"}).success,false);
  const winter=applyAction(state,actionSchema.parse({type:"appearance",theme:"winter"}),"2026-11-27");
  assert.equal(winter.appearanceTheme,"winter");
  assert.equal(JSON.stringify(allAgenda(winter)),before);
  assert.equal(state.appearanceTheme,undefined);
  const migrated=applyAction(winter,actionSchema.parse({type:"appearance",theme:"cat",onlyIfUnset:true}),"2026-11-27");
  assert.equal(migrated.appearanceTheme,"winter");
  const chosen=applyAction(migrated,actionSchema.parse({type:"appearance",theme:"cat"}),"2026-11-27");
  assert.equal(chosen.appearanceTheme,"cat");
  assert.equal(JSON.stringify(allAgenda(chosen)),before);
  assert.deepEqual({...chosen,appearanceTheme:undefined},{...state,appearanceTheme:undefined});
});
