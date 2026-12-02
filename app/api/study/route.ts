import { env } from "cloudflare:workers";
import { actionSchema, StudyRuleError } from "../../../lib/ignat-core";
import { loadStudy,studyUser,writeStudy,WorkspaceStorageError } from "../../../lib/ignat-store";

export const dynamic="force-dynamic";
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});

export async function GET(request:Request){
  const id=studyUser(request,import.meta.env.DEV);
  if(!id)return json({error:"Открой сайт через свой аккаунт ChatGPT, чтобы видеть отметки."},401);
  if(!env.DB)return json({error:"Хранилище отметок временно недоступно."},503);
  try{return json(await loadStudy(env.DB,id))}
  catch(error){console.error("Study workspace load failed",error instanceof Error?error.message:"Unknown error");return json({error:"Не удалось загрузить отметки. Попробуй ещё раз."},503)}
}
export async function POST(request:Request){
  const id=studyUser(request,import.meta.env.DEV);
  if(!id)return json({error:"Войди в ChatGPT, чтобы сохранить изменения."},401);
  if(!env.DB)return json({error:"Хранилище отметок временно недоступно."},503);
  if(!request.headers.get("content-type")?.includes("application/json"))return json({error:"Неверный формат данных."},415);
  const body=await request.text();
  if(body.length>2_500_000)return json({error:"Файл резервной копии слишком большой."},413);
  let parsed;
  try{
    const data=JSON.parse(body);
    if(data?.type!=="restoreBackup"&&body.length>140_000)return json({error:"Разбей большой комплект на несколько карточек."},413);
    parsed=actionSchema.safeParse(data);
  }
  catch{return json({error:"Не удалось прочитать данные."},400)}
  if(!parsed.success)return json({error:"Проверь даты и обязательные поля. Возможно, превышен размер одного из полей."},400);
  try{return json(await writeStudy(env.DB,id,parsed.data))}
  catch(error){
    if(error instanceof StudyRuleError)return json({error:error.message},422);
    if(error instanceof WorkspaceStorageError)return json({error:error.message},error.status);
    console.error("Study workspace write failed",error instanceof Error?error.message:"Unknown error");
    return json({error:"Не удалось сохранить изменение. Попробуй ещё раз."},503);
  }
}
