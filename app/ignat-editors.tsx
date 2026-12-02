"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import {
  addDays, allAgenda, allLessons, dayLimit, formatDay, homeworkDay, lessonById, lessonMarks,
  minutesLabel, reserveById, reserveDate, scheduledLessons, studyPlan, subjectNames,
  type Reserve, type StudyAction, type Subject, type Workspace,
} from "../lib/ignat-core";

export type EditorType =
  | { type: "lesson"; day: string }
  | { type: "schedule"; id: string; fallback: string }
  | { type: "reserve"; id: string };

type EditorProps = {
  state: Workspace; locked: boolean; close: () => void;
  save: (action: StudyAction) => Promise<boolean>;
};
const field = (data: FormData, key: string) => String(data.get(key) ?? "").trim();

export function Editors({ mode, ...props }: { mode: EditorType } & EditorProps) {
  switch (mode.type) {
    case "lesson": return <NewLesson {...props} initialDay={mode.day} />;
    case "schedule": return <EditDate {...props} id={mode.id} fallback={mode.fallback} />;
    case "reserve": return <FillReserve {...props} id={mode.id} />;
  }
}

function Form({ submit, run, locked, close, children }: {
  submit: string; run: (data: FormData) => Promise<void>; locked: boolean; close: () => void; children: ReactNode;
}) {
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!locked) await run(new FormData(event.currentTarget));
  }
  return <form className="editor" onSubmit={onSubmit}>
    {children}
    <div className="detail-actions">
      <button className="button primary" disabled={locked} type="submit">{submit}</button>
      <button className="button subtle" type="button" onClick={close}>Отмена</button>
    </div>
  </form>;
}

function proposedDay(day: string) {
  let next = day < studyPlan.start ? studyPlan.start : day;
  while (dayLimit(next) === 0) next = addDays(next, 1);
  return next;
}

function DateHint({ day }: { day: string }) {
  if (day && !/^20\d{2}-\d{2}-\d{2}$/.test(day)) return <p className="hint">Укажи дату с четырёхзначным годом.</p>;
  return <p className="muted">{day ? "ДЗ запланировано на " + formatDay(homeworkDay(day)) + "." : "Запись будет доступна в реестре."}</p>;
}

function DurationFields({ video, homework }: { video: number; homework: number }) {
  return <div className="editor-row">
    <label>Просмотр с паузами, мин<input type="number" name="video" min={10} max={480} required defaultValue={video} /></label>
    <label>ДЗ или закрепление, мин<input type="number" name="homework" min={10} max={300} required defaultValue={homework} /></label>
  </div>;
}

