import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from './appDb';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  fetchWithAuthAndRetry,
  getCurrentSessionToken,
  readJsonSafe,
  tryReadJson,
} from './authService';
import { isLocalFallbackToken, shouldFallbackForHttpStatus } from './localBrowserStore';
import { sanitizeForFirestore } from './dataService';
import type {
  Project,
  ProjectActivityAction,
  ProjectActivityEvent,
  ProjectCollaboratorRole,
  ProjectComment,
  ProjectInvitation,
} from '../types/mideocode';

function normalizeInviteEmailClient(email: string): string {
  return email.trim().toLowerCase();
}

function buildDeterministicInviteIdClient(projectId: string, inviteeEmail: string): string {
  const emailSlug = normalizeInviteEmailClient(inviteeEmail).replace(/[^a-z0-9]/g, '_');
  return `${projectId}_${emailSlug}`.slice(0, 128);
}

async function computeLocalInviteSignature(input: {
  projectId: string;
  inviteeEmail: string;
  role: 'editor' | 'viewer';
  expiresAt: string;
}): Promise<string> {
  const msg = `mideocode-local-invite-v1|${input.projectId}|${normalizeInviteEmailClient(input.inviteeEmail)}|${input.role}|${input.expiresAt}`;
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(msg));
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `local-sig-${hex.slice(0, 24)}`;
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < msg.length; i++) {
    const ch = msg.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `local-sig-${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

async function signInvitationLocally(
  projectId: string,
  inviteeEmailRaw: string,
  role: 'editor' | 'viewer',
  ttlDays = 7,
): Promise<{
  inviteId: string;
  inviteeEmail: string;
  role: 'editor' | 'viewer';
  expiresAt: string;
  inviteSignature: string;
}> {
  const normalizedEmail = normalizeInviteEmailClient(inviteeEmailRaw);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedEmail)) {
    throw new Error('Enter a valid collaborator email address.');
  }
  const safeRole: 'editor' | 'viewer' = role === 'editor' ? 'editor' : 'viewer';
  const days = Math.min(30, Math.max(1, Number(ttlDays) || 7));
  const expiresAt = new Date(Date.now() + days * 86_400_000).toISOString();
  const inviteId = buildDeterministicInviteIdClient(projectId, normalizedEmail);
  const inviteSignature = await computeLocalInviteSignature({
    projectId,
    inviteeEmail: normalizedEmail,
    role: safeRole,
    expiresAt,
  });
  return {
    inviteId,
    inviteeEmail: normalizedEmail,
    role: safeRole,
    expiresAt,
    inviteSignature,
  };
}

async function verifyInvitationLocally(
  invite: ProjectInvitation,
): Promise<{ valid: boolean; reason?: string }> {
  const callerEmail = normalizeInviteEmailClient(auth.currentUser?.email || '');
  const inviteEmail = normalizeInviteEmailClient(invite.inviteeEmail || '');
  if (!callerEmail || callerEmail !== inviteEmail) {
    return {
      valid: false,
      reason: 'Signed-in account email does not match the invited email address.',
    };
  }
  const expMs = Date.parse(invite.expiresAt);
  if (!Number.isFinite(expMs) || Date.now() > expMs) {
    return { valid: false, reason: 'This invitation has expired.' };
  }
  if (!invite.inviteSignature) {
    return { valid: false, reason: 'Invitation signature is missing.' };
  }
  if (invite.inviteSignature.startsWith('local-sig-')) {
    const expected = await computeLocalInviteSignature({
      projectId: invite.projectId,
      inviteeEmail: inviteEmail,
      role: invite.role,
      expiresAt: invite.expiresAt,
    });
    if (expected !== invite.inviteSignature) {
      return { valid: false, reason: 'Invitation signature verification failed.' };
    }
  }
  return { valid: true };
}

function toTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'object' && val !== null && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  const parsed = new Date(String(val)).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function logProjectActivity(
  projectId: string,
  actorId: string,
  actorName: string,
  action: ProjectActivityAction,
  summary: string,
  options?: { targetName?: string; collaboratorIds?: string[] },
): Promise<void> {
  const actId = `pact_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  try {
    await setDoc(
      doc(db, 'projects', projectId, 'activity', actId),
      sanitizeForFirestore({
        id: actId,
        projectId,
        actorId,
        actorName: actorName.slice(0, 80),
        action,
        summary: summary.slice(0, 300),
        targetName: options?.targetName?.slice(0, 160),
        collaboratorIds:
          options?.collaboratorIds && options.collaboratorIds.length > 0
            ? options.collaboratorIds.slice(0, 20)
            : undefined,
        createdAt: serverTimestamp(),
      }),
    );
  } catch {
    // Non-blocking audit timeline helper
  }
}

