import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  CheckCheck,
  HeartHandshake,
  MessageSquare,
  Send,
  Utensils,
} from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { useFoodShare } from '../context/FoodShareContext';
import { auth, db } from '../lib/firebase';
import {
  clampStr,
  generateSafeId,
  getFoodClaimerUids,
  isFoodClaimedByUid,
} from '../lib/format';
import type { FoodMessage, NotificationItem, RoutePath } from '../types';

interface NotificationBellProps {
  onNavigate: (route: RoutePath, param?: string) => void;
  align?: 'left' | 'right';
}

interface FoodThreadSummary {
  key: string;
  donationId: string;
  refCode: string;
  foodName: string;
  donorUid: string;
  receiverUid: string;
  counterpartyUid: string;
  counterpartyName: string;
  roleLabel: 'Donor' | 'Receiver';
  lastMessagePreview: string;
  lastActivityMs: number;
  unreadCount: number;
}

function formatRelativeTime(createdAtMs?: number, locale = 'en-US'): string {
  if (!createdAtMs || createdAtMs <= 0) return 'Just now';
  const diffMs = Math.max(0, Date.now() - createdAtMs);
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(createdAtMs).toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
  });
}

function extractMessageTimestampMs(value: unknown, fallbackMs = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value && typeof value === 'object') {
    const maybeTs = value as { toMillis?: () => number; seconds?: number };
    if (typeof maybeTs.toMillis === 'function') {
      return maybeTs.toMillis();
    }
    if (typeof maybeTs.seconds === 'number') {
      return maybeTs.seconds * 1000;
    }
  }
  return fallbackMs;
}

