/**
 * Listen to pending recordings and decide. Local only, no Sarvam calls.
 *
 * bun tools/listen.ts   then open http://127.0.0.1:3210
 */
import { existsSync, readFileSync } from "node:fs";

const ROOT = new URL("..", import.meta.url).pathname;
const PORT = 3210;
const HOST = `127.0.0.1:${PORT}`;
type Entry = { id: string; trial: number; actor: string; kind: string; text: string; reviewStatus: string; rating?: number; notes: string; file?: string; durationSec: number | null };
const entries = () => {
  const log = JSON.parse(readFileSync(`${ROOT}private/auditions-log.json`, "utf8")) as Entry[];
  return [...new Map(log.filter((e) => e.file && existsSync(ROOT + e.file)).map((e) => [e.id, e])).values()];
};

let queue: Promise<unknown> = Promise.resolve();
const server = Bun.serve({
  hostname: "127.0.0.1", port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    if (req.headers.get("host") !== HOST) return new Response("no", { status: 403 });
    if (url.pathname === "/") return new Response(PAGE, { headers: { "Content-Type": "text/html; charset=utf-8" } });
    if (url.pathname === "/list") return Response.json(entries().map(({ file: _, ...e }) => e));
    if (url.pathname === "/audio") {
      const e = entries().find((k) => k.id === url.searchParams.get("id"));
      return e ? new Response(Bun.file(ROOT + e.file)) : new Response("missing", { status: 404 });
    }
    if (url.pathname === "/verdict" && req.method === "POST" && req.headers.get("origin") === `http://${HOST}`) {
      const v = (await req.json()) as { id: string; keep: boolean; rating?: number; notes?: string };
      const heard = entries().find((e) => e.id === v.id);
      if (!heard) return new Response("unknown", { status: 400 });
      const args = ["python3", `${ROOT}tools/approve.py`, v.id, "--trial", String(heard.trial), ...(v.keep ? [] : ["--reject"]), ...(v.rating ? ["--rating", String(v.rating)] : []), `--notes=${String(v.notes ?? "").slice(0, 300)}`];
      // One at a time: every verdict rewrites the same files.
      const run = queue.then(async () => {
        const p = Bun.spawn(args, { stderr: "pipe" });
        const err = await new Response(p.stderr).text();
        return (await p.exited) === 0 ? null : err || "failed";
      });
      queue = run.catch(() => null);
      const err = await run;
      return err ? new Response(err, { status: 500 }) : Response.json({ ok: true });
    }
    return new Response("not found", { status: 404 });
  },
});
console.log(`Listening page: http://${server.hostname}:${server.port}`);

const PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Listen and decide</title>
<style>
body{background:#15172B;color:#FFF1D6;font:16px/1.5 system-ui;margin:0 auto;max-width:860px;padding:24px}
h1{margin:0}h2{margin:36px 0 4px}p{margin:4px 0;color:#d8ceb9}ul{list-style:none;padding:0;margin:0}
li{border-top:1px solid #3a3d5c;padding:12px 0;display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center}
.t{flex:1 1 300px}.t small{display:block;color:#b9b0a0}
button{font:inherit;min-height:40px;padding:0 14px;border-radius:6px;border:1px solid #6d7096;background:#1C2040;color:inherit;cursor:pointer}
button:disabled{opacity:.4;cursor:default}button:focus-visible,input:focus-visible{outline:3px solid #FFCA58}
button[aria-pressed=true]{background:#FFCA58;color:#15172B;border-color:#FFCA58}
input{font:inherit;min-height:38px;background:#0E1020;color:inherit;border:1px solid #6d7096;border-radius:6px;padding:0 10px;flex:1 1 200px}
#s{position:sticky;top:0;background:#15172B;padding:10px 0}
</style><h1>Listen and decide</h1><p>Play a clip to unlock its buttons. Answers save at once and you can change them.</p><div id="s" role="status"></div><main></main>
<script>
const GROUPS=[["Platform Zero","Kept clips play for every visitor.",e=>!["night","sound","story"].includes(e.kind)],["The Night Shift","Kept clips come with the demo project.",e=>e.kind==="night"],["The Last Train","Kept clips come with the built-in story.",e=>e.kind==="story"],["Sound tests","Same voice, three spellings. How well does it perform the sound? 1 is bad, 5 is great. These only go in the report.",e=>e.kind==="sound"]];
const main=document.querySelector("main"),status=document.querySelector("#s"),audio=new Audio();let list=[];
const count=()=>{const n=list.filter(e=>e.reviewStatus==="pending").length;status.textContent=n?n+" of "+list.length+" left to judge":"All "+list.length+" judged. Tell Claude you are done."};
const el=(t,p={},...k)=>{const n=Object.assign(document.createElement(t),p);n.append(...k);return n};
function row(e){
  const note=el("input",{placeholder:"What was wrong or good? (optional)",value:e.notes||""});note.setAttribute("aria-label","Note for "+e.text);
  const opts=e.kind==="sound"?[1,2,3,4,5].map(n=>[String(n),{keep:n>=3,rating:n}]):[["Keep",{keep:true}],["Don't use",{keep:false}]];
  const on=v=>e.reviewStatus!=="pending"&&(v.rating?e.rating===v.rating:v.keep===(e.reviewStatus==="approved"));
  const paint=()=>btns.forEach((b,i)=>b.setAttribute("aria-pressed",on(opts[i][1])));
  const send=async v=>{const r=await fetch("/verdict",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:e.id,...v,notes:note.value})}).catch(()=>null);
    if(!r||!r.ok){status.textContent="Could not save: "+(r?await r.text():"the listening page has stopped");return}
    e.reviewStatus=v.keep?"approved":"rejected";e.rating=v.rating;e.notes=note.value;paint();count()};
  const btns=opts.map(([l,v])=>el("button",{textContent:l,disabled:e.reviewStatus==="pending",onclick:()=>send(v)}));
  note.onchange=()=>{const i=opts.findIndex(o=>on(o[1]));if(i>=0)send(opts[i][1])};paint();
  const play=el("button",{textContent:"▶ Play",onclick:()=>{audio.src="/audio?id="+encodeURIComponent(e.id);audio.onplaying=()=>btns.forEach(b=>b.disabled=false);audio.play().catch(x=>status.textContent="Could not play: "+x.message)}});
  play.setAttribute("aria-label","Play "+e.text);
  return el("li",{},play,el("div",{className:"t"},e.text,el("small",{textContent:e.actor+(e.durationSec?", "+e.durationSec+" s":"")})),...btns,note)}
fetch("/list").then(r=>r.json()).then(l=>{list=l;for(const[t,d,f]of GROUPS){const k=l.filter(f);if(k.length)main.append(el("h2",{textContent:t+" ("+k.length+")"}),el("p",{textContent:d}),el("ul",{},...k.map(row)))}count()});
</script></html>`;