export async function listProjectActivity(projectId: string): Promise<ProjectActivityEvent[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const actCol = collection(db, 'projects', projectId, 'activity');
  try {
    const [ownSnap, collabSnap] = await Promise.all([
      getDocs(query(actCol, where('actorId', '==', uid), limit(50))),
      getDocs(query(actCol, where('collaboratorIds', 'array-contains', uid), limit(50))),
    ]);
    const byId = new Map<string, ProjectActivityEvent>();
    for (const d of ownSnap.docs) byId.set(d.id, d.data() as ProjectActivityEvent);
    for (const d of collabSnap.docs) byId.set(d.id, d.data() as ProjectActivityEvent);
    return Array.from(byId.values())
      .sort((a, b) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt))
      .slice(0, 50);
  } catch {
    return [];
  }
}

export async function sendProjectInvitation(
  project: Project,
  inviterId: string,
  inviterName: string,
  inviteeEmailRaw: string,
  role: 'editor' | 'viewer',
): Promise<ProjectInvitation> {
  type SignedInvitePayload = {
    inviteId: string;
    inviteeEmail: string;
    role: 'editor' | 'viewer';
    expiresAt: string;
    inviteSignature: string;
    error?: string;
  };

  let signed: SignedInvitePayload;
  if (isLocalFallbackToken(getCurrentSessionToken())) {
    signed = await signInvitationLocally(project.id, inviteeEmailRaw, role, 7);
  } else {
    try {
      const signRes = await fetchWithAuthAndRetry('/api/collab/invitations/sign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: project.id,
          inviteeEmail: inviteeEmailRaw,
          role,
          ttlDays: 7,
        }),
      });
      const contentType = signRes.headers.get('content-type');
      const parsedPreview = !signRes.ok ? await tryReadJson<{ error?: string }>(signRes.clone()) : null;
      if (shouldFallbackForHttpStatus(signRes.status, contentType, Boolean(parsedPreview?.error))) {
        signed = await signInvitationLocally(project.id, inviteeEmailRaw, role, 7);
      } else {
        signed = await readJsonSafe<SignedInvitePayload>(signRes, 'Unable to sign invitation.');
      }
    } catch (err) {
      if (err instanceof TypeError) {
        signed = await signInvitationLocally(project.id, inviteeEmailRaw, role, 7);
      } else {
        throw err;
      }
    }
  }

  const ref = doc(db, 'projectInvitations', signed.inviteId);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        role: signed.role,
        status: 'pending',
        inviteSignature: signed.inviteSignature,
        expiresAt: signed.expiresAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        ref,
        sanitizeForFirestore({
          id: signed.inviteId,
          projectId: project.id,
          projectTitle: project.title.slice(0, 120),
          inviterId,
          inviterName: inviterName.slice(0, 80),
          inviteeEmail: signed.inviteeEmail,
          role: signed.role,
          status: 'pending',
          inviteSignature: signed.inviteSignature,
          expiresAt: signed.expiresAt,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    }

    await logProjectActivity(
      project.id,
      inviterId,
      inviterName,
      'invite_sent',
      `Invited ${signed.inviteeEmail} as ${signed.role}`,
      { targetName: signed.inviteeEmail, collaboratorIds: project.collaboratorIds },
    );

    const fresh = await getDoc(ref);
    return fresh.data() as ProjectInvitation;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `projectInvitations/${signed.inviteId}`);
  }
}

export async function listMyInvitations(uid: string, email?: string | null): Promise<{
  incoming: ProjectInvitation[];
  sent: ProjectInvitation[];
}> {
  try {
    const sentQ = query(collection(db, 'projectInvitations'), where('inviterId', '==', uid), limit(40));
    const sentSnap = await getDocs(sentQ);
    const sent = sentSnap.docs.map((d) => d.data() as ProjectInvitation);

    let incoming: ProjectInvitation[] = [];
    if (email && email.trim()) {
      const normalized = email.trim().toLowerCase();
      const incQ = query(
        collection(db, 'projectInvitations'),
        where('inviteeEmail', '==', normalized),
        limit(40),
      );
      const incSnap = await getDocs(incQ);
      incoming = incSnap.docs.map((d) => d.data() as ProjectInvitation);
    }
    return { incoming, sent };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'projectInvitations');
  }
}