function NewLesson({ state, locked, close, save, initialDay, slot }: EditorProps & { initialDay: string; slot?: Reserve }) {
  const [subject, setSubject] = useState<Subject>(slot?.subject ?? "math");
  const [day, setDay] = useState(() => proposedDay(initialDay));
  const [release, setRelease] = useState("");
  return <Form submit={slot ? "Заполнить окно" : "Добавить вебинар"} {...{ locked, close }} run={async (data) => {
    const code = field(data, "code");
    const placement = day || null;
    const duration = { video: Number(field(data, "video")), homework: Number(field(data, "homework")) };
    const existing = code ? allLessons(state).find((lesson) => lesson.id.toLowerCase() === code.toLowerCase()) : undefined;
    const action: StudyAction = existing
      ? { type: "schedule", id: existing.id, day: placement, duration, slotId: slot?.id }
      : { type: "lesson", slotId: slot?.id, day: placement, lesson: { id: code || crypto.randomUUID(), title: field(data, "title"), release: release || null, subject, format:field(data,"format")==="practice"?"practice":"theory", ...duration } };
    if (await save(action)) close();
  }}>
    {slot ? <p className="muted">{subjectNames[slot.subject]} · резерв на {formatDay(slot.day)}</p> :
      <label>Предмет<span className="native-select"><select value={subject} onChange={(e) => setSubject(e.target.value as Subject)}>
        <option value="math">{subjectNames.math}</option><option value="physics">{subjectNames.physics}</option>
      </select><ChevronDown size={17} /></span></label>}
    <label>Точное название записи<input name="title" required maxLength={210} placeholder="Название из кабинета курса" /></label>
    <label>Формат вебинара<span className="native-select"><select name="format" defaultValue={slot?.kind==="click"?"practice":slot?.assumedFormat??"theory"}><option value="theory">Теория / новая тема</option><option value="practice">Практика / повторение пройденного</option></select><ChevronDown size={17}/></span></label>
    {slot&&<p className="quiet">Формат окна — прогноз. Выбери настоящий формат записи, не называй новую теорию практикой ради расписания.</p>}
    <div className="editor-row">
      <label>ID записи, если известен<input name="code" pattern="[A-Za-z0-9_\-]{1,64}" maxLength={64} placeholder="Например, M073" /></label>
      <label>Дата выхода, если известна<input type="date" value={release} onInput={(e) => setRelease(e.currentTarget.value)} onChange={(e) => setRelease(e.currentTarget.value)} /></label>
    </div>
    <DurationFields key={subject} video={slot?.video ?? 150} homework={slot?.homework ?? (subject === "math" ? 60 : 90)} />
    <label>Дата просмотра<input type="date" value={day} required={!!slot} min={release > studyPlan.start ? release : studyPlan.start} onInput={(e) => setDay(e.currentTarget.value)} onChange={(e) => setDay(e.currentTarget.value)} /></label>
    <DateHint day={day} />
  </Form>;
}

function EditDate({ id, fallback, state, locked, close, save }: EditorProps & { id: string; fallback: string }) {
  const item = lessonById(state, id);
  const planned = scheduledLessons(state).find((entry) => entry.lessonId === id)?.day;
  const marks = item ? lessonMarks(state, item) : undefined;
  const history = !!(marks?.watched || marks?.homework);
  const [day, setDay] = useState(() => history ? (planned ?? "") : planned ?? proposedDay(item?.release && item.release > fallback ? item.release : fallback));
  if (!item) return <p>Запись не найдена.</p>;
  const hwDay=planned?(state.blockDates?.["hw-"+id]??homeworkDay(planned)):null;
  return <Form submit={history?"Сохранить длительность":"Сохранить в календаре"} {...{ locked, close }} run={async (data) => {
    if (await save({ type: "schedule", id, day: history?(planned??null):(day||null), duration: { video: Number(field(data, "video")), homework: Number(field(data, "homework")) } })) close();
  }}>
    <p><strong>{item.title}</strong></p>
    {history?<div className="hint"><strong>{planned?"Дата просмотра: "+formatDay(planned):"Запись вне календаря"}</strong><p>Вебинар уже отмечен. Чтобы не нарушить историю, дата сохранится; можно уточнить только длительность.{hwDay?" ДЗ: "+formatDay(hwDay)+".":""}</p></div>:<label>Дата просмотра<input type="date" value={day} min={item.release && item.release > studyPlan.start ? item.release : studyPlan.start} onInput={(e) => setDay(e.currentTarget.value)} onChange={(e) => setDay(e.currentTarget.value)} /></label>}
    <DurationFields video={item.video} homework={item.homework} />
    {!history&&<>{planned&&day===planned&&hwDay?<p className="muted">ДЗ запланировано на {formatDay(hwDay)}.</p>:<DateHint day={day} />}{planned&&day&&<button type="button" className="text-button fit" onClick={() => setDay("")}>Убрать дату из календаря</button>}</>}
  </Form>;
}

