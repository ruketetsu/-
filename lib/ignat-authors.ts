// Short original Russian translations from traceable publications.
// Ancient authors: traditional attribution; references lead to the actual work or cited record.
export type QuoteAuthor={name:string;role:string;story:string};
export type RealQuote={id:string;text:string;source:string;url:string;author:QuoteAuthor};
const person=(name:string,role:string,story:string):QuoteAuthor=>({name,role,story});
const marcus=person("Марк Аврелий","Философ · римский император","Вёл философские записи в годы управления Римской империей; его «Размышления» стали одним из главных текстов стоицизма.");
const epictetus=person("Эпиктет","Философ-стоик","Родился в рабстве, обрёл свободу и основал философскую школу в Никополе. Его ученики сохранили его учение.");
const confucius=person("Конфуций","Философ · учитель","Посвятил жизнь преподаванию и этике. Его беседы сохранились в «Лунь юй» и повлияли на образование Восточной Азии.");
const lao=person("Лао-цзы","Древнекитайская философская традиция","Ему традиционно приписывают «Дао дэ цзин». Историческая биография автора точно не установлена.");
const aristotle=person("Аристотель","Философ · исследователь","Основал Ликей; систематизировал логику и множество областей знания.");
const seneca=person("Сенека","Философ · писатель","Создал нравственные письма и трактаты, которые продолжают читать спустя почти две тысячи лет.");
const descartes=person("Рене Декарт","Математик · философ","Связал геометрию с алгеброй и предложил систематический метод рассуждения.");
const bacon=person("Фрэнсис Бэкон","Философ · государственный деятель","Отстаивал исследование через наблюдения, опыт и проверку суждений.");
const franklin=person("Бенджамин Франклин","Изобретатель · дипломат","Начинал учеником печатника, занимался самообразованием и проводил исследования электричества.");
const darwin=person("Чарльз Дарвин","Естествоиспытатель","Пять лет собирал наблюдения в путешествии на «Бигле» и затем годами развивал свою научную теорию.");
const gauss=person("Карл Фридрих Гаусс","Математик · астроном","Внёс фундаментальный вклад в теорию чисел, геометрию, астрономию и физику.");
const poincare=person("Анри Пуанкаре","Математик · физик","Развивал теорию функций, топологию и небесную механику; изучал сам процесс математического открытия.");
const ada=person("Ада Лавлейс","Математик","В 1843 году описала алгоритм для аналитической машины Бэббиджа — один из самых ранних примеров программирования.");
const newton=person("Исаак Ньютон","Физик · математик","Сформулировал законы механики и всемирного тяготения, независимо развивал математический анализ.");
const katherine=person("Кэтрин Джонсон","Математик NASA","Рассчитывала траектории космических полётов; Джон Гленн просил её проверить расчёты компьютера перед полётом 1962 года.");
const feynman=person("Ричард Фейнман","Физик · нобелевский лауреат","Получил Нобелевскую премию по физике 1965 года за исследования квантовой электродинамики.");
const einstein=person("Альберт Эйнштейн","Физик · нобелевский лауреат","Работал в патентном бюро, когда опубликовал важнейшие работы 1905 года. Нобелевская премия 1921 года.");
const douglass=person("Фредерик Дуглас","Писатель · общественный деятель","Родился в рабстве, научился читать вопреки запретам, стал писателем и борцом за отмену рабства.");
const keller=person("Хелен Келлер","Писательница · общественный деятель","Потеряла слух и зрение в детстве, с помощью учительницы Энн Салливан получила образование и окончила Рэдклиффский колледж.");
const washington=person("Букер Т. Вашингтон","Педагог","Родился в рабстве, получил образование и возглавил учебное заведение, выросшее в Университет Таскиги.");
const mandela=person("Нельсон Мандела","Общественный деятель · президент ЮАР","После десятилетий борьбы и заключения содействовал переходу ЮАР к демократии; лауреат Нобелевской премии мира 1993 года.");
const jobs=person("Стив Джобс","Предприниматель","Соосновал Apple; после ухода из компании работал над NeXT и Pixar, а позднее вернулся в Apple.");
const heldmann=person("Дженнифер Хелдманн","Планетолог NASA","Занималась исследованием воды и льда на планетах и участвовала в подготовке космических миссий.");
const obama=person("Барак Обама","Государственный деятель","Работал общественным организатором, получил юридическое образование и стал 44-м президентом США.");
const classic="https://classics.mit.edu/";
const marc=(book:string)=>classic+"Antoninus/meditations."+book+".html";
const ench=classic+"Epictetus/epicench.html";
const anal=classic+"Confucius/analects.1.1.html";
const tao="https://www.gutenberg.org/files/216/216-h/216-h.htm";
const desc="https://www.gutenberg.org/files/59/59-h/59-h.htm";
const bac="https://www.columbia.edu/cu/lweb/digital/collections/cul/texts/ldpd_7914458_000/pages/ldpd_7914458_000_00000271.html";
const way="https://www.gutenberg.org/files/43855/old/43855-h/43855-h.htm";
const aut="https://darwin-online.org.uk/converted/pdf/1958_autobiography_F1497.pdf";
const g="https://mathshistory.st-andrews.ac.uk/Biographies/Gauss/quotations/";
const p="https://mathshistory.st-andrews.ac.uk/Biographies/Poincare/quotations/";
const nasa="https://science.nasa.gov/people/katherine-johnson/";
const stanford="https://news.stanford.edu/stories/2005/06/youve-got-find-love-jobs-says";
const q=(id:string,author:QuoteAuthor,text:string,source:string,url:string):RealQuote=>({id,author,text,source,url});
// Sequence intentionally alternates disciplines and voices.
export const realQuotes:readonly RealQuote[]=[
 q("marcus-5-9",marcus,"Не падай духом, если не удалось всё сделать правильно; потерпев неудачу, вернись снова.","«Размышления», V, 9",marc("5.five")),
 q("johnson-best",katherine,"Делай всё, на что способен. Но люби то, что делаешь!","Совет будущим исследователям · NASA",nasa),
 q("confucius-2-15",confucius,"Учиться без размышления — напрасный труд; размышлять без учения — опасно.","«Лунь юй», II, 15",anal),
 q("gauss-learning",gauss,"Не знание, а сам процесс познания доставляет величайшее наслаждение.","Письмо к Бойяи, 1808 · MacTutor",g),
 q("douglass-progress",douglass,"Без борьбы нет прогресса.","Речь 1857 года · Библиотека Конгресса","https://www.loc.gov/item/2023632628/"),
 q("descartes-divide",descartes,"Разделять каждую рассматриваемую трудность на столько частей, сколько нужно для её решения.","«Рассуждение о методе», часть II",desc),
 q("lao-64",lao,"Путь в тысячу ли начинается с одного шага.","«Дао дэ цзин», гл. 64",tao),
 q("darwin-focus",darwin,"Привычка к энергичному труду и сосредоточенному вниманию была важнее всех отдельных занятий.","Автобиография, о путешествии на «Бигле»","https://www.gutenberg.org/ebooks/38629"),
 q("epictetus-1",epictetus,"Одни вещи в нашей власти, другие — нет.","«Энхиридион», § 1",ench),
 q("jobs-search",jobs,"Продолжай искать. Не соглашайся на меньшее.","Речь в Стэнфорде, 12 июня 2005",stanford),
 q("bacon-consider",bacon,"Читай не для спора и не для того, чтобы верить на слово, а чтобы взвешивать и обдумывать.","«О занятиях науками»",bac),
 q("newton-giants",newton,"Если я видел дальше других, то потому, что стоял на плечах гигантов.","Письмо Роберту Гуку, 1675/76 · Кембридж","https://libguides.cam.ac.uk/copyright/students/usingotherpeopleswork"),
 q("aristotle-practice",aristotle,"То, что нужно научиться делать, мы осваиваем, делая это.","«Никомахова этика», II, 1",classic+"Aristotle/nicomachaen.2.ii.html"),
 q("keller-tolerance",keller,"Высший результат образования — терпимость.","My Key of Life (1926) · архив AFB","https://www.afb.org/about-afb/history/helen-keller/helen-keller-quotes/helen-keller-quotes-education"),
 q("franklin-time",franklin,"Любишь жизнь? Тогда не растрачивай время, ведь из него состоит жизнь.","«Путь к богатству» (1758)",way),
 q("feynman-honest",feynman,"Первое правило — не обманывать самого себя.","Cargo Cult Science, речь в Caltech, 1974","https://calteches.library.caltech.edu/3043/"),
 q("marcus-8-36",marcus,"Не тревожь себя мыслями обо всей своей жизни сразу.","«Размышления», VIII, 36",marc("8.eight")),
 q("ada-patterns",ada,"Аналитическая машина ткёт алгебраические узоры, как жаккардовый станок — цветы и листья.","Примечание к описанию аналитической машины · MacTutor","https://mathshistory.st-andrews.ac.uk/Biographies/Lovelace/quotations/"),
 q("confucius-2-17",confucius,"Знать то, что знаешь, и признавать, что не знаешь неизвестного, — вот знание.","«Лунь юй», II, 17",anal),
 q("washington-progress",washington,"Успех измеряется не столько положением, которого достиг человек, сколько препятствиями, которые он преодолел.","«Из рабства», гл. II","https://www.gutenberg.org/ebooks/2376"),
 q("poincare-facts",poincare,"Наука строится из фактов, как дом из камней. Но груда камней — ещё не дом.","«Наука и гипотеза» · MacTutor",p),
 q("seneca-76",seneca,"Нужно учиться, пока чего-нибудь не знаешь, — а значит, всю жизнь.","«Нравственные письма к Луцилию», письмо 76","https://www.openscriptorium.com/read/seneca/076-letter-76"),
 q("einstein-question",einstein,"Самое важное — не переставать задавать вопросы.","LIFE, 2 мая 1955, с. 64 · цит. в исследовании Princeton","https://cognition.princeton.edu/sites/g/files/toruqf3386/files/cognition/files/liquinmetzlombrozo_final.pdf"),
 q("lao-33-self",lao,"Побеждающий других силён; побеждающий самого себя могуществен.","«Дао дэ цзин», гл. 33",tao),
 q("heldmann-opportunity",heldmann,"Ищи возможности и создавай их сама; не отказывайся от того, что хочешь исследовать.","Интервью NASA о научной карьере","https://www.nasa.gov/general/interview-with-jennifer-heldmann-research-scientist-in-the-planetary-systems-branch/"),
 q("descartes-order",descartes,"Начинать с простейшего и постепенно, шаг за шагом, восходить к более сложному.","«Рассуждение о методе», часть II",desc),
 q("marcus-4-2",marcus,"Не делай ничего без цели.","«Размышления», IV, 2",marc("4.four")),
 q("mandela-education",mandela,"Образование — самое мощное оружие, которым можно изменить мир.","Цитата в образовательной инициативе Фонда Манделы","https://www.nelsonmandela.org/nm100-education"),
 q("darwin-hypothesis",darwin,"Я старался быть готовым отказаться от любой гипотезы, как только факты окажутся против неё.","Автобиография, раздел о работе учёного",aut),
 q("confucius-1-8",confucius,"Если у тебя есть недостатки, не бойся исправлять их.","«Лунь юй», I, 8",anal),
 q("franklin-lost-time",franklin,"Потерянное время уже не найдёшь снова.","«Путь к богатству» (1758)",way),
 q("gauss-ripe",gauss,"Мало, но зрело.","Девиз, Pauca sed matura · MacTutor",g),
 q("epictetus-13",epictetus,"Если хочешь совершенствоваться, будь готов показаться несведущим.","«Энхиридион», § 13",ench),
 q("keller-teacher",keller,"Учитель — тот, кто вдыхает жизнь в знание.","Выступление перед National Education Association, 1938 · AFB","https://www.afb.org/about-afb/history/helen-keller/helen-keller-quotes/helen-keller-quotes-education"),
 q("bacon-experience",bacon,"Занятия совершенствуют природные способности, а опыт совершенствует сами занятия.","«О занятиях науками»",bac),
 q("obama-failure",obama,"Не позволяй неудачам определять тебя — пусть они учат тебя.","Обращение к школьникам, 8 сентября 2009","https://obamawhitehouse.archives.gov/realitycheck/the-press-office/remarks-president-a-national-address-americas-schoolchildren/"),
 q("marcus-12-17",marcus,"Если это неправильно, не делай; если это неправда, не говори.","«Размышления», XII, 17",marc("12.twelve")),
 q("ada-efficiency",ada,"Одной из важных целей является выбор порядка вычислений, который сокращает время их выполнения.","Примечания к аналитической машине · MacTutor","https://mathshistory.st-andrews.ac.uk/Biographies/Lovelace/quotations/"),
 q("confucius-2-11",confucius,"Тот, кто сохраняет старые знания и приобретает новые, может стать учителем.","«Лунь юй», II, 11",anal),
 q("darwin-speed",darwin,"Я не обладал той быстротой понимания и остроумием, которые так заметны у некоторых умных людей.","Автобиография, самооценка интеллектуальных качеств","https://en.wikisource.org/wiki/Autobiography_of_Charles_Darwin"),
 q("epictetus-10",epictetus,"При каждом событии спрашивай себя, каким умением ты располагаешь, чтобы правильно им воспользоваться.","«Энхиридион», § 10",ench),
 q("poincare-mistakes",poincare,"Да и сами математики не безошибочны.","Из высказывания о математических ошибках · MacTutor",p),
 q("franklin-industry",franklin,"Лень делает всё трудным, прилежание — лёгким.","«Путь к богатству» (1758)",way),
 q("marcus-4-3",marcus,"Спокойствие — не что иное, как упорядоченность ума.","«Размышления», IV, 3",marc("4.four")),
 q("aristotle-time",aristotle,"Умственная добродетель возникает и растёт благодаря обучению, а потому требует опыта и времени.","«Никомахова этика», II, 1",classic+"Aristotle/nicomachaen.2.ii.html"),
 q("confucius-1-1",confucius,"Разве не радостно учиться с постоянным усердием?","«Лунь юй», I, 1",anal),
 q("descartes-review",descartes,"Делать перечисления настолько полными и проверки настолько общими, чтобы быть уверенным, что ничто не упущено.","«Рассуждение о методе», часть II",desc),
 q("marcus-12-22",marcus,"Помни, что всё зависит от суждения, а суждение — в твоей власти.","«Размышления», XII, 22",marc("12.twelve")),
 q("epictetus-37",epictetus,"Взявшись за дело выше своих сил, ты не только не справишься с ним, но и оставишь то, с которым мог бы справиться.","«Энхиридион», § 37",ench),
 q("poincare-relations",poincare,"Математики изучают не объекты, а отношения между ними.","Высказывания Пуанкаре · MacTutor",p),
 q("confucius-4-17",confucius,"Увидев достойного человека, стремись стать ему равным; увидев недостойного, обрати взгляд на себя.","«Лунь юй», IV, 17",anal),
 q("lao-33-know",lao,"Знающий других проницателен; знающий себя мудр.","«Дао дэ цзин», гл. 33",tao),
 q("franklin-keys",franklin,"Ключ, которым часто пользуются, всегда блестит.","«Путь к богатству» (1758)",way),
 q("epictetus-20",epictetus,"Если выиграешь время и передышку, тебе будет легче владеть собой.","«Энхиридион», § 20",ench),
 q("marcus-4-1",marcus,"Разум превращает препятствие в материал для собственной деятельности.","«Размышления», IV, 1 (смысловой перевод)",marc("4.four")),
 q("bacon-observation",bacon,"Мудрость применения знаний приобретается наблюдением.","«О занятиях науками» (смысловой перевод)",bac),
 q("confucius-2-13",confucius,"Сначала действует, а затем говорит в соответствии со своими поступками.","«Лунь юй», II, 13",anal),
 q("ada-knowledge",ada,"Машина может сделать всё, что мы умеем приказать ей выполнить.","Примечание G к аналитической машине · MacTutor","https://mathshistory.st-andrews.ac.uk/Biographies/Lovelace/quotations/"),
 q("marcus-10-8",marcus,"Если утратишь свои принципы, быстро возвращайся к ним.","«Размышления», X, 8 (смысловой перевод)",marc("10.ten")),
 q("confucius-1-16",confucius,"Не огорчайся, что люди тебя не знают; огорчайся, что ты не знаешь людей.","«Лунь юй», I, 16",anal),
 q("epictetus-goal",epictetus,"Сначала скажи себе, кем хочешь быть, а затем делай то, что должен.","«Беседы», III, 23","https://oll-resources.s3.us-east-2.amazonaws.com/oll3/store/titles/1477/Epictetus_0755_EBk_v6.0.pdf"),
 q("marcus-renew",marcus,"Чаще находи в себе тихое убежище и обновляй себя.","«Размышления», IV, 3",marc("4.four")),
];
export const realQuoteCount=realQuotes.length;
export const quoteAuthorCount=new Set(realQuotes.map(q=>q.author.name)).size;
export function dailyQuote(day:string):RealQuote {
  const offset=Math.round((Date.parse(day+"T00:00:00Z")-Date.parse("2026-11-26T00:00:00Z"))/86400000);
  const index=Number.isFinite(offset)?((offset%realQuotes.length)+realQuotes.length)%realQuotes.length:0;
  return realQuotes[index];
}