export async function acceptProjectInvitation(
  invite: ProjectInvitation,
  uid: string,
  displayName: string,
): Promise<void> {
  // Server-verify HMAC & expiration before mutating project (with local fallback when offline/fallback mode)
  const useLocalVerify =
    isLocalFallbackToken(getCurrentSessionToken()) ||
    Boolean(invite.inviteSignature && invite.inviteSignature.startsWith('local-sig-'));

  if (useLocalVerify) {
    const localResult = await verifyInvitationLocally(invite);
    if (!localResult.valid) {
      throw new Error(localResult.reason || 'Invitation validation failed.');
    }
  } else {
    try {
      const verifyRes = await fetchWithAuthAndRetry('/api/collab/invitations/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: invite.projectId,
          inviteeEmail: invite.inviteeEmail,
          role: invite.role,
          expiresAt: invite.expiresAt,
          inviteSignature: invite.inviteSignature,
        }),
      });
      const contentType = verifyRes.headers.get('content-type');
      const preview = !verifyRes.ok ? await tryReadJson<{ error?: string; reason?: string }>(verifyRes.clone()) : null;
      if (shouldFallbackForHttpStatus(verifyRes.status, contentType, Boolean(preview?.error || preview?.reason))) {
        const localResult = await verifyInvitationLocally(invite);
        if (!localResult.valid) {
          throw new Error(localResult.reason || 'Invitation validation failed.');
        }
      } else {
        const verifyData = await readJsonSafe<{ valid?: boolean; reason?: string; error?: string }>(
          verifyRes,
          'Invitation validation failed.',
        );
        if (!verifyData.valid) {
          throw new Error(verifyData.reason || verifyData.error || 'Invitation validation failed.');
        }
      }
    } catch (err) {
      if (err instanceof TypeError) {
        const localResult = await verifyInvitationLocally(invite);
        if (!localResult.valid) {
          throw new Error(localResult.reason || 'Invitation validation failed.');
        }
      } else {
        throw err;
      }
    }
  }

  try {
    const projRef = doc(db, 'projects', invite.projectId);
    const projSnap = await getDoc(projRef);
    const proj = projSnap.data() as Project | undefined;
    if (!proj) {
      throw new Error('The shared project no longer exists.');
    }

    const nextIds = Array.from(new Set([...(proj.collaboratorIds || []), uid]));
    const nextRoles: Record<string, ProjectCollaboratorRole> = {
      ...(proj.collaboratorRoles || {}),
      [proj.ownerId]: 'owner',
      [uid]: invite.role,
    };
    const nextNames: Record<string, string> = {
      ...(proj.collaboratorNames || {}),
      [proj.ownerId]: proj.ownerName,
      [uid]: displayName.slice(0, 80),
    };

    // Update project membership BEFORE marking invitation accepted so Firestore rule sees status == 'pending'
    await updateDoc(projRef, {
      collaboratorIds: nextIds,
      collaboratorRoles: nextRoles,
      collaboratorNames: nextNames,
      updatedAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'projectInvitations', invite.id), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });

    await logProjectActivity(
      invite.projectId,
      uid,
      displayName,
      'invite_accepted',
      `${displayName} joined as ${invite.role}`,
      { collaboratorIds: nextIds },
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `projects/${invite.projectId}`);
  }
}

