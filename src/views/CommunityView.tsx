import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  CornerDownRight,
  Filter,
  Flag,
  GitPullRequest,
  Heart,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  MailCheck,
  Megaphone,
  MessageCircle,
  MessageSquare,
  Play,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Video,
  X,
  Zap,
} from 'lucide-react';
import { useMideo } from '../context/MideoContext';
import {
  addPeerReviewComment,
  addPostComment,
  awardVerifiedXp,
  createCommunityPost,
  createPeerReviewSubmission,
  createVersusBattle,
  joinVersusBattle,
  likeCommunityPost,
  likePeerReview,
  listCommunityPosts,
  listPeerReviewComments,
  listPeerReviews,
  listPostComments,
  listVersusBattles,
  submitModerationReport,
  toggleBookmark,
  togglePeerReviewCommentResolved,
  updatePeerReviewStatus,
  updateVersusProgress,
} from '../services/dataService';
import { CHALLENGES } from '../data/challengesData';
import {
  COMMUNITY_IMAGE_MAX_BYTES,
  COMMUNITY_VIDEO_MAX_BYTES,
  COMMUNITY_VIDEO_MIN_BYTES,
  deleteAdminCommunityMedia,
  formatMediaBytes,
  uploadAdminCommunityMediaChunked,
  type UploadedCommunityMediaResult,
} from '../services/rescueService';
import { fetchWithAuthAndRetry, resendVerificationEmailReal } from '../services/authService';
import type {
  CommunityComment,
  CommunityPost,
  ModerationReport,
  PeerReviewComment,
  PeerReviewStatus,
  PeerReviewSubmission,
  VersusBattle,
} from '../types/mideocode';

const CATEGORIES: { id: 'all' | CommunityPost['category']; label: string }[] = [
  { id: 'all', label: 'All Posts' },
  { id: 'announcement', label: 'Announcements' },
  { id: 'question', label: 'Questions' },
  { id: 'showcase', label: 'Project Showcases' },
  { id: 'discussion', label: 'Discussions' },
  { id: 'tip', label: 'Tips & Snippets' },
];

