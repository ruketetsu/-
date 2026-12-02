import {actionSchema,dateAt,emptyWorkspace,StudyRuleError,type StudyAction,type StudySnapshot,type Workspace} from "./ignat-core";
import {upgradeCalendar} from "./ignat-calendar-upgrade";
import {applyWorkspaceAction} from "./ignat-planner";

export class WorkspaceStorageError extends Error {
  constructor(message:string,public status:number=503){super(message)}
}
export async function loadStudy(db:D1Database,userId:string):Promise<StudySnapshot>{
  const record=await db.prepare("SELECT revision, document FROM study_workspaces WHERE user_id = ?").bind(userId).first<{revision:number;document:string}>();
  return record?{revision:record.revision,state:upgradeCalendar(JSON.parse(record.document) as Workspace)}:{revision:0,state:emptyWorkspace()};
}
export async function writeStudy(db:D1Database,userId:string,action:StudyAction,today=dateAt()):Promise<StudySnapshot>{
  const checked=actionSchema.safeParse(action);
  if(!checked.success)throw new WorkspaceStorageError("Проверь обязательные поля, даты и значения.",400);
  for(let retry=0;retry<4;retry++){
    const current=await loadStudy(db,userId);
    const state=applyWorkspaceAction(current,checked.data,today);
    const document=JSON.stringify(state);
    if(new TextEncoder().encode(document).length>1_700_000)throw new WorkspaceStorageError("Хранилище достигло лимита. Сохрани резервную копию и сократи объём текстов.",413);
    const revision=current.revision+1;
    const saved=await db.prepare("INSERT INTO study_workspaces (user_id, revision, document) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET revision = excluded.revision, document = excluded.document WHERE study_workspaces.revision = ?").bind(userId,revision,document,current.revision).run();
    if(saved.meta.changes===1)return {revision,state};
  }
  throw new WorkspaceStorageError("Данные одновременно изменились на другом устройстве. Повтори действие.",409);
}
export function studyUser(request:Request,localPreview:boolean=false){
  // The hosted Sites gateway supplies this verified identity. Never accept an
  // account ID in application JSON, query parameters or MCP tool arguments.
  return request.headers.get("oai-authenticated-user-id")??(localPreview?"ignat-local-preview":null);
}
