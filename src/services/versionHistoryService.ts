import { deleteDoc, doc } from './appDb';
import { db, handleFirestoreError, OperationType } from './firebase';
import { fetchWithAuthAndRetry, getCurrentSessionToken, readJsonSafe, tryReadJson } from './authService';
import { isLocalFallbackToken, shouldFallbackForHttpStatus } from './localBrowserStore';
import type {
  DiffLineEntry,
  FileDiffSummary,
  ProjectVersionSnapshot,
} from '../types/mideocode';

function computeLineDiffFallback(oldText: string, newText: string): {
  additions: number;
  deletions: number;
  lines: DiffLineEntry[];
} {
  const a = oldText === '' ? [] : oldText.split('\n');
  const b = newText === '' ? [] : newText.split('\n');
  if (a.length * b.length > 250_000) {
    const lines: DiffLineEntry[] = [];
    const maxLen = Math.max(a.length, b.length);
    let additions = 0;
    let deletions = 0;
    for (let i = 0; i < maxLen; i++) {
      if (i < a.length && i < b.length && a[i] === b[i]) {
        lines.push({ type: 'unchanged', oldLine: i + 1, newLine: i + 1, text: a[i] });
      } else {
        if (i < a.length) {
          lines.push({ type: 'removed', oldLine: i + 1, text: a[i] });
          deletions += 1;
        }
        if (i < b.length) {
          lines.push({ type: 'added', newLine: i + 1, text: b[i] });
          additions += 1;
        }
      }
    }
    return { additions, deletions, lines };
  }

  const m = a.length;
  const n = b.length;
  const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const lines: DiffLineEntry[] = [];
  let i = 0;
  let j = 0;
  let additions = 0;
  let deletions = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      lines.push({ type: 'unchanged', oldLine: i + 1, newLine: j + 1, text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ type: 'removed', oldLine: i + 1, text: a[i] });
      deletions += 1;
      i += 1;
    } else {
      lines.push({ type: 'added', newLine: j + 1, text: b[j] });
      additions += 1;
      j += 1;
    }
  }
  while (i < m) {
    lines.push({ type: 'removed', oldLine: i + 1, text: a[i] });
    deletions += 1;
    i += 1;
  }
  while (j < n) {
    lines.push({ type: 'added', newLine: j + 1, text: b[j] });
    additions += 1;
    j += 1;
  }
  return { additions, deletions, lines };
}

function computeSnapshotDiffFallback(
  baseSnapshot: ProjectVersionSnapshot[],
  targetSnapshot: ProjectVersionSnapshot[],
) {
  const getPath = (f: ProjectVersionSnapshot) => (f.folder ? `${f.folder}/${f.name}` : f.name);
  const baseMap = new Map(baseSnapshot.map((f) => [getPath(f), f]));
  const targetMap = new Map(targetSnapshot.map((f) => [getPath(f), f]));
  const allPaths = Array.from(new Set([...baseMap.keys(), ...targetMap.keys()])).sort();
  const files: FileDiffSummary[] = [];
  let addedCount = 0;
  let removedCount = 0;
  let modifiedCount = 0;
  let unchangedCount = 0;

  for (const p of allPaths) {
    const oldFile = baseMap.get(p);
    const newFile = targetMap.get(p);
    if (!oldFile && newFile) {
      const diff = computeLineDiffFallback('', newFile.content || '');
      files.push({ path: p, status: 'added', ...diff });
      addedCount += 1;
    } else if (oldFile && !newFile) {
      const diff = computeLineDiffFallback(oldFile.content || '', '');
      files.push({ path: p, status: 'removed', ...diff });
      removedCount += 1;
    } else if (oldFile && newFile) {
      if ((oldFile.content || '') === (newFile.content || '')) {
        files.push({
          path: p,
          status: 'unchanged',
          additions: 0,
          deletions: 0,
          lines: (oldFile.content || '').split('\n').map((text, idx) => ({
            type: 'unchanged',
            oldLine: idx + 1,
            newLine: idx + 1,
            text,
          })),
        });
        unchangedCount += 1;
      } else {
        const diff = computeLineDiffFallback(oldFile.content || '', newFile.content || '');
        files.push({ path: p, status: 'modified', ...diff });
        modifiedCount += 1;
      }
    }
  }
  return { files, addedCount, removedCount, modifiedCount, unchangedCount };
}

export async function compareSnapshotsViaApi(
  baseSnapshot: ProjectVersionSnapshot[],
  targetSnapshot: ProjectVersionSnapshot[],
): Promise<{
  files: FileDiffSummary[];
  addedCount: number;
  removedCount: number;
  modifiedCount: number;
  unchangedCount: number;
}> {
  if (isLocalFallbackToken(getCurrentSessionToken())) {
    return computeSnapshotDiffFallback(baseSnapshot, targetSnapshot);
  }
  try {
    const res = await fetchWithAuthAndRetry('/api/versions/diff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ baseSnapshot, targetSnapshot }),
    });
    const contentType = res.headers.get('content-type');
    const errPreview = !res.ok ? await tryReadJson<{ error?: string }>(res.clone()) : null;
    if (shouldFallbackForHttpStatus(res.status, contentType, Boolean(errPreview?.error))) {
      return computeSnapshotDiffFallback(baseSnapshot, targetSnapshot);
    }
    return readJsonSafe<{
      files: FileDiffSummary[];
      addedCount: number;
      removedCount: number;
      modifiedCount: number;
      unchangedCount: number;
    }>(res, 'Failed to compute snapshot diff.');
  } catch (err) {
    if (err instanceof TypeError) {
      return computeSnapshotDiffFallback(baseSnapshot, targetSnapshot);
    }
    throw err;
  }
}

export async function deleteProjectVersionSnapshot(
  projectId: string,
  versionId: string,
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'projects', projectId, 'versions', versionId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `projects/${projectId}/versions/${versionId}`);
  }
}
