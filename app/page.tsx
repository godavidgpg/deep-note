/* oxlint-disable next/no-img-element -- Shared static assets also run in the Capacitor bundle without an image server. */
'use client';
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Capacitor } from '@capacitor/core';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Download,
  FolderOpen,
  Lightbulb,
  LoaderCircle,
  Mic,
  Pause,
  Plus,
  Settings,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  flows,
  findNotes,
  editAnswer,
  addFollowUp,
  applyRefinement,
  saveCareerDraft,
  isReviewed,
  reviewKey,
  newNote,
  noteTitle,
  readNotes,
  STORAGE_KEY,
  toMarkdown,
  topics,
  verifiedSynthesis,
  type Kind,
  type Note,
  type Question,
  type NoteFilter,
} from '@/lib/notebook';
import { useDictation } from '@/lib/use-dictation';
import { CareerStudio, DraftPanel } from '@/components/career-studio';
import {
  EMPTY_CONTEXT,
  readContext,
  draftHistory,
  draftIdentity,
  type CareerContext,
} from '@/lib/career';
import { ExperienceDemo } from '@/components/experience-demo';
import { EvidenceReview } from '@/components/evidence-review';
import { PromptStart } from '@/components/prompt-start';
import { ExperienceCard } from '@/components/experience-card';
import { BackupTools } from '@/components/backup-tools';

const ORIGIN = 'https://deep-note-second-brain.vudrkd116.chatgpt.site';
const date = (v: string) =>
  new Date(v).toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' });
