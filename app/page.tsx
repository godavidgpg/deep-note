'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import { Check, Download, Keyboard, Mic, Pause, RotateCcw, Share2, Square, X } from 'lucide-react';

type CaptureType = 'experience' | 'idea' | 'project' | 'career';
type SpeechRecognitionLike = {
  lang: string; continuous: boolean; interimResults: boolean;
  start(): void; stop(): void;
  onresult: ((event: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
};

const flows: Record<CaptureType, Array<{ lens: string; text: string }>> = {
  experience: [
    { lens: '장면', text: '그 일을 한 장면처럼 떠올려봐. 어디서 무슨 일이 있었어?' },
    { lens: '감정', text: '그 순간 제일 크게 느낀 감정은 뭐였어?' },
    { lens: '선택', text: '다른 선택도 있었을 텐데, 왜 결국 그렇게 했어?' },
    { lens: '속마음', text: '겉으로 말하지 않았지만 혼자 걸렸던 부분도 있었어?' },
    { lens: '나다움', text: '지금 보니 여기서 네 취향이나 일하는 방식이 드러난 부분은 뭐야?' },
    { lens: '연결', text: '이 경험을 블로그, 개발, 기획 중 어디에 다시 써보고 싶어?' },
  ],
  idea: [
    { lens: '발화점', text: '그 아이디어가 떠오르기 직전에 어떤 불편이 있었어?' },
    { lens: '사람', text: '누가 가장 먼저 도움받았으면 좋겠어?' },
    { lens: '개인성', text: '비슷한 게 있어도 네가 굳이 만들고 싶은 이유는 뭐야?' },
    { lens: '긴장', text: '둘 다 지키고 싶지만 서로 충돌하는 가치는 뭐가 있을까?' },
    { lens: '실험', text: '일주일 안에 아주 작게 시험한다면 무엇부터 보여줄래?' },
    { lens: '확장', text: '잘된다면 네 커리어에는 어떤 증거로 남을까?' },
  ],
  project: [
    { lens: '문제', text: '이 프로젝트가 해결하려는 문제를 실제 장면으로 들려줘.' },
    { lens: '판단', text: '처음 세운 가설과 선택 기준은 뭐였어?' },
    { lens: '마찰', text: '예상과 달라서 막혔거나 다시 만든 부분은 어디야?' },
    { lens: '내 기준', text: '누가 시켜서가 아니라 네가 중요해서 추가한 기준이 있어?' },
    { lens: '증거', text: '결과를 보여주는 숫자, 반응, 산출물은 뭐가 남았어?' },
    { lens: '회고', text: '다시 한다면 유지할 것 하나와 바꿀 것 하나는 뭐야?' },
  ],
  career: [
    { lens: '에너지', text: '최근 시간 가는 줄 모르고 했던 일은 뭐였어?' },
    { lens: '반복', text: '분야가 달라도 네가 자꾸 먼저 챙기는 역할이 있어?' },
    { lens: '기준', text: '남들은 충분하다고 했는데 너는 넘기지 못했던 게 있었어?' },
    { lens: '타인의 눈', text: '주변에서 너에게 자주 부탁하는 능력은 뭐야?' },
    { lens: '증거', text: '그 강점을 결과로 보여줄 경험을 하나 골라볼까?' },
    { lens: '방향', text: '앞으로 더 자주 하고 싶은 일과 덜 하고 싶은 일은 뭐야?' },
  ],
};

const topicChoices = [
  { label: '최근 AI 결과를 고친 일', type: 'project' as const },
  { label: '새로 떠오른 아이디어', type: 'idea' as const },
  { label: '오늘 기억에 남은 일', type: 'experience' as const },
  { label: '요즘 커리어 고민', type: 'career' as const },
];

function formatTime(seconds: number) { return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`; }

export default function Home() {
  const [type, setType] = useState<CaptureType | null>(null);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [listening, setListening] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [typed, setTyped] = useState(false);
  const [complete, setComplete] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const current = type ? flows[type][step] : null;
  useEffect(() => {
    if (!listening) return;
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [listening]);

  const markdown = useMemo(() => {
    if (!type) return '';
    const sections = answers.map((answer, index) => `## ${flows[type][index].lens}\n\n> ${flows[type][index].text}\n\n${answer}`).join('\n\n');
    return `---\ntype: ${type}\ncreated: ${new Date().toISOString()}\nstatus: inbox\ntags: [second-brain, 음성기록]\n---\n\n# ${answers[0]?.slice(0, 42) || '몽글과 나눈 기록'}\n\n${sections}\n\n## 다음 연결 후보\n\n- 블로그에서 내 경험과 색으로 활용할 수 있는가?\n- 프로젝트의 판단 근거가 되는가?\n- 반복되는 취향·강점과 연결되는가?\n`;
  }, [answers, type]);

  function begin(selected: CaptureType) { setType(selected); setStep(0); setAnswers([]); setComplete(false); setTranscript(''); setSeconds(0); }
  async function startListening() {
    if (Capacitor.isNativePlatform()) {
      const availability = await SpeechRecognition.available();
      if (!availability.available) { setTyped(true); return; }
      let permission = await SpeechRecognition.checkPermissions();
      if (permission.speechRecognition !== 'granted') permission = await SpeechRecognition.requestPermissions();
      if (permission.speechRecognition !== 'granted') { setTyped(true); return; }
      await SpeechRecognition.removeAllListeners();
      await SpeechRecognition.addListener('partialResults', ({ matches }) => setTranscript(matches[0] ?? ''));
      await SpeechRecognition.addListener('listeningState', ({ status }) => setListening(status === 'started'));
      await SpeechRecognition.start({ language: 'ko-KR', maxResults: 1, partialResults: true, popup: false });
      setListening(true); setSeconds(0);
      return;
    }
    const SpeechCtor = (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike; SpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition;
    if (!SpeechCtor) { setTyped(true); return; }
    const recognition = new SpeechCtor(); recognition.lang = 'ko-KR'; recognition.continuous = true; recognition.interimResults = true;
    recognition.onresult = (event) => { let text = ''; for (let i = 0; i < event.results.length; i++) text += event.results[i][0].transcript; setTranscript(text); };
    recognition.onend = () => setListening(false); recognitionRef.current = recognition; recognition.start(); setListening(true); setSeconds(0);
  }
  function pause() { if (Capacitor.isNativePlatform()) void SpeechRecognition.stop().catch(() => undefined); else recognitionRef.current?.stop(); setListening(false); }
  function saveAnswer() {
    const answer = transcript.trim(); if (!answer) return;
    const nextAnswers = [...answers, answer]; setAnswers(nextAnswers); setTranscript(''); setSeconds(0); setListening(false); if (Capacitor.isNativePlatform()) void SpeechRecognition.stop().catch(() => undefined); else recognitionRef.current?.stop();
    if (!type || step >= flows[type].length - 1) setComplete(true); else setStep((value) => value + 1);
  }
  function reset() { if (Capacitor.isNativePlatform()) void SpeechRecognition.stop().catch(() => undefined); else recognitionRef.current?.stop(); setType(null); setStep(0); setAnswers([]); setTranscript(''); setListening(false); setComplete(false); setTyped(false); setSeconds(0); }
  function download() { const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `Mongle-${new Date().toISOString().slice(0, 10)}.md`; a.click(); URL.revokeObjectURL(url); }
  async function share() { if (navigator.share) await navigator.share({ title: '몽글과 나눈 기록', text: markdown }); else await navigator.clipboard.writeText(markdown); }

  return <main className="relative min-h-dvh overflow-hidden bg-black text-white">
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col px-6 pb-[max(28px,env(safe-area-inset-bottom))] pt-[max(30px,env(safe-area-inset-top))]">
      <header className="flex h-12 items-center justify-between">
        <button onClick={reset} className="min-h-11 min-w-11 text-sm text-white/72">{type ? '취소' : 'Deep Note'}</button>
        <div className="flex items-center gap-2 text-xs text-white/62"><span className="size-1.5 rounded-full bg-[#a99cff]"/>{type ? `${step + 1} / ${flows[type].length}` : '몽글이 준비 중'}</div>
        <button onClick={reset} aria-label="처음부터" className="grid size-11 place-items-center text-white/70 active:opacity-60"><RotateCcw className="size-4"/></button>
      </header>

      {!type && <section className="flex flex-1 flex-col items-center justify-center pb-12 text-center">
        <img src="/bear-guide.png" alt="기록 친구 몽글" className="h-52 w-52 object-contain"/>
        <p className="mt-7 text-[11px] font-bold uppercase tracking-[.2em] text-[#9b8cff]">오늘의 기록</p>
        <h1 className="mt-3 break-keep text-balance text-[28px] font-bold leading-[1.28] tracking-[-.045em]">무슨 이야기를<br/>꺼내볼까?</h1>
        <p className="mt-3 max-w-[280px] break-keep text-pretty text-sm leading-6 text-white/64">네 활동을 보며 기록할 만한 순간을 골랐어. 하나만 선택해줘.</p>
        <div className="mt-9 w-full space-y-3">{topicChoices.map((topic) => <button key={topic.label} onClick={() => begin(topic.type)} className="flex min-h-16 w-full touch-manipulation items-center justify-center rounded-2xl border border-white/35 bg-[#171717] px-5 py-3 text-center text-[15px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.07),0_5px_18px_rgba(0,0,0,.28)] active:scale-[.985] active:border-[#a99cff] active:bg-[#24212f]">{topic.label}</button>)}</div>
      </section>}

      {type && !complete && <section className="flex flex-1 flex-col items-center text-center">
        <div className="mt-[8vh] flex items-center gap-2 text-sm text-white/58"><span className={`size-2 rounded-full ${listening ? 'animate-pulse bg-[#d85b3d]' : 'bg-white/35'}`}/>{listening ? formatTime(seconds) : current?.lens}</div>
        <img src="/bear-guide.png" alt="질문하는 몽글" className="mt-5 h-28 w-28 object-contain opacity-90"/>
        <h1 className="mt-5 max-w-[350px] break-keep text-balance text-[25px] font-bold leading-[1.42] tracking-[-.045em] text-white">{current?.text}</h1>

        <div className="mt-auto w-full pb-3">
          <div className="mb-8 flex h-14 items-center justify-center gap-[7px]" aria-hidden="true">{Array.from({ length: 19 }).map((_, i) => <span key={i} className={`wave-bar w-[3px] rounded-full ${listening ? 'bg-white/75' : 'bg-white/18'}`} style={{ height: listening ? `${12 + ((i * 17) % 34)}px` : '12px', animationDelay: `${i * 45}ms` }}/>)}</div>
          {transcript && <p className="mx-auto mb-7 line-clamp-3 max-w-sm text-sm leading-6 text-white/68">{transcript}</p>}
          {typed && <textarea autoFocus value={transcript} onChange={(e) => setTranscript(e.target.value)} placeholder="여기에 편하게 적어줘…" className="mb-7 min-h-28 w-full resize-none rounded-2xl border border-white/35 bg-[#171717] p-4 text-left text-base text-white outline-none placeholder:text-white/42 focus:border-[#a99cff]"/>}
          <div className="grid grid-cols-[1fr_84px_1fr] items-center">
            <button onClick={() => setTyped((value) => !value)} className="grid size-12 touch-manipulation justify-self-start place-items-center rounded-full border border-white/35 bg-[#1a1a1a] text-white active:scale-95 active:border-[#a99cff]">{typed ? <X className="size-5"/> : <Keyboard className="size-5"/>}</button>
            {!listening ? <button onClick={startListening} aria-label="녹음 시작" className="grid size-[84px] place-items-center rounded-full bg-white text-black shadow-[0_0_0_10px_rgba(255,255,255,.05)]"><Mic className="size-7"/></button> : <button onClick={pause} aria-label="일시 정지" className="grid size-[84px] place-items-center rounded-full bg-white text-black shadow-[0_0_0_10px_rgba(255,255,255,.05)]"><Pause className="size-7" fill="currentColor"/></button>}
            <button onClick={saveAnswer} disabled={!transcript.trim()} className="grid size-14 touch-manipulation justify-self-end place-items-center rounded-full border border-white/40 bg-[#202020] text-white shadow-[inset_0_1px_0_rgba(255,255,255,.08)] active:scale-95 active:border-[#a99cff] disabled:border-white/15 disabled:text-white/25" aria-label="답변 저장하고 다음"><Square className="size-4" fill="currentColor"/></button>
          </div>
          <p className="mt-5 text-xs text-white/52">말을 멈춘 뒤 오른쪽 버튼을 누르면 다음 질문으로 넘어가</p>
        </div>
      </section>}

      {complete && <section className="flex flex-1 flex-col items-center justify-center pb-10 text-center">
        <div className="grid size-16 place-items-center rounded-full bg-[#72dc94]/12 text-[#72dc94]"><Check className="size-6"/></div>
        <img src="/bear-guide.png" alt="기록을 마친 몽글" className="mt-6 h-36 w-36 object-contain"/>
        <p className="mt-5 text-[11px] font-bold uppercase tracking-[.2em] text-[#9b8cff]">기록 완료</p>
        <h1 className="mt-3 text-2xl font-bold leading-9 tracking-[-.04em]">네 생각의 결을<br/>한 장에 담았어.</h1>
        <p className="mt-3 text-sm leading-6 text-white/64">결론만 줄이지 않고 장면, 감정, 선택과 고민을 나누어 보존했어.</p>
        <div className="mt-9 grid w-full grid-cols-2 gap-3"><button onClick={download} className="flex h-14 touch-manipulation items-center justify-center gap-2 rounded-2xl border border-white bg-white text-sm font-bold text-black active:scale-[.98]"><Download className="size-4"/>Markdown</button><button onClick={share} className="flex h-14 touch-manipulation items-center justify-center gap-2 rounded-2xl border border-white/35 bg-[#171717] text-sm font-bold text-white active:scale-[.98] active:border-[#a99cff]"><Share2 className="size-4"/>공유하기</button></div>
        <button onClick={reset} className="mt-7 min-h-11 px-4 text-sm text-white/70 active:opacity-60">새 이야기 시작</button>
      </section>}
    </div>
  </main>;
}