export async function declineOrCancelInvitation(
  invite: ProjectInvitation,
  mode: 'declined' | 'cancelled',
): Promise<void> {
  try {
    await updateDoc(doc(db, 'projectInvitations', invite.id), {
      status: mode,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `projectInvitations/${invite.id}`);
  }
}

async function syncCollaboratorIdsAcrossSubcollections(
  projectId: string,
  collaboratorIds: string[],
  ownerId?: string,
): Promise<void> {
  const actorUid = ownerId || auth.currentUser?.uid;
  if (!actorUid) return;

  const filesCol = collection(db, 'projects', projectId, 'files');
  const versionsCol = collection(db, 'projects', projectId, 'versions');
  const commentsCol = collection(db, 'projects', projectId, 'comments');
  const pairCol = collection(db, 'projects', projectId, 'pairMessages');

  const [filesSnap, versionsSnap, commentsOwnSnap, commentsCollabSnap, pairOwnSnap, pairCollabSnap] =
    await Promise.all([
      getDocs(query(filesCol, where('ownerId', '==', actorUid))).catch(() => null),
      getDocs(query(versionsCol, where('ownerId', '==', actorUid))).catch(() => null),
      getDocs(query(commentsCol, where('authorId', '==', actorUid))).catch(() => null),
      getDocs(query(commentsCol, where('collaboratorIds', 'array-contains', actorUid))).catch(() => null),
      getDocs(query(pairCol, where('senderId', '==', actorUid))).catch(() => null),
      getDocs(query(pairCol, where('collaboratorIds', 'array-contains', actorUid))).catch(() => null),
    ]);

  const memberIdsWithOwner = Array.from(new Set([actorUid, ...collaboratorIds].filter(Boolean)));
  const boundedCollab = memberIdsWithOwner.slice(0, 20);
  const boundedPair = memberIdsWithOwner.slice(0, 25);

  const batch = writeBatch(db);
  let updates = 0;

  for (const d of filesSnap?.docs || []) {
    if (d.ref) {
      batch.update(d.ref, { collaboratorIds: boundedCollab });
      updates++;
    }
  }
  for (const d of versionsSnap?.docs || []) {
    if (d.ref) {
      batch.update(d.ref, { collaboratorIds: boundedCollab });
      updates++;
    }
  }
  const commentRefs = new Map<string, any>();
  for (const d of commentsOwnSnap?.docs || []) if (d.ref) commentRefs.set(d.id, d.ref);
  for (const d of commentsCollabSnap?.docs || []) if (d.ref) commentRefs.set(d.id, d.ref);
  for (const ref of commentRefs.values()) {
    if (ref) {
      batch.update(ref, { collaboratorIds: boundedCollab });
      updates++;
    }
  }

  const pairRefs = new Map<string, any>();
  for (const d of pairOwnSnap?.docs || []) if (d.ref) pairRefs.set(d.id, d.ref);
  for (const d of pairCollabSnap?.docs || []) if (d.ref) pairRefs.set(d.id, d.ref);
  for (const ref of pairRefs.values()) {
    if (ref) {
      batch.update(ref, { collaboratorIds: boundedPair });
      updates++;
    }
  }

  if (updates > 0) {
    await batch.commit();
  }
}

export async function updateCollaboratorRole(
  project: Project,
  actorUid: string,
  actorName: string,
  targetUid: string,
  nextRole: 'editor' | 'viewer',
): Promise<void> {
  if (project.ownerId === targetUid) return;
  try {
    const nextIds = Array.from(new Set([...(project.collaboratorIds || []), targetUid]));
    const nextRoles = { ...(project.collaboratorRoles || {}), [targetUid]: nextRole };
    await updateDoc(doc(db, 'projects', project.id), {
      collaboratorIds: nextIds,
      collaboratorRoles: nextRoles,
      updatedAt: serverTimestamp(),
    });
    await syncCollaboratorIdsAcrossSubcollections(project.id, nextIds, project.ownerId);
    await logProjectActivity(
      project.id,
      actorUid,
      actorName,
      'role_changed',
      `Updated ${project.collaboratorNames?.[targetUid] || targetUid} role to ${nextRole}`,
      { collaboratorIds: Array.from(new Set([project.ownerId, ...nextIds])) },
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `projects/${project.id}`);
  }
}

export async function removeCollaborator(
  project: Project,
  actorUid: string,
  actorName: string,
  targetUid: string,
): Promise<void> {
  if (project.ownerId === targetUid) return;
  try {
    const nextIds = (project.collaboratorIds || []).filter((id) => id !== targetUid);
    const nextRoles = { ...(project.collaboratorRoles || {}) };
    delete nextRoles[targetUid];
    const nextNames = { ...(project.collaboratorNames || {}) };
    const removedName = nextNames[targetUid] || targetUid;
    delete nextNames[targetUid];

    await updateDoc(doc(db, 'projects', project.id), {
      collaboratorIds: nextIds,
      collaboratorRoles: nextRoles,
      collaboratorNames: nextNames,
      updatedAt: serverTimestamp(),
    });
    await syncCollaboratorIdsAcrossSubcollections(project.id, nextIds, project.ownerId);
    await logProjectActivity(
      project.id,
      actorUid,
      actorName,
      'member_removed',
      `Removed ${removedName} from project`,
      { collaboratorIds: Array.from(new Set([project.ownerId, ...nextIds])) },
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `projects/${project.id}`);
  }
}

export async function syncProjectFilesToCollaborators(project: Project): Promise<void> {
  if (!project.collaboratorIds || project.collaboratorIds.length === 0) return;
  await syncCollaboratorIdsAcrossSubcollections(project.id, project.collaboratorIds, project.ownerId);
}

// ---------------------------------------------------------------------------
// Threaded Comments (@mentions, file & line refs, resolve/reopen)
// ---------------------------------------------------------------------------
export async function listProjectComments(projectId: string): Promise<ProjectComment[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const commentsCol = collection(db, 'projects', projectId, 'comments');
  try {
    const [ownSnap, collabSnap] = await Promise.all([
      getDocs(query(commentsCol, where('authorId', '==', uid))),
      getDocs(query(commentsCol, where('collaboratorIds', 'array-contains', uid))),
    ]);
    const byId = new Map<string, ProjectComment>();
    for (const d of ownSnap.docs) byId.set(d.id, d.data() as ProjectComment);
    for (const d of collabSnap.docs) byId.set(d.id, d.data() as ProjectComment);
    return Array.from(byId.values()).sort(
      (a, b) => toTimestampMs(a.createdAt) - toTimestampMs(b.createdAt),
    );
  } catch {
    return [];
  }
}

export async function addProjectComment(
  project: Project,
  authorId: string,
  authorName: string,
  input: {
    body: string;
    filePath?: string;
    lineStart?: number;
    lineEnd?: number;
    parentCommentId?: string;
  },
): Promise<ProjectComment> {
  const commentId = `pcmt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const mentions = Array.from(
    new Set(
      (input.body.match(/@([a-zA-Z0-9._-]+)/g) || []).map((m) => m.slice(1)),
    ),
  ).slice(0, 10);

  const ref = doc(db, 'projects', project.id, 'comments', commentId);
  try {
    await setDoc(
      ref,
      sanitizeForFirestore({
        id: commentId,
        projectId: project.id,
        authorId,
        authorName: authorName.slice(0, 80),
        filePath: input.filePath?.slice(0, 180) || undefined,
        lineStart:
          typeof input.lineStart === 'number' && input.lineStart >= 1
            ? Math.round(input.lineStart)
            : undefined,
        lineEnd:
          typeof input.lineEnd === 'number' && input.lineEnd >= 1
            ? Math.round(input.lineEnd)
            : undefined,
        parentCommentId: input.parentCommentId || undefined,
        mentions,
        body: input.body.trim().slice(0, 2000),
        status: 'open',
        collaboratorIds: Array.from(
          new Set([project.ownerId, ...(project.collaboratorIds || [])].filter(Boolean)),
        ).slice(0, 20),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    await logProjectActivity(
      project.id,
      authorId,
      authorName,
      'comment_added',
      `Commented${input.filePath ? ` on ${input.filePath}` : ''}: "${input.body.trim().slice(0, 60)}"`,
      {
        targetName: input.filePath,
        collaboratorIds: Array.from(
          new Set([project.ownerId, ...(project.collaboratorIds || [])].filter(Boolean)),
        ).slice(0, 20),
      },
    );

    const fresh = await getDoc(ref);
    return fresh.data() as ProjectComment;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `projects/${project.id}/comments/${commentId}`);
  }
}

export async function toggleProjectCommentResolution(
  project: Project,
  comment: ProjectComment,
  actorId: string,
  actorName: string,
): Promise<void> {
  const nextStatus = comment.status === 'resolved' ? 'open' : 'resolved';
  try {
    await updateDoc(doc(db, 'projects', project.id, 'comments', comment.id), {
      status: nextStatus,
      resolvedBy: nextStatus === 'resolved' ? actorName.slice(0, 80) : '',
      updatedAt: serverTimestamp(),
    });
    await logProjectActivity(
      project.id,
      actorId,
      actorName,
      'comment_resolved',
      `${nextStatus === 'resolved' ? 'Resolved' : 'Reopened'} comment by ${comment.authorName}`,
      { collaboratorIds: project.collaboratorIds },
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `projects/${project.id}/comments/${comment.id}`);
  }
}

export async function deleteProjectComment(projectId: string, commentId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'projects', projectId, 'comments', commentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `projects/${projectId}/comments/${commentId}`);
  }
}