export default function Home() {
  const [notes, setNotes] = useState<Note[]>([]),
    [activeId, setActiveId] = useState<string | null>(null),
    [ready, setReady] = useState(false),
    [storageError, setStorageError] = useState(''),
    [saved, setSaved] = useState(false);
  const [applicationContext, setApplicationContext] = useState<CareerContext>();
  const [supportContext, setSupportContext] =
    useState<CareerContext>(EMPTY_CONTEXT);
  const [homeTab, setHomeTab] = useState<'record' | 'library'>('record');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<NoteFilter>('all');
  const [localOnly, setLocalOnly] = useState(false);
  const [view, setView] = useState<'home' | 'interview' | 'result' | 'career'>(
      'home',
    ),
    [role, setRole] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false),
    [fallback, setFallback] = useState(false),
    [help, setHelp] = useState(false),
    [reframe, setReframe] = useState(false),
    [reframeText, setReframeText] = useState('');
  const [settings, setSettings] = useState(false),
    [consent, setConsent] = useState(false),
    [consentOpen, setConsentOpen] = useState(false),
    [deleteId, setDeleteId] = useState<string | null>(null),
    [editIndex, setEditIndex] = useState<number | null>(null),
    [editText, setEditText] = useState(''),
    [tagText, setTagText] = useState(''),
    [newTranscript, setNewTranscript] = useState(false),
    [sample, setSample] = useState(false),
    [dark, setDark] = useState(false);
  const pending = useRef<Kind | null>('project'),
    run = useRef(0),
    transcript = useRef<HTMLTextAreaElement | null>(null),
    follow = useRef(true),
    notesRef = useRef(notes),
    contextRef = useRef(supportContext),
    loaded = useRef(false),
    routeReady = useRef(false),
    restoringRoute = useRef<string | null>(null),
    currentRoute = useRef('view=record'),
    abort = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    notesRef.current = notes;
  }, [notes]);
  useLayoutEffect(() => {
    contextRef.current = supportContext;
  }, [supportContext]);
  const note = notes.find((n) => n.id === activeId),
    step = note?.answers.length ?? 0,
    current = note?.questions[step];
  function updateNote(patch: Partial<Note>) {
    if (!activeId) return;
    setSaved(false);
    if (patch.answers)
      setApplicationContext((c) => (c ? { ...c, angle: undefined } : c));
    setNotes((v) =>
      v.map((n) =>
        n.id === activeId
          ? {
              ...n,
              ...patch,
              ...(patch.answers
                ? {
                    career: undefined,
                    drafts: draftHistory(patch.drafts ?? n.drafts, n.career),
                    reviewedKey: undefined,
                    application: n.application
                      ? { ...n.application, angle: undefined }
                      : undefined,
                  }
                : {}),
              updated: new Date().toISOString(),
            }
          : n,
      ),
    );
  }
  const voice = useDictation(
    note?.text ?? '',
    (v) => updateNote({ text: v }),
    (v) => setNotice(v),
  );
  const stopVoiceOnNavigation = useEffectEvent(() => voice.stop());
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        setNotes(readNotes(localStorage.getItem(STORAGE_KEY)));
        setConsent(
          localStorage.getItem('deep-note-gemini-consent-v2') === 'accepted',
        );
        setLocalOnly(
          localStorage.getItem('deep-note-gemini-consent-v2') === 'local',
        );
        setDark(localStorage.getItem('deep-note-theme') === 'dark');
        loaded.current = true;
        try {
          setSupportContext(
            readContext(localStorage.getItem('deep-note-context-v1')) ??
              EMPTY_CONTEXT,
          );
        } catch {}
      } catch {
        setStorageError(
          '기기 저장소를 읽지 못했어요. 기존 데이터는 덮어쓰지 않습니다. 기록을 파일로 받아주세요.',
        );
      }
      setReady(true);
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!ready) return;
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    try {
      localStorage.setItem('deep-note-theme', dark ? 'dark' : 'light');
    } catch {}
  }, [dark, ready]);
  useEffect(() => {
    if (!ready || !loaded.current) return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(
          'deep-note-context-v1',
          JSON.stringify(supportContext),
        );
      } catch {
        setStorageError(
          '지원 문항을 저장하지 못했어요. 백업 파일로 받아주세요.',
        );
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [supportContext, ready]);
  useEffect(() => {
    const changed = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return;
      loaded.current = false;
      setSaved(false);
      setStorageError(
        '다른 탭에서 기록이 바뀌었어요. 충돌을 막기 위해 이 탭의 자동 저장을 멈췄어요. 현재 원문을 파일로 받은 뒤 새로고침해주세요.',
      );
    };
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, []);
  useEffect(() => {
    if (!ready || !loaded.current) return;
    const id = setTimeout(() => {
      if (!loaded.current) return;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
        setSaved(true);
        setStorageError('');
      } catch {
        setSaved(false);
        setStorageError(
          '저장 공간이 부족하거나 저장이 차단됐어요. 창을 닫기 전에 파일로 받아주세요.',
        );
      }
    }, 350);
    return () => clearTimeout(id);
  }, [notes, ready]);
  useEffect(() => {
    const flush = () => {
      if (!loaded.current) return;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(notesRef.current));
        localStorage.setItem(
          'deep-note-context-v1',
          JSON.stringify(contextRef.current),
        );
      } catch {}
    };
    const hidden = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      flush();
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, []);
  useEffect(() => {
    const el = transcript.current;
    if (!el) return;
    const frame = requestAnimationFrame(() => {
      if (follow.current) {
        el.scrollTop = el.scrollHeight;
        setNewTranscript(false);
      } else if (voice.status !== 'idle') setNewTranscript(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [note?.text, voice.status]);
  useEffect(
    () => () => {
      abort.current?.abort();
    },
    [],
  );
  useEffect(() => {
    if (!ready) return;
    const frame = requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'instant' });
      const heading = Array.from(
        document.querySelectorAll<HTMLElement>('.app-shell h1'),
      ).find((el) => el.getClientRects().length > 0);
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [view, homeTab, activeId, ready]);
  useEffect(() => {
    if (!ready) return;
    const restore = () => {
      stopVoiceOnNavigation();
      abort.current?.abort();
      run.current++;
      setBusy(false);
      const hash = new URLSearchParams(window.location.hash.slice(1));
      const found = notesRef.current.find((n) => n.id === hash.get('note'));
      const target = found
        ? `note=${encodeURIComponent(found.id)}`
        : `view=${hash.get('view') === 'career' ? 'career' : hash.get('view') === 'library' ? 'library' : 'record'}`;
      restoringRoute.current = target === currentRoute.current ? null : target;
      window.history.replaceState(null, '', `#${target}`);
      setActiveId(found?.id ?? null);
      setApplicationContext(found?.application);
      setView(
        found
          ? found.complete
            ? 'result'
            : 'interview'
          : hash.get('view') === 'career'
            ? 'career'
            : 'home',
      );
      setHomeTab(hash.get('view') === 'library' ? 'library' : 'record');
      setNotice('');
    };
    if (!routeReady.current) {
      routeReady.current = true;
      restore();
    }
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [ready]);
  useEffect(() => {
    if (!ready || !routeReady.current) return;
    const hash = activeId
      ? `note=${encodeURIComponent(activeId)}`
      : `view=${view === 'career' ? 'career' : homeTab}`;
    if (restoringRoute.current && restoringRoute.current !== hash) return;
    restoringRoute.current = null;
    currentRoute.current = hash;
    if (window.location.hash.slice(1) !== hash)
      window.history.pushState(null, '', `#${hash}`);
  }, [view, homeTab, activeId, ready]);
  function home() {
    voice.stop();
    abort.current?.abort();
    run.current++;
    setBusy(false);
    setView('home');
    setActiveId(null);
    setNotice('');
  }
  function library() {
    home();
    setHomeTab('library');
  }
  function open(n: Note) {
    setApplicationContext(n.application);
    voice.stop();
    abort.current?.abort();
    run.current++;
    setBusy(false);
    setActiveId(n.id);
    setView(n.complete ? 'result' : 'interview');
    setNotice('');
    setFallback(false);
    setHelp(false);
    follow.current = true;
  }
  function begin(k: Kind) {
    pending.current = k;
    if (!consent && !localOnly) {
      setConsentOpen(true);
      return;
    }
    create(k);
  }
  function create(k: Kind) {
    const n = newNote(k, role.trim());
    if (view === 'career' && supportContext.question.trim()) {
      n.application = supportContext;
      n.questions = [
        {
          lens: '문항에 떠오른 경험',
          text: '이 문항을 보고 떠오른 경험 하나를 들려줘. 그때 직접 한 일은 무엇이었어?',
          hint: supportContext.question,
        },
      ];
    }
    setNotes((v) => [n, ...v]);
    open(n);
  }
  function accept(useAI = true) {
    try {
      localStorage.setItem(
        'deep-note-gemini-consent-v2',
        useAI ? 'accepted' : 'local',
      );
    } catch {}
    setConsent(useAI);
    setLocalOnly(!useAI);
    setConsentOpen(false);
    if (pending.current) create(pending.current);
  }
  async function callAI(n: Note, mode: 'question' | 'summary') {
    if (!consent) throw Error('local-only');
    const controller = new AbortController();
    abort.current = controller;
    const timeout = setTimeout(
      () => controller.abort(),
      mode === 'summary' ? 45000 : 30000,
    );
    try {
      const response = await fetch(
        `${Capacitor.isNativePlatform() ? ORIGIN : ''}/api/interview`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            kind: n.kind,
            role: n.role,
            answers: n.answers,
            questions: n.questions
              .slice(0, n.answers.length)
              .map((q) => q.text),
            mode,
            targetQuestion: n.application?.question,
          }),
        },
      );
      if (!response.ok) {
        const failure = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw Error(
          failure?.error ||
            'AI에 연결하지 못했어요. 원문은 그대로 남아 있어요.',
        );
      }
      const data: unknown = await response.json();
      if (!data || typeof data !== 'object') throw Error();
      return data as Record<string, unknown>;
    } finally {
      clearTimeout(timeout);
    }
  }
  async function finishRecord(n: Note) {
    const id = ++run.current;
    voice.stop();
    setBusy(true);
    setView('result');
    setNotes((v) =>
      v.map((x) =>
        x.id === n.id
          ? {
              ...n,
              complete: true,
              text: '',
              synthesis: n.synthesis,
              reviewedKey: n.reviewedKey,
              updated: new Date().toISOString(),
            }
          : x,
      ),
    );
    if (!consent) {
      setBusy(false);
      setNotice(
        'AI에 보내지 않고 원문으로 기록했어요. 언제든 수정하고 파일로 받을 수 있어요.',
      );
      return;
    }
    try {
      const result = await callAI(n, 'summary');
      if (id !== run.current) return;
      const synthesis = verifiedSynthesis(result.synthesis, n.answers);
      if (!synthesis) throw Error();
      setNotes((v) =>
        v.map((x) =>
          x.id === n.id ? { ...x, synthesis, reviewedKey: undefined } : x,
        ),
      );
    } catch (error) {
      if (id === run.current)
        setNotice(
          error instanceof Error && error.name !== 'AbortError' && error.message
            ? `${error.message} 아래에서 직접 다듬거나 정리를 다시 요청할 수 있어요.`
            : 'AI 정리가 지연되고 있어요. 원문은 보존됐으며 아래에서 다시 요청할 수 있어요.',
        );
    } finally {
      if (id === run.current) setBusy(false);
    }
  }
  async function next() {
    if (!note || busy || !note.text.trim() || note.text.length > 12000) return;
    voice.stop();
    const n = {
      ...note,
      answers: [...note.answers, note.text.trim()],
      text: '',
      synthesis: undefined,
    };
    setNotice('');
    setHelp(false);
    follow.current = true;
    if (n.answers.length === 5) {
      await finishRecord(n);
      return;
    }
    const id = ++run.current;
    setBusy(true);
    let question = flows[n.kind][n.answers.length];
    try {
      const data = await callAI(n, 'question');
      if (typeof data.question !== 'string') throw Error();
      question = {
        lens: typeof data.lens === 'string' ? data.lens : '이 선택의 맥락',
        text: data.question,
        hint: typeof data.hint === 'string' ? data.hint : undefined,
      };
      if (id === run.current) setFallback(false);
    } catch (error) {
      if (id === run.current) {
        setFallback(true);
        if (consent && error instanceof Error && error.name !== 'AbortError')
          setNotice(error.message);
      }
    }
    if (id !== run.current) return;
    setNotes((v) =>
      v.map((x) =>
        x.id === n.id
          ? {
              ...n,
              questions: [...n.questions.slice(0, n.answers.length), question],
              updated: new Date().toISOString(),
            }
          : x,
      ),
    );
    setBusy(false);
  }
  async function finishEarly() {
    if (!note || busy) return;
    const n = note.text.trim()
      ? { ...note, answers: [...note.answers, note.text.trim()] }
      : note;
    if (n.answers.length) await finishRecord(n);
  }
  function download(n: Note) {
    const a = document.createElement('a'),
      url = URL.createObjectURL(
        new Blob([toMarkdown(n)], { type: 'text/markdown;charset=utf-8' }),
      );
    a.href = url;
    a.download = `Deep-Note-${noteTitle(n)
      .replace(/[<>:"/\\|?*]/g, '')
      .slice(0, 45)}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice('파일을 내려받았어요. 다운로드 폴더를 확인해주세요.');
  }
  async function share() {
    if (!note) return;
    try {
      if (navigator.share)
        await navigator.share({
          title: noteTitle(note),
          text: toMarkdown(note),
        });
      else {
        await navigator.clipboard.writeText(toMarkdown(note));
        setNotice('기록을 복사했어요.');
      }
    } catch {
      setNotice('공유하지 않았어요. 파일로도 받을 수 있어요.');
    }
  }
  function applyEdit() {
    if (!note || editIndex === null) return;
    const i = editIndex;
    voice.stop();
    updateNote(editAnswer(note, i, editText));
    setEditIndex(null);
    setNotice(
      '답변을 수정했어요. 뒤의 질문·답변과 작성 중인 내용도 그대로 남아 있어요.',
    );
  }
  function downloadAll() {
    const url = URL.createObjectURL(
      new Blob([notes.map(toMarkdown).join('\n\n---\n\n')], {
        type: 'text/markdown;charset=utf-8',
      }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = `Deep-Note-전체기록-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const drafts = findNotes(notes, '', 'draft');
  const filteredNotes = findNotes(notes, query, filter);
  const synthesis = note
    ? verifiedSynthesis(note.synthesis, note.answers)
    : undefined;
  const related = note
    ? notes.filter(
        (n) =>
          n.complete &&
          n.id !== note.id &&
          n.tags.some((t) => note.tags.includes(t)),
      )
    : [];
  return (
    <main className="notebook">
      <div className="app-shell">
        <header className="topbar">
          <button className="brand" onClick={home}>
            <BookOpen size={23} />
            <span>
              deep note<span className="brand-dot">.</span>
            </span>
          </button>
          <div className="header-actions">
            <span className="device-label">
              <ShieldCheck size={15} /> 이 기기에 저장
            </span>
            <button
              className="icon-button"
              aria-label="저장 및 개인정보 설정"
              onClick={() => setSettings(true)}
            >
              <Settings size={21} />
            </button>
          </div>
        </header>
        {ready && (view === 'home' || view === 'career') && (
          <nav className="workspace-nav" aria-label="경험 작업 공간">
            <button
              aria-current={
                view === 'home' && homeTab === 'record' ? 'page' : undefined
              }
              onClick={() => {
                home();
                setHomeTab('record');
              }}
            >
              <Plus size={18} aria-hidden="true" /> 경험 기록
            </button>
            <button
              aria-current={
                view === 'home' && homeTab === 'library' ? 'page' : undefined
              }
              onClick={() => {
                home();
                setHomeTab('library');
              }}
            >
              <BookOpen size={18} aria-hidden="true" /> 내 노트{' '}
              <span>{notes.length}</span>
            </button>
            <button
              aria-current={view === 'career' ? 'page' : undefined}
              onClick={() => setView('career')}
            >
              <FolderOpen size={18} aria-hidden="true" /> 지원 준비
            </button>
          </nav>
        )}
        {storageError && (
          <div className="notice error" role="alert">
            <p>{storageError}</p>
            {note && (
              <button className="text-button" onClick={() => download(note)}>
                현재 원문 파일로 받기
              </button>
            )}
          </div>
        )}
        {!ready ? (
          <p aria-live="polite">내 기록을 불러오는 중…</p>
        ) : view === 'career' ? (
          <CareerStudio
            notes={notes}
            initialContext={supportContext}
            onContextChange={setSupportContext}
            onBack={library}
            onCreate={() => begin('experience')}
            onDemo={() => setSample(true)}
            onRefinementWork={(id, work, sourceKey) => {
              const current = notesRef.current.find((n) => n.id === id);
              if (!current || JSON.stringify(current.answers) !== sourceKey)
                return false;
              const next = notesRef.current.map((n) =>
                n.id === id
                  ? {
                      ...n,
                      refinement: work,
                      updated: new Date().toISOString(),
                    }
                  : n,
              );
              notesRef.current = next;
              setNotes(next);
              return true;
            }}
            onRefinementApply={(id, work) => {
              const current = notesRef.current.find((n) => n.id === id);
              const nextNote = current && applyRefinement(current, work);
              if (!nextNote) return false;
              const next = notesRef.current.map((n) =>
                n.id === id ? nextNote : n,
              );
              notesRef.current = next;
              setNotes(next);
              setSaved(false);
              open(nextNote);
              setApplicationContext(nextNote.application!);
              return true;
            }}
            onChoose={(n, context) => {
              setSaved(false);
              setNotes((prev) =>
                prev.map((item) =>
                  item.id === n.id
                    ? {
                        ...item,
                        application: context,
                        updated: new Date().toISOString(),
                      }
                    : item,
                ),
              );
              open(n);
              setApplicationContext(context);
            }}
          />
        ) : view === 'home' ? (
          <section className="home screen-enter">
            {homeTab === 'record' && (
              <PromptStart
                experienceCount={notes.filter((n) => n.complete).length}
                question={supportContext.question}
                onChange={(question) =>
                  setSupportContext((context) => ({
                    ...context,
                    question,
                    prompts: undefined,
                    activePrompt: undefined,
                  }))
                }
                onStart={() => setView('career')}
                onDemo={() => setSample(true)}
              />
            )}
            {notes.some((n) => !n.complete) && (
              <section className="resume-section" hidden={homeTab !== 'record'}>
                <div className="section-heading">
                  <h2>이어서 기록하기</h2>
                  {drafts.length > 1 && (
                    <button
                      className="text-button"
                      onClick={() => {
                        setFilter('draft');
                        library();
                      }}
                    >
                      작성 중 {drafts.length}개 보기 <ArrowRight size={16} />
                    </button>
                  )}
                </div>
                {drafts.slice(0, 1).map((n) => (
                  <button
                    className="resume-card"
                    onClick={() => open(n)}
                    key={n.id}
                  >
                    <span className="resume-icon">
                      <BookOpen size={22} />
                    </span>
                    <span>
                      <strong>{noteTitle(n)}</strong>
                      <small>
                        {n.answers.length}/5개 답변 · {date(n.updated)} 수정
                      </small>
                    </span>
                    <ArrowRight size={20} />
                  </button>
                ))}
              </section>
            )}
            <section className="start-section" hidden={homeTab !== 'record'}>
              <div className="section-heading">
                <h2>문항 없이 경험부터 기록하기</h2>
                <span>말하기 · 직접 쓰기</span>
              </div>
              <div className="topic-grid">
                {topics.map((t, i) => {
                  const Icon = [FolderOpen, BookOpen, Lightbulb, Sparkles][i];
                  return (
                    <button
                      className="topic-card"
                      key={t.kind}
                      onClick={() => begin(t.kind)}
                    >
                      <Icon size={23} aria-hidden="true" />
                      <strong>{t.title}</strong>
                      <span>{t.description}</span>
                      <ArrowRight
                        className="topic-arrow"
                        size={18}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
              <details className="role-options">
                <summary>
                  직무에 맞춰 질문받기{' '}
                  <span className="optional-label">선택</span>
                </summary>
                <label className="role-field">
                  <span className="role-label">
                    준비하는 직무 <span className="optional-label">선택</span>
                  </span>
                  <input
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    maxLength={100}
                    placeholder="예: 서비스 기획, 게임 기획, 개발"
                  />
                </label>
              </details>
            </section>
            <button
              hidden={homeTab !== 'record' || !notes.some((n) => n.complete)}
              className="application-entry"
              onClick={() => setView('career')}
            >
              <span>
                <strong>기록한 경험, 지원서에 활용하기</strong>
                <small>공고·문항에 맞는 소재를 찾아요.</small>
              </span>
              <ArrowRight size={22} />
            </button>
            <section className="library" hidden={homeTab !== 'library'}>
              <div className="section-heading">
                <h1>
                  나의 경험 노트 <span>{notes.length}</span>
                </h1>
                <span>이 브라우저에만 보관</span>
              </div>
              {notes.length > 0 && (
                <>
                  <label className="note-search">
                    <Search size={20} aria-hidden="true" />
                    <span className="sr-only">노트 검색</span>
                    <input
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="제목, 원문, 태그로 검색"
                    />
                  </label>
                  <fieldset className="library-filters" aria-label="기록 상태">
                    {(
                      [
                        ['all', '전체'],
                        ['draft', '작성 중'],
                        ['complete', '완성'],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        aria-pressed={filter === value}
                        onClick={() => setFilter(value)}
                      >
                        {label}{' '}
                        <span>
                          {value === 'all'
                            ? notes.length
                            : value === 'draft'
                              ? drafts.length
                              : notes.length - drafts.length}
                        </span>
                      </button>
                    ))}
                  </fieldset>
                  <output className="library-count">
                    {filteredNotes.length}개 기록 · 최근 수정 순
                  </output>
                </>
              )}
              {!notes.length ? (
                <div className="empty-note">
                  <BookOpen size={25} />
                  <p>첫 이야기를 남기면 여기에 모여요.</p>
                  <small>멋진 성과가 없어도 괜찮아요. 고민도 기록이에요.</small>
                  <button
                    className="primary"
                    onClick={() => setHomeTab('record')}
                  >
                    <Plus size={18} aria-hidden="true" /> 첫 경험 기록하기
                  </button>
                </div>
              ) : !filteredNotes.length ? (
                <div className="empty-note">
                  <Search size={25} />
                  <p>조건에 맞는 기록이 없어요.</p>
                  <button
                    className="text-button"
                    onClick={() => {
                      setQuery('');
                      setFilter('all');
                    }}
                  >
                    모든 기록 보기
                  </button>
                </div>
              ) : (
                filteredNotes.map((n) => (
                  <article className="library-card" key={n.id}>
                    <button onClick={() => open(n)}>
                      <span className="note-meta">
                        <span
                          className={`note-state ${n.complete ? '' : 'draft'}`}
                        >
                          {n.complete ? '완성' : '작성 중'}
                        </span>{' '}
                        {date(n.updated)} ·{' '}
                        {topics.find((t) => t.kind === n.kind)?.title}
                      </span>
                      <h3>{noteTitle(n)}</h3>
                      <p>
                        {!n.complete
                          ? '이어서 기록하기'
                          : n.career
                            ? '지원서 초안 준비됨'
                            : n.synthesis
                              ? isReviewed(n)
                                ? '내가 검토한 기록 · 원문 보관'
                                : 'AI 초안 · 원문 검토 전'
                              : '답변 원문'}{' '}
                        · {n.answers.length}개 답변
                      </p>
                      <div className="chips">
                        {n.tags.map((t) => (
                          <span key={t}>#{t}</span>
                        ))}
                      </div>
                    </button>
                    <button
                      className="icon-button"
                      aria-label={`${noteTitle(n)} 삭제`}
                      onClick={() => setDeleteId(n.id)}
                    >
                      <Trash2 size={18} />
                    </button>
                  </article>
                ))
              )}
            </section>
            <footer>내 경험은 기기에, 꺼낸 이야기는 나의 자산으로.</footer>
          </section>
        ) : note && view === 'interview' ? (
          <section className="interview screen-enter">
            <div className="session-top">
              <button className="text-button" onClick={home}>
                <ArrowLeft size={17} /> 저장하고 나가기
              </button>
              <span aria-live="polite">
                {storageError
                  ? '저장 확인 필요'
                  : saved
                    ? '기기에 저장됨'
                    : '저장 중…'}
              </span>
            </div>
            <div className="progress-row">
              <span>
                질문 <b>{String(step + 1).padStart(2, '0')}</b> / 05
              </span>
              <div
                className="progress-track"
                aria-label={`전체 5개 중 ${step + 1}번째 질문`}
              >
                {Array.from({ length: 5 }, (_, i) => (
                  <i className={i <= step ? 'filled' : ''} key={i} />
                ))}
              </div>
            </div>
            <div className="question-block" key={step}>
              <div className="guide-line">
                <img src="/bear-guide.png" alt="" width="46" height="46" />
                <span>몽글 · {current?.lens}</span>
              </div>
              <h1>{current?.text}</h1>
              <div className="question-tools">
                <button
                  className="text-button"
                  onClick={() => setHelp((v) => !v)}
                  disabled={busy}
                >
                  생각이 잘 안 나요
                </button>
                <button
                  className="text-button"
                  onClick={() => {
                    voice.stop();
                    setReframeText('');
                    setReframe(true);
                  }}
                  disabled={busy}
                >
                  내 경험과 다른 질문이에요
                </button>
              </div>
              {help && (
                <div className="hint">
                  <Lightbulb size={18} />
                  <p>
                    {current?.hint ||
                      '정확한 이유를 몰라도 괜찮아. 그때 보고 들은 장면이나, 기억나는 행동 하나부터 말해줘.'}
                  </p>
                </div>
              )}
            </div>
            {fallback && (
              <p className="notice" aria-live="polite">
                {consent
                  ? 'AI에 연결하지 못해 준비된 질문으로 이어가요. 답변은 그대로 기록돼요.'
                  : 'AI 전송 없이 준비된 질문으로 기록하고 있어요.'}
              </p>
            )}
            <div
              className={`answer-sheet ${voice.status !== 'idle' ? 'is-listening' : ''}`}
            >
              <div className="answer-top">
                <label htmlFor="answer">나의 이야기</label>
                <span aria-live="polite">
                  {voice.status === 'listening'
                    ? `● 듣고 있어요 · ${Math.floor(voice.seconds / 60)}:${String(voice.seconds % 60).padStart(2, '0')}`
                    : voice.status === 'starting'
                      ? '마이크 연결 중…'
                      : voice.status === 'stopping'
                        ? '마지막 문장 확인 중…'
                        : '말한 뒤 직접 고쳐도 좋아요'}
                </span>
              </div>
              <textarea
                id="answer"
                aria-describedby="answer-length voice-help"
                aria-invalid={note.text.length > 12000}
                ref={transcript}
                value={note.text}
                disabled={busy}
                onChange={(e) => {
                  voice.stop();
                  updateNote({ text: e.target.value });
                }}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  follow.current =
                    el.scrollHeight - el.scrollTop - el.clientHeight < 45;
                  if (follow.current) setNewTranscript(false);
                }}
                placeholder="그때 무슨 일이 있었는지 편하게 적거나 말해줘. 완성된 문장이 아니어도 괜찮아."
              />
              <div className="answer-bottom">
                <span
                  id="answer-length"
                  className={note.text.length > 12000 ? 'field-error' : ''}
                >
                  {note.text.length > 12000
                    ? `${(note.text.length - 12000).toLocaleString()}자 줄이면 다음으로 넘어갈 수 있어요`
                    : `${note.text.length.toLocaleString()} / 12,000자`}
                </span>
                <button
                  className={`mic-button ${voice.status !== 'idle' ? 'recording' : ''}`}
                  disabled={busy || voice.status === 'stopping'}
                  onClick={() => {
                    if (voice.status === 'starting') voice.stop();
                    else if (voice.status !== 'idle') voice.finish();
                    else if (voice.keyboardOnly) transcript.current?.focus();
                    else void voice.start();
                  }}
                >
                  {voice.status !== 'idle' ? (
                    <Pause size={19} />
                  ) : (
                    <Mic size={19} />
                  )}{' '}
                  {voice.status === 'starting'
                    ? '연결 취소'
                    : voice.status !== 'idle'
                      ? '말하기 마치기'
                      : voice.keyboardOnly
                        ? '키보드로 입력하기'
                        : '한 문장 말하기'}
                </button>
              </div>
              <p id="voice-help" className="small voice-help">
                {voice.keyboardOnly
                  ? `${voice.embedded ? '앱 안에서는' : '이 환경에서는'} 키보드 받아쓰기를 이용해주세요. 입력칸을 누른 뒤 키보드의 마이크로 말하거나 직접 적을 수 있어요.`
                  : '한 문장씩 말하면 확정된 내용을 한 번 넣어요. 말하기가 끝나면 자동으로 멈추며, 이어 말하려면 다시 눌러주세요.'}
              </p>
              {voice.embedded && (
                <details className="small voice-help">
                  <summary>
                    {voice.ios ? 'Safari' : 'Chrome'}에서 음성 입력하기
                  </summary>
                  <p>
                    앱 메뉴의 브라우저에서 열기로 이동해주세요. 메뉴 이름은 앱에
                    따라 달라요. 이미 쓴 기록은 자동으로 옮겨지지 않으니
                    설정에서 백업 파일을 받아주세요.
                  </p>
                </details>
              )}
              {newTranscript && (
                <button
                  className="new-transcript"
                  onClick={() => {
                    follow.current = true;
                    if (transcript.current)
                      transcript.current.scrollTop =
                        transcript.current.scrollHeight;
                    setNewTranscript(false);
                  }}
                >
                  새로 받아쓴 내용 <ChevronDown size={16} />
                </button>
              )}
            </div>
            {notice && (
              <p className="notice" aria-live="polite">
                {notice}
              </p>
            )}
            <div className="interview-actions">
              <button
                className="primary"
                disabled={
                  !note.text.trim() ||
                  busy ||
                  note.text.length > 12000 ||
                  voice.status !== 'idle'
                }
                onClick={() => void next()}
              >
                {busy ? <LoaderCircle size={20} className="spin" /> : null}
                {busy
                  ? '다음 실마리를 찾는 중…'
                  : step === 4
                    ? '내 경험 정리하기'
                    : '이 답변 남기고 다음'}
                {!busy && <ArrowRight size={19} />}
              </button>
              {(step > 0 || note.text.trim()) && (
                <button
                  className="text-button"
                  disabled={
                    busy || note.text.length > 12000 || voice.status !== 'idle'
                  }
                  onClick={() => void finishEarly()}
                >
                  여기까지 기록으로 남기기
                </button>
              )}
            </div>
            {note.answers.length > 0 && (
              <details className="earlier">
                <summary>앞서 남긴 이야기 · {note.answers.length}개</summary>
                {note.answers.map((a, i) => (
                  <div key={i}>
                    <strong>{note.questions[i].lens}</strong>
                    <p>{a}</p>
                    <button
                      disabled={busy}
                      className="text-button"
                      onClick={() => {
                        voice.stop();
                        setEditIndex(i);
                        setEditText(a);
                      }}
                    >
                      이 답변 수정
                    </button>
                  </div>
                ))}
              </details>
            )}
          </section>
        ) : note ? (
          <section className="result screen-enter">
            <div className="session-top">
              <button className="text-button" onClick={library}>
                <ArrowLeft size={17} /> 내 노트
              </button>
              <span aria-live="polite">
                {storageError
                  ? '저장 확인 필요'
                  : saved
                    ? '기기에 저장됨'
                    : '저장 중…'}
              </span>
            </div>
            <div className="result-heading">
              <span className="eyebrow">
                <Check size={16} /> 경험을 꺼냈어요
              </span>
              <h1>나를 설명하는 경험 카드</h1>
              <p>내가 한 일과 확인한 사실을 구분해 남겨요.</p>
              {(applicationContext || note.application)?.question && (
                <blockquote className="target-question">
                  준비할 문항
                  <br />
                  {(applicationContext || note.application)?.question}
                </blockquote>
              )}
            </div>
            <label className="title-field">
              이 경험의 이름
              <input
                value={note.title}
                disabled={busy}
                maxLength={120}
                onChange={(e) => updateNote({ title: e.target.value })}
                placeholder={noteTitle(note)}
              />
            </label>
            {busy ? (
              <div className="synthesis-loading" aria-live="polite">
                <LoaderCircle className="spin" />
                <strong>네 말에서 선택과 근거를 묶고 있어요.</strong>
                <p>원문은 이미 남겼어요. 나가면 AI 정리는 중단돼요.</p>
              </div>
            ) : synthesis ? (
              <ExperienceCard
                note={note}
                onChange={(value) =>
                  updateNote({
                    synthesis: value,
                    reviewedKey: undefined,
                  })
                }
              />
            ) : (
              <section className="insight-board">
                <h2>먼저, 내 말 그대로</h2>
                <p>
                  이번 기록은 원문으로 남겼어요. 아래에서 직접 핵심을 다듬어도
                  좋아요.
                </p>
                <p className="small">
                  AI 없이도 원문 편집·연결·내보내기는 사용할 수 있어요.
                </p>
                {consent && (
                  <button
                    className="secondary"
                    disabled={
                      !note.answers.some((a) => a.trim()) ||
                      note.answers.some((a) => a.length > 12000)
                    }
                    onClick={() => void finishRecord(note)}
                  >
                    <Sparkles size={18} /> AI 정리 다시 만들기
                  </button>
                )}
              </section>
            )}
            {notice && (
              <p className="notice" aria-live="polite">
                {notice}
              </p>
            )}
            {!busy && (
              <EvidenceReview
                key={`${note.id}-${note.answers.length}`}
                note={note}
                busy={busy}
                onRegenerate={
                  consent ? () => void finishRecord(note) : undefined
                }
                onReview={() =>
                  updateNote({
                    reviewedKey: isReviewed(note) ? undefined : reviewKey(note),
                  })
                }
                onFollowUp={(question, answer) => {
                  const revised = addFollowUp(note, question, answer);
                  if (revised === note) {
                    setNotice('추가할 수 있는 답변 수나 길이를 확인해주세요.');
                    return false;
                  }
                  updateNote(revised);
                  setNotice(
                    '추가 답변을 저장했어요. 원문을 확인하거나 AI 정리를 다시 만들어보세요.',
                  );
                  return true;
                }}
              />
            )}
            {!busy && (
              <details
                className="application-disclosure"
                open={!!applicationContext || !!note.career}
              >
                <summary>
                  <span>
                    <strong>이 경험을 지원서에 활용하기</strong>
                    <small>필요할 때 면접 답변·자소서 초안으로 다듬어요.</small>
                  </span>
                  <ChevronDown size={20} />
                </summary>
                <DraftPanel
                  key={`${note.id}-${JSON.stringify(note.answers)}`}
                  note={note}
                  initialContext={applicationContext}
                  onContextChange={(context) => {
                    setApplicationContext(context);
                    updateNote({ application: context });
                  }}
                  onSave={(career) => {
                    const current = notesRef.current.find(
                      (n) => n.id === note.id,
                    );
                    if (
                      !current ||
                      JSON.stringify(current.answers) !== career.sourceKey
                    )
                      return false;
                    if (!saveCareerDraft(current, career)) return false;
                    setSaved(false);
                    setNotes((prev) =>
                      prev.map((n) =>
                        n.id === note.id &&
                        JSON.stringify(n.answers) === career.sourceKey
                          ? (saveCareerDraft(n, career) ?? n)
                          : n,
                      ),
                    );
                    return true;
                  }}
                  onDeleteDraft={(id) => {
                    setSaved(false);
                    setNotes((prev) =>
                      prev.map((n) =>
                        n.id !== note.id
                          ? n
                          : {
                              ...n,
                              drafts: draftHistory(n.drafts, n.career).filter(
                                (d) => draftIdentity(d) !== id,
                              ),
                              career:
                                n.career && draftIdentity(n.career) === id
                                  ? undefined
                                  : n.career,
                              updated: new Date().toISOString(),
                            },
                      ),
                    );
                  }}
                />
              </details>
            )}
            <section className="originals">
              <div className="section-heading">
                <h2>내가 말한 원문</h2>
                <span>수정 전 초안은 당시 원문과 함께 보관돼요</span>
              </div>
              {note.answers.map((a, i) => (
                <details id={`answer-${i}`} key={i}>
                  <summary>
                    <span>{String(i + 1).padStart(2, '0')}</span>
                    {note.questions[i]?.lens}
                    <ChevronDown size={18} />
                  </summary>
                  <p>{note.questions[i]?.text}</p>
                  <textarea
                    aria-label={`원문 답변 ${i + 1} 수정`}
                    value={a}
                    disabled={busy}
                    onChange={(e) =>
                      updateNote({
                        answers: note.answers.map((v, j) =>
                          j === i ? e.target.value : v,
                        ),
                        synthesis: undefined,
                      })
                    }
                  />
                </details>
              ))}
            </section>
            <section className="connections">
              <h2>다른 경험과 연결하기</h2>
              <p>같은 프로젝트나 판단 기준에 같은 태그를 붙여보세요.</p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const t = tagText.trim().replace(/^#/, '');
                  if (t && !note.tags.includes(t) && note.tags.length < 12)
                    updateNote({ tags: [...note.tags, t] });
                  setTagText('');
                }}
              >
                <input
                  aria-label="경험 연결 태그"
                  value={tagText}
                  maxLength={30}
                  onChange={(e) => setTagText(e.target.value)}
                  placeholder="예: 우선순위, 사용자 인터뷰"
                />
                <button
                  className="secondary"
                  type="submit"
                  disabled={!tagText.trim() || note.tags.length >= 12}
                >
                  <Plus size={17} /> 연결
                </button>
              </form>
              <div className="chips">
                {note.tags.map((t) => (
                  <button
                    key={t}
                    onClick={() =>
                      updateNote({ tags: note.tags.filter((x) => x !== t) })
                    }
                    aria-label={`${t} 태그 제거`}
                  >
                    #{t} ×
                  </button>
                ))}
              </div>
              {related.length ? (
                related.map((n) => (
                  <button
                    className="related-note"
                    key={n.id}
                    onClick={() => open(n)}
                  >
                    <BookOpen size={17} />
                    {noteTitle(n)}
                    <ArrowRight size={17} />
                  </button>
                ))
              ) : (
                <p className="small">
                  같은 태그를 가진 기록이 여기에 연결돼요. AI가 성향을 단정하지
                  않아요.
                </p>
              )}
            </section>
            <section className="export-card">
              <div>
                <Download size={26} />
                <h2>내 기록, 파일로 간직하기</h2>
                <p>
                  원문과 정리 초안을 한 파일에.
                  <br />
                  <strong>원문과 초안을 함께 보관하세요.</strong>
                </p>
              </div>
              <button
                className="primary"
                disabled={busy}
                onClick={() => download(note)}
              >
                기록 받기 <span>.md</span>
                <Download size={18} />
              </button>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => void share()}
              >
                <Share2 size={17} /> 공유 또는 복사
              </button>
              <details>
                <summary>가져오는 방법</summary>
                <p>
                  Obsidian: 받은 .md 파일을 보관함 폴더에 넣으세요.
                  <br />
                  Notion: 가져오기 → 텍스트와 Markdown에서 파일을 선택하세요.
                  모바일에서 가져오기가 보이지 않으면 PC에서 열어주세요.
                </p>
              </details>
            </section>
          </section>
        ) : null}
        <Dialog open={settings} onOpenChange={setSettings}>
          <DialogContent className="note-dialog">
            <DialogTitle>내 기록과 개인정보</DialogTitle>
            <DialogDescription>
              기록은 이 브라우저의 기기 저장소에 남아요. 공용 기기에서는 다른
              사람이 볼 수 있어요.
            </DialogDescription>
            <button
              className="secondary"
              aria-pressed={dark}
              onClick={() => setDark((v) => !v)}
            >
              {dark ? '밝은 화면으로 바꾸기' : '어두운 화면으로 바꾸기'}
            </button>
            <button
              className="secondary"
              onClick={() => {
                abort.current?.abort();
                run.current++;
                setBusy(false);
                setSettings(false);
                pending.current = null;
                setConsentOpen(true);
              }}
            >
              기록 방식 변경 ·{' '}
              {consent ? 'AI 질문 사용 중' : 'AI 전송 없이 기록'}
            </button>
            <p>
              서버에는 답변 원문을 저장하지 않지만, 맞춤 질문과 정리 초안을 위해
              Gemini로 전송해요. 무료 API 입력은 Google 제품 개선에 사용될 수
              있으므로 개인정보와 회사 기밀은 빼주세요. 음성 인식도
              기기·브라우저 제공 서비스로 처리될 수 있어요.
            </p>
            <p>
              브라우저 데이터 삭제나 기기 변경으로 기록이 사라질 수 있어요. 다른
              기기에서 이어 쓰려면 백업 파일을 받아 가져오세요.
            </p>
            <BackupTools
              notes={notes}
              context={supportContext}
              canImport={ready && !storageError && !busy}
              onImport={(next, context) => {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
                notesRef.current = next;
                setNotes(next);
                if (context) setSupportContext(context);
              }}
            />
            <p>AI 한도가 소진되면 준비된 질문과 원문 기록으로 이어가요.</p>
            <button
              className="secondary"
              disabled={!notes.length}
              onClick={downloadAll}
            >
              <Download size={17} /> 전체 기록 받기 · {notes.length}개
            </button>
            <button
              className="secondary"
              onClick={() => {
                setSettings(false);
                setDeleteId('all');
              }}
            >
              <Trash2 size={17} /> 이 기기의 모든 기록 지우기
            </button>
            <button className="primary" onClick={() => setSettings(false)}>
              확인
            </button>
          </DialogContent>
        </Dialog>
        <Dialog open={consentOpen} onOpenChange={setConsentOpen}>
          <DialogContent className="note-dialog">
            <DialogTitle>이야기를 시작하기 전에</DialogTitle>
            <DialogDescription>
              답변은 이 기기에 저장돼요. 다음 질문과 정리 초안을 만들 때는
              Google Gemini로 보내요.
            </DialogDescription>
            <p>
              무료 API 입력은 Google 제품 개선에 사용될 수 있어요. 실명, 연락처,
              회사 기밀은 빼고 말해주세요. 앱 서버에는 답변 원문을 저장하지
              않아요.
            </p>
            <button className="primary" onClick={() => accept(true)}>
              동의하고 AI 질문 사용하기
            </button>
            <button className="secondary" onClick={() => accept(false)}>
              AI 전송 없이 기록하기
            </button>
            <p className="small">
              AI 없이도 준비된 질문, 원문 저장, 파일 내보내기를 사용할 수
              있어요. 말로 입력할 때는 기기·브라우저의 음성 인식 서비스가 사용될
              수 있어요.
            </p>
          </DialogContent>
        </Dialog>
        <Dialog
          open={deleteId !== null}
          onOpenChange={(v) => {
            if (!v) setDeleteId(null);
          }}
        >
          <DialogContent className="note-dialog">
            <DialogTitle>
              {deleteId === 'all'
                ? '모든 기기 기록을 지울까요?'
                : '이 기록을 지울까요?'}
            </DialogTitle>
            <DialogDescription>
              이 작업은 되돌릴 수 없어요. 먼저 필요한 기록을 파일로
              내려받아주세요. 이미 받은 파일은 삭제되지 않아요.
            </DialogDescription>
            <button
              className="danger"
              onClick={() => {
                const id = deleteId;
                const next =
                  id === 'all' ? [] : notes.filter((n) => n.id !== id);
                try {
                  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
                  loaded.current = true;
                  setStorageError('');
                } catch {
                  setStorageError(
                    '기기 저장소에서 삭제하지 못했어요. 브라우저의 사이트 데이터 설정을 확인해주세요.',
                  );
                  setDeleteId(null);
                  return;
                }
                setNotes(next);
                setDeleteId(null);
                if (id === 'all' || id === activeId) home();
              }}
            >
              삭제하기
            </button>
            <button className="secondary" onClick={() => setDeleteId(null)}>
              취소
            </button>
          </DialogContent>
        </Dialog>
        <Dialog open={reframe} onOpenChange={setReframe}>
          <DialogContent className="note-dialog">
            <DialogTitle>어떤 부분이 달랐나요?</DialogTitle>
            <DialogDescription>
              없었던 일이나 잘못 짚은 부분을 바로잡아주세요. 추가 AI 호출 없이
              질문을 바꿔 이어갈 수 있어요.
            </DialogDescription>
            <textarea
              value={reframeText}
              aria-label="질문의 잘못 짚은 부분"
              onChange={(e) => setReframeText(e.target.value)}
              placeholder="예: 팀 프로젝트가 아니라 혼자 했어."
              maxLength={300}
            />
            <button
              className="primary"
              disabled={!reframeText.trim()}
              onClick={() => {
                if (note) {
                  const q: Question = {
                    lens: '내가 겪은 장면',
                    text: '그 부분은 다르게 이해했구나. 실제로 네가 했거나 고민한 장면 하나를 들려줄래?',
                    hint: '무엇이 달랐는지부터 말해도 좋아. 하지 않은 일은 없었다고 남겨줘.',
                  };
                  updateNote({
                    questions: [...note.questions.slice(0, step), q],
                    text: [note.text, `[질문 바로잡기] ${reframeText.trim()}`]
                      .filter(Boolean)
                      .join('\n'),
                  });
                  setReframe(false);
                  setHelp(false);
                }
              }}
            >
              바로잡고 이어가기
            </button>
          </DialogContent>
        </Dialog>
        <Dialog
          open={editIndex !== null}
          onOpenChange={(v) => {
            if (!v) setEditIndex(null);
          }}
        >
          <DialogContent className="note-dialog">
            <DialogTitle>이 답변 수정하기</DialogTitle>
            <DialogDescription>
              다른 답변과 작성 중인 내용은 그대로 남아요. 다음 AI 질문에는
              수정한 내용을 반영해요.
            </DialogDescription>
            <textarea
              value={editText}
              aria-label="이전 답변 수정"
              onChange={(e) => setEditText(e.target.value)}
              maxLength={12000}
            />
            <button
              className="secondary"
              onClick={() => {
                if (note) download(note);
              }}
            >
              수정 전 원문 먼저 받기
            </button>
            <button
              className="primary"
              disabled={!editText.trim()}
              onClick={applyEdit}
            >
              수정 내용 저장
            </button>
            <button className="text-button" onClick={() => setEditIndex(null)}>
              취소
            </button>
          </DialogContent>
        </Dialog>
        <Dialog open={sample} onOpenChange={setSample}>
          <DialogContent className="note-dialog">
            <DialogTitle>어떤 경험을, 어떤 관점으로 쓸까요?</DialogTitle>
            <DialogDescription>
              문항을 바꾸며 추천 경험과 강조할 관점의 차이를 살펴보세요.
            </DialogDescription>
            <ExperienceDemo
              onStart={() => {
                setSample(false);
                begin('experience');
              }}
            />
          </DialogContent>
        </Dialog>
      </div>
    </main>
  );
}
