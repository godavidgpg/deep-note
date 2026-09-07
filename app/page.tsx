'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Capacitor } from '@capacitor/core';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import { Check, Download, Keyboard, LoaderCircle, Mic, Pause, Settings, Share2, ArrowRight, BriefcaseBusiness, Lightbulb, FolderOpen, Sparkles } from 'lucide-react';

type Kind = 'experience' | 'idea' | 'project' | 'career';
type Question = { lens: string; text: string };
type WebResult = { 0:{ transcript:string }; isFinal?:boolean };
type WebRecognition = { lang:string; continuous:boolean; interimResults:boolean; start():void; stop():void; onresult:((e:{results:ArrayLike<WebResult>;resultIndex?:number})=>void)|null; onend:(()=>void)|null; onerror:((e:{error?:string})=>void)|null };

const flows: Record<Kind, Question[]> = {
  project:[{lens:'시작한 이유',text:'어떤 프로젝트였어? 만들기 전, 누가 어떤 불편을 겪고 있었는지 들려줘.'},{lens:'내 역할',text:'그 문제를 확인하기 위해 네가 직접 한 일은 뭐였어?'},{lens:'선택의 근거',text:'다른 방법도 있었을 텐데, 지금 방법을 고른 기준은 뭐였어?'},{lens:'변화의 증거',text:'네가 한 일 때문에 달라진 반응이나 남은 결과물이 있어?'},{lens:'다음에 쓸 배움',text:'다시 시작한다면 어떤 판단을 바꾸고 싶어?'}],
  idea:[{lens:'시작한 이유',text:'그 아이디어가 떠오르게 한 불편을 실제 장면으로 들려줘.'},{lens:'문제의 근거',text:'다른 사람도 그 불편을 겪는다는 걸 어떻게 확인했어?'},{lens:'선택의 근거',text:'기존 방법 대신 네 아이디어가 필요한 이유는 뭐야?'},{lens:'검증할 증거',text:'이 아이디어를 작게 시험한다면 어떤 반응을 먼저 확인하고 싶어?'},{lens:'남은 고민',text:'아직 확인하지 못한 가정 중 가장 마음에 걸리는 건 뭐야?'}],
  experience:[{lens:'시작한 이유',text:'활동이나 일에서 직접 해결하려고 했던 문제 하나를 들려줘.'},{lens:'내 역할',text:'그 상황에서 네가 책임지고 맡은 부분은 어디까지였어?'},{lens:'선택의 근거',text:'여러 방법 중 그 행동을 선택하게 된 이유가 뭐였어?'},{lens:'변화의 증거',text:'행동하기 전과 후에 무엇이 달라졌어? 작은 반응도 괜찮아.'},{lens:'다음에 쓸 배움',text:'비슷한 일이 다시 생기면 유지하거나 바꾸고 싶은 판단은 뭐야?'}],
  career:[{lens:'경험의 장면',text:'최근 활동 중 네가 유독 신경 써서 해낸 일 하나를 들려줘.'},{lens:'내 역할',text:'그 일에서 다른 사람보다 네가 먼저 챙겼던 부분은 뭐야?'},{lens:'선택의 근거',text:'그 부분을 그냥 넘기지 못했던 네 기준은 뭐였어?'},{lens:'변화의 증거',text:'그 기준이 도움이 됐다는 걸 보여주는 반응이나 결과가 있어?'},{lens:'다음에 쓸 배움',text:'그 방식을 다음 일에서도 쓰려면 무엇을 더 연습하고 싶어?'}],
};
const topics=[['개인·팀 프로젝트','project'],['기획·아이디어','idea'],['활동·문제 해결 경험','experience'],['내 강점 찾기','career']] as const;
const MAX=5;
const descriptions:Record<Kind,string>={project:'만든 결과 뒤에 숨은 판단과 기여',idea:'불편을 발견하고 가설을 세운 이유',experience:'작은 활동 속에서 내가 바꾼 것',career:'반복되는 선택에서 찾는 나의 기준'};
const icons={project:FolderOpen,idea:Lightbulb,experience:BriefcaseBusiness,career:Sparkles};
const lenses=['시작한 이유','내 역할','선택의 근거','변화의 증거','다음에 쓸 배움'];
const prompts=[
'완벽한 설명은 필요 없어. 누가 어떤 상황에서 불편했는지부터 들려줘.',
'팀 전체가 한 일과 네가 직접 한 일을 구분해보면 좋아.',
'고르지 않은 대안이나 포기한 조건을 떠올려봐.',
'숫자가 없어도 괜찮아. 이전과 달라진 반응이나 남은 결과물을 말해줘.',
'잘된 점만 고르지 않아도 돼. 아직 답을 못 찾은 고민도 기록이야.'
];
const PUBLIC_API_ORIGIN='https://deep-note-second-brain.vudrkd116.chatgpt.site';
const join=(a:string,b:string)=>[a.trim(),b.trim()].filter(Boolean).join(a.trim()?' ':'');
const clock=(s:number)=>`${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;

export default function Home(){
  const [role,setRole]=useState(''),[recordTitle,setRecordTitle]=useState(''),[notice,setNotice]=useState(''),[exitOpen,setExitOpen]=useState(false);
  const pendingKind=useRef<Kind|null>(null),runId=useRef(0);
  const [kind,setKind]=useState<Kind|null>(null),[step,setStep]=useState(0),[questions,setQuestions]=useState<Question[]>([]),[answers,setAnswers]=useState<string[]>([]);
  const [text,setText]=useState(''),[listening,setListening]=useState(false),[typed,setTyped]=useState(false),[seconds,setSeconds]=useState(0),[done,setDone]=useState(false),[thinking,setThinking]=useState(false);
  const [settings,setSettings]=useState(false),[consented,setConsented]=useState(false),[consentOpen,setConsentOpen]=useState(false),[aiState,setAiState]=useState<'idle'|'ready'|'fallback'>('idle');
  const wants=useRef(false), webRec=useRef<WebRecognition|null>(null), sessionBase=useRef(''), partial=useRef(''), textRef=useRef(''), restartTimer=useRef<number|null>(null), transcriptBox=useRef<HTMLDivElement|null>(null);
  const current=questions[step]??(kind?flows[kind][step]:null);

  useEffect(()=>{const id=window.setTimeout(()=>{setConsented(localStorage.getItem('deep-note-gemini-consent')==='accepted');setAiState('idle')},0);return()=>window.clearTimeout(id)},[]);
  useEffect(()=>{if(!listening)return;const id=window.setInterval(()=>setSeconds(v=>v+1),1000);return()=>window.clearInterval(id)},[listening]);
  useEffect(()=>{if(transcriptBox.current)transcriptBox.current.scrollTop=transcriptBox.current.scrollHeight},[text]);
  useEffect(()=>{textRef.current=text},[text]);
  useEffect(()=>()=>{wants.current=false;if(restartTimer.current)window.clearTimeout(restartTimer.current);void SpeechRecognition.removeAllListeners().catch(()=>undefined)},[]);

  const markdown=useMemo(()=>{
    if(!kind)return '';
    const body=answers.map((answer,i)=>`## ${questions[i]?.lens??lenses[i]}\n\n**되짚은 질문**: ${questions[i]?.text??''}\n\n${answer}`).join('\n\n');
    return `---\ntype: ${kind}\ncreated: ${new Date().toISOString()}\nstatus: inbox\ntags: [경험정리, 면접준비]\n---\n\n# ${recordTitle.trim()||'나의 경험 기록'}\n\n관심 직무: ${role.trim()||'아직 탐색 중'}\n\n> 본인이 말한 내용을 보존한 기록입니다. 성과나 역량을 AI가 추정하지 않았습니다.\n\n${body}\n\n## 면접 전에 더 확인할 것\n\n- [ ] 팀의 성과와 내 기여를 구분했는가?\n- [ ] 문제를 실제로 확인한 근거가 있는가?\n- [ ] 선택한 방법과 다른 대안을 비교할 수 있는가?\n- [ ] 결과를 뒷받침할 수치·반응·산출물이 있는가?\n- [ ] 다시 한다면 바꿀 판단을 설명할 수 있는가?\n`;
  },[answers,questions,kind,role,recordTitle]);
  const stop=()=>{wants.current=false;if(restartTimer.current)window.clearTimeout(restartTimer.current);restartTimer.current=null;if(Capacitor.isNativePlatform())void SpeechRecognition.stop().catch(()=>undefined);else webRec.current?.stop();setListening(false)};
  const begin=(k:Kind)=>{if(!consented){pendingKind.current=k;setConsentOpen(true);return}startSession(k)};
  const startSession=(k:Kind)=>{runId.current++;stop();setNotice('');setRecordTitle('');textRef.current='';setKind(k);setStep(0);setQuestions([flows[k][0]]);setAnswers([]);setText('');setDone(false);setThinking(false);setSeconds(0)};
  const reset=()=>{runId.current++;stop();setExitOpen(false);setKind(null);setStep(0);setQuestions([]);setAnswers([]);setText('');setDone(false);setTyped(false);setThinking(false);setSeconds(0)};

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
      const response=await fetch(url,{method:'POST',signal:AbortSignal.timeout(20000),headers:{'Content-Type':'application/json'},body:JSON.stringify({kind,answers:nextAnswers,questions:questions.map(q=>q.text),role})});
      if(!response.ok)throw Error(String(response.status));const data=await response.json() as {question?:string};
      if(!data.question)throw Error();setAiState('ready');return{lens:'더 깊이',text:data.question}
    }catch{setAiState('fallback');return fallback}
  }
  async function save(){const requestRun=runId.current;const a=textRef.current.trim()||text.trim();if(!a||!kind||thinking)return;stop();const next=[...answers,a];setAnswers(next);textRef.current='';setText('');setSeconds(0);if(step>=MAX-1){setDone(true);return}setThinking(true);const q=await nextQuestion(next,flows[kind][Math.min(step+1,flows[kind].length-1)]);if(requestRun!==runId.current)return;setQuestions(v=>[...v,q]);setStep(v=>v+1);setThinking(false)}
  const finish=()=>{if(text.trim())setAnswers(v=>[...v,text.trim()]);runId.current++;stop();if(answers.length||text.trim())setDone(true)};
  const acceptConsent=()=>{localStorage.setItem('deep-note-gemini-consent','accepted');setConsented(true);setConsentOpen(false);if(pendingKind.current)startSession(pendingKind.current)};
  const download=()=>{const b=new Blob([markdown],{type:'text/markdown;charset=utf-8'}),u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=`Mongle-${new Date().toISOString().slice(0,10)}.md`;a.click();URL.revokeObjectURL(u)};
  const share=async()=>{try{if(navigator.share)await navigator.share({title:recordTitle||'나의 경험 기록',text:markdown});else{await navigator.clipboard.writeText(markdown);setNotice('기록을 복사했어요.')}}catch{setNotice('공유가 취소됐어요. 파일로도 받을 수 있어요.')}};


  return <main className="dn-app">
    <div className="dn-shell">
      <header className="dn-header"><button onClick={()=>kind?setExitOpen(true):reset()} className="dn-brand">Deep Note<span>나를 설명하는 기록</span></button><button onClick={()=>setSettings(true)} aria-label="개인정보 및 이용 안내" className="dn-icon"><Settings size={20}/></button></header>
      {!kind&&<section className="screen-enter dn-home">
        <div className="dn-intro"><img src="/bear-guide.png" alt="기록을 돕는 곰 몽글" className="bear-float"/><span className="dn-eyebrow">경험은 있는데, 설명이 어려울 때</span><h1>그때의 선택에<br/>너다운 이유가 있어.</h1><p>몽글과 질문 다섯 번.<br/>흩어진 경험을 면접에서 꺼낼 이야기로.</p></div>
        <label className="dn-field">어떤 일을 준비하고 있어?<span>선택</span><input value={role} maxLength={100} onChange={e=>setRole(e.target.value)} placeholder="예: 서비스 기획 · 게임 기획 · 개발"/></label>
        <h2 className="dn-section-label">오늘 꺼내볼 이야기</h2>
        <div className="dn-topics">{topics.map(([label,k])=>{const Icon=icons[k];return <button key={k} onClick={()=>begin(k)} className="dn-topic"><Icon size={21}/><span><strong>{label}</strong><small>{descriptions[k]}</small></span><ArrowRight size={18}/></button>})}</div>
        <p className="dn-footnote">말하거나 적어도 좋아요 · 결과는 Markdown 파일로</p>
      </section>}
      {kind&&!done&&<section className="dn-interview screen-enter">
        <div className="dn-progress" aria-label={`질문 ${step+1}, 전체 5개`}>{lenses.map((l,i)=><span key={l} className={i<=step?'filled':''}/>)}</div>
        <div className="dn-question" key={step}><div className="dn-guide"><img src="/bear-guide.png" alt="" className={listening?'bear-breathe is-listening':'bear-breathe'}/><span>{step+1} / 5 · {current?.lens}</span></div><h1>{thinking?'네 이야기에서 다음 실마리를 찾고 있어.':current?.text}</h1><p>{prompts[step]}</p></div>
        {aiState==='fallback'&&<p className="dn-status" role="status">AI 연결이 어려워 준비된 질문으로 이어가요. 답변은 그대로 남아요.</p>}
        <div className="dn-answer">
          <div className="dn-answer-label"><span>{listening?'듣고 있어요':'내 이야기'}</span><span>{listening?clock(seconds):'나중에 다듬어도 괜찮아'}</span></div>
          {typed?<textarea aria-label="내 답변" value={text} onChange={e=>{textRef.current=e.target.value;setText(e.target.value)}} placeholder="그때 무슨 일이 있었는지 편하게 적어줘."/>:<div ref={transcriptBox} className="dn-transcript" tabIndex={0} aria-label="받아쓴 내 답변">{text||<span className="dn-placeholder">아래 마이크를 누르고 편하게 말해줘.<br/>완성된 문장이 아니어도 괜찮아.</span>}</div>}
          <div className="dn-record-controls"><button className="dn-secondary" onClick={()=>{stop();setTyped(v=>!v)}} disabled={thinking}><Keyboard size={18}/>{typed?'음성으로 답하기':'직접 쓰기'}</button><button className={`dn-mic ${listening?'recording':''}`} disabled={thinking} onClick={()=>listening?stop():void listen().catch(()=>{stop();setTyped(true);setNotice('마이크를 사용할 수 없어 글로 이어갈 수 있어요.')})}>{listening?<Pause size={21}/>:<Mic size={21}/>}<span>{listening?'잠시 멈추기':'말하기'}</span></button></div>
        </div>
        {notice&&<p role="status" className="dn-status">{notice}</p>}
        <button onClick={save} disabled={!text.trim()||thinking} className="dn-primary">{thinking?<LoaderCircle size={20} className="animate-spin"/>:step===4?<Check size={20}/>:<ArrowRight size={20}/>}<span>{thinking?'다음 질문을 만드는 중':step===4?'내 경험 기록 완성':'답변 남기고 다음'}</span></button>
        {answers.length>0&&<button onClick={finish} disabled={thinking} className="dn-text-button">여기까지 정리하기</button>}
        <p className="dn-footnote">이 창을 닫기 전 기록을 파일로 받아주세요.</p>
      </section>}
      {done&&<section className="dn-result screen-enter"><span className="dn-eyebrow"><Check size={17}/> 경험 기록 완성</span><h1>네 선택의 이유가<br/>이야기가 됐어.</h1><p>말한 내용을 읽고 다듬어봐.<br/>아직 확인하지 못한 건 빈칸으로 남겨도 좋아.</p>
        <label className="dn-field">이 경험에 이름 붙이기<input value={recordTitle} onChange={e=>setRecordTitle(e.target.value)} maxLength={120} placeholder="예: 첫 사용자 인터뷰로 기획을 바꾼 경험"/></label>
        <div className="dn-review">{answers.map((a,i)=><details key={i} open={i===0}><summary><span>0{i+1}</span>{questions[i]?.lens??lenses[i]}</summary><p>{questions[i]?.text}</p><textarea aria-label={`답변 ${i+1} 수정`} value={a} onChange={e=>setAnswers(v=>v.map((x,j)=>j===i?e.target.value:x))}/></details>)}</div>
        <div className="dn-checklist"><h2>면접 전에 한 번 더</h2><p>내 기여와 팀의 성과가 구분되어 있나요? 선택한 이유와 결과를 보여줄 자료도 함께 챙겨두세요.</p><small>이 기록은 답변 원문입니다. AI가 성과를 만들어 채우지 않아요.</small></div>
        <div className="dn-export"><strong>Obsidian · Notion으로 그대로</strong><p>질문, 답변, 면접 준비 체크리스트를<br/>하나의 Markdown 파일에 담아요.</p><button onClick={download} className="dn-primary"><Download size={20}/>경험 기록 받기 (.md)</button><button onClick={share} className="dn-secondary"><Share2 size={18}/>공유 또는 복사</button><details><summary>파일을 어디에 넣나요?</summary><p>Obsidian: 보관함 폴더에 .md 파일을 넣으세요.<br/>Notion: 가져오기 → 텍스트와 Markdown에서 파일을 선택하세요.</p></details></div>
        {notice&&<p role="status">{notice}</p>}<button onClick={reset} className="dn-text-button">다른 경험 꺼내보기</button>
      </section>}
    </div>
    <Dialog open={settings} onOpenChange={setSettings}><DialogContent className="dn-dialog"><DialogTitle>내 이야기는 어떻게 쓰이나요?</DialogTitle><DialogDescription>맞춤 질문을 위해 답변을 Gemini로 전송합니다. 앱 서버에 답변 원문을 저장하지 않으며, 이 창을 닫으면 내려받지 않은 기록은 사라져요.</DialogDescription><p>무료 API 정책상 Google 제품 개선에 사용될 수 있으니 민감한 개인정보와 회사 기밀은 빼주세요. 음성 인식은 기기·브라우저 제공 서비스로 처리될 수 있어요.</p><p>공용 AI 한도가 소진되면 준비된 질문으로 계속 기록할 수 있어요.</p><button className="dn-primary" onClick={()=>setSettings(false)}>확인했어요</button></DialogContent></Dialog>
    <Dialog open={consentOpen} onOpenChange={setConsentOpen}><DialogContent className="dn-dialog"><DialogTitle>몽글이 답변을 읽어도 될까요?</DialogTitle><DialogDescription>네 답변에 맞는 다음 질문을 만들기 위해 Google Gemini로 내용을 보내요. 무료 API 입력은 Google 제품 개선에 사용될 수 있어요.</DialogDescription><p>앱 서버에는 답변 원문을 저장하지 않습니다. 민감한 정보는 빼고 이야기해주세요.</p><button onClick={acceptConsent} className="dn-primary">동의하고 이야기 시작</button><button onClick={()=>setConsentOpen(false)} className="dn-secondary">돌아가기</button></DialogContent></Dialog>
    <Dialog open={exitOpen} onOpenChange={setExitOpen}><DialogContent className="dn-dialog"><DialogTitle>이 이야기를 마칠까요?</DialogTitle><DialogDescription>지금까지 적은 내용을 파일로 받을 수 있어요. 새로 시작하면 현재 답변이 사라집니다.</DialogDescription><button disabled={!answers.length&&!text.trim()} onClick={()=>{finish();setExitOpen(false)}} className="dn-primary">여기까지 기록으로 남기기</button><button onClick={reset} className="dn-secondary">기록을 비우고 처음으로</button></DialogContent></Dialog>
  </main>
}
