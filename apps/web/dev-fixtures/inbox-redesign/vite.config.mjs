import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.dirname(fileURLToPath(import.meta.url));
const uuid = n => `11111111-1111-4111-8111-${String(n).padStart(12,'0')}`;
const names=['Стелі Простір','Олена Ковальчук','Ігор Мельник','Катерина Бойко','Андрій Власенко','Дарина Шевченко','Максим Ткачук'];
let sendCount=0;
const conversations = names.map((name,index)=>{
  const id=uuid(index+1), messageId=uuid(index+101);
  return {id,workflowStatus:'ACTIVE',statusVersion:0,channel:index===3?'FACEBOOK':'INSTAGRAM',participantName:name,participantUsername:'fictional.customer',participantAvatarUrl:null,
    replyCapability:{enabled:index!==3 && index!==4,aiDraftSendAllowed:index===1,reason:index===3?'CHANNEL_READ_ONLY':index===4?'REPLY_WINDOW_EXPIRED':null},
    messages:[{id:messageId,direction:'INBOUND',senderId:'fictional',text:'Добрий день! Вас цікавлять натяжні стелі?',sourceTimestamp:'2026-12-01T11:32:00.000Z',attachments:[],delivery:null}],
    replyDrafts:index===1||index===4?[]:[{id:uuid(index+201),conversationId:id,anchorMessageId:messageId,triggerSource:'AUTOMATIC',availableAt:'2026-12-01T11:32:10.000Z',status:index===2?'FAILED':'READY',outcome:index===2?null:'ANSWER',generatedText:index===2?null:'Добрий день! Так, можу допомогти з натяжними стелями. Уточніть, будь ласка, що саме вас цікавить?',finalText:null,sources:[],errorCode:index===2?'PROVIDER_UNAVAILABLE':null,createdAt:'2026-12-01T11:32:00.000Z',updatedAt:'2026-12-01T11:32:11.000Z'}]};
});
const counts=()=>Object.fromEntries(['ACTIVE','INACTIVE','CLOSED'].map(s=>[s,conversations.filter(c=>c.workflowStatus===s).length]));
function json(res,status,body){res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(body));}
export default {root,esbuild:{jsx:'automatic'},resolve:{alias:{'next/link':path.resolve(root,'../ai-provider-failure/next-link.tsx'),'next/navigation':path.resolve(root,'next-navigation.ts')}},server:{host:'127.0.0.1',port:4178,strictPort:true,fs:{allow:[path.resolve(root,'../../../..')]}},plugins:[{name:'fictional-inbox-api',configureServer(server){server.middlewares.use(async(req,res,next)=>{
 const url=new URL(req.url,'http://127.0.0.1');
 if(!url.pathname.startsWith('/api/'))return next();
 const id=url.pathname.split('/')[3];const c=conversations.find(c=>c.id===id);
 if(url.pathname==='/api/auth/csrf')return json(res,200,{token:'fictional-local-only'});
 if(url.pathname==='/api/conversations/status-counts')return json(res,200,counts());
 if(url.pathname==='/api/conversations'){const status=url.searchParams.get('status')||'ACTIVE';return json(res,200,{items:conversations.filter(c=>c.workflowStatus===status).map(c=>({...c,lastMessagePreview:c.messages.at(-1).text,lastMessageAt:c.messages.at(-1).sourceTimestamp})),nextCursor:null});}
 if(url.pathname==='/api/__fixture/stats')return json(res,200,{sendCount});
 if(!c)return json(res,404,{code:'FIXTURE_NOT_FOUND'});
 if(url.pathname.endsWith('/order') && req.method==='GET')return json(res,200,{order:null});
 if(url.pathname.endsWith('/reply-drafts'))return json(res,503,{code:'PROVIDER_UNAVAILABLE'});
 if(req.method==='GET')return json(res,200,c);
 const chunks=[];for await(const chunk of req)chunks.push(chunk);const body=JSON.parse(Buffer.concat(chunks).toString()||'{}');
 if(url.pathname.endsWith('/status')){c.workflowStatus=body.status;c.statusVersion++;return json(res,200,{status:c.workflowStatus,statusVersion:c.statusVersion,statusChangedAt:new Date().toISOString()});}
 if(url.pathname.endsWith('/messages') && c.id===uuid(2)){
 const message={id:uuid(900+sendCount++),direction:'OUTBOUND',senderId:'fictional-manager',text:body.text,sourceTimestamp:new Date().toISOString(),attachments:[],delivery:{status:'SENT',attempts:1,errorCode:null,retryAllowed:false}};c.messages.push(message);return json(res,200,message);}
 return json(res,403,{code:'FIXTURE_SEND_DISABLED'});
 });}}]};