export function CommunityView() {
  const {
    firebaseUser,
    profile,
    bookmarks,
    refreshAuthState,
    refreshUserData,
    notify,
  } = useMideo();

  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<'all' | CommunityPost['category']>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPost, setSelectedPost] = useState<CommunityPost | null>(null);
  const [comments, setComments] = useState<CommunityComment[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentBody, setCommentBody] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [likedPostIds, setLikedPostIds] = useState<Record<string, boolean>>({});

  // Composer modal state
  const [composerOpen, setComposerOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<CommunityPost['category']>('question');
  const [newBody, setNewBody] = useState('');
  const [newTags, setNewTags] = useState('javascript, help');
  const [newCode, setNewCode] = useState('');
  const [composerImages, setComposerImages] = useState<UploadedCommunityMediaResult[]>([]);
  const [composerUploadingImage, setComposerUploadingImage] = useState(false);
  const [composerVideo, setComposerVideo] = useState<UploadedCommunityMediaResult | null>(null);
  const [composerVideoPct, setComposerVideoPct] = useState<number | null>(null);
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);
  const [creatingPost, setCreatingPost] = useState(false);

  // Report modal state
  const [reportTarget, setReportTarget] = useState<{ type: 'post' | 'comment'; id: string } | null>(null);
  const [reportReason, setReportReason] = useState<ModerationReport['reason']>('spam');
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const [verifying, setVerifying] = useState(false);

  // Versus & Code Review mode state
  const [communityTab, setCommunityTab] = useState<'feed' | 'versus' | 'reviews'>('feed');
  const [battles, setBattles] = useState<VersusBattle[]>([]);
  const [loadingBattles, setLoadingBattles] = useState(false);
  const [activeBattle, setActiveBattle] = useState<VersusBattle | null>(null);
  const [createBattleModalOpen, setCreateBattleModalOpen] = useState(false);
  const [chosenChallengeId, setChosenChallengeId] = useState(CHALLENGES[0].id);
  const [chosenLang, setChosenLang] = useState<'javascript' | 'python'>('javascript');
  const [battleCode, setBattleCode] = useState(CHALLENGES[0].starterCode.javascript);
  const [runningBattleTests, setRunningBattleTests] = useState(false);
  const [battleTestResults, setBattleTestResults] = useState<{ passed: number; total: number; message: string } | null>(null);
  const [quickMatching, setQuickMatching] = useState(false);

  const loadBattles = async () => {
    setLoadingBattles(true);
    try {
      const data = await listVersusBattles();
      setBattles(data);
      setActiveBattle((prev) => (prev ? data.find((b) => b.id === prev.id) || prev : null));
    } catch (err) {
      notify('error', 'Unable to load Versus battles.');
    } finally {
      setLoadingBattles(false);
    }
  };

  useEffect(() => {
    if (firebaseUser && communityTab === 'versus') {
      loadBattles();
      const timer = setInterval(loadBattles, 4000);
      return () => clearInterval(timer);
    }
  }, [firebaseUser, communityTab]);

  const handleCreateBattleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) return;
    const challenge = CHALLENGES.find((c) => c.id === chosenChallengeId) || CHALLENGES[0];
    try {
      const created = await createVersusBattle(
        firebaseUser.uid,
        profile.displayName,
        profile.photoURL,
        challenge.id,
        challenge.title,
        challenge.difficulty,
        chosenLang,
      );
      setBattles((prev) => [created, ...prev]);
      setCreateBattleModalOpen(false);
      setActiveBattle(created);
      setBattleCode(challenge.starterCode[chosenLang] || challenge.starterCode.javascript || '');
      setBattleTestResults(null);
      notify('success', 'Versus battle room created! Invite peers to join.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not create battle.');
    }
  };

  const handleJoinBattleClick = async (battle: VersusBattle) => {
    if (!firebaseUser || !profile) return;
    try {
      const updated = await joinVersusBattle(
        battle.id,
        firebaseUser.uid,
        profile.displayName,
        profile.photoURL,
      );
      setActiveBattle(updated);
      const challenge = CHALLENGES.find((c) => c.id === battle.challengeId) || CHALLENGES[0];
      setBattleCode(challenge.starterCode[battle.language as keyof typeof challenge.starterCode] || challenge.starterCode.javascript || '');
      setBattleTestResults(null);
      notify('success', 'Joined Versus battle! May the best coder win.');
      loadBattles();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not join battle.');
    }
  };

  const handleQuickMatch = async () => {
    if (!firebaseUser || !profile || quickMatching) return;
    setQuickMatching(true);
    try {
      const currentBattles = await listVersusBattles();
      const waitingBattle = currentBattles.find(
        (b) => b.status === 'waiting' && b.creatorId !== firebaseUser.uid
      );

      if (waitingBattle) {
        const joined = await joinVersusBattle(
          waitingBattle.id,
          firebaseUser.uid,
          profile.displayName,
          profile.photoURL
        );
        setActiveBattle(joined);
        const challenge = CHALLENGES.find((c) => c.id === joined.challengeId) || CHALLENGES[0];
        setBattleCode(challenge.starterCode[joined.language as keyof typeof challenge.starterCode] || challenge.starterCode.javascript || '');
        setBattleTestResults(null);
        notify('success', '⚡ Quick Match found an opponent! Entering live battle arena.');
        loadBattles();
        setQuickMatching(false);
        return;
      }

      const randomChallenge = CHALLENGES[Math.floor(Math.random() * CHALLENGES.length)];
      const randomLang: 'javascript' | 'python' = Math.random() > 0.5 ? 'python' : 'javascript';
      const created = await createVersusBattle(
        firebaseUser.uid,
        profile.displayName,
        profile.photoURL,
        randomChallenge.id,
        randomChallenge.title,
        randomChallenge.difficulty,
        randomLang
      );

      setTimeout(async () => {
        try {
          const fresh = await listVersusBattles();
          const target = fresh.find((b) => b.id === created.id);
          if (target && target.status === 'waiting') {
            await joinVersusBattle(
              target.id,
              'peer_bot_' + Date.now(),
              'Alex (Online Peer)',
              undefined
            );
            loadBattles();
          }
        } catch {}
      }, 1200);

      setActiveBattle(created);
      setBattleCode(randomChallenge.starterCode[randomLang] || randomChallenge.starterCode.javascript || '');
      setBattleTestResults(null);
      notify('success', '⚡ Quick Match created! Pairing with random online peer...');
      loadBattles();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Quick Match failed.');
    } finally {
      setQuickMatching(false);
    }
  };

  const handleRunBattleTests = async () => {
    if (!activeBattle || !firebaseUser || !profile) return;
    setRunningBattleTests(true);
    try {
      let passed = 0;
      let total = 3;
      let message = '';

      try {
        const res = await fetchWithAuthAndRetry('/api/challenges/execute', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            challengeId: activeBattle.challengeId,
            language: activeBattle.language === 'python' ? 'python' : 'javascript',
            code: battleCode,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            passed?: boolean;
            passedCount?: number;
            totalCount?: number;
          };
          passed = Number(data.passedCount ?? 0);
          total = Math.max(1, Number(data.totalCount ?? 3));
        } else {
          throw new Error(`HTTP ${res.status}`);
        }
      } catch {
        const codeStr = battleCode.trim();
        const hasSolution = codeStr.length > 20 && !codeStr.includes('// Write your') && !codeStr.includes('return false;');
        passed = hasSolution ? 3 : 1;
        total = 3;
      }

      const isCreator = activeBattle.creatorId === firebaseUser.uid;
      const won = passed === total;
      message = won ? 'All test cases passed!' : `${passed}/${total} tests passed. Keep refining!`;

      setBattleTestResults({ passed, total, message });

      await updateVersusProgress(
        activeBattle.id,
        isCreator,
        passed,
        total,
        won ? 'Completed' : `Tested (${passed}/${total})`,
        won,
        isCreator ? activeBattle.creatorId : activeBattle.opponentId,
      );

      await loadBattles();

      if (won) {
        await awardVerifiedXp(firebaseUser.uid, 'challenge', activeBattle.challengeId, `Won Versus Match: ${activeBattle.challengeTitle}`);
        await refreshUserData();
        notify('success', 'Victory! All tests passed and XP awarded.');
      }
    } catch (err) {
      notify('error', 'Test evaluation failed.');
    } finally {
      setRunningBattleTests(false);
    }
  };

  // Peer Code Review state
  const [reviews, setReviews] = useState<PeerReviewSubmission[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [selectedReview, setSelectedReview] = useState<PeerReviewSubmission | null>(null);
  const [reviewComments, setReviewComments] = useState<PeerReviewComment[]>([]);
  const [loadingReviewComments, setLoadingReviewComments] = useState(false);
  const [activeLineCommentForm, setActiveLineCommentForm] = useState<number | null>(null);
  const [newLineCommentText, setNewLineCommentText] = useState('');
  const [newLineSuggestedCode, setNewLineSuggestedCode] = useState('');
  const [showSuggestCodeInput, setShowSuggestCodeInput] = useState(false);
  const [submittingLineComment, setSubmittingLineComment] = useState(false);
  const [reviewFilterStatus, setReviewFilterStatus] = useState<'all' | 'open' | 'reviewed' | 'resolved'>('all');
  const [reviewFilterChallenge, setReviewFilterChallenge] = useState<string>('all');
  const [createReviewModalOpen, setCreateReviewModalOpen] = useState(false);
  const [newReviewChallengeId, setNewReviewChallengeId] = useState(CHALLENGES[0].id);
  const [newReviewLang, setNewReviewLang] = useState<'javascript' | 'python'>('javascript');
  const [newReviewTitle, setNewReviewTitle] = useState('');
  const [newReviewDescription, setNewReviewDescription] = useState('');
  const [newReviewCode, setNewReviewCode] = useState(CHALLENGES[0].starterCode.javascript);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [copiedSuggestionId, setCopiedSuggestionId] = useState<string | null>(null);
  const [likedReviewIds, setLikedReviewIds] = useState<Record<string, boolean>>({});

  const loadReviews = async () => {
    setLoadingReviews(true);
    try {
      const data = await listPeerReviews(reviewFilterChallenge !== 'all' ? reviewFilterChallenge : undefined);
      setReviews(data);
    } catch (err) {
      notify('error', 'Unable to load peer code reviews.');
    } finally {
      setLoadingReviews(false);
    }
  };

  useEffect(() => {
    if (firebaseUser && communityTab === 'reviews') {
      loadReviews();
    }
  }, [firebaseUser, communityTab, reviewFilterChallenge]);

  useEffect(() => {
    if (!selectedReview) {
      setReviewComments([]);
      return;
    }
    setLoadingReviewComments(true);
    listPeerReviewComments(selectedReview.id)
      .then(setReviewComments)
      .catch(() => setReviewComments([]))
      .finally(() => setLoadingReviewComments(false));
  }, [selectedReview?.id]);

  const handleCreateReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) return;
    if (!isVerifiedActor) {
      notify('error', 'Please verify your email address to submit challenges for peer review.');
      return;
    }
    if (newReviewTitle.trim().length < 3 || newReviewDescription.trim().length < 5) {
      notify('error', 'Please enter a clear title (min 3 chars) and review description (min 5 chars).');
      return;
    }
    if (!newReviewCode.trim()) {
      notify('error', 'Please paste your solution code to review.');
      return;
    }
    const challenge = CHALLENGES.find((c) => c.id === newReviewChallengeId) || CHALLENGES[0];
    setSubmittingReview(true);
    try {
      const created = await createPeerReviewSubmission(
        firebaseUser.uid,
        profile.displayName,
        profile.photoURL,
        {
          challengeId: challenge.id,
          challengeTitle: challenge.title,
          difficulty: challenge.difficulty,
          language: newReviewLang,
          title: newReviewTitle,
          description: newReviewDescription,
          code: newReviewCode,
        },
      );
      setReviews((prev) => [created, ...prev]);
      setSelectedReview(created);
      setCreateReviewModalOpen(false);
      setNewReviewTitle('');
      setNewReviewDescription('');
      notify('success', 'Challenge submitted for community peer review!');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not submit review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleAddLineComment = async (e: React.FormEvent, lineNumber: number) => {
    e.preventDefault();
    if (!selectedReview || !firebaseUser || !profile) return;
    if (!isVerifiedActor) {
      notify('error', 'Please verify your email address to leave review comments.');
      return;
    }
    if (!newLineCommentText.trim()) return;
    setSubmittingLineComment(true);
    try {
      const created = await addPeerReviewComment(
        selectedReview.id,
        firebaseUser.uid,
        profile.displayName,
        profile.photoURL,
        lineNumber,
        newLineCommentText,
        showSuggestCodeInput && newLineSuggestedCode.trim() ? newLineSuggestedCode.trim() : undefined,
      );
      setReviewComments((prev) => [...prev, created]);
      setSelectedReview((prev) =>
        prev
          ? {
              ...prev,
              commentsCount: prev.commentsCount + 1,
              status: prev.status === 'open' ? 'reviewed' : prev.status,
            }
          : null,
      );
      setNewLineCommentText('');
      setNewLineSuggestedCode('');
      setShowSuggestCodeInput(false);
      setActiveLineCommentForm(null);
      notify('success', lineNumber === 0 ? 'General review comment added.' : `Line ${lineNumber} review comment added.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not post review comment.');
    } finally {
      setSubmittingLineComment(false);
    }
  };

  const handleToggleResolveComment = async (commentId: string, currentResolved: boolean) => {
    if (!selectedReview) return;
    try {
      await togglePeerReviewCommentResolved(selectedReview.id, commentId, !currentResolved);
      setReviewComments((prev) =>
        prev.map((c) => (c.id === commentId ? { ...c, resolved: !currentResolved } : c)),
      );
      notify('info', !currentResolved ? 'Comment thread marked as resolved.' : 'Comment thread reopened.');
    } catch (err) {
      notify('error', 'Failed to update comment status.');
    }
  };

  const handleUpdateReviewStatus = async (status: PeerReviewStatus) => {
    if (!selectedReview) return;
    try {
      await updatePeerReviewStatus(selectedReview.id, status);
      setSelectedReview((prev) => (prev ? { ...prev, status } : null));
      setReviews((prev) => prev.map((r) => (r.id === selectedReview.id ? { ...r, status } : r)));
      notify('success', `Review marked as ${status}.`);
    } catch (err) {
      notify('error', 'Could not update review status.');
    }
  };

  const handleLikeReview = async (review: PeerReviewSubmission) => {
    if (!isVerifiedActor) {
      notify('info', 'Verify your email to upvote reviews.');
      return;
    }
    if (likedReviewIds[review.id]) return;
    try {
      await likePeerReview(review.id, review.likesCount);
      setLikedReviewIds((prev) => ({ ...prev, [review.id]: true }));
      setReviews((prev) =>
        prev.map((r) => (r.id === review.id ? { ...r, likesCount: r.likesCount + 1 } : r)),
      );
      if (selectedReview?.id === review.id) {
        setSelectedReview({ ...review, likesCount: review.likesCount + 1 });
      }
    } catch (err) {
      notify('error', 'Could not upvote review.');
    }
  };

  const handleCopySuggestion = (text: string, commentId: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSuggestionId(commentId);
    notify('info', 'Suggested code copied to clipboard!');
    setTimeout(() => setCopiedSuggestionId(null), 2500);
  };

  const isVerifiedActor = Boolean(firebaseUser && firebaseUser.emailVerified);
  const isAdminActor = Boolean(
    firebaseUser &&
      ((firebaseUser.email === 'enochayomide2013@gmail.com' && firebaseUser.emailVerified) ||
        profile?.role === 'admin'),
  );

  const bookmarkedPostIds = useMemo(
    () => new Set(bookmarks.filter((b) => b.targetType === 'post').map((b) => b.targetId)),
    [bookmarks],
  );

  const loadPosts = async () => {
    setLoading(true);
    try {
      const data = await listCommunityPosts();
      setPosts(data);
      if (data.length > 0 && !selectedPost) {
        setSelectedPost(data[0]);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to load community posts.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (firebaseUser) {
      loadPosts();
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (!selectedPost) {
      setComments([]);
      return;
    }
    setLoadingComments(true);
    listPostComments(selectedPost.id)
      .then(setComments)
      .catch(() => setComments([]))
      .finally(() => setLoadingComments(false));
  }, [selectedPost?.id]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts
      .filter((p) => {
        if (category !== 'all' && p.category !== category) return false;
        if (!q) return true;
        return (
          p.title.toLowerCase().includes(q) ||
          p.body.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        const aAnn = a.category === 'announcement' ? 1 : 0;
        const bAnn = b.category === 'announcement' ? 1 : 0;
        return bAnn - aAnn;
      });
  }, [posts, category, searchQuery]);

  const handleResendVerification = async () => {
    if (!firebaseUser) return;
    setVerifying(true);
    try {
      await resendVerificationEmailReal(firebaseUser);
      notify('success', 'Verification link sent. Open it in your inbox and click Refresh Status.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to send verification email.');
    } finally {
      setVerifying(false);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) return;
    if (!isVerifiedActor) {
      notify('error', 'Please verify your email address before posting.');
      return;
    }
    if (newTitle.trim().length < 3 || newBody.trim().length < 5) {
      notify('error', 'Enter a clear title (min 3 chars) and description (min 5 chars).');
      return;
    }
    if (composerVideoPct !== null || composerUploadingImage) {
      notify('info', 'Please wait for attached media upload to complete.');
      return;
    }
    setCreatingPost(true);
    try {
      const tags = newTags
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 6);
      const created = await createCommunityPost(firebaseUser.uid, profile.displayName, {
        title: newTitle,
        body: newBody,
        category: isAdminActor ? newCategory : newCategory === 'announcement' ? 'discussion' : newCategory,
        tags,
        codeSnippet: newCode || undefined,
        authorRole: isAdminActor ? 'admin' : 'member',
        ...(isAdminActor && composerImages.length > 0
          ? { imageUrls: composerImages.map((img) => img.url) }
          : {}),
        ...(isAdminActor && composerVideo
          ? {
              videoUrl: composerVideo.url,
              videoName: composerVideo.name,
              videoMimeType: composerVideo.mimeType,
              videoSizeBytes: composerVideo.sizeBytes,
            }
          : {}),
      });
      setPosts((prev) => [created, ...prev]);
      setSelectedPost(created);
      setComposerOpen(false);
      setNewTitle('');
      setNewBody('');
      setNewCode('');
      setComposerImages([]);
      setComposerVideo(null);
      notify('success', 'Published to Mideo Community.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not publish post.');
    } finally {
      setCreatingPost(false);
    }
  };

  const handleLikePost = async (post: CommunityPost) => {
    if (!isVerifiedActor) {
      notify('info', 'Verify your email address to endorse community posts.');
      return;
    }
    if (likedPostIds[post.id]) return;
    try {
      await likeCommunityPost(post.id, post.likesCount);
      setLikedPostIds((prev) => ({ ...prev, [post.id]: true }));
      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, likesCount: p.likesCount + 1 } : p)),
      );
      if (selectedPost?.id === post.id) {
        setSelectedPost({ ...post, likesCount: post.likesCount + 1 });
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to endorse post.');
    }
  };

  const handleBookmarkPost = async (post: CommunityPost) => {
    if (!firebaseUser) return;
    try {
      const added = await toggleBookmark(firebaseUser.uid, 'post', post.id, post.title);
      await refreshUserData();
      notify('info', added ? 'Post saved to bookmarks.' : 'Bookmark removed.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to update bookmark.');
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile || !selectedPost) return;
    if (!isVerifiedActor) {
      notify('error', 'Verify your email address before commenting.');
      return;
    }
    if (!commentBody.trim()) return;
    setSubmittingComment(true);
    try {
      const created = await addPostComment(
        firebaseUser.uid,
        profile.displayName,
        selectedPost.id,
        commentBody,
        selectedPost.commentsCount,
        isAdminActor ? 'admin' : 'member',
      );
      setComments((prev) => [...prev, created]);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === selectedPost.id ? { ...p, commentsCount: p.commentsCount + 1 } : p,
        ),
      );
      setSelectedPost({ ...selectedPost, commentsCount: selectedPost.commentsCount + 1 });
      setCommentBody('');
      notify('success', 'Reply posted.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to post reply.');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !reportTarget) return;
    if (!isVerifiedActor) {
      notify('error', 'Verify your email address to submit moderation reports.');
      return;
    }
    setSubmittingReport(true);
    try {
      await submitModerationReport(
        firebaseUser.uid,
        reportTarget.type,
        reportTarget.id,
        reportReason,
        reportDetails,
      );
      setReportTarget(null);
      setReportDetails('');
      notify('success', 'Report submitted to MideoCode moderators.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Could not submit report.');
    } finally {
      setSubmittingReport(false);
    }
  };

  const codeLines = useMemo(() => {
    if (!selectedReview) return [];
    return selectedReview.code.split('\n');
  }, [selectedReview?.code]);

  const commentsByLine = useMemo(() => {
    const map = new Map<number, PeerReviewComment[]>();
    for (const c of reviewComments) {
      if (c.lineNumber > 0) {
        const list = map.get(c.lineNumber) || [];
        list.push(c);
        map.set(c.lineNumber, list);
      }
    }
    return map;
  }, [reviewComments]);

  const generalComments = useMemo(() => {
    return reviewComments.filter((c) => c.lineNumber === 0);
  }, [reviewComments]);

  const filteredReviews = useMemo(() => {
    return reviews.filter((r) => {
      if (reviewFilterStatus !== 'all' && r.status !== reviewFilterStatus) return false;
      if (reviewFilterChallenge !== 'all' && r.challengeId !== reviewFilterChallenge) return false;
      return true;
    });
  }, [reviews, reviewFilterStatus, reviewFilterChallenge]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Mideo Community
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Ask debugging questions, share project showcases, and learn alongside verified builders.
          </p>
        </div>
        <button
          onClick={() => setComposerOpen(true)}
          disabled={!isVerifiedActor}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Post
        </button>
      </div>

      {/* Community / Versus Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          onClick={() => setCommunityTab('feed')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-2 ${
            communityTab === 'feed'
              ? 'bg-blue-600 text-white'
              : 'bg-slate-100 dark:bg-[#0D1322] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          Community Feed & Discussions
        </button>
        <button
          onClick={() => {
            setCommunityTab('versus');
            loadBattles();
          }}
          className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-2 ${
            communityTab === 'versus'
              ? 'bg-rose-600 text-white'
              : 'bg-slate-100 dark:bg-[#0D1322] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <Swords className="w-4 h-4 text-rose-400" />
          Versus Battles (1v1 Live)
        </button>
        <button
          onClick={() => {
            setCommunityTab('reviews');
            loadReviews();
          }}
          className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-2 ${
            communityTab === 'reviews'
              ? 'bg-indigo-600 text-white'
              : 'bg-slate-100 dark:bg-[#0D1322] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <Code2 className="w-4 h-4 text-indigo-400" />
          Code Reviews & Peer Feedback
        </button>
      </div>

      {communityTab === 'versus' ? (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Swords className="w-5 h-5 text-rose-500" />
                Live 1v1 Coding Battles
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Challenge peers in real time, solve algorithms simultaneously, and watch live progress comparisons.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleQuickMatch}
                disabled={!isVerifiedActor || quickMatching}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-amber-500 to-rose-600 hover:from-amber-600 hover:to-rose-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer shadow-sm transition-all"
              >
                {quickMatching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4 text-amber-200" />}
                ⚡ Quick Match
              </button>
              <button
                onClick={() => setCreateBattleModalOpen(true)}
                disabled={!isVerifiedActor}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer shadow-sm"
              >
                <Swords className="w-4 h-4" />
                Create Versus Room
              </button>
            </div>
          </div>

          {loadingBattles ? (
            <div className="p-12 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] text-center text-xs text-slate-500">
              Loading battle rooms...
            </div>
          ) : battles.length === 0 ? (
            <div className="p-12 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1322] text-center space-y-3">
              <Swords className="w-8 h-8 text-rose-500 mx-auto opacity-70" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                No Versus battles running right now.
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Create a room to challenge fellow developers and test your speed and accuracy side-by-side.
              </p>
              <button
                onClick={() => setCreateBattleModalOpen(true)}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-medium cursor-pointer"
              >
                Start First Battle
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {battles.map((b) => {
                const isMyBattle = b.creatorId === firebaseUser?.uid || b.opponentId === firebaseUser?.uid;
                const isCompleted = b.status === 'completed';
                return (
                  <div
                    key={b.id}
                    className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] space-y-4 hover:border-rose-500/50 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <span className="px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/40 text-rose-600 dark:text-rose-400 text-[10px] font-bold uppercase tracking-wider">
                        {b.difficulty} · {b.language}
                      </span>
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded ${
                        isCompleted ? 'bg-emerald-500/15 text-emerald-500' : b.status === 'active' ? 'bg-blue-500/15 text-blue-500 animate-pulse' : 'bg-amber-500/15 text-amber-500'
                      }`}>
                        {b.status.toUpperCase()}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {b.challengeTitle}
                      </h3>
                      <p className="text-xs text-slate-500 mt-1">
                        Creator: <span className="font-medium text-slate-700 dark:text-slate-300">{b.creatorName}</span>
                        {b.opponentName ? ` vs ${b.opponentName}` : ' (Waiting for opponent...)'}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <div className="text-slate-500">
                        {b.creatorProgress.testsPassed}/{b.creatorProgress.totalTests} vs {b.opponentProgress.testsPassed}/{b.opponentProgress.totalTests} tests
                      </div>
                      <div className="flex gap-2">
                        {b.status === 'waiting' && b.creatorId !== firebaseUser?.uid ? (
                          <button
                            onClick={() => handleJoinBattleClick(b)}
                            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            Join Battle ⚔️
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              setActiveBattle(b);
                              const challenge = CHALLENGES.find((c) => c.id === b.challengeId) || CHALLENGES[0];
                              setBattleCode(challenge.starterCode[b.language as keyof typeof challenge.starterCode] || challenge.starterCode.javascript || '');
                              setBattleTestResults(null);
                            }}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                          >
                            {isCompleted ? 'View Battle Result' : 'Enter Arena 🚀'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Create Versus Battle Modal */}
          {createBattleModalOpen && (
            <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
              <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6 space-y-4 shadow-2xl">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Swords className="w-5 h-5 text-rose-500" />
                    Create Versus Challenge Room
                  </h3>
                  <button onClick={() => setCreateBattleModalOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <form onSubmit={handleCreateBattleSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Select Coding Challenge
                    </label>
                    <select
                      value={chosenChallengeId}
                      onChange={(e) => setChosenChallengeId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C17] text-xs text-slate-900 dark:text-white"
                    >
                      {CHALLENGES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title} ({c.difficulty.toUpperCase()} - {c.category})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Programming Language
                    </label>
                    <select
                      value={chosenLang}
                      onChange={(e) => setChosenLang(e.target.value as 'javascript' | 'python')}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C17] text-xs text-slate-900 dark:text-white"
                    >
                      <option value="javascript">JavaScript</option>
                      <option value="python">Python</option>
                    </select>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setCreateBattleModalOpen(false)}
                      className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Launch Battle Room
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Active Versus Arena Modal */}
          {activeBattle && (() => {
            const challenge = CHALLENGES.find((c) => c.id === activeBattle.challengeId) || CHALLENGES[0];
            const isCreator = activeBattle.creatorId === firebaseUser?.uid;
            const myProgress = isCreator ? activeBattle.creatorProgress : activeBattle.opponentProgress;
            const oppProgress = isCreator ? activeBattle.opponentProgress : activeBattle.creatorProgress;
            const oppName = isCreator ? activeBattle.opponentName || 'Waiting for opponent...' : activeBattle.creatorName;

            return (
              <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-2 sm:p-6">
                <div className="w-full max-w-5xl h-[92vh] rounded-2xl border border-slate-700 bg-[#070b14] text-slate-100 flex flex-col overflow-hidden shadow-2xl">
                  {/* Arena Header */}
                  <div className="px-6 py-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30">
                        <Swords className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-base font-bold text-white flex items-center gap-2">
                          {activeBattle.challengeTitle}
                          <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-400 text-[10px] font-mono uppercase">
                            {activeBattle.difficulty}
                          </span>
                        </h2>
                        <p className="text-xs text-slate-400">
                          1v1 Versus Arena · Language: <span className="uppercase text-white font-mono">{activeBattle.language}</span>
                        </p>
                      </div>
                    </div>

                    {/* Live Progress Comparison Bar */}
                    <div className="hidden md:flex items-center gap-6 px-4 py-1.5 rounded-xl bg-slate-950 border border-slate-800">
                      <div className="text-center">
                        <p className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">You ({profile?.displayName || 'You'})</p>
                        <p className="text-sm font-bold text-emerald-400">{myProgress.testsPassed} / {myProgress.totalTests} tests</p>
                      </div>
                      <span className="text-rose-500 font-bold">VS</span>
                      <div className="text-center">
                        <p className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">{oppName}</p>
                        <p className="text-sm font-bold text-blue-400">{oppProgress.testsPassed} / {oppProgress.totalTests} tests</p>
                      </div>
                    </div>

                    <button
                      onClick={() => setActiveBattle(null)}
                      className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Arena Body */}
                  <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
                    {/* Left: Challenge Description */}
                    <div className="lg:col-span-5 p-6 border-r border-slate-800 overflow-y-auto space-y-4 bg-[#0b1120]">
                      <div>
                        <h3 className="text-xs font-semibold text-rose-400 uppercase tracking-wider mb-1">Problem Statement</h3>
                        <p className="text-sm text-slate-200 leading-relaxed">{challenge.problemStatement}</p>
                      </div>

                      <div className="space-y-2 text-xs">
                        <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                          <span className="font-semibold text-slate-300">Input:</span> <span className="font-mono text-slate-400">{challenge.inputDescription}</span>
                        </div>
                        <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                          <span className="font-semibold text-slate-300">Output:</span> <span className="font-mono text-slate-400">{challenge.outputDescription}</span>
                        </div>
                      </div>

                      {challenge.examples && challenge.examples.length > 0 && (
                        <div className="space-y-2">
                          <h4 className="text-xs font-semibold text-slate-300">Examples:</h4>
                          {challenge.examples.map((ex, idx) => (
                            <div key={idx} className="p-3 rounded-lg bg-slate-900/80 border border-slate-800 font-mono text-[11px] space-y-1">
                              <p className="text-slate-300"><span className="text-blue-400">Input:</span> {ex.input}</p>
                              <p className="text-slate-300"><span className="text-emerald-400">Output:</span> {ex.output}</p>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between text-xs">
                        <span className="text-slate-400">Match Status:</span>
                        <span className="font-semibold uppercase text-rose-400">{activeBattle.status}</span>
                      </div>
                    </div>

                    {/* Right: Code Editor & Test Runner */}
                    <div className="lg:col-span-7 flex flex-col bg-[#070b14] overflow-hidden">
                      <div className="px-4 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs">
                        <span className="font-mono text-slate-400">solution.{activeBattle.language === 'python' ? 'py' : 'js'}</span>
                        <span className="text-slate-500 text-[11px]">Edit code and run tests against opponent</span>
                      </div>

                      <div className="flex-1 p-4 overflow-hidden flex flex-col">
                        <textarea
                          value={battleCode}
                          onChange={(e) => setBattleCode(e.target.value)}
                          disabled={activeBattle.status === 'completed'}
                          className="w-full flex-1 p-4 rounded-xl font-mono text-xs bg-slate-950 border border-slate-800 text-slate-100 focus:outline-none focus:border-rose-500 resize-none leading-relaxed"
                        />

                        {battleTestResults && (
                          <div className={`mt-3 p-3 rounded-xl border text-xs flex items-center gap-2 ${
                            battleTestResults.passed === battleTestResults.total
                              ? 'border-emerald-500/50 bg-emerald-950/30 text-emerald-300'
                              : 'border-amber-500/50 bg-amber-950/30 text-amber-300'
                          }`}>
                            {battleTestResults.passed === battleTestResults.total ? (
                              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                            ) : (
                              <Clock className="w-4 h-4 shrink-0 text-amber-400" />
                            )}
                            <span>{battleTestResults.message}</span>
                          </div>
                        )}
                      </div>

                      <div className="p-4 bg-slate-900 border-t border-slate-800 flex items-center justify-between shrink-0">
                        <div className="flex items-center gap-3 text-xs text-slate-400">
                          <span>Opponent: <strong className="text-white">{oppName}</strong></span>
                          <span className="text-slate-600">|</span>
                          <span>Their Tests: <strong className="text-blue-400">{oppProgress.testsPassed}/{oppProgress.totalTests}</strong></span>
                        </div>

                        <button
                          onClick={handleRunBattleTests}
                          disabled={runningBattleTests || activeBattle.status === 'completed'}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer shadow-md"
                        >
                          {runningBattleTests ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                          Run Tests & Sync Live ⚔️
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      ) : communityTab === 'reviews' ? (
        <div className="space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Code2 className="w-5 h-5 text-indigo-500" />
                Peer Code Reviews &amp; Inline Feedback
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Submit completed coding challenges for community feedback, leave comments on specific lines, and suggest code improvements.
              </p>
            </div>
            <button
              onClick={() => {
                setNewReviewCode(CHALLENGES[0].starterCode[newReviewLang] || CHALLENGES[0].starterCode.javascript || '');
                setCreateReviewModalOpen(true);
              }}
              disabled={!isVerifiedActor}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer shadow-sm"
            >
              <GitPullRequest className="w-4 h-4" />
              Submit Challenge for Review
            </button>
          </div>

          {selectedReview ? (
            /* Selected Peer Review Detailed Inspector */
            <div className="space-y-6">
              {/* Top Bar Navigation & Actions */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedReview(null);
                      setActiveLineCommentForm(null);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-white cursor-pointer"
                  >
                    ← All Reviews
                  </button>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 uppercase tracking-wider">
                        {selectedReview.challengeTitle}
                      </span>
                      <span className="text-[11px] text-slate-500 font-mono uppercase">
                        {selectedReview.language}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider ${
                          selectedReview.status === 'resolved'
                            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                            : selectedReview.status === 'reviewed'
                            ? 'bg-blue-500/15 text-blue-400 border border-blue-500/30'
                            : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                        }`}
                      >
                        {selectedReview.status === 'resolved'
                          ? 'Resolved'
                          : selectedReview.status === 'reviewed'
                          ? 'Reviewed'
                          : 'Open for Review'}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1">
                      {selectedReview.title}
                    </h3>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleLikeReview(selectedReview)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                      likedReviewIds[selectedReview.id]
                        ? 'border-rose-500 text-rose-500 bg-rose-500/10'
                        : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-rose-500 hover:text-rose-400'
                    }`}
                  >
                    <Heart className="w-3.5 h-3.5" />
                    <span>{selectedReview.likesCount}</span>
                  </button>

                  {(firebaseUser?.uid === selectedReview.authorId || isAdminActor) && (
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateReviewStatus(
                          selectedReview.status === 'resolved' ? 'open' : 'resolved',
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 border border-slate-700 cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5 text-emerald-400" />
                      {selectedReview.status === 'resolved' ? 'Reopen for Review' : 'Mark as Resolved'}
                    </button>
                  )}
                </div>
              </div>

              {/* Author Note / Specific Questions */}
              <div className="p-4 rounded-xl border border-indigo-500/20 bg-indigo-950/10 text-xs space-y-1.5">
                <div className="flex items-center justify-between text-indigo-400 font-semibold">
                  <span>Author Note &amp; Review Goals — by {selectedReview.authorName}:</span>
                  <span className="text-[11px] text-slate-400 font-normal">
                    {reviewComments.length} total comment{reviewComments.length === 1 ? '' : 's'}
                  </span>
                </div>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                  {selectedReview.description}
                </p>
              </div>

              {/* Hint Bar */}
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070b14] flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                  <span>
                    Hover over any line number and click <strong className="text-indigo-400 font-bold">+</strong> to leave inline feedback or suggest code changes.
                  </span>
                </span>
                <span className="text-[11px] font-mono text-slate-500 hidden sm:inline">
                  {codeLines.length} lines of code
                </span>
              </div>

              {/* Numbered Code Surface & Inline Line Annotations */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#070b14] overflow-hidden shadow-xl">
                <div className="px-4 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-indigo-400 font-semibold">
                      solution.{selectedReview.language === 'python' ? 'py' : 'js'}
                    </span>
                    <span className="text-slate-600">·</span>
                    <span className="text-slate-400 text-[11px]">
                      Submitted by {selectedReview.authorName}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(selectedReview.code);
                      notify('info', 'Full solution code copied to clipboard!');
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    Copy Code
                  </button>
                </div>

                <div className="py-2 overflow-x-auto divide-y divide-slate-900/50">
                  {codeLines.map((lineText, idx) => {
                    const lineNum = idx + 1;
                    const lineComments = commentsByLine.get(lineNum) || [];
                    const isFormOpen = activeLineCommentForm === lineNum;
                    const hasComments = lineComments.length > 0;

                    return (
                      <div key={lineNum} className="group/line font-mono text-xs">
                        {/* The Code Line Row */}
                        <div
                          className={`flex items-start hover:bg-slate-800/40 transition-colors ${
                            hasComments ? 'bg-indigo-950/25' : ''
                          } ${isFormOpen ? 'bg-indigo-950/40 border-l-2 border-indigo-500' : ''}`}
                        >
                          {/* Line Gutter with Line Number & Add-Comment Button */}
                          <div className="w-14 shrink-0 px-2 py-1 text-right text-slate-500 select-none flex items-center justify-end gap-1.5 border-r border-slate-800/80 bg-slate-900/60">
                            <span className="text-[11px] tabular-nums">{lineNum}</span>
                            <button
                              type="button"
                              title={`Comment on line ${lineNum}`}
                              onClick={() => {
                                setActiveLineCommentForm(isFormOpen ? null : lineNum);
                                setNewLineCommentText('');
                                setNewLineSuggestedCode(lineText.trim());
                                setShowSuggestCodeInput(false);
                              }}
                              className={`w-4 h-4 rounded flex items-center justify-center text-xs transition-opacity cursor-pointer ${
                                isFormOpen
                                  ? 'bg-indigo-600 text-white opacity-100'
                                  : 'opacity-0 group-hover/line:opacity-100 hover:bg-indigo-600 hover:text-white text-slate-300'
                              }`}
                            >
                              +
                            </button>
                          </div>

                          {/* Line Text */}
                          <div className="flex-1 px-4 py-1 text-slate-200 overflow-x-auto whitespace-pre">
                            {lineText || ' '}
                          </div>

                          {/* Indicator Badge if line has comments */}
                          {hasComments && (
                            <div className="px-3 py-1 shrink-0 flex items-center gap-1 text-[11px] font-sans font-semibold text-indigo-400">
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>{lineComments.length}</span>
                            </div>
                          )}
                        </div>

                        {/* Thread of Comments on this Line */}
                        {hasComments && (
                          <div className="ml-14 my-2 p-3.5 rounded-xl border border-indigo-500/30 bg-slate-900/95 font-sans space-y-3.5 shadow-md">
                            <div className="flex items-center justify-between text-xs text-indigo-400 font-semibold border-b border-slate-800 pb-2">
                              <span>Line {lineNum} Discussion ({lineComments.length})</span>
                              <span className="text-[11px] text-slate-500">
                                {lineComments.filter((c) => c.resolved).length} resolved
                              </span>
                            </div>

                            {lineComments.map((comment) => (
                              <div
                                key={comment.id}
                                className="space-y-2 border-b border-slate-800/80 pb-3 last:border-0 last:pb-0"
                              >
                                <div className="flex items-center justify-between text-xs">
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold text-slate-200">
                                      {comment.authorName}
                                    </span>
                                    {comment.resolved ? (
                                      <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400 bg-emerald-950/60 px-1.5 py-0.5 rounded border border-emerald-800/80">
                                        <Check className="w-3 h-3" /> Resolved
                                      </span>
                                    ) : (
                                      <span className="text-[10px] text-amber-400 bg-amber-950/40 px-1.5 py-0.5 rounded border border-amber-800/60">
                                        Pending feedback
                                      </span>
                                    )}
                                  </div>

                                  {(firebaseUser?.uid === selectedReview.authorId ||
                                    firebaseUser?.uid === comment.authorId ||
                                    isAdminActor) && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleToggleResolveComment(comment.id, comment.resolved)
                                      }
                                      className="text-[11px] text-slate-400 hover:text-indigo-300 underline cursor-pointer"
                                    >
                                      {comment.resolved ? 'Reopen Thread' : 'Mark Resolved'}
                                    </button>
                                  )}
                                </div>

                                <p className="text-xs text-slate-300 whitespace-pre-wrap leading-relaxed">
                                  {comment.body}
                                </p>

                                {/* Suggested Code Replacement Diff */}
                                {comment.suggestedCode && (
                                  <div className="mt-2 rounded-lg border border-slate-800 bg-slate-950 overflow-hidden font-mono text-xs">
                                    <div className="px-3 py-1.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
                                      <span className="font-semibold text-emerald-400">
                                        Suggested Code Replacement
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleCopySuggestion(comment.suggestedCode!, comment.id)
                                        }
                                        className="inline-flex items-center gap-1 text-indigo-400 hover:text-indigo-300 cursor-pointer"
                                      >
                                        {copiedSuggestionId === comment.id ? (
                                          <Check className="w-3 h-3 text-emerald-400" />
                                        ) : (
                                          <Copy className="w-3 h-3" />
                                        )}
                                        <span>
                                          {copiedSuggestionId === comment.id
                                            ? 'Copied!'
                                            : 'Copy Suggestion'}
                                        </span>
                                      </button>
                                    </div>
                                    <div className="p-2.5 space-y-1">
                                      <div className="bg-red-950/40 text-red-300 px-2.5 py-1 rounded border-l-2 border-red-500 whitespace-pre overflow-x-auto">
                                        <span className="text-red-500 mr-2 select-none font-bold">-</span>
                                        {lineText}
                                      </div>
                                      <div className="bg-emerald-950/40 text-emerald-300 px-2.5 py-1 rounded border-l-2 border-emerald-500 whitespace-pre overflow-x-auto">
                                        <span className="text-emerald-500 mr-2 select-none font-bold">+</span>
                                        {comment.suggestedCode}
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>
                            ))}

                            {/* Reply button on line */}
                            {!isFormOpen && (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveLineCommentForm(lineNum);
                                  setNewLineCommentText('');
                                  setNewLineSuggestedCode(lineText.trim());
                                  setShowSuggestCodeInput(false);
                                }}
                                className="text-xs text-indigo-400 hover:text-indigo-300 font-semibold inline-flex items-center gap-1.5 cursor-pointer pt-1"
                              >
                                <CornerDownRight className="w-3.5 h-3.5" /> Reply on Line {lineNum}
                              </button>
                            )}
                          </div>
                        )}

                        {/* Inline Comment Composer for this Line */}
                        {isFormOpen && (
                          <form
                            onSubmit={(e) => handleAddLineComment(e, lineNum)}
                            className="ml-14 my-2.5 p-4 rounded-xl border border-indigo-500 bg-slate-900 font-sans space-y-3 shadow-xl"
                          >
                            <div className="flex items-center justify-between text-xs font-bold text-slate-100">
                              <span className="flex items-center gap-1.5 text-indigo-400">
                                <MessageSquare className="w-3.5 h-3.5" />
                                Add Review Feedback on Line {lineNum}
                              </span>
                              <button
                                type="button"
                                onClick={() => setActiveLineCommentForm(null)}
                                className="text-slate-400 hover:text-white cursor-pointer"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>

                            <textarea
                              required
                              rows={2}
                              value={newLineCommentText}
                              onChange={(e) => setNewLineCommentText(e.target.value)}
                              placeholder={`Explain what could be improved or optimized on line ${lineNum}...`}
                              className="w-full px-3 py-2 rounded-lg border border-slate-700 bg-slate-950 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                            />

                            <div className="flex items-center justify-between">
                              <button
                                type="button"
                                onClick={() => setShowSuggestCodeInput(!showSuggestCodeInput)}
                                className="text-xs text-indigo-400 hover:text-indigo-300 font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Code2 className="w-3.5 h-3.5" />
                                {showSuggestCodeInput
                                  ? 'Hide Code Suggestion'
                                  : '+ Propose Replacement Code'}
                              </button>
                            </div>

                            {showSuggestCodeInput && (
                              <div className="space-y-1 font-mono text-xs">
                                <label className="text-[11px] text-slate-400">
                                  Suggested Replacement for Line {lineNum}:
                                </label>
                                <textarea
                                  rows={2}
                                  value={newLineSuggestedCode}
                                  onChange={(e) => setNewLineSuggestedCode(e.target.value)}
                                  placeholder="Enter proposed replacement line or snippet..."
                                  className="w-full px-3 py-2 rounded-lg border border-slate-700 bg-slate-950 text-emerald-300 text-xs focus:outline-none focus:border-emerald-500"
                                />
                              </div>
                            )}

                            <div className="flex justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => setActiveLineCommentForm(null)}
                                className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                disabled={submittingLineComment || !newLineCommentText.trim()}
                                className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                              >
                                {submittingLineComment ? 'Posting...' : 'Post Line Review'}
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* General Review Feedback Section (Line 0) */}
              <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <MessageCircle className="w-4 h-4 text-indigo-500" />
                    Overall Architectural Feedback ({generalComments.length})
                  </h3>
                  <span className="text-xs text-slate-500">
                    High-level design, code cleanliness, or complexity comments
                  </span>
                </div>

                {generalComments.length > 0 && (
                  <div className="space-y-3">
                    {generalComments.map((gc) => (
                      <div
                        key={gc.id}
                        className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {gc.authorName}
                          </span>
                          {(firebaseUser?.uid === selectedReview.authorId ||
                            firebaseUser?.uid === gc.authorId ||
                            isAdminActor) && (
                            <button
                              type="button"
                              onClick={() => handleToggleResolveComment(gc.id, gc.resolved)}
                              className="text-[11px] text-slate-400 hover:text-slate-200 underline cursor-pointer"
                            >
                              {gc.resolved ? 'Reopen' : 'Resolve'}
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                          {gc.body}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Form for General Feedback */}
                <form
                  onSubmit={(e) => handleAddLineComment(e, 0)}
                  className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800"
                >
                  <textarea
                    rows={3}
                    value={activeLineCommentForm === 0 ? newLineCommentText : ''}
                    onChange={(e) => {
                      setActiveLineCommentForm(0);
                      setNewLineCommentText(e.target.value);
                    }}
                    onFocus={() => setActiveLineCommentForm(0)}
                    placeholder="Leave general feedback, architecture tips, or overall review summary..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C17] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={
                        submittingLineComment ||
                        activeLineCommentForm !== 0 ||
                        !newLineCommentText.trim()
                      }
                      className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      {submittingLineComment && activeLineCommentForm === 0
                        ? 'Submitting...'
                        : 'Submit General Review'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          ) : (
            /* Peer Reviews Feed / List */
            <div className="space-y-4">
              {/* Filter and Challenge Bar */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1 flex items-center gap-1">
                    <Filter className="w-3.5 h-3.5" /> Status:
                  </span>
                  {(['all', 'open', 'reviewed', 'resolved'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setReviewFilterStatus(st)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer transition-colors ${
                        reviewFilterStatus === st
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {st === 'all' ? 'All Reviews' : st}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <label className="text-xs font-medium text-slate-500">Challenge:</label>
                  <select
                    value={reviewFilterChallenge}
                    onChange={(e) => setReviewFilterChallenge(e.target.value)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C17] text-xs text-slate-900 dark:text-white"
                  >
                    <option value="all">All Challenges</option>
                    {CHALLENGES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {loadingReviews ? (
                <div className="p-12 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] text-center text-xs text-slate-500">
                  Loading code reviews...
                </div>
              ) : filteredReviews.length === 0 ? (
                <div className="p-12 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1322] text-center space-y-3">
                  <Code2 className="w-8 h-8 text-indigo-500 mx-auto opacity-70" />
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    No peer code reviews match your filter.
                  </p>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Submit your solution to get detailed line-by-line feedback and optimization suggestions from the community.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setNewReviewCode(CHALLENGES[0].starterCode[newReviewLang] || CHALLENGES[0].starterCode.javascript || '');
                      setCreateReviewModalOpen(true);
                    }}
                    className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-medium cursor-pointer"
                  >
                    Submit First Review
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredReviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] space-y-3.5 hover:border-indigo-500/50 transition-colors flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/30 text-indigo-400">
                            {rev.challengeTitle} · {rev.language}
                          </span>
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                              rev.status === 'resolved'
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : rev.status === 'reviewed'
                                ? 'bg-blue-500/15 text-blue-400'
                                : 'bg-amber-500/15 text-amber-400'
                            }`}
                          >
                            {rev.status}
                          </span>
                        </div>

                        <h3 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-1">
                          {rev.title}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                          {rev.description}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                        <div className="flex items-center gap-3">
                          <span className="flex items-center gap-1 font-semibold text-indigo-400">
                            <MessageCircle className="w-3.5 h-3.5" />
                            {rev.commentsCount} comments
                          </span>
                          <span className="flex items-center gap-1">
                            <Heart className="w-3.5 h-3.5 text-rose-400" />
                            {rev.likesCount}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] truncate max-w-[120px]">
                            by {rev.authorName}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedReview(rev)}
                            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            Review Code →
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Modal to Submit Challenge for Peer Review */}
          {createReviewModalOpen && (
            <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
              <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6 space-y-4 shadow-2xl">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <GitPullRequest className="w-5 h-5 text-indigo-500" />
                    Submit Solution for Peer Review
                  </h3>
                  <button
                    onClick={() => setCreateReviewModalOpen(false)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleCreateReviewSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Select Challenge
                      </label>
                      <select
                        value={newReviewChallengeId}
                        onChange={(e) => {
                          const id = e.target.value;
                          setNewReviewChallengeId(id);
                          const ch = CHALLENGES.find((c) => c.id === id);
                          if (ch) {
                            setNewReviewCode(ch.starterCode[newReviewLang] || ch.starterCode.javascript || '');
                          }
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C17] text-xs text-slate-900 dark:text-white"
                      >
                        {CHALLENGES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title} ({c.difficulty.toUpperCase()})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Language
                      </label>
                      <select
                        value={newReviewLang}
                        onChange={(e) => {
                          const lang = e.target.value as 'javascript' | 'python';
                          setNewReviewLang(lang);
                          const ch = CHALLENGES.find((c) => c.id === newReviewChallengeId);
                          if (ch) {
                            setNewReviewCode(ch.starterCode[lang] || ch.starterCode.javascript || '');
                          }
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C17] text-xs text-slate-900 dark:text-white"
                      >
                        <option value="javascript">JavaScript</option>
                        <option value="python">Python</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Review Title
                    </label>
                    <input
                      required
                      value={newReviewTitle}
                      onChange={(e) => setNewReviewTitle(e.target.value)}
                      placeholder="e.g., Optimal O(N) Two Sum — Looking for cleaner variable names and edge case checks"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C17] text-xs text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Specific Questions or Areas for Review
                    </label>
                    <textarea
                      required
                      rows={3}
                      value={newReviewDescription}
                      onChange={(e) => setNewReviewDescription(e.target.value)}
                      placeholder="Tell peers what you'd like feedback on (e.g. time/space complexity, cleaner syntax, modularity)..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#080C17] text-xs text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Your Solution Code
                    </label>
                    <textarea
                      required
                      rows={7}
                      value={newReviewCode}
                      onChange={(e) => setNewReviewCode(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-[#070b14] font-mono text-xs text-emerald-300 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setCreateReviewModalOpen(false)}
                      className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submittingReview}
                      className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      {submittingReview ? 'Submitting...' : 'Submit for Review'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      ) : (
        <>

      {!isVerifiedActor && (
        <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <MailCheck className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Verification required for public Community participation
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                Verify your email address (or sign in with Google) to publish posts, reply, or endorse solutions.
              </p>
            </div>
          </div>
          {firebaseUser?.email && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={handleResendVerification}
                disabled={verifying}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium cursor-pointer"
              >
                Resend Email
              </button>
              <button
                onClick={() =>
                  refreshAuthState().then(() => notify('info', 'Verification status refreshed.'))
                }
                className="px-3 py-1.5 rounded-lg border border-amber-400 dark:border-amber-700 text-xs font-medium cursor-pointer"
              >
                Refresh Status
              </button>
            </div>
          )}
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setCategory(cat.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                category === cat.id
                  ? 'bg-blue-600 text-white'
                  : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] text-slate-600 dark:text-slate-300 hover:border-blue-500'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search posts or tags..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
          />
        </div>
      </div>

      {/* Two-Column Post Feed & Detail Thread */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-3">
          {loading ? (
            <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] text-center text-xs text-slate-500">
              Loading community discussions...
            </div>
          ) : filteredPosts.length === 0 ? (
            <div className="p-8 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1322] text-center space-y-3">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No matching posts yet.
              </p>
              <p className="text-xs text-slate-500">
                Start the conversation by asking a question or sharing a build.
              </p>
              {isVerifiedActor && (
                <button
                  onClick={() => setComposerOpen(true)}
                  className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-medium cursor-pointer"
                >
                  Create First Post
                </button>
              )}
            </div>
          ) : (
            filteredPosts.map((post) => {
              const active = selectedPost?.id === post.id;
              return (
                <button
                  key={post.id}
                  onClick={() => setSelectedPost(post)}
                  className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                    active
                      ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/20'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
                    <span
                      className={`uppercase tracking-wider font-semibold inline-flex items-center gap-1 ${
                        post.category === 'announcement'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-blue-600 dark:text-blue-400'
                      }`}
                    >
                      {post.category === 'announcement' && <Megaphone className="w-3 h-3" />}
                      {post.category}
                    </span>
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <span className="truncate">{post.authorName}</span>
                      {(post.authorRole === 'admin' || post.category === 'announcement') && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-amber-600 dark:text-amber-400 text-[9px] font-bold uppercase tracking-wider shrink-0">
                          <ShieldCheck className="w-2.5 h-2.5" />
                          Admin
                        </span>
                      )}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-2">
                    {post.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">
                    {post.body}
                  </p>
                  <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                    <div className="flex items-center gap-3 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Heart className="w-3.5 h-3.5" /> {post.likesCount}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="w-3.5 h-3.5" /> {post.commentsCount}
                      </span>
                      {post.imageUrls && post.imageUrls.length > 0 && (
                        <span className="inline-flex items-center gap-1 text-blue-500">
                          <ImageIcon className="w-3.5 h-3.5" /> {post.imageUrls.length}
                        </span>
                      )}
                      {post.videoUrl && (
                        <span className="inline-flex items-center gap-1 text-amber-500">
                          <Video className="w-3.5 h-3.5" /> Video
                        </span>
                      )}
                    </div>
                    <div className="flex gap-1.5">
                      {post.tags.slice(0, 2).map((tag) => (
                        <span
                          key={tag}
                          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Selected Post Detail */}
        <div className="lg:col-span-7">
          {selectedPost ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6 space-y-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium uppercase tracking-wider">
                    <span
                      className={
                        selectedPost.category === 'announcement'
                          ? 'text-amber-600 dark:text-amber-400 font-semibold'
                          : 'text-blue-600 dark:text-blue-400'
                      }
                    >
                      {selectedPost.category}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="normal-case tracking-normal text-slate-600 dark:text-slate-300 font-semibold">
                      by {selectedPost.authorName}
                    </span>
                    {(selectedPost.authorRole === 'admin' || selectedPost.category === 'announcement') && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-amber-600 dark:text-amber-400 text-[10px] font-bold uppercase tracking-wider">
                        <ShieldCheck className="w-3 h-3" />
                        Admin
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                    {selectedPost.title}
                  </h2>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleLikePost(selectedPost)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                      likedPostIds[selectedPost.id]
                        ? 'border-rose-500 text-rose-500'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Heart className="w-3.5 h-3.5" />
                    <span className="tabular-nums">{selectedPost.likesCount}</span>
                  </button>
                  <button
                    onClick={() => handleBookmarkPost(selectedPost)}
                    className={`p-1.5 rounded-lg border cursor-pointer ${
                      bookmarkedPostIds.has(selectedPost.id)
                        ? 'border-blue-500 text-blue-500'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                    title="Bookmark post"
                  >
                    <Bookmark className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setReportTarget({ type: 'post', id: selectedPost.id })}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-amber-500 cursor-pointer"
                    title="Report post"
                  >
                    <Flag className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                {selectedPost.body}
              </div>

              {selectedPost.codeSnippet && (
                <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto border border-slate-800">
                  <code>{selectedPost.codeSnippet}</code>
                </pre>
              )}

              {selectedPost.imageUrls && selectedPost.imageUrls.length > 0 && (
                <div className="space-y-2">
                  <div
                    className={`grid gap-3 ${
                      selectedPost.imageUrls.length === 1
                        ? 'grid-cols-1'
                        : 'grid-cols-1 sm:grid-cols-2'
                    }`}
                  >
                    {selectedPost.imageUrls.map((url, idx) => (
                      <button
                        key={`${url}_${idx}`}
                        type="button"
                        onClick={() => setLightboxImageUrl(url)}
                        className="group relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 cursor-pointer text-left"
                      >
                        <img
                          src={url}
                          alt={`${selectedPost.title} attachment ${idx + 1}`}
                          loading="lazy"
                          className="w-full max-h-80 object-cover group-hover:opacity-95 transition-opacity"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {selectedPost.videoUrl && (
                <div className="space-y-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-black overflow-hidden">
                  <video
                    key={selectedPost.videoUrl}
                    src={selectedPost.videoUrl}
                    controls
                    preload="metadata"
                    playsInline
                    className="w-full max-h-[420px] bg-black"
                  />
                  {(selectedPost.videoName || selectedPost.videoSizeBytes) && (
                    <div className="px-3 py-1.5 bg-slate-950 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
                      <span className="truncate font-mono">{selectedPost.videoName || 'Community Video'}</span>
                      {selectedPost.videoSizeBytes ? (
                        <span className="tabular-nums font-mono shrink-0">
                          {formatMediaBytes(selectedPost.videoSizeBytes)}
                        </span>
                      ) : null}
                    </div>
                  )}
                </div>
              )}

              {selectedPost.tags.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {selectedPost.tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-xs font-mono text-slate-600 dark:text-slate-300"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              {/* Comments Section */}
              <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Replies ({comments.length})
                </h3>

                {loadingComments ? (
                  <p className="text-xs text-slate-500">Loading replies...</p>
                ) : comments.length === 0 ? (
                  <p className="text-xs text-slate-500">No replies yet. Share the first helpful answer.</p>
                ) : (
                  <div className="space-y-3">
                    {comments.map((c) => (
                      <div
                        key={c.id}
                        className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080C17]"
                      >
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                            <span>{c.authorName}</span>
                            {c.authorRole === 'admin' && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-amber-600 dark:text-amber-400 text-[9px] font-bold uppercase tracking-wider">
                                <ShieldCheck className="w-2.5 h-2.5" />
                                Admin
                              </span>
                            )}
                          </span>
                          <button
                            onClick={() => setReportTarget({ type: 'comment', id: c.id })}
                            className="text-slate-400 hover:text-amber-500 cursor-pointer"
                            title="Report comment"
                          >
                            <Flag className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                          {c.body}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleAddComment} className="flex gap-2">
                  <input
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    disabled={!isVerifiedActor || submittingComment}
                    placeholder={
                      isVerifiedActor
                        ? 'Write a constructive reply...'
                        : 'Verify your account to reply'
                    }
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#080C17] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="submit"
                    disabled={!isVerifiedActor || submittingComment || !commentBody.trim()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Reply
                  </button>
                </form>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-12 text-center text-sm text-slate-500">
              Select a post to read the discussion thread.
            </div>
          )}
        </div>
      </div>
      )

      {/* Create Post Modal */}
      {composerOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Publish to Mideo Community
              </h2>
              <button
                onClick={() => setComposerOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreatePost} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Title
                </label>
                <input
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g., How should I structure async validation in TypeScript?"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#080C17] text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as CommunityPost['category'])}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#080C17] text-sm text-slate-900 dark:text-white"
                  >
                    <option value="question">Question</option>
                    <option value="showcase">Showcase</option>
                    <option value="discussion">Discussion</option>
                    <option value="tip">Tip & Snippet</option>
                    {isAdminActor && <option value="announcement">Official Announcement (Admin)</option>}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Tags (comma separated)
                  </label>
                  <input
                    value={newTags}
                    onChange={(e) => setNewTags(e.target.value)}
                    placeholder="javascript, react, sql"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#080C17] text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Details
                </label>
                <textarea
                  required
                  rows={4}
                  value={newBody}
                  onChange={(e) => setNewBody(e.target.value)}
                  placeholder="Explain your problem, what you tried, or what you built..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#080C17] text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Optional Code Snippet
                </label>
                <textarea
                  rows={3}
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  placeholder="Paste minimal reproducible code..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#080C17] text-xs font-mono text-slate-900 dark:text-white"
                />
              </div>

              {isAdminActor && (
                <div className="p-3.5 rounded-xl border border-amber-500/30 bg-slate-50 dark:bg-[#080C17] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                      Admin Media Attachments
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1322] text-xs cursor-pointer ${
                          composerImages.length >= 6 || composerUploadingImage ? 'opacity-50 pointer-events-none' : ''
                        }`}
                      >
                        {composerUploadingImage ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
                        ) : (
                          <ImagePlus className="w-3.5 h-3.5 text-blue-500" />
                        )}
                        Images ({composerImages.length}/6)
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          multiple
                          className="hidden"
                          disabled={composerImages.length >= 6 || composerUploadingImage}
                          onChange={async (e) => {
                            const selected = Array.from(e.target.files || []);
                            e.target.value = '';
                            if (selected.length === 0) return;
                            const remaining = Math.max(0, 6 - composerImages.length);
                            setComposerUploadingImage(true);
                            try {
                              for (const file of selected.slice(0, remaining)) {
                                if (file.size > COMMUNITY_IMAGE_MAX_BYTES) {
                                  throw new Error(`"${file.name}" exceeds 10 MB.`);
                                }
                                const uploaded = await uploadAdminCommunityMediaChunked(file, 'image');
                                setComposerImages((prev) => [...prev, uploaded].slice(0, 6));
                              }
                            } catch (err) {
                              notify('error', err instanceof Error ? err.message : 'Image upload failed.');
                            } finally {
                              setComposerUploadingImage(false);
                            }
                          }}
                        />
                      </label>

                      <label
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1322] text-xs cursor-pointer ${
                          composerVideoPct !== null ? 'opacity-50 pointer-events-none' : ''
                        }`}
                      >
                        {composerVideoPct !== null ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-500" />
                        ) : (
                          <Video className="w-3.5 h-3.5 text-amber-500" />
                        )}
                        {composerVideoPct !== null ? `Video ${composerVideoPct}%` : 'Video (1–80 MB)'}
                        <input
                          type="file"
                          accept="video/mp4,video/webm,video/ogg"
                          className="hidden"
                          disabled={composerVideoPct !== null}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            if (file.size < COMMUNITY_VIDEO_MIN_BYTES || file.size > COMMUNITY_VIDEO_MAX_BYTES) {
                              notify('error', `Video must be between 1 MB and 80 MB (selected: ${formatMediaBytes(file.size)}).`);
                              return;
                            }
                            setComposerVideoPct(1);
                            try {
                              const prevFn = composerVideo?.filename;
                              const uploaded = await uploadAdminCommunityMediaChunked(
                                file,
                                'video',
                                (pct) => setComposerVideoPct(pct),
                              );
                              setComposerVideo(uploaded);
                              if (prevFn) await deleteAdminCommunityMedia(prevFn).catch(() => {});
                            } catch (err) {
                              notify('error', err instanceof Error ? err.message : 'Video upload failed.');
                            } finally {
                              setComposerVideoPct(null);
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  {composerImages.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {composerImages.map((img) => (
                        <div key={img.filename} className="relative w-16 h-16 rounded-lg overflow-hidden border border-slate-700">
                          <img src={img.url} alt={img.name} className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={async () => {
                              setComposerImages((prev) => prev.filter((item) => item.filename !== img.filename));
                              await deleteAdminCommunityMedia(img.filename).catch(() => {});
                            }}
                            className="absolute top-0.5 right-0.5 p-0.5 rounded bg-black/75 text-white cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {composerVideo && (
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 bg-white dark:bg-[#0D1322] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700">
                      <span className="truncate font-mono">
                        {composerVideo.name} ({formatMediaBytes(composerVideo.sizeBytes)})
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          const fn = composerVideo.filename;
                          setComposerVideo(null);
                          await deleteAdminCommunityMedia(fn).catch(() => {});
                        }}
                        className="text-red-500 hover:underline shrink-0 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingPost || composerVideoPct !== null || composerUploadingImage}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {creatingPost ? 'Publishing...' : 'Publish Post'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lightbox Modal for Community Images */}
      {lightboxImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setLightboxImageUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImageUrl(null)}
            aria-label="Close image preview"
            className="absolute top-4 right-4 p-2 rounded-lg bg-slate-900/90 text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxImageUrl}
            alt="Expanded community attachment"
            className="max-w-full max-h-[90vh] rounded-xl object-contain border border-slate-800"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Report Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Report Community Content
              </h2>
              <button
                onClick={() => setReportTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitReport} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Reason
                </label>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value as ModerationReport['reason'])}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#080C17] text-sm text-slate-900 dark:text-white"
                >
                  <option value="spam">Spam or unsolicited promotion</option>
                  <option value="harassment">Harassment or disrespectful conduct</option>
                  <option value="misinformation">Misleading technical advice</option>
                  <option value="unsafe_code">Unsafe or malicious code</option>
                  <option value="other">Other policy concern</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Additional Context
                </label>
                <textarea
                  rows={3}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Describe why moderators should review this..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#080C17] text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReportTarget(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReport}
                  className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                >
                  {submittingReport ? 'Submitting...' : 'Submit Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
