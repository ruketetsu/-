export const themes = [
  {id:"light",name:"Стандартная светлая",description:"Привычный интерфейс Игната",palette:["#f2f5f1","#ffffff","#1d483c"],browserColor:"#172f27"},
  {id:"dark",name:"Стандартная тёмная",description:"Привычный тёмный интерфейс",palette:["#14221f","#20312c","#a4d7aa"],browserColor:"#172f27"},
  {id:"olive",name:"Оливковый кабинет",description:"Светлый кабинет, книги и тёплый свет",palette:["#efe6d5","#f9f4e9","#656d31"],browserColor:"#474c23",number:1},
  {id:"winter",name:"Зимний лес",description:"Заснеженный лес, спокойное озеро",palette:["#dcebed","#f6f3e8","#c36a52"],browserColor:"#285461",number:2},
  {id:"ink",name:"Тушь и бумага",description:"Белая бумага, тушь и красная печать",palette:["#f5f3ed","#fffef9","#9b2c2c"],browserColor:"#272322",number:3},
  {id:"mountain",name:"Горный маршрут",description:"Туманные горы и красное солнце",palette:["#e7ece8","#f9faf5","#31565a"],browserColor:"#24454a",number:4},
  {id:"cat",name:"Кот-студент",description:"Уютная рисованная эстетика",palette:["#f6eee1","#fffaf1","#a6493b"],browserColor:"#713c35",number:5},
  {id:"library",name:"Тихая библиотека",description:"Лесная зелень, пергамент и книги",palette:["#eee7d8","#fbf7ed","#35533f"],browserColor:"#263e30",number:6},
  {id:"tea",name:"Чайный сад",description:"Матча, мягкие формы и природный свет",palette:["#e9eee0","#fffcf1","#4d6545"],browserColor:"#4b6748",number:7},
  {id:"draft",name:"Тихий чертёж",description:"Вдохновение от физики и геометрии",palette:["#eaf0f3","#fcfdfe","#344c60"],browserColor:"#354b5c",number:8},
  {id:"night",name:"Вечерний сад",description:"Тёмная зелень, дождь и свет фонаря",palette:["#152d2c","#203d39","#dbbf80"],browserColor:"#132c2a",number:9},
  {id:"trail",name:"Путь к вершине",description:"Природный маршрут и небольшие этапы",palette:["#f4eddc","#fffaf0","#54724e"],browserColor:"#49684b",number:10},
] as const;
export type Theme = typeof themes[number]["id"];
export const DEFAULT_THEME:Theme="light";
export const THEME_KEY="ignat-theme";
export const PENDING_THEME_KEY="ignat-theme-pending";
export function isTheme(value:unknown):value is Theme{
  return typeof value==="string"&&themes.some(t=>t.id===value);
}
export function resolveTheme(value:unknown):Theme{return isTheme(value)?value:DEFAULT_THEME}
export function themeInfo(id:Theme){return themes.find(t=>t.id===id)??themes[0]}
