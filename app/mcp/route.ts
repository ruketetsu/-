import { env } from "cloudflare:workers";
import { z } from "zod";
import { ignatTools,MCP_VERSION,runIgnatTool } from "../../lib/ignat-mcp";
import { studyUser, WorkspaceStorageError } from "../../lib/ignat-store";
import { StudyRuleError } from "../../lib/ignat-core";

export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","Content-Type":"application/json"};
type RPC_ID=string|number|null;
const ok=(id:RPC_ID,result:unknown)=>Response.json({jsonrpc:"2.0",id,result},{headers});
const fail=(id:RPC_ID,code:number,message:string,status=200)=>Response.json({jsonrpc:"2.0",id,error:{code,message}},{status,headers});
const toolResult=(id:RPC_ID,result:unknown,isError=false)=>ok(id,{content:[{type:"text",text:typeof result==="string"?result:JSON.stringify(result)}],...(isError?{isError:true}:{})});

export async function POST(request:Request){
  let rpc:unknown;
  const raw=await request.text();
  if(raw.length>140_000)return fail(null,-32600,"Request too large",413);
  try{rpc=JSON.parse(raw)}catch{return fail(null,-32700,"Parse error",400)}
  if(!rpc||typeof rpc!=="object"||Array.isArray(rpc))return fail(null,-32600,"Invalid request",400);
  const value=rpc as {jsonrpc?:unknown;id?:unknown;method?:unknown;params?:unknown};
  const id:RPC_ID=typeof value.id==="string"||typeof value.id==="number"?value.id:null;
  if(value.jsonrpc!=="2.0"||typeof value.method!=="string")return fail(id,-32600,"Invalid request",400);
  // Discovery exposes schema only; account data always requires a verified Sites identity.
  if(value.method==="server/discover")return ok(id,{supportedVersions:[MCP_VERSION],capabilities:{tools:{}}});
  if(value.method==="initialize"){
    return ok(id,{protocolVersion:MCP_VERSION,capabilities:{tools:{}},serverInfo:{name:"ignat",version:"5.0.0"},instructions:"Личный учебный трекер. Перед изменением графика покажи предварительный просмотр пользователю и получи отдельное согласие. Отмечай только фактически выполненные занятия."});
  }
  if(value.method==="tools/list")return ok(id,{tools:ignatTools});
  if(value.method==="ping")return ok(id,{});
  if(value.method.startsWith("notifications/")&&value.id===undefined)return new Response(null,{status:204,headers:{"Cache-Control":"no-store"}});
  if(value.method!=="tools/call")return fail(id,-32601,"Method not found");
  const userId=studyUser(request,import.meta.env.DEV);
  if(!userId)return fail(id,-32001,"Sign in to your personal Ignat workspace",401);
  if(!env.DB)return toolResult(id,"Хранилище временно недоступно.",true);
  const params=value.params as {name?:unknown;arguments?:unknown}|undefined;
  if(!params||typeof params.name!=="string")return fail(id,-32602,"Invalid parameters");
  try{return toolResult(id,await runIgnatTool(params.name,params.arguments??{},env.DB,userId))}
  catch(error){
    if(error instanceof StudyRuleError||error instanceof WorkspaceStorageError)return toolResult(id,error.message,true);
    if(error instanceof z.ZodError)return toolResult(id,"Проверь аргументы инструмента: "+error.issues.map(i=>i.path.join(".")+" "+i.message).slice(0,5).join("; "),true);
    console.error("Ignat MCP tool failed",error instanceof Error?error.message:"Unknown error");
    return toolResult(id,"Не удалось выполнить действие. Попробуй позже.",true);
  }
}
