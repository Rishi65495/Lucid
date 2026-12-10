import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const CORS={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
function cleanText(value:string){return value.replace(/&amp;/g,"&").replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/\s+/g," ").trim();}
async function getTranscript(videoId:string){
 const r=await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false",{method:"POST",headers:{"content-type":"application/json","origin":"https://www.youtube.com","user-agent":"Mozilla/5.0"},body:JSON.stringify({videoId,context:{client:{clientName:"WEB",clientVersion:"2.20261120.01.00",hl:"en",gl:"US"}}})});
 const p=await r.json().catch(()=>({}));if(!r.ok)throw new Error("YouTube could not provide player metadata for this video.");
 const tracks=p?.captions?.playerCaptionsTracklistRenderer?.captionTracks||[];
 if(!tracks.length)throw new Error("No public captions are available for this video. The creator may have disabled captions.");
 const track=tracks.find((x:any)=>x.kind!=="asr"&&/^en/i.test(x.languageCode||""))||tracks.find((x:any)=>/^en/i.test(x.languageCode||""))||tracks[0];
 const u=new URL(track.baseUrl);u.searchParams.set("fmt","json3");
 const cr=await fetch(u.toString(),{headers:{"user-agent":"Mozilla/5.0"}});if(!cr.ok)throw new Error("YouTube captions could not be downloaded.");
 const d=await cr.json().catch(()=>({}));
 const transcript=(d.events||[]).flatMap((e:any)=>(e.segs||[]).map((s:any)=>cleanText(String(s.utf8||"")))).filter(Boolean).join(" ").slice(0,30000);
 if(!transcript)throw new Error("YouTube returned an empty captions track.");
 return {transcript,language:track.languageCode||"unknown",caption_kind:track.kind||"manual"};
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:CORS});
 if(req.method!=="POST")return new Response(JSON.stringify({error:"POST only"}),{status:405,headers:CORS});
 try{
  const authorization=req.headers.get("Authorization")||"",token=authorization.replace(/^Bearer\s+/i,"");
  const sb=createClient(Deno.env.get("SUPABASE_URL")||"",Deno.env.get("SUPABASE_ANON_KEY")||"",{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error}=await sb.auth.getUser(token);if(error||!user)return new Response(JSON.stringify({error:"Not authenticated"}),{status:401,headers:CORS});
  const body=await req.json(),videoId=String(body.video_id||"").trim(),resourceId=String(body.resource_id||"").trim();
  if(!/^[A-Za-z0-9_-]{11}$/.test(videoId)||!resourceId)return new Response(JSON.stringify({error:"A valid video and resource ID are required."}),{status:400,headers:CORS});
  const {data:resource,error:resourceError}=await sb.from("lucid_resources").select("id,source_url,metadata").eq("id",resourceId).eq("owner_id",user.id).eq("type","video").maybeSingle();
  if(resourceError||!resource)return new Response(JSON.stringify({error:"The selected video does not belong to this account."}),{status:404,headers:CORS});
  let storedId=String(resource.metadata?.youtube_video_id||"");
  if(!storedId&&resource.source_url){try{storedId=new URL(resource.source_url).searchParams.get("v")||"";}catch{storedId="";}}
  if(storedId!==videoId)return new Response(JSON.stringify({error:"The video ID does not match the selected saved resource."}),{status:403,headers:CORS});
  return new Response(JSON.stringify({video_id:videoId,...await getTranscript(videoId)}),{headers:{...CORS,"cache-control":"no-store"}});
 }catch(e){return new Response(JSON.stringify({error:e instanceof Error?e.message:"Transcript retrieval failed."}),{status:422,headers:CORS});}
});