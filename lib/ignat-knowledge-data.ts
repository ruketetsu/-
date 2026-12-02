export type KnowledgeSubject = "math" | "physics" | "russian";
export type KnowledgeDefinition = { id: string; subject: KnowledgeSubject; title: string; description: string };
export const knowledgeDefinitions: KnowledgeDefinition[] = [
  {id:"m-logic",subject:"math",title:"Логика и доказательства",description:"Утверждения, отрицания, необходимость и достаточность, принципы доказательства."},
  {id:"m-algebra",subject:"math",title:"Алгебра и преобразования",description:"Линейные и квадратные уравнения, многочлены, модули, дроби, корни."},
  {id:"m-inequalities",subject:"math",title:"Неравенства",description:"Метод интервалов, рационализация, однородные и логарифмические неравенства."},
  {id:"m-power",subject:"math",title:"Степени и логарифмы",description:"Свойства степеней, логарифмов, показательные и логарифмические уравнения."},
  {id:"m-plane",subject:"math",title:"Планиметрия",description:"Треугольники, окружности, подобие, площади и построения."},
  {id:"m-space",subject:"math",title:"Стереометрия",description:"Сечения, углы, расстояния, объёмы и пространственные конфигурации."},
  {id:"m-vector",subject:"math",title:"Координаты и векторы",description:"Операции с векторами, координатные методы."},
  {id:"m-probability",subject:"math",title:"Вероятность",description:"События, условная вероятность, комбинаторные идеи."},
  {id:"m-trig",subject:"math",title:"Тригонометрия",description:"Окружность, формулы, преобразования и уравнения."},
  {id:"m-functions",subject:"math",title:"Функции и графики",description:"Свойства и чтение графиков, преобразования и пересечения."},
  {id:"m-derivative",subject:"math",title:"Производная и экстремумы",description:"Дифференцирование, монотонность, максимум и минимум."},
  {id:"m-parameters",subject:"math",title:"Параметры",description:"Количество решений, графические и аналитические методы."},
  {id:"m-number",subject:"math",title:"Теория чисел",description:"Делимость, остатки, оценки, числовые конструкции и последовательности."},
  {id:"m-text",subject:"math",title:"Прикладные и текстовые задачи",description:"Движение, проценты, моделирование практических ситуаций."},
  {id:"m-economy",subject:"math",title:"Экономические задачи",description:"Кредиты, вклады, платежи и финансовые модели из курса."},
  {id:"m-other",subject:"math",title:"Новые и смешанные темы",description:"Записи без однозначной тематической классификации и комплексная практика."},
  {id:"p-kinematics",subject:"physics",title:"Кинематика",description:"Графики движения, скорость, ускорение, относительность и окружность."},
  {id:"p-ballistics",subject:"physics",title:"Баллистика",description:"Проекции скорости, время полёта, дальность и движение под действием тяжести."},
  {id:"p-dynamics",subject:"physics",title:"Динамика",description:"Законы Ньютона, силы, блоки, связанные тела и наклонная плоскость."},
  {id:"p-energy",subject:"physics",title:"Законы сохранения",description:"Импульс, энергия, работа, мощность и столкновения."},
  {id:"p-statics",subject:"physics",title:"Статика и гидростатика",description:"Равновесие, моменты сил, давление и сила Архимеда."},
  {id:"p-waves",subject:"physics",title:"Механические колебания и волны",description:"Маятники, гармонические колебания, период и волны."},
  {id:"p-mkt",subject:"physics",title:"МКТ и газовые законы",description:"Идеальный газ, изопроцессы и диаграммы."},
  {id:"p-thermal",subject:"physics",title:"Термодинамика",description:"Внутренняя энергия, первое начало, циклы и тепловые двигатели."},
  {id:"p-heat",subject:"physics",title:"Тепловые явления и влажность",description:"Тепловой баланс, фазовые превращения, водяной пар и влажность."},
  {id:"p-electrostatics",subject:"physics",title:"Электростатика",description:"Заряды, электрическое поле, потенциал, конденсаторы как электростатические системы."},
  {id:"p-circuits",subject:"physics",title:"Электрические цепи",description:"Закон Ома, соединения, мощность, полупроводники и RC-цепи."},
  {id:"p-magnet",subject:"physics",title:"Магнитное поле",description:"Силы Ампера и Лоренца, магнитное поле."},
  {id:"p-induction",subject:"physics",title:"Электромагнитная индукция",description:"Магнитный поток, закон индукции, самоиндукция."},
  {id:"p-emwaves",subject:"physics",title:"Электромагнитные колебания и волны",description:"Колебательный контур, переменный ток, трансформатор, электромагнитная волна."},
  {id:"p-optics",subject:"physics",title:"Оптика",description:"Отражение, преломление, линзы, оптические системы и волновая оптика."},
  {id:"p-quantum",subject:"physics",title:"Квантовая, атомная и ядерная физика",description:"Фотоэффект, спектры, атом, ядро и волновые свойства материи."},
  {id:"p-measure",subject:"physics",title:"Измерения и погрешности",description:"Приборы, интерпретация измерений и погрешности."},
  {id:"p-other",subject:"physics",title:"Общие и смешанные темы",description:"Межтематические разборы, утверждения и новые записи."},
  {id:"r-spelling",subject:"russian",title:"Орфография",description:"Правописание слов, корней, приставок, суффиксов и окончаний."},
  {id:"r-punctuation",subject:"russian",title:"Пунктуация",description:"Знаки препинания в простых и сложных предложениях."},
  {id:"r-norm",subject:"russian",title:"Языковые нормы",description:"Ударения, паронимы, лексические, морфологические и синтаксические нормы."},
  {id:"r-text",subject:"russian",title:"Текст и анализ",description:"Смысл текста, средства выразительности и языковой анализ."},
  {id:"r-essay",subject:"russian",title:"Сочинение",description:"Комментарий, аргументация, композиция и проверка по критериям."},
  {id:"r-other",subject:"russian",title:"Смешанная практика",description:"Повторение по нескольким разделам."},
];
export type KnowledgeAssessment = { level: "needsReview" | "guided" | "independent"; day: string; evidence: string };
export const assessmentLabels = { needsReview:"Нужно повторить", guided:"Решаю с подсказкой", independent:"Решаю самостоятельно" } as const;

