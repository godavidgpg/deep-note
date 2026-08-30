'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, BookOpenText, Bot, Brain, Check, ChevronRight, Download, GitBranch, Lightbulb, Mic, RotateCcw, Share2, Sparkles, Target } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Textarea } from '@/components/ui/textarea';

type CaptureType = 'experience' | 'idea' | 'project' | 'career';
type Message = { role: 'guide' | 'me'; text: string; lens?: string };
type TopicCandidate = { source: 'GitHub' | 'Codex·Claude'; title: string; reason: string; prompt: string };
const captureTypes = [
  { id: 'experience' as const, label: '경험', description: '사건 속 나를 복원하기', icon: Sparkles },
  { id: 'idea' as const, label: '아이디어', description: '떠오른 이유부터 파고들기', icon: Lightbulb },
  { id: 'project' as const, label: '프로젝트', description: '판단과 시행착오 남기기', icon: Target },
  { id: 'career' as const, label: '커리어', description: '나만의 강점 언어화하기', icon: BookOpenText },
];
const questions: Record<CaptureType, Array<{ lens: string; text: string }>> = {
  experience: [
    { lens: '장면', text: '그 경험을 한 장면으로 다시 본다면, 어디에서 무슨 일이 벌어지고 있었나요?' },
    { lens: '감정', text: '그 순간 가장 강했던 감정은 무엇이었고, 몸이나 행동에는 어떻게 나타났나요?' },
    { lens: '선택', text: '그때 여러 선택지 중 실제로 무엇을 택했나요? 다른 선택을 하지 않은 이유도 궁금해요.' },
    { lens: '갈등', text: '겉으로 드러나지 않았지만 혼자 고민하거나 불편했던 지점이 있었나요?' },
    { lens: '해석', text: '지금 돌아보면 그 경험은 당신의 어떤 취향이나 일하는 방식을 보여주나요?' },
    { lens: '전이', text: '이 경험에서 얻은 감각을 블로그, 개발, 기획 중 다른 일에 옮긴다면 어떻게 쓸 수 있을까요?' },
  ],
  idea: [
    { lens: '발화점', text: '이 아이디어가 떠오르기 직전에 어떤 불편이나 장면을 마주했나요?' },
    { lens: '사람', text: '가장 먼저 도움받았으면 하는 사람은 누구이고, 지금은 어떻게 버티고 있나요?' },
    { lens: '개인성', text: '비슷한 해결책이 있어도 당신이 굳이 만들고 싶은 이유는 무엇인가요?' },
    { lens: '긴장', text: '편리함과 깊이처럼, 이 아이디어 안에서 동시에 지키기 어려운 두 가치는 무엇인가요?' },
    { lens: '검증', text: '일주일 안에 가장 작게 시험한다면 무엇을 만들고 어떤 반응을 확인할까요?' },
    { lens: '확장', text: '잘된다면 블로그·개발·기획·커리어에 각각 어떤 자산으로 남을까요?' },
  ],
  project: [
    { lens: '문제', text: '이 프로젝트가 해결하려는 진짜 문제를 실제 사례 하나로 설명해 주세요.' },
    { lens: '판단', text: '처음 세운 가설과 선택 기준은 무엇이었나요?' },
    { lens: '마찰', text: '예상과 달랐던 점, 실패했거나 다시 만든 부분은 무엇인가요?' },
    { lens: '색', text: '누가 시켜서가 아니라 당신이 중요하다고 여겨 추가한 기준이 있나요?' },
    { lens: '증거', text: '결과를 보여줄 수 있는 수치, 사용자 반응, 산출물은 무엇인가요?' },
    { lens: '회고', text: '다시 시작한다면 유지할 것 하나와 바꿀 것 하나는 무엇인가요?' },
  ],
  career: [
    { lens: '에너지', text: '최근 시간 가는 줄 모르고 몰입했던 일은 무엇이었나요?' },
    { lens: '반복', text: '분야가 달라도 반복해서 맡거나 스스로 챙기는 역할이 있나요?' },
    { lens: '기준', text: '남들은 충분하다고 했지만 당신은 그냥 넘기지 못했던 품질 기준이 있나요?' },
    { lens: '타인', text: '주변에서 당신에게 자주 부탁하거나 인정하는 능력은 무엇인가요?' },
    { lens: '증거', text: '그 강점을 말이 아니라 결과로 증명할 경험을 하나 골라볼까요?' },
    { lens: '방향', text: '앞으로 더 자주 하고 싶은 일과 덜 하고 싶은 일을 각각 말해 주세요.' },
  ],
};
const starter: Message = { role: 'guide', text: '정리해서 말하려고 애쓰지 않아도 괜찮아요. 오늘 남기고 싶은 일을 있는 그대로 한두 문장으로 시작해 주세요.', lens: '시작' };

