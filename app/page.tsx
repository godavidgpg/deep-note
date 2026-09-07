'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { Capacitor } from '@capacitor/core';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import { Check, Download, Keyboard, LoaderCircle, Mic, Pause, Settings, Share2, Square, X } from 'lucide-react';

type Kind = 'experience' | 'idea' | 'project' | 'career';
type Question = { lens: string; text: string };
type WebResult = { 0:{ transcript:string }; isFinal?:boolean };
type WebRecognition = { lang:string; continuous:boolean; interimResults:boolean; start():void; stop():void; onresult:((e:{results:ArrayLike<WebResult>;resultIndex?:number})=>void)|null; onend:(()=>void)|null; onerror:((e:{error?:string})=>void)|null };

const flows: Record<Kind, Question[]> = {
  experience:[{lens:'장면',text:'그 일을 한 장면처럼 떠올려봐. 어디서 무슨 일이 있었어?'},{lens:'감정',text:'그 순간 제일 크게 느낀 감정은 뭐였어?'},{lens:'선택',text:'다른 선택도 있었을 텐데, 왜 결국 그렇게 했어?'},{lens:'속마음',text:'겉으로 말하지 않았지만 혼자 걸렸던 부분도 있었어?'},{lens:'나다움',text:'지금 보니 네 취향이나 일하는 방식이 드러난 부분은 뭐야?'},{lens:'연결',text:'이 경험을 다음 일에 어떻게 다시 써보고 싶어?'}],
  idea:[{lens:'발화점',text:'그 아이디어가 떠오르기 직전에 어떤 불편이 있었어?'},{lens:'사람',text:'누가 가장 먼저 도움받았으면 좋겠어?'},{lens:'개인성',text:'비슷한 게 있어도 네가 굳이 만들고 싶은 이유는 뭐야?'},{lens:'긴장',text:'둘 다 지키고 싶지만 서로 충돌하는 가치는 뭐가 있을까?'},{lens:'실험',text:'일주일 안에 아주 작게 시험한다면 무엇부터 보여줄래?'},{lens:'확장',text:'잘된다면 네 커리어에는 어떤 증거로 남을까?'}],
  project:[{lens:'문제',text:'이 프로젝트가 해결하려는 문제를 실제 장면으로 들려줘.'},{lens:'판단',text:'처음 세운 가설과 선택 기준은 뭐였어?'},{lens:'마찰',text:'예상과 달라서 막혔거나 다시 만든 부분은 어디야?'},{lens:'내 기준',text:'누가 시켜서가 아니라 네가 중요해서 추가한 기준이 있어?'},{lens:'증거',text:'결과를 보여주는 숫자, 반응, 산출물은 뭐가 남았어?'},{lens:'회고',text:'다시 한다면 유지할 것 하나와 바꿀 것 하나는 뭐야?'}],
  career:[{lens:'에너지',text:'최근 시간 가는 줄 모르고 했던 일은 뭐였어?'},{lens:'반복',text:'분야가 달라도 네가 자꾸 먼저 챙기는 역할이 있어?'},{lens:'기준',text:'남들은 충분하다고 했는데 너는 넘기지 못했던 게 있었어?'},{lens:'타인의 눈',text:'주변에서 너에게 자주 부탁하는 능력은 뭐야?'},{lens:'증거',text:'그 강점을 결과로 보여줄 경험을 하나 골라볼까?'},{lens:'방향',text:'앞으로 더 자주 하고 싶은 일과 덜 하고 싶은 일은 뭐야?'}],
};
const topics=[['진행 중인 프로젝트','project'],['새로 떠오른 아이디어','idea'],['오늘 기억에 남은 일','experience'],['요즘 커리어 고민','career']] as const;
const MAX=5;
const PUBLIC_API_ORIGIN='https://deep-note-second-brain.vudrkd116.chatgpt.site';
const join=(a:string,b:string)=>[a.trim(),b.trim()].filter(Boolean).join(a.trim()?' ':'');
const clock=(s:number)=>`${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;

export default function Home(){
  const [kind,setKind]=useState<Kind|null>(null),[step,setStep]=useState(0),[questions,setQuestions]=useState<Question[]>([]),[answers,setAnswers]=useState<string[]>([]);
  const [text,setText]=useState(''),[listening,setListening]=useState(false),[typed,setTyped]=useState(false),[seconds,setSeconds]=useState(0),[done,setDone]=useState(false),[thinking,setThinking]=useState(false);
  const [settings,setSettings]=useState(false),[consented,setConsented]=useState(false),[consentOpen,setConsentOpen]=useState(false),[aiState,setAiState]=useState<'idle'|'ready'|'fallback'>('idle');
  const wants=useRef(false), webRec=useRef<WebRecognition|null>(null), sessionBase=useRef(''), partial=useRef(''), textRef=useRef(''), restartTimer=useRef<number|null>(null), transcriptBox=useRef<HTMLDivElement|null>(null);
  const current=questions[step]??(kind?flows[kind][step]:null);

  useEffect(()=>{const id=window.setTimeout(()=>{setConsented(localStorage.getItem('deep-note-gemini-consent')==='accepted');setAiState('ready')},0);return()=>window.clearTimeout(id)},[]);
  useEffect(()=>{if(!listening)return;const id=window.setInterval(()=>setSeconds(v=>v+1),1000);return()=>window.clearInterval(id)},[listening]);
  useEffect(()=>{if(transcriptBox.current)transcriptBox.current.scrollTop=transcriptBox.current.scrollHeight},[text]);
  useEffect(()=>{textRef.current=text},[text]);
  useEffect(()=>()=>{wants.current=false;if(restartTimer.current)window.clearTimeout(restartTimer.current);void SpeechRecognition.removeAllListeners().catch(()=>undefined)},[]);

  const markdown=useMemo(()=>{if(!kind)return'';const body=answers.map((a,i)=>`## ${questions[i]?.lens??`질문 ${i+1}`}\n\n> ${questions[i]?.text??''}\n\n${a}`).join('\n\n');return`---\ntype: ${kind}\ncreated: ${new Date().toISOString()}\nstatus: inbox\ntags: [second-brain, 음성기록]\n---\n\n# ${answers[0]?.slice(0,42)||'몽글과 나눈 기록'}\n\n${body}\n\n## 다음 연결 후보\n\n- 블로그에서 내 경험과 색으로 활용할 수 있는가?\n- 프로젝트의 판단 근거가 되는가?\n- 반복되는 취향·강점과 연결되는가?\n`},[answers,questions,kind]);
  const stop=()=>{wants.current=false;if(restartTimer.current)window.clearTimeout(restartTimer.current);restartTimer.current=null;if(Capacitor.isNativePlatform())void SpeechRecognition.stop().catch(()=>undefined);else webRec.current?.stop();setListening(false)};
  const begin=(k:Kind)=>{if(!consented){setConsentOpen(true);return}stop();setKind(k);setStep(0);setQuestions([flows[k][0]]);setAnswers([]);setText('');setDone(false);setThinking(false);setSeconds(0)};
  const reset=()=>{stop();setKind(null);setStep(0);setQuestions([]);setAnswers([]);setText('');setDone(false);setTyped(false);setThinking(false);setSeconds(0)};

  async function nativeSession(base=text){sessionBase.current=base.trim();partial.current='';await SpeechRecognition.start({language:'ko-KR',maxResults:1,partialResults:true,popup:false});setListening(true)}
  function startWebSession(C:new()=>WebRecognition){
    if(!wants.current)return;
    const recognition=new C();
    const base=sessionBase.current.trim();
    recognition.lang='ko-KR';recognition.continuous=true;recognition.interimResults=true;
    recognition.onresult=e=>{
      let committed='',interim='';
      for(let i=0;i<e.results.length;i++){
        const phrase=e.results[i][0]?.transcript?.trim();if(!phrase)continue;
        if(e.results[i].isFinal)committed=join(committed,phrase);else interim=join(interim,phrase);
      }
      if(committed)sessionBase.current=join(base,committed);
      const next=join(sessionBase.current||base,interim);textRef.current=next;setText(next);
    };
    recognition.onerror=e=>{if(e.error==='not-allowed'||e.error==='service-not-allowed'){wants.current=false;setListening(false);setTyped(true)}};
    recognition.onend=()=>{
      setListening(false);sessionBase.current=textRef.current.trim();
      if(wants.current)restartTimer.current=window.setTimeout(()=>startWebSession(C),350);
    };
    webRec.current=recognition;
    try{recognition.start();setListening(true)}catch{restartTimer.current=window.setTimeout(()=>startWebSession(C),500)}
  }
  async function listen(){
    wants.current=true;
    if(Capacitor.isNativePlatform()){
      if(!(await SpeechRecognition.available()).available){setTyped(true);wants.current=false;return}
      let p=await SpeechRecognition.checkPermissions();if(p.speechRecognition!=='granted')p=await SpeechRecognition.requestPermissions();if(p.speechRecognition!=='granted'){setTyped(true);wants.current=false;return}
      await SpeechRecognition.removeAllListeners();
      await SpeechRecognition.addListener('partialResults',({matches})=>{partial.current=matches[0]??'';setText(join(sessionBase.current,partial.current))});
      await SpeechRecognition.addListener('listeningState',({status})=>{const on=status==='started';setListening(on);if(!on&&wants.current){const committed=join(sessionBase.current,partial.current);setText(committed);window.setTimeout(()=>{if(wants.current)void nativeSession(committed)},300)}});
      await nativeSession();setSeconds(0);return;
    }
    const w=window as unknown as {SpeechRecognition?:new()=>WebRecognition;webkitSpeechRecognition?:new()=>WebRecognition};const C=w.SpeechRecognition??w.webkitSpeechRecognition;if(!C){setTyped(true);wants.current=false;return}
    sessionBase.current=text.trim();textRef.current=text.trim();startWebSession(C);setSeconds(0)
  }

  async function nextQuestion(nextAnswers:string[],fallback:Question){
    if(!kind)return fallback;
    try{
      const url=`${Capacitor.isNativePlatform()?PUBLIC_API_ORIGIN:''}/api/interview`;
      const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind,answers:nextAnswers,questions:questions.map(q=>q.text)})});
      if(!response.ok)throw Error(String(response.status));const data=await response.json() as {question?:string};
      if(!data.question)throw Error();setAiState('ready');return{lens:'더 깊이',text:data.question}
    }catch{setAiState('fallback');return fallback}
  }
  async function save(){const a=text.trim();if(!a||!kind||thinking)return;stop();const next=[...answers,a];setAnswers(next);setText('');setSeconds(0);if(step>=MAX-1){setDone(true);return}setThinking(true);const q=await nextQuestion(next,flows[kind][Math.min(step+1,flows[kind].length-1)]);setQuestions(v=>[...v,q]);setStep(v=>v+1);setThinking(false)}
  const finish=()=>{if(text.trim())setAnswers(v=>[...v,text.trim()]);stop();if(answers.length||text.trim())setDone(true)};
  const acceptConsent=()=>{localStorage.setItem('deep-note-gemini-consent','accepted');setConsented(true);setConsentOpen(false)};
  const download=()=>{const b=new Blob([markdown],{type:'text/markdown;charset=utf-8'}),u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=`Mongle-${new Date().toISOString().slice(0,10)}.md`;a.click();URL.revokeObjectURL(u)};
  const share=async()=>{if(navigator.share)await navigator.share({title:'몽글과 나눈 기록',text:markdown});else await navigator.clipboard.writeText(markdown)};

  return <main className="relative min-h-dvh overflow-hidden bg-black text-white"><div className="ambient-orb"/>
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col px-6 pb-[max(28px,env(safe-area-inset-bottom))] pt-[max(30px,env(safe-area-inset-top))]">
      <header className="relative z-10 flex h-12 items-center justify-between"><button onClick={reset} className="min-h-11 min-w-11 text-sm text-white/72">{kind?'취소':'Deep Note'}</button><div className="flex items-center gap-2 text-xs text-white/62"><span className={`size-1.5 rounded-full ${aiState==='ready'?'bg-[#72dc94]':aiState==='fallback'?'bg-[#e1a65a]':'bg-[#a99cff]'}`}/>{kind?`${step+1} / ${MAX}`:aiState==='fallback'?'기본 질문 모드':'AI 질문 준비됨'}</div><button onClick={()=>setSettings(true)} aria-label="이용 안내" className="grid size-11 place-items-center text-white/70 active:scale-90"><Settings className="size-4"/></button></header>
      {!kind&&<section className="screen-enter flex flex-1 flex-col items-center justify-center pb-12 text-center"><img src="/bear-guide.png" alt="기록 친구 몽글" className="bear-float h-52 w-52 object-contain"/><p className="mt-7 text-[11px] font-bold uppercase tracking-[.2em] text-[#9b8cff]">오늘의 기록</p><h1 className="mt-3 text-[28px] font-bold leading-[1.28] tracking-[-.045em]">무슨 이야기를<br/>꺼내볼까?</h1><p className="mt-3 max-w-[290px] break-keep text-sm leading-6 text-white/64">주제를 고르면 몽글이 네 답을 듣고 다음 질문을 직접 생각해.</p><div className="mt-9 w-full space-y-3">{topics.map(([label,k],i)=><button key={label} onClick={()=>begin(k)} style={{animationDelay:`${i*55}ms`}} className="choice-enter flex min-h-16 w-full items-center justify-center rounded-2xl border border-white/35 bg-[#171717] px-5 text-[15px] font-semibold active:scale-[.975] active:border-[#a99cff]">{label}</button>)}</div><p className="mt-5 text-xs text-white/42">공용 무료 AI · 하루 한도 소진 시 기본 질문으로 계속 기록</p></section>}
      {kind&&!done&&<section key={step} className="screen-enter flex min-h-0 flex-1 flex-col items-center text-center"><div className="mt-[5vh] flex items-center gap-2 text-sm text-white/58"><span className={`size-2 rounded-full ${listening?'recording-dot bg-[#d85b3d]':thinking?'bg-[#a99cff]':'bg-white/35'}`}/>{thinking?'다음 질문을 생각하는 중':listening?clock(seconds):current?.lens}</div><img src="/bear-guide.png" alt="질문하는 몽글" className={`bear-breathe mt-4 h-24 w-24 object-contain ${listening?'is-listening':''}`}/><h1 className="question-enter mt-4 max-w-[355px] break-keep text-[24px] font-bold leading-[1.42] tracking-[-.045em]">{thinking?'방금 말에서 중요한 실마리를 찾고 있어…':current?.text}</h1>
        <div className="mt-auto w-full pb-3 pt-5"><div className="mb-4 flex h-11 items-center justify-center gap-[7px]">{Array.from({length:19}).map((_,i)=><span key={i} className={`wave-bar w-[3px] rounded-full ${listening?'animate-pulse bg-white/75':'bg-white/18'}`} style={{height:listening?`${10+((i*17)%28)}px`:'9px',animationDelay:`${i*45}ms`}}/>)}</div>{text&&!typed&&<div ref={transcriptBox} className="transcript-panel mx-auto mb-5 max-h-32 max-w-sm overflow-y-auto rounded-2xl border border-white/10 bg-white/[.035] px-4 py-3 text-left text-sm leading-6 text-white/72">{text}</div>}{typed&&<textarea autoFocus value={text} onChange={e=>setText(e.target.value)} placeholder="여기에 편하게 적어줘…" className="mb-5 min-h-32 max-h-52 w-full resize-none overflow-y-auto rounded-2xl border border-white/35 bg-[#171717] p-4 text-left text-base leading-7 outline-none focus:border-[#a99cff]"/>}<div className="grid grid-cols-[1fr_84px_1fr] items-center"><button onClick={()=>setTyped(v=>!v)} className="grid size-12 justify-self-start place-items-center rounded-full border border-white/35 bg-[#1a1a1a] active:scale-90">{typed?<X className="size-5"/>:<Keyboard className="size-5"/>}</button>{!listening?<button onClick={listen} disabled={thinking} aria-label="녹음 시작" className="mic-button grid size-[84px] place-items-center rounded-full bg-white text-black disabled:opacity-30"><Mic className="size-7"/></button>:<button onClick={stop} aria-label="일시 정지" className="mic-button is-recording grid size-[84px] place-items-center rounded-full bg-white text-black"><Pause className="size-7" fill="currentColor"/></button>}<button onClick={save} disabled={!text.trim()||thinking} className="grid size-14 justify-self-end place-items-center rounded-full border border-white/40 bg-[#202020] disabled:border-white/15 disabled:text-white/25" aria-label="답변 저장하고 다음">{thinking?<LoaderCircle className="size-5 animate-spin"/>:<Square className="size-4" fill="currentColor"/>}</button></div><div className="mt-4 flex min-h-8 items-center justify-center gap-4"><p className="text-xs text-white/50">말이 잠깐 끊겨도 자동으로 이어서 기록해</p>{answers.length>=2&&<button onClick={finish} className="text-xs font-semibold text-[#b9afff]">여기서 마치기</button>}</div></div></section>}
      {done&&<section className="screen-enter flex flex-1 flex-col items-center justify-center pb-10 text-center"><div className="success-pop grid size-16 place-items-center rounded-full bg-[#72dc94]/12 text-[#72dc94]"><Check className="size-6"/></div><img src="/bear-guide.png" alt="기록을 마친 몽글" className="bear-float mt-5 h-32 w-32 object-contain"/><p className="mt-4 text-[11px] font-bold uppercase tracking-[.2em] text-[#9b8cff]">기록 완료</p><h1 className="mt-3 text-2xl font-bold leading-9">네 생각의 결을<br/>한 장에 담았어.</h1><p className="mt-3 break-keep text-sm leading-6 text-white/64">질문과 답변, 날짜와 태그까지 정리했어.</p><div className="mt-6 w-full rounded-2xl border border-[#a99cff]/35 bg-[#a99cff]/10 px-4 py-4"><p className="text-sm font-bold text-[#c9c2ff]">Obsidian과 Notion에 그대로 넣을 수 있어요</p><p className="mt-1 break-keep text-xs leading-5 text-white/50">Markdown 파일 하나로 내 기록을 계속 이어가세요.</p></div><div className="mt-4 grid w-full grid-cols-2 gap-3"><button onClick={download} className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-white text-sm font-bold text-black"><Download className="size-4"/>Markdown 받기</button><button onClick={share} className="flex h-14 items-center justify-center gap-2 rounded-2xl border border-white/35 bg-[#171717] text-sm font-bold"><Share2 className="size-4"/>공유하기</button></div><button onClick={reset} className="mt-6 min-h-11 text-sm text-white/70">새 이야기 시작</button></section>}
    </div>
    {settings&&<div className="modal-backdrop fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 sm:items-center"><section className="sheet-enter w-full max-w-md rounded-[28px] border border-white/20 bg-[#141414] p-6"><div className="flex items-center justify-between"><div><p className="text-xs font-bold text-[#a99cff]">ABOUT DEEP NOTE</p><h2 className="mt-1 text-xl font-bold">내 이야기를 안전하게</h2></div><button onClick={()=>setSettings(false)} className="grid size-10 place-items-center rounded-full border border-white/25"><X className="size-4"/></button></div><div className="mt-5 space-y-3 text-sm leading-6 text-white/68"><p>답변은 맞춤 질문을 만들 때만 공용 무료 Gemini API로 전송됩니다.</p><p>하루 요청을 180회에서 차단해 무료 한도를 넘지 않으며, 소진 후에는 기본 질문으로 기록을 이어갑니다.</p><p>서버에는 답변 원문을 저장하지 않고 완성된 Markdown은 내 기기에서 만듭니다.</p><p>무료 Gemini 정책에 따라 입력 내용이 Google 제품 개선에 사용될 수 있습니다.</p></div><button onClick={()=>setSettings(false)} className="mt-6 h-14 w-full rounded-2xl bg-white font-bold text-black active:scale-[.98]">확인했어요</button></section></div>}
    {consentOpen&&<div className="modal-backdrop fixed inset-0 z-[60] flex items-end justify-center bg-black/80 p-4 sm:items-center"><section className="sheet-enter w-full max-w-md rounded-[28px] border border-white/20 bg-[#141414] p-6"><p className="text-xs font-bold text-[#a99cff]">시작하기 전에</p><h2 className="mt-2 break-keep text-xl font-bold leading-8">맞춤 질문을 위해<br/>답변 내용을 AI가 읽어요</h2><div className="mt-5 rounded-2xl border border-white/12 bg-black/45 p-4 text-sm leading-6 text-white/62"><p>답변은 Google Gemini API로 전송되며 서버에는 원문을 저장하지 않습니다.</p><p className="mt-3">무료 티어 정책에 따라 Google 제품 개선에 사용될 수 있습니다.</p></div><button onClick={acceptConsent} className="mt-5 h-14 w-full rounded-2xl bg-white font-bold text-black active:scale-[.98]">동의하고 기록 시작</button><button onClick={()=>setConsentOpen(false)} className="mt-2 h-12 w-full text-sm text-white/55">지금은 하지 않을게요</button></section></div>}
  </main>
}
