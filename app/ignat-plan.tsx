"use client";

import { BookOpen, ChartNoAxesColumnIncreasing, Clock3, Flag, CircleCheck, CircleAlert } from "lucide-react";
import { addDays, allLessons, dayLimit, dayLoad, formatDay, lessonClass, reserveById, lessonMarks, minutesLabel, monday, studyPlan, videoLoad, type AgendaItem, type Workspace } from "../lib/ignat-core";
import { routeSummary, subjectMilestones } from "../lib/ignat-planner";
import { defaultPlannerPreferences } from "../lib/ignat-planner-types";
import { fipiArchivedLessons } from "../lib/ignat-content";

const references = {
  format: "https://fipi.ru/ege/demoversii-specifikacii-kodifikatory",
  mathMethods: "https://doc.fipi.ru/ege/analiticheskie-i-metodicheskie-materialy/2026/ma_mr_2026.pdf",
  physicsMethods: "https://doc.fipi.ru/ege/analiticheskie-i-metodicheskie-materialy/2026/fi_mr_2026.pdf",
  russianMethods: "https://doc.fipi.ru/ege/analiticheskie-i-metodicheskie-materialy/2026/ru_mr_2026.pdf",

  changes: "https://doc.fipi.ru/ege/demoversii-specifikacii-kodifikatory/2027/Izmeneniya_KIM_EGE_2027.pdf",
  exam: "https://edu.gov.ru/press/12259/sergey-kravcov-proekty-grafika-provedeniya-ekzamenov-pozvolyayut-uchenikam-spokoyno-i-kachestvenno-podgotovitsya-k-nim/",
  rules: "https://docs.edu.gov.ru/document/1fa37c5fa4e6e93540728d394e3310e7/",
};
const months = [
  ["2026-11", "Ноябрь"], ["2026-12", "Декабрь"], ["2027-01", "Январь"], ["2027-02", "Февраль"],
  ["2027-03", "Март"], ["2027-04", "Апрель"], ["2027-05", "Май"], ["2027-06", "Июнь"],
];
const shortDate=(d:string|null)=>d?formatDay(d,{day:"numeric",month:"short"}):"Не рассчитано";