export default function Home() {
  const [type, setType] = useState<CaptureType>('experience');
  const [messages, setMessages] = useState<Message[]>([starter]);
  const [draft, setDraft] = useState('');
  const [saved, setSaved] = useState(false);
  const [showCard, setShowCard] = useState(false);
  const [topics, setTopics] = useState<TopicCandidate[]>([
    { source: 'Codex·Claude', title: '최근 AI 작업에서 내가 직접 고친 기준', reason: '결과물보다 수정 이유에 사용자 색이 많이 남습니다.', prompt: '최근 AI가 만든 결과를 보고 그냥 넘기지 못해 직접 고친 일이 있었어.' },
  ]);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const raw = localStorage.getItem('deep-note-session');
    if (raw) try { const data = JSON.parse(raw); setType(data.type ?? 'experience'); setMessages(data.messages?.length ? data.messages : [starter]); } catch {}
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    fetch('https://api.github.com/users/godavidgpg/events/public?per_page=20')
      .then((response) => response.ok ? response.json() : [])
      .then((events: Array<{ type?: string; repo?: { name?: string }; payload?: { commits?: Array<{ message?: string }> } }>) => {
        const push = events.find((event) => event.type === 'PushEvent' && event.repo?.name);
        if (!push) return;
        const repo = push.repo?.name?.split('/').pop() ?? '최근 프로젝트';
        const commit = push.payload?.commits?.[0]?.message?.split('\n')[0];
        setTopics((current) => [{ source: 'GitHub', title: `${repo}에서 최근 바꾼 것`, reason: commit ? `“${commit}” 뒤의 판단을 기록해 볼 수 있어요.` : '코드에는 남지 않은 선택 이유를 꺼내볼 수 있어요.', prompt: `${repo}에서 최근 작업한 내용을 이야기해볼게.` }, ...current]);
      }).catch(() => undefined);
  }, []);
  useEffect(() => { localStorage.setItem('deep-note-session', JSON.stringify({ type, messages })); endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [type, messages]);
  const answers = messages.filter((m) => m.role === 'me');
  const progress = Math.min(100, Math.round((answers.length / questions[type].length) * 100));
  const markdown = useMemo(() => {
    const title = answers[0]?.text.slice(0, 42) || '아직 제목이 없는 기록';
    const sections = answers.map((answer, i) => `## ${questions[type][i]?.lens ?? `관점 ${i + 1}`}\n\n> ${questions[type][i]?.text ?? ''}\n\n${answer.text}`).join('\n\n');
    return `---\ntype: ${type}\ncreated: ${new Date().toISOString()}\nstatus: inbox\ntags: [second-brain, 대화기록]\n---\n\n# ${title}\n\n${sections}\n\n## 다음 연결 후보\n\n- 블로그 소재로 발전할 수 있는가?\n- 프로젝트나 포트폴리오의 판단 근거가 되는가?\n- 나의 반복되는 취향·강점과 연결되는가?\n`;
  }, [answers, type]);
  function chooseType(next: CaptureType) { if (answers.length && !confirm('현재 대화를 새 주제로 시작할까요?')) return; setType(next); setMessages([starter]); setShowCard(false); setSaved(false); }
  function startTopic(topic: TopicCandidate) { setType('project'); setMessages([{ role: 'guide', lens: topic.source, text: `${topic.title}을 기록해볼까요? 먼저 무엇을 바꾸거나 만들고 있었는지, 그 직전 상황부터 들려주세요.` }]); setDraft(topic.prompt); setShowCard(false); }
  function send() {
    const text = draft.trim(); if (!text) return;
    const updated = [...messages, { role: 'me' as const, text }]; const count = updated.filter((m) => m.role === 'me').length; setDraft('');
    if (count >= questions[type].length) { setMessages([...updated, { role: 'guide', text: '좋아요. 사건뿐 아니라 감정, 판단, 갈등, 나다움까지 모였어요. 이제 한 장의 기록으로 묶어볼게요.', lens: '정리' }]); setShowCard(true); }
    else { const q = questions[type][count]; setMessages([...updated, { role: 'guide', text: q.text, lens: q.lens }]); }
  }
  function reset() { setMessages([starter]); setDraft(''); setShowCard(false); setSaved(false); }
  function downloadMarkdown() { const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `DeepNote-${new Date().toISOString().slice(0, 10)}.md`; a.click(); URL.revokeObjectURL(url); setSaved(true); }
  async function shareMarkdown() { if (navigator.share) await navigator.share({ title: 'Deep Note 기록', text: markdown }); else { await navigator.clipboard.writeText(markdown); setSaved(true); } }
  return <main className="min-h-dvh bg-background pb-28 text-foreground">
    <header className="sticky top-0 z-20 border-b border-border/70 bg-background/90 px-4 py-3 backdrop-blur-xl"><div className="mx-auto flex max-w-3xl items-center justify-between"><div className="flex items-center gap-2.5"><div className="grid size-9 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-sm"><Brain className="size-5" /></div><div><h1 className="text-[15px] font-bold tracking-tight">Deep Note</h1><p className="text-[11px] text-muted-foreground">파일에 빠진 나를 다시 묻는 기록</p></div></div><Button aria-label="새 대화" variant="ghost" size="icon" onClick={reset}><RotateCcw /></Button></div></header>
    <div className="mx-auto max-w-3xl px-4 pt-5">
      <section className="mb-6" aria-labelledby="topic-heading"><div className="mb-3 flex items-center justify-between"><div><p className="eyebrow">오늘의 인터뷰 후보</p><h2 id="topic-heading" className="mt-1 text-lg font-extrabold tracking-[-0.03em]">기록할 만한 순간을 먼저 찾았어요.</h2></div><Badge variant="outline" className="rounded-full">{topics.length}</Badge></div><div className="space-y-2">{topics.slice(0, 2).map((topic) => <button key={`${topic.source}-${topic.title}`} onClick={() => startTopic(topic)} className="flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-3 text-left shadow-sm transition active:scale-[.99]"><div className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground">{topic.source === 'GitHub' ? <GitBranch className="size-4" /> : <Bot className="size-4" />}</div><div className="min-w-0 flex-1"><p className="text-[10px] font-bold uppercase tracking-wider text-primary">{topic.source}</p><p className="truncate text-sm font-bold">{topic.title}</p><p className="mt-0.5 line-clamp-2 text-[11px] leading-4 text-muted-foreground">{topic.reason}</p></div><ChevronRight className="size-4 shrink-0 text-muted-foreground" /></button>)}</div></section>
      <section><div className="mb-3 flex items-end justify-between"><div><p className="eyebrow">오늘 무엇을 꺼내볼까요?</p><h2 className="mt-1 text-xl font-extrabold tracking-[-0.035em]">정리보다 먼저, 이야기부터.</h2></div><span className="text-xs font-semibold text-muted-foreground">{answers.length}/{questions[type].length}</span></div>
      <div className="grid grid-cols-2 gap-2">{captureTypes.map((item) => { const Icon = item.icon; const active = item.id === type; return <button key={item.id} onClick={() => chooseType(item.id)} className={`rounded-2xl border p-3 text-left transition active:scale-[.98] ${active ? 'border-primary bg-primary text-primary-foreground shadow-lg shadow-primary/15' : 'border-border bg-card'}`}><div className="flex items-center gap-2"><Icon className="size-4" /><span className="text-sm font-bold">{item.label}</span></div><p className={`mt-1 text-[11px] ${active ? 'text-primary-foreground/70' : 'text-muted-foreground'}`}>{item.description}</p></button>; })}</div><Progress value={progress} className="mt-4 h-1.5" /></section>
      <section className="mt-6 space-y-4" aria-label="대화">{messages.map((message, i) => <div key={`${message.role}-${i}`} className={message.role === 'me' ? 'flex justify-end' : 'flex justify-start'}><div className={message.role === 'me' ? 'max-w-[88%] rounded-[22px_22px_6px_22px] bg-foreground px-4 py-3 text-sm leading-6 text-background' : 'max-w-[92%]'}>{message.role === 'guide' ? <Card className="gap-2 rounded-[6px_22px_22px_22px] border-border/70 p-4 shadow-sm"><Badge variant="secondary" className="w-fit rounded-full text-[10px]">{message.lens}</Badge><p className="text-[15px] font-semibold leading-6 tracking-[-0.015em]">{message.text}</p></Card> : message.text}</div></div>)}<div ref={endRef} /></section>
      {showCard && <Card className="mt-6 gap-4 rounded-3xl border-primary/15 bg-card p-5 shadow-xl shadow-primary/8"><div className="flex items-start justify-between gap-3"><div><p className="eyebrow">Obsidian 카드 준비 완료</p><h3 className="mt-1 text-lg font-extrabold">말한 순서와 고민을 그대로 남겼어요.</h3></div><div className="grid size-10 shrink-0 place-items-center rounded-full bg-emerald-500/12 text-emerald-700"><Check /></div></div><p className="text-sm leading-6 text-muted-foreground">결론만 요약하지 않고 장면·감정·선택·갈등·해석을 각각 보존했습니다.</p><div className="grid grid-cols-2 gap-2"><Button className="h-11 rounded-xl" onClick={downloadMarkdown}><Download />Markdown</Button><Button className="h-11 rounded-xl" variant="outline" onClick={shareMarkdown}><Share2 />공유하기</Button></div>{saved && <p className="text-center text-xs font-semibold text-emerald-700">저장했어요. Obsidian에서 열 수 있어요.</p>}</Card>}
      {!showCard && answers.length > 0 && <button onClick={() => setShowCard(true)} className="mt-5 w-full rounded-2xl border border-dashed border-primary/30 py-3 text-sm font-semibold text-primary">여기까지 임시 카드로 보기</button>}
      <p className="mt-8 text-center text-[11px] leading-5 text-muted-foreground">기록은 우선 이 기기에 저장됩니다.<br />정답처럼 말하지 않아도 괜찮아요.</p>
    </div>
    {!showCard && <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border/70 bg-background/92 p-3 pb-[max(.75rem,env(safe-area-inset-bottom))] backdrop-blur-xl"><div className="mx-auto flex max-w-3xl items-end gap-2"><button aria-label="음성 입력" className="mb-1 grid size-10 shrink-0 place-items-center rounded-full bg-secondary" onClick={() => alert('지금은 삼성 키보드의 마이크 버튼을 이용해 주세요.')}><Mic className="size-4" /></button><Textarea value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} placeholder="떠오르는 대로 말해 주세요…" className="max-h-32 min-h-11 resize-none rounded-2xl bg-card px-4 py-3 text-[15px] shadow-sm" aria-label="답변 입력"/><Button aria-label="보내기" size="icon" className="mb-1 size-10 shrink-0 rounded-full" onClick={send} disabled={!draft.trim()}><ArrowUp /></Button></div></div>}
  </main>;
}