// Stable catalog grouping; new titles fall back to transparent topic keywords.
export function classifyKnowledge(subject:KnowledgeSubject, title:string, id=""):string {
  const t=title.toLocaleLowerCase("ru").replaceAll("ё","е");
  if(subject==="math"){
    const k=/^K(\d+)$/.exec(id)?.[1];
    if(k){const n=Number(k);if([1,8,13].includes(n))return n===13?"m-number":"m-logic";
      if([16,17].includes(n))return "m-power";if(n===11)return "m-inequalities";if(n===15)return "m-functions";return "m-algebra";}
    if(/^(графика параметров|параметр)|\bпараметр/u.test(t.split("—")[0])||t.startsWith("параметр"))return "m-parameters";
    if(/планиметри|треугольник|окружност.*планиметри/.test(t.split("—")[0]))return "m-plane";
    if(/стереометр|сечени|пирамид|пространствен/.test(t.split("—")[0]))return "m-space";
    if(/вектор|координат/.test(t.split("—")[0]))return "m-vector";
    if(/вероятност|комбинатор/.test(t))return "m-probability";
    if(/тригонометр/.test(t))return "m-trig";
    if(/экономическ|кредит|вклад/.test(t))return "m-economy";
    if(/теори[яи] чисел|делимост|остатк|дирихле|нок|нод/.test(t))return "m-number";
    if(/производн|экстремум|наибольш|наименьш|максимум\/минимум/.test(t))return "m-derivative";
    if(/прикладн|текстов|задач.*движени/.test(t))return "m-text";
    if(/неравенств/.test(t))return "m-inequalities";
    if(/график|функци/.test(t))return "m-functions";
    if(/логарифм|показательн|степен/.test(t))return "m-power";
    if(/логик|доказательств/.test(t))return "m-logic";
    if(/уравнени|модул|многочлен|фсу|разложен|алгебр/.test(t))return "m-algebra";
    return "m-other";
  }
  if(subject==="physics"){
    const f=/^F(\d+)$/.exec(id)?.[1];
    if(f){const n=Number(f);
      if([5,6].includes(n))return "p-ballistics";
      if((n>=2&&n<=8)||[85].includes(n))return "p-kinematics";
      if((n>=9&&n<=16)||[18,93,95,138].includes(n))return "p-dynamics";
      if([17,19,20,21,22,23,24,25,104,117,128].includes(n))return "p-energy";
      if((n>=26&&n<=31)||[106,108,137].includes(n))return "p-statics";
      if((n>=32&&n<=36)||n===122)return "p-waves";
      if((n>=37&&n<=41)||[94,97].includes(n))return "p-mkt";
      if((n>=42&&n<=48)||[107,114,118,132].includes(n))return "p-thermal";
      if((n>=49&&n<=54)||[99,126,133,135].includes(n))return "p-heat";
      if((n>=55&&n<=61)||[90,98,105].includes(n))return "p-electrostatics";
      if((n>=62&&n<=72)||[109,110].includes(n))return "p-circuits";
      if((n>=73&&n<=76)||[103,116,121].includes(n))return "p-magnet";
      if((n>=77&&n<=82)||[124,131].includes(n))return "p-induction";
      if([83,84,86,89,134,136].includes(n))return "p-emwaves";
      if([87,88,91,92,96,100,111,113,119,130].includes(n))return "p-optics";
      if([101,102,112,115,120,127].includes(n))return "p-quantum";
      if(n===129)return "p-measure";
      return "p-other";
    }
    if(/баллистик|дальност.*броск|время полета/.test(t))return "p-ballistics";
    if(/электромагнитн.*индукц|самоиндукц|магнитн.*поток/.test(t))return "p-induction";
    if(/колебательн.*контур|электромагнитн.*волн|переменный ток|трансформатор/.test(t))return "p-emwaves";
    if(/магнит|лоренц|ампер/.test(t))return "p-magnet";
    if(/электрическ.*цеп|закон ома|полупроводник|электрический ток|rc-цеп/.test(t))return "p-circuits";
    if(/электростатик|кулон|электрическ.*поле|заряд|конденсатор/.test(t))return "p-electrostatics";
    if(/квант|фотоэффект|фотон|ядерн|атом|де бройл/.test(t))return "p-quantum";
    if(/оптик|линз|преломлен|отражени.*свет/.test(t))return "p-optics";
    if(/влажност|тепловы.*явлен|фазов|водяно.*пар|тепловой баланс/.test(t))return "p-heat";
    if(/термодинамик|теплов.*двигател/.test(t))return "p-thermal";
    if(/мкт|молекуляр|газов|изопроцесс/.test(t))return "p-mkt";
    if(/механическ.*колебан|маятник|гармонич|механическ.*волн/.test(t))return "p-waves";
    if(/гидростатик|статика|архимед|равновес|давлени/.test(t))return "p-statics";
    if(/сохранен|импульс|энерги|мощност|столкновен|работа сил/.test(t))return "p-energy";
    if(/динамик|ньютон|трени|связанн.*тел|сила упругост/.test(t))return "p-dynamics";
    if(/кинематик|ускорен|скорост|проекци|движени/.test(t))return "p-kinematics";
    if(/погрешност|прибор|измерен/.test(t))return "p-measure";
    return "p-other";
  }
  if(/сочинен|комментари|аргумент|пример.*связ/.test(t))return "r-essay";
  if(/пунктуац|запят|знак.*препин|тире|двоеточ/.test(t))return "r-punctuation";
  if(/орфограф|правописан|корн|приставк|суффикс|окончан|слитн|раздельн|нн|безудар/.test(t))return "r-spelling";
  if(/норм|ударен|пароним|лексич|грамматич|словообразован/.test(t))return "r-norm";
  if(/текст|выразительн|анализ/.test(t))return "r-text";
  return "r-other";
}