export function PlanView({ items, state, today, onPlanner }: { items: AgendaItem[]; state: Workspace; today: string; onPlanner?:()=>void }) {
  const forecast=studyPlan.forecastAudit;
  const active=items.filter(i=>!i.skipped);
  const study=active.filter(i=>i.day>=studyPlan.start&&i.day<=studyPlan.finish);
  const first=studyPlan.start;
  const periodDays=Math.max(1,Math.round((Date.parse(studyPlan.finish)-Date.parse(first))/86400000)+1);
  const preferences={...defaultPlannerPreferences,...state.plannerPreferences};
  const route=routeSummary(state,today,items);
  const milestones=subjectMilestones(state,items,new Map(items.map(i=>[i.id,i.day])));
  const catalog=allLessons(state);
  const registry=(subject:"math"|"physics")=>{const rows=catalog.filter(l=>l.subject===subject);return rows.length+" · "+rows.filter(l=>lessonMarks(state,l).watched&&!state.skipped?.[l.id]).length+" просмотрено"};
  const beyond=active.filter(i=>i.day>studyPlan.finish&&!i.checked);
  const totals=dayLoad(study);
  const max=Math.max(...months.map(([m])=>dayLoad(study.filter(i=>i.day.startsWith(m))).total),1);
  const days=[...new Set(study.map(i=>i.day))].map(day=>({day,rows:study.filter(i=>i.day===day)}));
  const bad=days.filter(d=>dayLoad(d.rows).total>Math.min(dayLimit(d.day),preferences.dailyMinutes)||videoLoad(d.rows).overloaded).length;
  const weekly=new Map<string,number>();
  for(const d of days)weekly.set(monday(d.day),(weekly.get(monday(d.day))??0)+dayLoad(d.rows).total);
  const peak=Math.max(0,...days.map(x=>dayLoad(x.rows).total));
  const peakWeek=Math.max(0,...weekly.values());
  const nLong=days.filter(d=>dayLoad(d.rows).total>540).length;
  const fullWeeks=[...weekly.entries()].filter(([w])=>w>=first&&addDays(w,6)<=studyPlan.finish).sort(([a],[b])=>a.localeCompare(b));
  const typicalWeeks=fullWeeks.filter(([,n])=>n>=2880&&n<=3120).length;
  const firstFullWeek=fullWeeks[0]?.[1]??0;
  const onDemand=catalog.filter(l=>lessonClass(l.id)?.onDemand);
  const linked=new Map(Object.entries(state.assigned??{}).map(([slotId,lessonId])=>[lessonId,slotId]));
  const actualSlot=(r:AgendaItem)=>r.slotId??(r.lessonId?linked.get(r.lessonId):undefined);
  const slotBudget=(subject:"math"|"physics",kind:"forecast"|"click")=>{const rows=active.filter(r=>r.subject===subject&&actualSlot(r)&&reserveById(actualSlot(r)!)?.kind===kind);return {count:new Set(rows.map(actualSlot)).size,minutes:dayLoad(rows).total}};
  const mathClick=slotBudget("math","click"),physicsClick=slotBudget("physics","click");
  const forecastMath=slotBudget("math","forecast");
  const capWeeks=new Map<string,number>();
  for(let d=first;d<=studyPlan.finish;d=addDays(d,1)){const w=monday(d);capWeeks.set(w,(capWeeks.get(w)??0)+Math.min(dayLimit(d),preferences.dailyMinutes))}
  const rawFree=[...capWeeks].reduce((n,[w,cap])=>n+Math.max(0,Math.min(cap,preferences.weeklyMinutes)-(weekly.get(w)??0)),0);
  const missingPhysics=fullWeeks.filter(([w])=>addDays(w,6)<=studyPlan.theoryEnd&&!study.some(i=>i.day>=w&&i.day<=addDays(w,6)&&i.priority==="required"&&(i.kind==="practice"&&(i.subject==="physics"||i.subject==="mixed")&&i.minutes>=40||i.kind==="webinar"&&i.subject==="physics"&&i.webinarPractice))).map(([w])=>w);
  const over=bad>0||peakWeek>preferences.weeklyMinutes;
  return <div className="plan-stack">
    <section className="panel audit-card">
      <div className="section-title"><h2>Аудит текущего личного календаря</h2><Flag size={22}/></div>
      <div className={"forecast-pill "+(over?"warn":"good")}>{over?<CircleAlert size={16}/>:<CircleCheck size={16}/>} {over?"Есть превышение лимитов":"Лимиты нагрузки соблюдены"}</div>
      <p>Данные пересчитаны по твоему сохранённому календарю, включая ручные переносы. Период: <b>{formatDay(first)} – {formatDay(studyPlan.finish)}</b> · {periodDays} календарных дней, {days.length} дней с блоками. Всего <b>{minutesLabel(totals.total)}</b> (с резервами и дополнительными). {beyond.length>0&&<>После 19 июня остаётся ещё {beyond.length} блоков.</>}</p>
      <div className="kpi-grid">
        <div><strong>{minutesLabel(Math.round(totals.total/periodDays))}</strong><span>среднее за календарный день</span></div>
        <div><strong>{minutesLabel(peak)}</strong><span>самый плотный день</span></div>
        <div><strong>{minutesLabel(peakWeek)}</strong><span>пик недели со всеми блоками</span></div>
      </div>
      <p><strong>Две теории разных предметов + один практический блок.</strong> Это может быть третий вебинар по прототипам или самостоятельная нарешка по уже пройденному материалу. При одной теории или без теории — не более двух видео. ДЗ и короткое повторение учитываются во времени, а не в количестве вебинаров.</p>
      <p>11 часов — абсолютный потолок, не ежедневная норма. Рабочие пределы: {minutesLabel(preferences.dailyMinutes)} в день и {minutesLabel(preferences.weeklyMinutes)} в неделю. В текущем календаре <strong>{nLong} дней</strong> больше 9 часов и {days.filter(d=>videoLoad(d.rows).total===3).length} дней с двумя теориями и третьим практическим видео. Облегчённый день выбирается гибко, с 27 декабря по 10 января не больше 6 ч; Воскресенье — до 4 ч. 30 ноября, 31 декабря, 1 и 5 января — отдых. Смены ПВЗ 2/2 (10:00–20:00) отмечены в календаре.</p>
      <p>Ориентир 48–52 ч за обычную полную неделю; базовый темп — 50 ч. Первая полная неделя текущего календаря: <b>{minutesLabel(firstFullWeek)}</b>. <b>{typicalWeeks} из {fullWeeks.length}</b> полных недель — в диапазоне 48–52 ч. Неиспользованная расчётная ёмкость до 19 июня: <b>{minutesLabel(rawFree)}</b>. Это распределённые свободные минуты, а не запас готовых дней: их не всегда можно использовать для целого вебинара и ДЗ.</p>
    </section>
    <div className="phase-grid">
      <article className="panel phase-card"><span className="phase-icon"><Flag size={22}/></span><span>До {formatDay(studyPlan.theoryEnd)}</span><h2>Теория + закрепление</h2>
        <p>По текущему календарю известные записи с ДЗ: математика — {shortDate(milestones.math.knownEnd)}, физика — {shortDate(milestones.physics.knownEnd)}. С прогнозными окнами: математика — <b>{shortDate(milestones.math.coreEnd)}</b>; весь первый этап — <b>{shortDate(route.theory.last)}</b>.</p>
        <p>Русский — отдельные блоки. До завершения теории — тематические пробники по изученному. {missingPhysics.length>0?<>Проверь физическую практику: {missingPhysics.map(w=>formatDay(w)+" – "+formatDay(addDays(w,6))).join("; ")} — нет обязательного самостоятельного блока ≥40 мин (физика или смешанный) либо практического вебинара по физике.</>:"В полных неделях первого этапа есть физические практикумы либо видео по практике."}</p>
      </article>
      <article className="panel phase-card"><span className="phase-icon"><BookOpen size={22}/></span><span>До {formatDay(studyPlan.finish)}</span><h2>«Щелчок» и варианты</h2>
        <p><b>{milestones.math.clickCount} открытых окон математики</b> до {shortDate(milestones.math.clickEnd)}; <b>{milestones.physics.clickCount} окон физики</b> до {shortDate(milestones.physics.clickEnd)}. Весь этап — {shortDate(route.final.last)}. Темы окон — ориентиры для повторения, не объявленная программа курса.</p>
        <p>Полные варианты и их разборы остаются отдельными блоками. Время «Щелчка» — резерв на уникальную практику. Одни и те же прототипы повторно не обязательны.</p>
      </article>
    </div>

    <section className="panel audit-card">
      <div className="section-title"><h2>Корректировка по ФИПИ-2027</h2><CircleCheck size={21}/></div>
      <p>28 ноября: по твоему решению четыре записи из блока проектного задания №17 исключены из обязательной программы и календаря вместе с ДЗ. Это не отметка о выполнении и не подтверждённый повтор. Исходные названия сохранены здесь; содержание самих видео не подтверждено.</p>
      <div className="table-scroll"><table className="change-table"><thead><tr><th>ID</th><th>Исключённая запись</th><th>Время с ДЗ</th></tr></thead><tbody>{fipiArchivedLessons.map(l=><tr key={l.id}><th scope="row">{l.id}</th><td>{l.title}</td><td>{minutesLabel(l.video+l.homework)}</td></tr>)}</tbody></table></div>
      <p>Производная, задачи на экстремумы в утверждённом формате, экономика №16 и прогнозные окна сохранены. Не нужно заполнять высвободившиеся минуты повторяющимися видео. Фактическая нагрузка нового календаря рассчитана выше.</p>
      <p className="quiet">Решение основано на окончательной модели ФИПИ, а не на отменённом августовском проекте. <a href={references.format} target="_blank" rel="noreferrer">Демоверсии и спецификация</a>.</p>
    </section>
    <section className="panel audit-card">
      <div className="section-title"><h2>Реестр и прогноз</h2><ChartNoAxesColumnIncreasing size={21}/></div>
      <div className="table-scroll"><table className="change-table"><thead><tr><th>Раздел</th><th>Известные записи</th><th>Прогнозные окна</th></tr></thead><tbody>
        <tr><th scope="row">Математика</th><td>{registry("math")}</td><td>{forecastMath.count} окон · {minutesLabel(forecastMath.minutes)}</td></tr>
        <tr><th scope="row">Физика</th><td>{registry("physics")}</td><td>Годовой календарь указан в PDF</td></tr>
        <tr><th scope="row">«Щелчок» · математика</th><td>Расписание 2027 не известно</td><td>{mathClick.count} окон · {minutesLabel(mathClick.minutes)}</td></tr>
        <tr><th scope="row">«Щелчок» · физика</th><td>Расписание 2027 не известно</td><td>{physicsClick.count} окон · {minutesLabel(physicsClick.minutes)}</td></tr>
      </tbody></table></div>
      <p>В физическом PDF 95 вебинаров, 37 уроков в виде роликов и 6 записей. Они остаются полноценными занятиями, не видеоконспектами. Математика: 72 осенние записи на снимках и 18 КМБ из архивного реестра; даты КМБ из кабинета не подтверждены. Места с неполными названиями помечены в карточках.</p>
      <p><b>Прошлогодняя математика:</b> в видимой части скриншотов января–апреля примерно {forecast.mathHistory.jan}, {forecast.mathHistory.feb}, {forecast.mathHistory.mar}, {forecast.mathHistory.apr} занятий соответственно. Это ориентир около четырёх в неделю, а не расписание 2027. В новом календаре предусмотрено {forecastMath.count} окон. После выхода расписания добавляй уникальные вебинары в подходящие дни и освобождай дополнительные блоки по мере необходимости. Формат сверяется после публикации реальной записи. Число окон и учитываемое время могут меняться после согласованного пересчёта.</p>
      <p>Оценка одного будущего математического занятия — {minutesLabel(forecast.mathVideoMinutes)} просмотра и {minutesLabel(forecast.mathHomeworkMinutes)} ДЗ. «Щелчок» — {minutesLabel(forecast.clickVideoMinutes)} + {minutesLabel(forecast.clickHomeworkMinutes)} закрепления. Число окон «Щелчка» — выделенный бюджет времени; физическая программа 2027 пока неизвестна. Исторический ориентир «Щелчка» — 28 окон суммарно; часть может оказаться альтернативной практикой.</p>
      <p>В текущем реестре {catalog.length} именованных занятий; {onDemand.length} дополнительных доступно по необходимости, без обязательных дат. Шпаргалка по планиметрии — справка. Видеоконспекты, разборы для 10 класса и стартовая диагностика не включены. По старым физическим урокам без подтверждённого ДЗ факт не придуман.</p>
      {onDemand.length>0&&<details className="panel disclosure"><summary>Дополнительные записи по необходимости · {onDemand.length}</summary><div className="table-scroll"><table className="change-table"><thead><tr><th>ID</th><th>Запись</th><th>Просмотр + ДЗ</th></tr></thead><tbody>{onDemand.map(l=><tr key={l.id}><td>{l.id}</td><td>{l.title}</td><td>{minutesLabel(l.video+l.homework)}</td></tr>)}</tbody></table></div></details>}
      <p>F064 / F065 — одинаковый заголовок, разные исходные даты. Не исключай запись, пока не подтверждено совпадение содержания. При заполнении резервов используй настоящий заголовок, формат и время.</p>
      <p className="hint"><b>Нумерация ЕГЭ-2027:</b> утверждённые документы ФИПИ от 13 ноября сохранили структуру профильной математики (19 задач, 32 первичных балла). Некоторые заголовки курса содержат номера августовского проекта с 20 заданиями. Они сохранены для поиска записи, но не являются актуальной нумерацией экзамена. Например, планиметрия второй части: №18 курса → №17 ФИПИ; параметры №19 → №18; теория чисел №20 → №19. Экономическая задача в утверждённой структуре — №16 с развёрнутым ответом: отрабатывай оформление, а не только числовой ответ. <a href={references.changes} target="_blank" rel="noreferrer">Изменения КИМ ФИПИ</a>.</p>
      <div className="source-links"><a href={references.format} target="_blank" rel="noreferrer">ФИПИ · материалы для практики</a></div>
    </section>

    <section className="panel audit-card">
      <div className="section-title"><h2>Типичные ошибки ЕГЭ-2026 · методички ФИПИ</h2><BookOpen size={21}/></div>
      <p>Официальный разбор экзамена 2026 года — ориентир для выбора новой практики и анализа своих ошибок. Для структуры и критериев экзамена 2027 сверяй актуальную спецификацию.</p>
      <div className="table-scroll"><table className="change-table"><thead><tr><th>Предмет</th><th>Фокус тренировки</th><th>Материал</th></tr></thead><tbody>
        <tr><th>Профильная математика</th><td>№14, 17 — разведённое по шагам доказательство и вычисления в геометрии; №18 — параметры, №19 — обоснование и проверка всех случаев.</td><td><a href={references.mathMethods} target="_blank" rel="noreferrer">Методичка PDF</a></td></tr>
        <tr><th>Физика</th><td>№21–26: качественные объяснения, выбор закона, расчёт с полным оформлением и обоснованием применимости.</td><td><a href={references.physicsMethods} target="_blank" rel="noreferrer">Методичка PDF</a></td></tr>
        <tr><th>Русский язык</th><td>Сочинение — проверка по критериям, связность и аргументация; пунктуация — анализ конструкции предложения и собственных ошибок.</td><td><a href={references.russianMethods} target="_blank" rel="noreferrer">Методичка PDF</a></td></tr>
      </tbody></table></div>
    </section>

    <section className="panel audit-card">
      <div className="section-title"><h2>Устойчивость сроков · текущие сценарии</h2><CircleAlert size={21}/></div>
      <p>Сравни расчёт 48, 50 и 52 ч/нед. в разделе «Пересчёт плана». Это сценарии, а не гарантии: доступность будущих записей, фактическая скорость решения и длительности ДЗ неизвестны.</p>
      {onPlanner&&<button className="button subtle" onClick={onPlanner}>Пересчитать текущий план</button>}
      <p><strong>Смены ПВЗ могут прервать длинный вебинар. Проверь фактическое время в первых двух рабочих циклах.</strong> Каждую неделю сверяй реальные часы и самостоятельные проверки новых задач; не засчитывай просмотр за освоение.</p>
    </section>

    <section className="panel audit-card">
      <div className="section-title"><h2>Нагрузка по месяцам</h2><Clock3 size={21}/></div>
      <div className="month-table" role="region" aria-label="Нагрузка по месяцам" tabIndex={0}><table>
        <thead><tr><th>Месяц</th><th>Основное</th><th>Резерв</th><th>Доп.</th><th>Всего</th></tr></thead>
        <tbody>{months.map(([month,label])=>{const load=dayLoad(study.filter(i=>i.day.startsWith(month)));return <tr key={month}><th scope="row">{label}<div className="month-bar" aria-hidden="true"><i style={{width:`${100*load.total/max}%`}}/></div></th><td>{minutesLabel(load.required)}</td><td>{minutesLabel(load.reserved)}</td><td>{minutesLabel(load.optional)}</td><td><b>{minutesLabel(load.total)}</b></td></tr>})}</tbody>
      </table></div>
    </section>

    <section className="panel audit-card">
      <div className="section-title"><h2>Даты экзаменов и личные рубежи</h2></div>
      <p>Ориентиры {formatDay(studyPlan.theoryEnd)} и {formatDay(studyPlan.finish)} — личные рубежи, не даты ЕГЭ. Индивидуальная дата экзамена для выпускника прошлых лет не подтверждена. Её нужно уточнить при регистрации; если назначен ранний экзамен, финальное повторение необходимо перенести до него. <a href={references.exam} target="_blank" rel="noreferrer">Проект расписания</a> · <a href={references.rules} target="_blank" rel="noreferrer">Порядок ГИА</a>.</p>
    </section>
  </div>;
}