function FillReserve({ id, state, locked, close, save }: EditorProps & { id: string }) {
  const base = reserveById(id);
  const slot = base ? {...base,day:reserveDate(state,base)} : undefined;
  const [mode, setMode] = useState<"new" | "select">("new");
  if (!slot) return <p>Резервное окно не найдено.</p>;
  const outcome = state.reserveOutcome?.[id];
  return <div className="detail-stack">
    <div className="detail-meta"><span className="pill">{subjectNames[slot.subject]} · {slot.kind === "click" ? "Щелчок (прогноз)" : "Прогноз"}</span><span>{formatDay(slot.day)} · {minutesLabel(slot.video)} + ДЗ {minutesLabel(slot.homework)}</span></div>
    <p>{allAgenda(state).find(r=>r.id===slot.id)?.detail??slot.detail}</p>
    {slot.kind==="click"&&<p className="quiet">Если новой уникальной записи нет, используй отведённые минуты на новые задачи из <a href="https://3.shkolkovo.online/" target="_blank" rel="noreferrer">каталога Школково</a> или <a href="https://ege.fipi.ru/bank/" target="_blank" rel="noreferrer">открытого банка ФИПИ</a>. Отмечай тематическую практику только после её выполнения, по ошибкам и фактическим результатам.</p>}
    {outcome ? <div className="hint"><strong>{outcome === "practiced" ? "Тематическая практика отмечена" : "Окно освобождено"}</strong>
      <button className="button subtle" disabled={locked} onClick={() => void save({ type: "reserve", id, outcome: "open" })}>Вернуть окно</button></div> :
      <>
        <div className="segments" aria-label="Как заполнить окно">
          <button type="button" aria-pressed={mode === "new"} onClick={() => setMode("new")}>Новая запись</button>
          <button type="button" aria-pressed={mode === "select"} onClick={() => setMode("select")}>Запись из реестра</button>
        </div>
        {mode === "new" ? <NewLesson state={state} locked={locked} close={close} save={save} initialDay={slot.day} slot={slot} /> :
          <SelectLesson state={state} locked={locked} close={close} save={save} slot={slot} />}
        <details className="skip-field"><summary>Другое действие с окном</summary>
          <div className="detail-actions">
            {slot.kind === "click" && <button className="button subtle" disabled={locked}
              onClick={() => void save({ type: "reserve", id, outcome: "practiced" })}>Отметить тематическую практику</button>}
            <button className="button subtle" disabled={locked}
              onClick={() => void save({ type: "reserve", id, outcome: "duplicate" })}>Освободить окно после сверки</button>
          </div>
        </details>
      </>}
  </div>;
}

function SelectLesson({ slot, state, close, save, locked }: EditorProps & { slot: Reserve }) {
  const booked = new Set(Object.values(state.assigned ?? {}));
  const rows = allLessons(state).filter((item) => item.subject === slot.subject && !booked.has(item.id) && !state.skipped?.[item.id] && !lessonMarks(state, item).watched);
  const [id, setId] = useState("");
  const [date, setDate] = useState(slot.day);
  const match = rows.find((row) => row.id === id);
  return <Form submit="Поставить в резервное окно" {...{ locked, close }} run={async (data) => {
    if (await save({
      type: "schedule", id, day: date, slotId: slot.id,
      duration: { video: Number(field(data, "video")), homework: Number(field(data, "homework")) },
    })) close();
  }}>
    <p className="muted">У записи будет одна дата в календаре. Если она уже была запланирована, вебинар и его ДЗ перенесутся в это окно.</p>
    <label>Вебинар из реестра<span className="native-select">
      <select value={id} required onChange={(e) => {
        setId(e.target.value);
        const lesson = rows.find((row) => row.id === e.target.value);
        if (lesson?.release && lesson.release > date) setDate(proposedDay(lesson.release));
      }}>
        <option value="">Выбрать запись</option>{rows.map((row) => <option value={row.id} key={row.id}>{row.id} · {row.title}</option>)}
      </select><ChevronDown size={17} /></span></label>
    <DurationFields key={id} video={match?.video ?? slot.video} homework={match?.homework ?? slot.homework} />
    <label>Дата просмотра<input type="date" value={date} required min={match?.release && match.release > studyPlan.start ? match.release : studyPlan.start}
      onInput={(e) => setDate(e.currentTarget.value)} onChange={(e) => setDate(e.currentTarget.value)} /></label>
    <DateHint day={date} />
  </Form>;
}
