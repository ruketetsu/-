"use client";
import {useEffect,useMemo,useState} from "react";
import {CircleAlert,FileDown,ShieldCheck,Upload} from "lucide-react";
import {previewBackup} from "../lib/ignat-backup";
import {downloadFile,SectionTitle,type Shared} from "./ignat-ui";

export function BackupPanel({shared}:{shared:Shared}){
  const [payload,setPayload]=useState("");
  const [filename,setFilename]=useState("");
  const [includeCalendar,setIncludeCalendar]=useState(false);
  const [error,setError]=useState("");
  const [confirm,setConfirm]=useState(false);
  const preview=useMemo(()=>{
    if(!payload)return null;
    try{return {result:previewBackup(shared.state,payload,includeCalendar,shared.today)}}
    catch(e){return {error:e instanceof Error?e.message:"Не удалось прочитать копию."}}
  },[shared.state,payload,includeCalendar,shared.today]);
  useEffect(()=>setConfirm(false),[shared.revision,includeCalendar,payload]);
  async function read(file:File|undefined){
    setPayload("");setFilename("");setError("");setConfirm(false);
    if(!file)return;
    if(file.size>1_700_000){setError("Файл слишком большой для восстановления за один раз.");return}
    try{setPayload(await file.text());setFilename(file.name)}catch{setError("Не удалось открыть файл.")}
  }
  const result=preview&&"result" in preview?preview.result:undefined;
  return <section className="panel padded backup-section">
    <div className="feature-top"><span className="card-icon"><ShieldCheck size={23}/></span><div><h2>Резервная копия и восстановление</h2><p>Скачай JSON со своими отметками, расписанием, учебным временем и журналами. При восстановлении новые данные никогда не будут заменены старыми.</p></div><button className="button subtle" disabled={shared.locked} onClick={()=>downloadFile("ignat-progress-"+shared.today+".json",JSON.stringify(shared.state,null,2),"application/json")}><FileDown size={17}/> Скачать копию</button></div>
    <details className="backup-details"><summary><Upload size={17}/> Восстановить недостающие записи</summary><div className="backup-restore-body"><p className="quiet">Прочитай предварительный просмотр. Конфликтующие значения останутся текущими. Таймер и старый механизм отмены из файла не будут восстановлены.</p>
      <label className="editor-label">JSON-файл из Игната<input type="file" accept=".json,application/json" onChange={e=>void read(e.target.files?.[0])}/></label>
      <label className="check-label"><input type="checkbox" checked={includeCalendar} onChange={e=>setIncludeCalendar(e.target.checked)}/><span>Восстановить также отсутствующие изменения календаря и свои вебинары <small>Отключи, если нужно вернуть только отметки и статистику.</small></span></label>
      {error&&<p className="notice" role="alert">{error}</p>}{preview&&"error" in preview&&<p className="notice" role="alert">{preview.error}</p>}
      {result&&<div className="backup-preview"><strong>{filename}</strong><div className="knowledge-kpis"><div><small>Добавится</small><strong>{result.added}</strong></div><div><small>Уже совпадает</small><strong>{result.unchanged}</strong></div><div><small>Конфликты</small><strong>{result.conflicts}</strong></div></div>{result.ignored>0&&<p className="quiet">Пропущено по настройке или отсутствующим связям: {result.ignored} записей.</p>}
        {result.warnings.map(w=><p key={w} className="quiet">{w}</p>)}
        <div className="table-scroll"><table className="change-table backup-table"><thead><tr><th>Раздел</th><th>Добавится</th><th>Конфликты</th><th>Пропущено</th></tr></thead><tbody>{result.categories.map(c=><tr key={c.key}><td>{c.label}</td><td>{c.added}</td><td>{c.conflict}</td><td>{c.ignored}</td></tr>)}</tbody></table></div>
        {!!result.issues.length&&<div className="notice"><CircleAlert size={18}/><div><b>Копия нарушила бы текущий график.</b>{result.issues.map(i=><p key={i}>{i}</p>)}</div></div>}
        {confirm?<div className="confirm-plan"><strong>Добавить {result.added} недостающих записей?</strong><div className="detail-actions"><button className="button primary" disabled={shared.locked||!!shared.state.timer||!!result.issues.length} onClick={async()=>{if(await shared.save({type:"restoreBackup",payload,includeCalendar,expectedRevision:shared.revision,signature:result.signature})){setPayload("");setFilename("");setConfirm(false)}}}>Да, восстановить</button><button className="button subtle" onClick={()=>setConfirm(false)}>Отмена</button></div></div>:<button className="button subtle" disabled={shared.locked||!!shared.state.timer||!result.added||!!result.issues.length} onClick={()=>setConfirm(true)}>Восстановить недостающие</button>}
        {!!shared.state.timer&&<p className="hint">Сначала заверши активный таймер.</p>}
      </div>}
    </div></details>
  </section>;
}