function formatMessageTime(ms?: number, locale = 'en-US'): string {
  if (!ms || ms <= 0) return 'Sending...';
  const d = new Date(ms);
  const sameDay = d.toDateString() === new Date().toDateString();
  if (sameDay) {
    return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function NotificationBell({ onNavigate, align = 'right' }: NotificationBellProps) {
  const {
    firebaseUser,
    profile,
    foodDonations,
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    currency,
  } = useFoodShare();

  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'alerts' | 'messages'>('alerts');
  const [activeThread, setActiveThread] = useState<FoodThreadSummary | null>(null);
  const [filterDonationId, setFilterDonationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<FoodMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [messageError, setMessageError] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const currentUid = firebaseUser?.uid || '';

  // Reset inline messaging state when signed-in account changes
  useEffect(() => {
    setActiveThread(null);
    setFilterDonationId(null);
    setMessages([]);
    setDraft('');
    setMessageError('');
    setActiveTab('alerts');
  }, [currentUid]);

  // Allow food donation cards to open a specific donor/receiver thread directly inside the bell panel
  useEffect(() => {
    const handleOpenFoodThreadEvent = (e: Event) => {
      const detail = (e as CustomEvent<{
        donationId: string;
        refCode: string;
        foodName: string;
        donorUid: string;
        receiverUid: string;
        counterpartyName: string;
      }>).detail;
      if (
        !currentUid ||
        !detail ||
        !detail.donationId ||
        !detail.donorUid ||
        !detail.receiverUid ||
        detail.donorUid === detail.receiverUid
      ) {
        return;
      }
      if (currentUid !== detail.donorUid && currentUid !== detail.receiverUid) {
        return;
      }
      const isDonor = currentUid === detail.donorUid;
      setFilterDonationId(null);
      setMessages([]);
      setMessageError('');
      setDraft('');
      setActiveTab('messages');
      setActiveThread({
        key: `${detail.donationId}__${detail.receiverUid}`,
        donationId: detail.donationId,
        refCode: detail.refCode || 'FOOD',
        foodName: detail.foodName || 'Food Donation',
        donorUid: detail.donorUid,
        receiverUid: detail.receiverUid,
        counterpartyUid: isDonor ? detail.receiverUid : detail.donorUid,
        counterpartyName: detail.counterpartyName?.trim() || (isDonor ? 'Receiver' : 'Food Donor'),
        roleLabel: isDonor ? 'Receiver' : 'Donor',
        lastMessagePreview: '',
        lastActivityMs: 0,
        unreadCount: 0,
      });
      setOpen(true);
      const rect = containerRef.current?.getBoundingClientRect();
      if (rect && (rect.top < 0 || rect.bottom > window.innerHeight)) {
        containerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };
    window.addEventListener('foodshare:open-food-thread', handleOpenFoodThreadEvent);
    return () => {
      window.removeEventListener('foodshare:open-food-thread', handleOpenFoodThreadEvent);
    };
  }, [currentUid]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeThread) {
          setActiveThread(null);
        } else {
          setOpen(false);
        }
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open, activeThread]);

  // Build food-only conversation list from already-loaded foodDonations + notifications (zero extra Firestore reads)
  const foodThreads = useMemo<FoodThreadSummary[]>(() => {
    if (!currentUid) return [];

    const threadMap = new Map<string, FoodThreadSummary>();
    const foodById = new Map(
      foodDonations.filter((f) => !f.isSample).map((f) => [f.id, f])
    );

    const foodNotifications = notifications.filter(
      (n) => !n.isSample && n.category === 'food'
    );

    const latestMsgByKey = new Map<string, NotificationItem>();
    const latestClaimByDonation = new Map<string, NotificationItem>();

    for (const n of foodNotifications) {
      if (n.type === 'food_claimed' && n.refId) {
        const existing = latestClaimByDonation.get(n.refId);
        if (!existing || (n.createdAtMs || 0) >= (existing.createdAtMs || 0)) {
          latestClaimByDonation.set(n.refId, n);
        }
      }
      if (n.type === 'food_message' && n.refId && n.senderUid) {
        const food = foodById.get(n.refId);
        const receiverUid =
          food && food.ownerId === currentUid ? n.senderUid : currentUid;
        const key = `${n.refId}__${receiverUid}`;
        const existing = latestMsgByKey.get(key);
        if (!existing || (n.createdAtMs || 0) >= (existing.createdAtMs || 0)) {
          latestMsgByKey.set(key, n);
        }
      }
    }

    const unreadByKey = new Map<string, number>();
    for (const n of foodNotifications) {
      if (n.type !== 'food_message' || n.read || !n.refId || !n.senderUid) continue;
      const food = foodById.get(n.refId);
      const receiverUid =
        food && food.ownerId === currentUid ? n.senderUid : currentUid;
      const key = `${n.refId}__${receiverUid}`;
      unreadByKey.set(key, (unreadByKey.get(key) || 0) + 1);
    }

    for (const food of foodById.values()) {
      if (food.ownerId === currentUid) {
        const claimers = getFoodClaimerUids(food).filter((uid) => uid !== currentUid);
        claimers.forEach((receiverUid, idx) => {
          const key = `${food.id}__${receiverUid}`;
          const latestMsg = latestMsgByKey.get(key);
          const latestClaim = latestClaimByDonation.get(food.id);
          let receiverName = latestMsg?.actorName?.trim() || '';
          if (!receiverName && food.claimedByUid === receiverUid && food.claimedByOrg?.trim()) {
            receiverName = food.claimedByOrg.trim();
          }
          if (!receiverName && claimers.length === 1) {
            receiverName = latestClaim?.actorName?.trim() || food.claimedByOrg?.trim() || '';
          }
          if (!receiverName) {
            receiverName = claimers.length > 1 ? `Receiver ${idx + 1}` : 'Receiver';
          }
          const lastActivityMs = Math.max(
            latestMsg?.createdAtMs || 0,
            latestClaim?.createdAtMs || 0
          );
          threadMap.set(key, {
            key,
            donationId: food.id,
            refCode: food.refCode || 'FOOD',
            foodName: food.foodName || 'Food Donation',
            donorUid: food.ownerId,
            receiverUid,
            counterpartyUid: receiverUid,
            counterpartyName: receiverName,
            roleLabel: 'Receiver',
            lastMessagePreview: latestMsg?.message || 'Tap to message this receiver',
            lastActivityMs,
            unreadCount: unreadByKey.get(key) || 0,
          });
        });
      } else if (isFoodClaimedByUid(food, currentUid)) {
        const key = `${food.id}__${currentUid}`;
        const latestMsg = latestMsgByKey.get(key);
        threadMap.set(key, {
          key,
          donationId: food.id,
          refCode: food.refCode || 'FOOD',
          foodName: food.foodName || 'Food Donation',
          donorUid: food.ownerId,
          receiverUid: currentUid,
          counterpartyUid: food.ownerId,
          counterpartyName: food.donorDisplayName?.trim() || 'Food Donor',
          roleLabel: 'Donor',
          lastMessagePreview: latestMsg?.message || 'Tap to message the donor',
          lastActivityMs: latestMsg?.createdAtMs || 0,
          unreadCount: unreadByKey.get(key) || 0,
        });
      }
    }

    // Fallback: include food_message notifications if the donation doc hasn't finished loading yet
    for (const n of foodNotifications) {
      if (n.type !== 'food_message' || !n.refId || !n.senderUid || n.senderUid === currentUid) {
        continue;
      }
      const food = foodById.get(n.refId);
      if (food) continue; // Already handled above
      const key = `${n.refId}__${n.senderUid}`;
      if (threadMap.has(key)) continue;
      const cleanFoodTitle = n.title.replace(/^New message:\s*/i, '').trim() || 'Food Donation';
      threadMap.set(key, {
        key,
        donationId: n.refId,
        refCode: n.refCode || 'FOOD',
        foodName: cleanFoodTitle,
        donorUid: currentUid,
        receiverUid: n.senderUid,
        counterpartyUid: n.senderUid,
        counterpartyName: n.actorName?.trim() || 'FoodShare Member',
        roleLabel: 'Receiver',
        lastMessagePreview: n.message || 'Tap to open conversation',
        lastActivityMs: n.createdAtMs || 0,
        unreadCount: unreadByKey.get(key) || 0,
      });
    }

    return Array.from(threadMap.values()).sort((a, b) => {
      if (a.unreadCount > 0 && b.unreadCount === 0) return -1;
      if (b.unreadCount > 0 && a.unreadCount === 0) return 1;
      return b.lastActivityMs - a.lastActivityMs;
    });
  }, [currentUid, foodDonations, notifications]);

  const unreadFoodMessageCount = useMemo(
    () =>
      notifications.filter(
        (n) => !n.isSample && n.category === 'food' && n.type === 'food_message' && !n.read
      ).length,
    [notifications]
  );

  const visibleThreads = useMemo(() => {
    if (!filterDonationId) return foodThreads;
    return foodThreads.filter((t) => t.donationId === filterDonationId);
  }, [foodThreads, filterDonationId]);

  // Attach real-time Firestore listener strictly while a food conversation is open inside the bell panel
  useEffect(() => {
    if (!open || activeTab !== 'messages' || !activeThread || !currentUid) {
      return;
    }

    setLoadingMessages(true);
    setMessageError('');

    const msgQuery = query(
      collection(
        db,
        'foodDonations',
        activeThread.donationId,
        'threads',
        activeThread.receiverUid,
        'messages'
      ),
      orderBy('createdAt', 'asc'),
      limit(100)
    );

    const unsub = onSnapshot(
      msgQuery,
      (snap) => {
        const rows: FoodMessage[] = snap.docs.map((d) => {
          const raw = d.data() as Omit<FoodMessage, 'id'>;
          return {
            ...raw,
            id: d.id,
            createdAtMs: extractMessageTimestampMs(
              raw.createdAt,
              d.metadata?.hasPendingWrites ? Date.now() : 0
            ),
          };
        });
        setMessages(rows);
        setLoadingMessages(false);
      },
      (err) => {
        console.error('Could not load food messages:', err);
        setLoadingMessages(false);
        const code = (err as { code?: string })?.code;
        if (code === 'permission-denied') {
          setMessageError('Unable to access this food conversation. Please refresh and try again.');
        } else if (code === 'resource-exhausted') {
          setMessageError('Message service is temporarily busy. Please try again shortly.');
        } else {
          setMessageError('Could not load messages right now. Please try again.');
        }
      }
    );

    return () => {
      unsub();
    };
  }, [open, activeTab, activeThread, currentUid]);

  // Mark unread food_message notifications for the open thread as read automatically
  useEffect(() => {
    if (!open || activeTab !== 'messages' || !activeThread || !currentUid) return;
    const toMark = notifications.filter(
      (n) =>
        !n.isSample &&
        n.category === 'food' &&
        n.type === 'food_message' &&
        !n.read &&
        n.refId === activeThread.donationId &&
        n.senderUid === activeThread.counterpartyUid
    );
    for (const item of toMark) {
      void markNotificationRead(item.id);
    }
  }, [open, activeTab, activeThread, currentUid, notifications, markNotificationRead]);

  // Auto-scroll to newest message
  useEffect(() => {
    if (!open || activeTab !== 'messages' || !activeThread) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, open, activeTab, activeThread]);

  const openThreadByInfo = (thread: FoodThreadSummary) => {
    setFilterDonationId(null);
    setActiveTab('messages');
    setMessages([]);
    setMessageError('');
    setDraft('');
    setActiveThread(thread);
  };

  const handleMessageFromClaimAlert = (item: NotificationItem) => {
    if (item.category !== 'food' || !item.refId) return;
    void markNotificationRead(item.id);
    const matching = foodThreads.filter((t) => t.donationId === item.refId);
    if (matching.length === 1) {
      openThreadByInfo(matching[0]);
      return;
    }
    setActiveThread(null);
    setFilterDonationId(matching.length > 1 ? item.refId : null);
    setActiveTab('messages');
  };

  const handleOpenNotification = (item: NotificationItem) => {
    void markNotificationRead(item.id);

    // Food messaging notification opens the exact private conversation inline inside the bell
    if (item.category === 'food' && item.type === 'food_message' && item.refId) {
      const targetFood = foodDonations.find((f) => !f.isSample && f.id === item.refId);
      const receiverUid =
        targetFood && targetFood.ownerId === currentUid
          ? item.senderUid || ''
          : targetFood
          ? currentUid
          : item.senderUid || currentUid;

      const found = foodThreads.find(
        (t) =>
          t.donationId === item.refId &&
          (t.receiverUid === receiverUid || t.counterpartyUid === item.senderUid)
      );

      if (found) {
        openThreadByInfo(found);
        return;
      }

      if (item.senderUid && item.senderUid !== currentUid) {
        const cleanFoodTitle =
          item.title.replace(/^New message:\s*/i, '').trim() || 'Food Donation';
        const isDonor = targetFood ? targetFood.ownerId === currentUid : true;
        openThreadByInfo({
          key: `${item.refId}__${isDonor ? item.senderUid : currentUid}`,
          donationId: item.refId,
          refCode: item.refCode || 'FOOD',
          foodName: targetFood?.foodName || cleanFoodTitle,
          donorUid: targetFood?.ownerId || (isDonor ? currentUid : item.senderUid),
          receiverUid: isDonor ? item.senderUid : currentUid,
          counterpartyUid: item.senderUid,
          counterpartyName: item.actorName || 'FoodShare Member',
          roleLabel: isDonor ? 'Receiver' : 'Donor',
          lastMessagePreview: item.message,
          lastActivityMs: item.createdAtMs || 0,
          unreadCount: 0,
        });
        return;
      }

      setActiveTab('messages');
      setActiveThread(null);
      setFilterDonationId(null);
      return;
    }

    setOpen(false);
    if (item.category === 'food') {
      if (item.type === 'food_claimed' || item.type === 'food_collected') {
        onNavigate('activities');
      } else {
        onNavigate('available-food');
      }
    } else {
      onNavigate('activities');
    }
  };

  const handleSendMessage = async () => {
    const activeUser = auth.currentUser || firebaseUser;
    if (!activeUser || !activeThread || sending) return;

    const trimmed = draft.trim();
    if (!trimmed) return;
    if (trimmed.length > 1000) {
      setMessageError('Messages must be 1,000 characters or fewer.');
      return;
    }

    const recipientUid =
      activeUser.uid === activeThread.donorUid
        ? activeThread.receiverUid
        : activeThread.donorUid;

    if (!recipientUid || recipientUid === activeUser.uid) {
      setMessageError('Could not determine the recipient for this conversation.');
      return;
    }

    setSending(true);
    setMessageError('');

    const msgId = generateSafeId('msg');
    const notifId = generateSafeId('notif');
    const senderName = clampStr(
      profile?.name || activeUser.displayName || 'FoodShare Member',
      120
    );
    const refCode = clampStr(activeThread.refCode || 'FOOD', 40);
    const foodName = clampStr(activeThread.foodName || 'Food Donation', 160);

    try {
      const batch = writeBatch(db);
      const msgRef = doc(
        db,
        'foodDonations',
        activeThread.donationId,
        'threads',
        activeThread.receiverUid,
        'messages',
        msgId
      );
      const notifRef = doc(db, 'notifications', notifId);

      batch.set(msgRef, {
        id: msgId,
        donationId: activeThread.donationId,
        refCode,
        foodName,
        donorUid: activeThread.donorUid,
        receiverUid: activeThread.receiverUid,
        senderUid: activeUser.uid,
        senderName,
        recipientUid,
        text: trimmed,
        createdAt: serverTimestamp(),
      });

      batch.set(notifRef, {
        id: notifId,
        recipientUid,
        actorName: senderName,
        category: 'food',
        type: 'food_message',
        title: clampStr(`New message: ${foodName}`, 160),
        message: clampStr(`${senderName}: ${trimmed}`, 400),
        refId: activeThread.donationId,
        refCode,
        senderUid: activeUser.uid,
        read: false,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      setDraft('');
    } catch (err) {
      console.error('Could not send food message:', err);
      const code = (err as { code?: string })?.code;
      if (code === 'permission-denied') {
        setMessageError(
          'Unable to send message. Ensure you are signed in with a verified account participating in this food donation.'
        );
      } else if (code === 'resource-exhausted') {
        setMessageError('Message service is temporarily busy. Please try again shortly.');
      } else {
        setMessageError('Failed to send message. Please try again.');
      }
    } finally {
      setSending(false);
    }
  };

  const handleDraftKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSendMessage();
    }
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Notifications${unreadNotificationCount > 0 ? ` (${unreadNotificationCount} unread)` : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="relative inline-flex items-center justify-center w-9 h-9 rounded-full text-[#0B2545] hover:bg-[#E1F0FE] transition-colors cursor-pointer"
      >
        <Bell className="w-5 h-5" aria-hidden="true" />
        {unreadNotificationCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-bold flex items-center justify-center tabular-nums leading-none shadow-sm">
            {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications and food messages"
          className={`absolute ${
            align === 'left' ? 'left-0' : 'right-0'
          } mt-2 w-80 sm:w-96 max-w-[calc(100vw-2rem)] rounded-xl border border-[#B9D0EC] bg-white shadow-xl z-50 overflow-hidden flex flex-col`}
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-[#B9D0EC] bg-[#F0F7FF] flex items-center justify-between gap-2">
            {activeTab === 'messages' && activeThread ? (
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveThread(null);
                    setMessageError('');
                  }}
                  aria-label="Back to food conversations"
                  className="inline-flex items-center justify-center w-7 h-7 rounded-md text-[#0B2545] hover:bg-[#DCEBFA] transition-colors cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#0B2545] truncate leading-tight">
                    {activeThread.counterpartyName}
                  </p>
                  <p className="text-[11px] text-[#4A6587] truncate leading-tight">
                    {activeThread.foodName} · {activeThread.refCode}
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-[#0B2545]">Notifications</h2>
                  {unreadNotificationCount > 0 && (
                    <span className="text-[11px] font-semibold text-[#0B2545] bg-[#E1F0FE] px-2 py-0.5 rounded-full tabular-nums">
                      {unreadNotificationCount} new
                    </span>
                  )}
                </div>
                {activeTab === 'alerts' && unreadNotificationCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void markAllNotificationsRead()}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B2545] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    Mark all read
                  </button>
                )}
              </>
            )}
          </div>

          {/* Alerts / Food Messages Tab Switcher (hidden while inside an active chat) */}
          {!(activeTab === 'messages' && activeThread) && (
            <div className="grid grid-cols-2 border-b border-[#B9D0EC] bg-white">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('alerts');
                  setFilterDonationId(null);
                }}
                className={`py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                  activeTab === 'alerts'
                    ? 'border-[#0F62FE] text-[#0B2545] bg-[#F8FBFF]'
                    : 'border-transparent text-[#647C99] hover:text-[#0B2545]'
                }`}
              >
                <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                Alerts
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('messages');
                  setActiveThread(null);
                }}
                className={`py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                  activeTab === 'messages'
                    ? 'border-[#0F62FE] text-[#0B2545] bg-[#F8FBFF]'
                    : 'border-transparent text-[#647C99] hover:text-[#0B2545]'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                Messages
                {unreadFoodMessageCount > 0 && (
                  <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-[#0F62FE] text-white text-[10px] font-bold flex items-center justify-center tabular-nums leading-none">
                    {unreadFoodMessageCount > 99 ? '99+' : unreadFoodMessageCount}
                  </span>
                )}
              </button>
            </div>
          )}

          {/* Signed-out prompt */}
          {!firebaseUser && notifications.length === 0 ? (
            <div className="p-6 text-center flex flex-col items-center gap-3">
              <Bell className="w-6 h-6 text-[#647C99]" aria-hidden="true" />
              <p className="text-xs text-[#0B2545] leading-relaxed">
                Sign in to receive real-time notifications and message food donors or receivers for claimed food donations.
              </p>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onNavigate('login');
                }}
                className="px-4 py-2 rounded-lg bg-[#0F62FE] text-white text-xs font-semibold hover:bg-[#0A4EC4] cursor-pointer"
              >
                Sign In
              </button>
            </div>
          ) : activeTab === 'alerts' ? (
            notifications.length === 0 ? (
              <div className="p-6 text-center flex flex-col items-center gap-2">
                <Bell className="w-6 h-6 text-[#647C99]" aria-hidden="true" />
                <p className="text-sm font-semibold text-[#0B2545]">No notifications yet</p>
                <p className="text-xs text-[#4A6587] leading-relaxed">
                  Alerts appear here whenever someone claims your food, sends a food message, or updates your medical fund request.
                </p>
              </div>
            ) : (
              <ul className="max-h-96 overflow-y-auto divide-y divide-[#F0F7FF]">
                {notifications.map((item) => {
                  const isFood = item.category === 'food';
                  const isFoodMessage = isFood && item.type === 'food_message';
                  const canMessageFromClaim =
                    isFood &&
                    !item.isSample &&
                    item.type === 'food_claimed' &&
                    foodThreads.some((t) => t.donationId === item.refId);

                  return (
                    <li key={item.id}>
                      <div
                        className={`px-4 py-3 flex items-start gap-3 transition-colors ${
                          item.read
                            ? 'bg-white hover:bg-[#ECF4FF]'
                            : isFood
                            ? 'bg-[#F0F7FF]/45 hover:bg-[#ECF4FF]/80'
                            : 'bg-[#F0F7FF]/55 hover:bg-[#ECF4FF]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleOpenNotification(item)}
                          className="flex items-start gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                              isFood
                                ? 'bg-[#F0F7FF] text-[#0B2545]'
                                : 'bg-[#F0F7FF] text-[#F42E79]'
                            }`}
                          >
                            {isFoodMessage ? (
                              <MessageSquare className="w-4 h-4 text-[#0F62FE]" aria-hidden="true" />
                            ) : isFood ? (
                              <Utensils className="w-4 h-4" aria-hidden="true" />
                            ) : (
                              <HeartHandshake className="w-4 h-4" aria-hidden="true" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                            <div className="flex items-start justify-between gap-2">
                              <p
                                className={`text-xs leading-snug ${
                                  item.read
                                    ? 'font-medium text-[#0B2545]'
                                    : 'font-bold text-[#0B2545]'
                                }`}
                              >
                                {item.title}
                              </p>
                              {!item.read && (
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 mt-1 ${
                                    isFood ? 'bg-[#0F62FE]' : 'bg-[#F42E79]'
                                  }`}
                                  aria-hidden="true"
                                />
                              )}
                            </div>
                            <p className="text-xs text-[#0B2545] leading-relaxed break-words">
                              {item.message}
                            </p>
                            <p className="text-[11px] text-[#4A6587] tabular-nums mt-0.5">
                              {formatRelativeTime(item.createdAtMs, currency.locale)}
                              {item.refCode ? ` · ${item.refCode}` : ''}
                            </p>
                          </div>
                        </button>
                        {canMessageFromClaim && (
                          <button
                            type="button"
                            onClick={() => handleMessageFromClaimAlert(item)}
                            className="shrink-0 self-center inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#B9D0EC] bg-white text-[11px] font-semibold text-[#0F62FE] hover:bg-[#F0F7FF] cursor-pointer"
                          >
                            <MessageSquare className="w-3 h-3" aria-hidden="true" />
                            Message
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )
          ) : activeThread ? (
            /* Active 1-to-1 food conversation view */
            <div className="flex flex-col h-96">
              <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5 bg-[#F8FBFF]">
                {loadingMessages ? (
                  <p className="text-xs text-[#647C99] text-center py-8">Loading messages...</p>
                ) : messages.length === 0 ? (
                  <div className="text-center py-8 px-4 flex flex-col items-center gap-2">
                    <MessageSquare className="w-5 h-5 text-[#647C99]" aria-hidden="true" />
                    <p className="text-xs font-semibold text-[#0B2545]">
                      Start coordinating pickup
                    </p>
                    <p className="text-[11px] text-[#4A6587] leading-relaxed">
                      Send a private message to {activeThread.counterpartyName} about {activeThread.foodName}.
                    </p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderUid === currentUid;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[82%] rounded-lg px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap break-words ${
                            isMine
                              ? 'bg-[#0F62FE] text-white'
                              : 'bg-white text-[#0B2545] border border-[#D4E2F4]'
                          }`}
                        >
                          {!isMine && (
                            <p className="text-[10px] font-semibold text-[#4A6587] mb-0.5">
                              {msg.senderName}
                            </p>
                          )}
                          <p>{msg.text}</p>
                        </div>
                        <span className="text-[10px] text-[#647C99] mt-0.5 px-1 tabular-nums">
                          {formatMessageTime(msg.createdAtMs, currency.locale)}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {messageError && (
                <div className="px-3 py-2 bg-[#FEF2F2] border-t border-[#FECACA] text-[11px] text-[#991B1B]">
                  {messageError}
                </div>
              )}

              <div className="p-2.5 border-t border-[#B9D0EC] bg-white">
                <div className="flex items-end gap-2">
                  <textarea
                    rows={1}
                    maxLength={1000}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={handleDraftKeyDown}
                    placeholder="Write a message about this food pickup..."
                    aria-label="Message text"
                    className="flex-1 resize-none max-h-24 rounded-lg border border-[#B9D0EC] bg-[#F8FBFF] px-3 py-2 text-xs text-[#0B2545] placeholder:text-[#647C99] focus:outline-none focus:ring-2 focus:ring-[#0F62FE]/30 focus:border-[#0F62FE]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSendMessage()}
                    disabled={sending || !draft.trim()}
                    aria-label="Send message"
                    className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#0F62FE] text-white hover:bg-[#0A4EC4] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
                  >
                    <Send className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
                {draft.length >= 900 && (
                  <p className="text-[10px] text-[#647C99] text-right mt-1 tabular-nums">
                    {draft.length}/1000
                  </p>
                )}
              </div>
            </div>
          ) : (
            /* Food conversations list */
            <div className="flex flex-col">
              {filterDonationId && (
                <div className="px-4 py-2 bg-[#F8FBFF] border-b border-[#D4E2F4] flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#4A6587]">
                    Showing receivers for this donation
                  </span>
                  <button
                    type="button"
                    onClick={() => setFilterDonationId(null)}
                    className="text-[11px] font-semibold text-[#0F62FE] hover:underline cursor-pointer"
                  >
                    Show all
                  </button>
                </div>
              )}

              {visibleThreads.length === 0 ? (
                <div className="p-6 text-center flex flex-col items-center gap-2">
                  <MessageSquare className="w-6 h-6 text-[#647C99]" aria-hidden="true" />
                  <p className="text-sm font-semibold text-[#0B2545]">No food conversations yet</p>
                  <p className="text-xs text-[#4A6587] leading-relaxed">
                    Private messaging opens here once a food donation is claimed. Each receiver has a separate thread with the donor. Messaging is available for food donations only, not fund requests.
                  </p>
                </div>
              ) : (
                <ul className="max-h-96 overflow-y-auto divide-y divide-[#F0F7FF]">
                  {visibleThreads.map((thread) => (
                    <li key={thread.key}>
                      <button
                        type="button"
                        onClick={() => openThreadByInfo(thread)}
                        className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                          thread.unreadCount > 0
                            ? 'bg-[#F0F7FF]/60 hover:bg-[#ECF4FF]'
                            : 'bg-white hover:bg-[#ECF4FF]'
                        }`}
                      >
                        <div className="w-8 h-8 rounded-lg bg-[#F0F7FF] text-[#0B2545] flex items-center justify-center shrink-0 mt-0.5">
                          <Utensils className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <p
                              className={`text-xs truncate ${
                                thread.unreadCount > 0
                                  ? 'font-bold text-[#0B2545]'
                                  : 'font-semibold text-[#0B2545]'
                              }`}
                            >
                              {thread.counterpartyName}
                            </p>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {thread.lastActivityMs > 0 && (
                                <span className="text-[10px] text-[#647C99] tabular-nums">
                                  {formatRelativeTime(thread.lastActivityMs, currency.locale)}
                                </span>
                              )}
                              {thread.unreadCount > 0 && (
                                <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-[#0F62FE] text-white text-[10px] font-bold flex items-center justify-center tabular-nums leading-none">
                                  {thread.unreadCount}
                                </span>
                              )}
                            </div>
                          </div>
                          <p className="text-[11px] font-medium text-[#4A6587] truncate">
                            {thread.foodName} · {thread.refCode} · {thread.roleLabel}
                          </p>
                          <p className="text-xs text-[#647C99] truncate">
                            {thread.lastMessagePreview}
                          </p>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Footer (hidden inside active chat view for cleaner height) */}
          {!(activeTab === 'messages' && activeThread) && (
            <div className="px-4 py-2.5 border-t border-[#B9D0EC] bg-[#F0F7FF] flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#647C99]">
                {activeTab === 'messages' ? 'Food donations only' : ''}
              </span>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onNavigate('activities');
                }}
                className="text-xs font-semibold text-[#0B2545] hover:underline cursor-pointer"
              >
                View all activity history
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
