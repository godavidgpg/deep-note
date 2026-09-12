'use client';
import { useRef, useState } from 'react';
import {
  BACKUP_LIMIT,
  createBackup,
  mergeBackup,
  parseBackup,
} from '@/lib/backup';
import { type Note } from '@/lib/notebook';
import { type CareerContext } from '@/lib/career';

export function BackupTools({
  notes,
  context,
  canImport,
  onImport,
}: {
  notes: Note[];
  context: CareerContext;
  canImport: boolean;
  onImport: (notes: Note[], context?: CareerContext) => void;
}) {
  const [preview, setPreview] = useState<ReturnType<typeof parseBackup>>();
  const [notice, setNotice] = useState('');
  const [reading, setReading] = useState(false);
  const [includeContext, setIncludeContext] = useState(false);
  const sequence = useRef(0);
  return (
    <section className="backup-tools">
      <h3>다른 기기에서 이어 쓰기</h3>
      <p className="small">
        백업에는 원문과 지원 문항이 포함돼요. 개인 파일로 보관해주세요.
      </p>
      <button
        className="secondary"
        onClick={() => {
          const url = URL.createObjectURL(
            new Blob([createBackup(notes, context)], {
              type: 'application/json',
            }),
          );
          const a = document.createElement('a');
          a.href = url;
          a.download = `deep-note-backup-${new Date().toISOString().slice(0, 10)}.json`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }}
      >
        백업 파일 받기
      </button>
      <label>
        백업 파일 가져오기
        <input
          type="file"
          accept=".json,application/json"
          disabled={!canImport || reading}
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            const id = ++sequence.current;
            setPreview(undefined);
            setNotice('');
            setIncludeContext(false);
            if (!file) return;
            setReading(true);
            try {
              if (file.size > BACKUP_LIMIT)
                throw Error('4MB 이하의 파일을 선택해주세요.');
              const value = parseBackup(await file.text());
              if (id === sequence.current) setPreview(value);
            } catch (error) {
              setNotice(
                error instanceof SyntaxError
                  ? '파일을 읽지 못했어요. Deep Note 백업을 선택해주세요.'
                  : error instanceof Error
                    ? error.message
                    : '가져오지 못했어요.',
              );
            } finally {
              if (id === sequence.current) setReading(false);
            }
          }}
        />
      </label>
      {preview && (
        <div>
          <p>
            {preview.notes.length}개 기록을 추가해요. 같은 기록은 건너뛰고,
            내용이 다르면 별도 기록으로 보존해요.
          </p>
          {preview.context && (
            <label className="backup-context">
              <input
                type="checkbox"
                checked={includeContext}
                onChange={(e) => setIncludeContext(e.target.checked)}
              />{' '}
              지원 문항도 백업 내용으로 교체
            </label>
          )}
          <button
            className="primary"
            disabled={!canImport}
            onClick={() => {
              try {
                const next = mergeBackup(notes, preview.notes);
                onImport(next, includeContext ? preview.context : undefined);
                setNotice(`${next.length - notes.length}개 기록을 추가했어요.`);
                setPreview(undefined);
              } catch {
                setNotice(
                  '저장하지 못했어요. 저장 공간을 확인해주세요. 기존 기록은 유지됩니다.',
                );
              }
            }}
          >
            기존 기록을 보존하고 가져오기
          </button>
        </div>
      )}
      <p aria-live="polite">{reading ? '백업을 확인하는 중…' : notice}</p>
    </section>
  );
}
