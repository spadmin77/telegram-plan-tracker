import { normalizeInviteCode } from './permissions.mjs';

const NOTIFY_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes cooldown

function isNumericTelegramId(id) {
  return typeof id === 'string' && /^\d+$/.test(id);
}

function formatUserLabel(user) {
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() || 'User';
  const handle = user?.username ? ` (@${user.username})` : '';
  return `${name}${handle}\nID: ${user?.telegramId || ''}`;
}

export function createBotService({
  botToken,
  botUsername,
  miniAppShortName = '',
  webAppUrl,
  superadminIds,
  getDb,
  upsertTelegramUser,
  setCreatorStatus,
  requestJoinByInviteCode,
  setPlanMemberStatus,
  persist,
  fetchImpl = fetch,
}) {
  const enabled = Boolean(botToken);
  const cleanBotUsername = String(botUsername || '').trim().replace(/^@/, '');
  const cleanShortName = String(miniAppShortName || '').trim().replace(/^\/+|\/+$/g, '');
  const cleanUrl = String(webAppUrl || '').trim().replace(/\/+$/, '');
  const isPlaceholderUrl = !cleanUrl || /example\.com/i.test(cleanUrl);
  const hasHttpsWebApp = Boolean(
    cleanUrl && cleanUrl.startsWith('https://') && !isPlaceholderUrl
  );
  const apiBase = enabled ? `https://api.telegram.org/bot${botToken}` : '';
  let stopped = false;

  async function tgCall(method, payload = {}) {
    if (!enabled) return null;
    const res = await fetchImpl(`${apiBase}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!data.ok) {
      throw new Error(`Telegram API ${method} failed: ${data.description || res.statusText}`);
    }
    return data.result;
  }

  function isGlobalSuperadminId(db, telegramId) {
    const id = String(telegramId);
    if (superadminIds.has(id)) return true;
    const actor = db.users.find((u) => u.telegramId === id);
    return Boolean(actor?.isSuperadmin);
  }

  function getGlobalSuperadminChatIds(db) {
    const ids = new Set();
    for (const id of superadminIds) {
      if (isNumericTelegramId(id)) ids.add(id);
    }
    for (const u of db.users) {
      if (u.isSuperadmin && isNumericTelegramId(u.telegramId)) ids.add(u.telegramId);
    }
    return [...ids];
  }

  function isPlanApproverId(db, planId, telegramId) {
    const id = String(telegramId);
    return db.memberships.some(
      (m) =>
        m.planId === planId &&
        m.userId === id &&
        m.status === 'approved' &&
        (m.role === 'owner' || m.role === 'admin')
    );
  }

  function getPlanApproverChatIds(db, planId) {
    const ids = new Set();
    for (const m of db.memberships) {
      if (
        m.planId === planId &&
        m.status === 'approved' &&
        (m.role === 'owner' || m.role === 'admin') &&
        isNumericTelegramId(m.userId)
      ) {
        ids.add(m.userId);
      }
    }
    return [...ids];
  }

  function buildCreatorKeyboard(targetUserId) {
    return {
      inline_keyboard: [
        [
          { text: '✅ Approve Creator', callback_data: `creator:app:${targetUserId}` },
          { text: '🚫 Deny', callback_data: `creator:rev:${targetUserId}` },
        ],
      ],
    };
  }

  function buildPlanJoinKeyboard(planId, targetUserId) {
    return {
      inline_keyboard: [
        [
          { text: '✅ Approve Member', callback_data: `pjoin:app:${planId}:${targetUserId}` },
          { text: '🚫 Reject', callback_data: `pjoin:blk:${planId}:${targetUserId}` },
        ],
      ],
    };
  }

  function buildOpenAppKeyboard() {
    if (!hasHttpsWebApp) return undefined;
    return {
      keyboard: [
        [
          {
            text: 'Open Plan App',
            web_app: { url: cleanUrl },
          },
        ],
      ],
      resize_keyboard: true,
      is_persistent: true,
    };
  }

  function buildDeepLink(inviteCode) {
    if (!cleanBotUsername || !inviteCode) return '';
    return `https://t.me/${cleanBotUsername}?start=join_${inviteCode}`;
  }

  function buildMiniAppDirectLink(inviteCode = '') {
    if (!cleanBotUsername) return cleanUrl;
    const base = cleanShortName
      ? `https://t.me/${cleanBotUsername}/${cleanShortName}`
      : `https://t.me/${cleanBotUsername}`;
    return inviteCode ? `${base}?startapp=join_${inviteCode}` : `${base}?startapp=open`;
  }

  function buildAddToGroupLink() {
    if (!cleanBotUsername) return '';
    return `https://t.me/${cleanBotUsername}?startgroup=true`;
  }

  async function postPlanCardToChat(chatId, plan) {
    if (!enabled || !chatId || !plan) return false;
    const directUrl = buildMiniAppDirectLink(plan.inviteCode);
    const text = plan.teamName || 'Plan Tracker';
    const reply_markup = directUrl
      ? { inline_keyboard: [[{ text: 'Open Plan', url: directUrl }]] }
      : undefined;

    // If a launcher message already exists in this chat, silently edit it in place
    if (plan.linkedChatId === String(chatId) && plan.linkedMessageId) {
      try {
        await tgCall('editMessageText', {
          chat_id: chatId,
          message_id: plan.linkedMessageId,
          text,
          ...(reply_markup ? { reply_markup } : {}),
        });
        return true;
      } catch (err) {
        // Ignore "message is not modified" error; otherwise fall through to send a fresh one
        if (/not modified/i.test(err?.message || '')) return true;
      }
    }

    try {
      const sent = await tgCall('sendMessage', {
        chat_id: chatId,
        text,
        disable_notification: true,
        ...(reply_markup ? { reply_markup } : {}),
      });
      if (sent?.message_id) {
        plan.linkedMessageId = sent.message_id;
        await tgCall('pinChatMessage', {
          chat_id: chatId,
          message_id: sent.message_id,
          disable_notification: true,
        }).catch(() => {});
      }
      return true;
    } catch (err) {
      console.error(`Failed to post plan launcher to chat ${chatId}:`, err.message);
      return false;
    }
  }

  async function notifyLinkedChatMemberJoined() {
    // Intentionally silent: bot only maintains the single minimal pinned launcher button.
    return false;
  }

  async function notifySuperadminsOfCreatorRequest(db, user, force = false) {
    if (!enabled || !user || user.creatorStatus !== 'pending') return false;
    const now = Date.now();
    if (!force && user.lastCreatorNotifiedAt && now - user.lastCreatorNotifiedAt < NOTIFY_COOLDOWN_MS) {
      return false;
    }

    const recipients = getGlobalSuperadminChatIds(db).filter((id) => id !== user.telegramId);
    if (recipients.length === 0) return false;

    user.lastCreatorNotifiedAt = now;
    await persist(db);

    const text =
      `📋 New Plan Creator Request\n\n` +
      `${formatUserLabel(user)}\n\n` +
      `Approve once to let this subscriber create and manage their own plan(s).`;

    for (const chatId of recipients) {
      try {
        await tgCall('sendMessage', {
          chat_id: chatId,
          text,
          reply_markup: buildCreatorKeyboard(user.telegramId),
        });
      } catch (err) {
        console.error(`Failed to notify superadmin ${chatId}:`, err.message);
      }
    }
    return true;
  }

  async function notifyUserCreatorStatusChanged(user) {
    if (!enabled || !user || !isNumericTelegramId(user.telegramId)) return;
    try {
      if (user.creatorStatus === 'approved') {
        const payload = {
          chat_id: user.telegramId,
          text:
            '✅ You are now approved as a Plan Creator!\n\n' +
            'Open the app to create your own plan(s), upload Excel/CSV templates, and invite members with your private invite code.',
        };
        if (hasHttpsWebApp) {
          payload.reply_markup = {
            inline_keyboard: [[{ text: 'Open Plan App', web_app: { url: cleanUrl } }]],
          };
        }
        await tgCall('sendMessage', payload);
      } else if (user.creatorStatus === 'revoked') {
        await tgCall('sendMessage', {
          chat_id: user.telegramId,
          text: '🚫 Your request to create new plans was declined or revoked by the app owner.',
        });
      }
    } catch (err) {
      console.error(`Failed to notify user ${user.telegramId}:`, err.message);
    }
  }

  async function notifyPlanApproversOfJoinRequest(db, plan, user, membership, force = false) {
    if (!enabled || !plan || !user || !membership || membership.status !== 'pending') return false;
    const now = Date.now();
    if (!force && membership.lastNotifiedAt && now - membership.lastNotifiedAt < NOTIFY_COOLDOWN_MS) {
      return false;
    }

    const recipients = getPlanApproverChatIds(db, plan.id).filter((id) => id !== user.telegramId);
    if (recipients.length === 0) return false;

    membership.lastNotifiedAt = now;
    await persist(db);

    const text =
      `👥 Join Request — ${plan.teamName}\n\n` +
      `${formatUserLabel(user)}\n\n` +
      `Approve as Member (uses your plan's default permissions) or Reject.`;

    for (const chatId of recipients) {
      try {
        await tgCall('sendMessage', {
          chat_id: chatId,
          text,
          reply_markup: buildPlanJoinKeyboard(plan.id, user.telegramId),
        });
      } catch (err) {
        console.error(`Failed to notify plan approver ${chatId}:`, err.message);
      }
    }
    return true;
  }

  async function sendPrivateAnnouncementToUser(plan, userId, text, prefix = '') {
    if (!enabled || !plan || !text || !isNumericTelegramId(String(userId))) return false;
    const body = prefix ? `${prefix}\n\n${text}` : text;
    const payload = {
      chat_id: String(userId),
      text: body.slice(0, 4000),
    };
    if (hasHttpsWebApp) {
      payload.reply_markup = {
        inline_keyboard: [[{ text: 'Open Plan App', web_app: { url: cleanUrl } }]],
      };
    }
    try {
      await tgCall('sendMessage', payload);
      return true;
    } catch (err) {
      console.error(`Failed to DM user ${userId}:`, err.message);
      return false;
    }
  }

  async function broadcastPrivateToPlanMembers(db, plan, text, prefix = '') {
    if (!enabled || !plan || !text) return { sent: 0, total: 0 };
    const recipients = db.memberships
      .filter((m) => m.planId === plan.id && m.status === 'approved' && isNumericTelegramId(m.userId))
      .map((m) => m.userId);
    const unique = [...new Set(recipients)];
    let sent = 0;
    const BATCH_SIZE = 10;
    for (let i = 0; i < unique.length; i += BATCH_SIZE) {
      const batch = unique.slice(i, i + BATCH_SIZE);
      const results = await Promise.allSettled(
        batch.map((userId) => sendPrivateAnnouncementToUser(plan, userId, text, prefix))
      );
      for (const r of results) {
        if (r.status === 'fulfilled' && r.value) sent++;
      }
    }
    return { sent, total: unique.length };
  }

  async function notifyUserMembershipChanged(plan, membership) {
    if (!enabled || !plan || !membership || !isNumericTelegramId(membership.userId)) return;
    try {
      if (membership.status === 'approved') {
        // Upon first-time approval, only DM if there is a custom/urgent announcement set on the plan
        const customText = String(plan.urgentAnnouncement || '').trim();
        if (customText) {
          await sendPrivateAnnouncementToUser(plan, membership.userId, customText, `📢 ${plan.teamName}`);
        }
      } else if (membership.status === 'blocked') {
        await tgCall('sendMessage', {
          chat_id: membership.userId,
          text: `🚫 Your request to join "${plan.teamName}" was rejected or blocked.`,
        });
      }
    } catch (err) {
      console.error(`Failed to notify member ${membership.userId}:`, err.message);
    }
  }

  async function handleCallbackQuery(callbackQuery, db) {
    const queryId = callbackQuery.id;
    const fromId = String(callbackQuery.from?.id || '');
    const data = String(callbackQuery.data || '');
    const msg = callbackQuery.message;
    const actorName = callbackQuery.from?.first_name || 'Admin';
    const parts = data.split(':');

    // Global Plan Creator approval callback: creator:app:<userId> | creator:rev:<userId>
    if (parts[0] === 'creator' && (parts[1] === 'app' || parts[1] === 'rev') && parts[2]) {
      if (!isGlobalSuperadminId(db, fromId)) {
        await tgCall('answerCallbackQuery', {
          callback_query_id: queryId,
          text: 'Unauthorized: app owner (superadmin) only.',
          show_alert: true,
        });
        return;
      }

      const nextStatus = parts[1] === 'app' ? 'approved' : 'revoked';
      const targetId = parts.slice(2).join(':');
      const updated = await setCreatorStatus(db, targetId, nextStatus, fromId);
      if (!updated) {
        await tgCall('answerCallbackQuery', {
          callback_query_id: queryId,
          text: 'User not found.',
          show_alert: true,
        });
        return;
      }

      const line =
        nextStatus === 'approved'
          ? `✅ Plan Creator approved by ${actorName}`
          : `🚫 Plan Creator denied/revoked by ${actorName}`;

      await tgCall('answerCallbackQuery', { callback_query_id: queryId, text: line });
      if (msg?.chat?.id && msg?.message_id) {
        await tgCall('editMessageText', {
          chat_id: msg.chat.id,
          message_id: msg.message_id,
          text: `${formatUserLabel(updated)}\n\n${line}`,
        }).catch(() => {});
      }
      await notifyUserCreatorStatusChanged(updated);
      return;
    }

    // Plan Member join approval callback: pjoin:app:<planId>:<userId> | pjoin:blk:<planId>:<userId>
    if (parts[0] === 'pjoin' && (parts[1] === 'app' || parts[1] === 'blk') && parts.length >= 4) {
      const planId = parts[2];
      const targetId = parts.slice(3).join(':');

      if (!isPlanApproverId(db, planId, fromId)) {
        await tgCall('answerCallbackQuery', {
          callback_query_id: queryId,
          text: 'Unauthorized: only this plan’s creator or admins can approve.',
          show_alert: true,
        });
        return;
      }

      const plan = db.plans[planId];
      if (!plan) {
        await tgCall('answerCallbackQuery', {
          callback_query_id: queryId,
          text: 'Plan not found.',
          show_alert: true,
        });
        return;
      }

      const nextStatus = parts[1] === 'app' ? 'approved' : 'blocked';
      const targetMembership = db.memberships.find(
        (m) => m.planId === planId && m.userId === targetId
      );
      if (
        targetMembership &&
        targetMembership.role === 'admin' &&
        nextStatus !== 'approved' &&
        !db.memberships.some(
          (m) => m.planId === planId && m.userId === fromId && m.status === 'approved' && m.role === 'owner'
        )
      ) {
        await tgCall('answerCallbackQuery', {
          callback_query_id: queryId,
          text: 'Only the plan creator can reject/block a plan admin.',
          show_alert: true,
        });
        return;
      }
      const updatedMembership = await setPlanMemberStatus(db, planId, targetId, nextStatus, fromId);
      if (!updatedMembership) {
        await tgCall('answerCallbackQuery', {
          callback_query_id: queryId,
          text: 'Request not found or protected.',
          show_alert: true,
        });
        return;
      }

      const targetUser = db.users.find((u) => u.telegramId === targetId);
      const line =
        nextStatus === 'approved'
          ? `✅ Approved as Member by ${actorName}`
          : `🚫 Rejected/Blocked by ${actorName}`;

      await tgCall('answerCallbackQuery', { callback_query_id: queryId, text: line });
      if (msg?.chat?.id && msg?.message_id) {
        await tgCall('editMessageText', {
          chat_id: msg.chat.id,
          message_id: msg.message_id,
          text: `Plan: ${plan.teamName}\n${formatUserLabel(targetUser || { telegramId: targetId })}\n\n${line}`,
        }).catch(() => {});
      }
      await notifyUserMembershipChanged(plan, updatedMembership);
      if (nextStatus === 'approved' && targetUser) {
        await notifyLinkedChatMemberJoined(plan, targetUser);
      }
      return;
    }

    await tgCall('answerCallbackQuery', { callback_query_id: queryId });
  }

  function isApprovedPlanCreator(db, telegramId) {
    const id = String(telegramId);
    if (superadminIds.has(id)) return true;
    const actor = db.users.find((u) => u.telegramId === id);
    return Boolean(actor && (actor.isSuperadmin || actor.creatorStatus === 'approved'));
  }

  async function isTelegramChatMember(chatId, userId) {
    if (!enabled || !chatId || !isNumericTelegramId(String(userId))) return false;
    try {
      const member = await tgCall('getChatMember', {
        chat_id: chatId,
        user_id: Number(userId),
      });
      const st = member?.status;
      return st === 'creator' || st === 'administrator' || st === 'member' || st === 'restricted';
    } catch {
      return false;
    }
  }

  async function isTelegramChatAdmin(chatId, userId) {
    if (!enabled || !isNumericTelegramId(String(userId))) return false;
    try {
      const member = await tgCall('getChatMember', {
        chat_id: chatId,
        user_id: Number(userId),
      });
      return member?.status === 'creator' || member?.status === 'administrator';
    } catch {
      return false;
    }
  }

  async function handleLinkPlanCommand(msg, fromId, rawCode, db) {
    const chat = msg.chat;
    const chatId = String(chat.id);
    const chatType = String(chat.type || 'group');
    const chatTitle = String(chat.title || 'Group');
    if (chatType === 'private') {
      await tgCall('sendMessage', {
        chat_id: chat.id,
        text: 'Use /linkplan <INVITE_CODE> inside your Telegram group or channel.',
      });
      return;
    }

    const dmError = async (text) => {
      if (isNumericTelegramId(fromId) && fromId !== '1087968824') {
        await tgCall('sendMessage', { chat_id: fromId, text }).catch(() => {});
      }
    };

    const code = normalizeInviteCode(rawCode);
    if (!code || code.length < 8) {
      await dmError(
        `⚠️ /linkplan needs your 8-character invite code.\nExample: /linkplan K7M9-P2QX\nFind it in Matrix → Invite Code & Link.`
      );
      return;
    }
    const plan = Object.values(db.plans).find((p) => normalizeInviteCode(p.inviteCode) === code);
    if (!plan) {
      await dmError(
        `⚠️ Invite code "${code}" was not found.\nCheck the current code in Matrix → Invite Code & Link (codes change if rotated).`
      );
      return;
    }
    if (chatType !== 'channel') {
      if (fromId === '1087968824' || msg.sender_chat?.id === chat.id) {
        await tgCall('sendMessage', {
          chat_id: chat.id,
          text: '⚠️ Cannot verify Anonymous Admin. Send /linkplan from your personal account (disable "Remain Anonymous" briefly).',
        }).catch(() => {});
        return;
      }
      const isGroupAdmin = await isTelegramChatAdmin(chat.id, fromId);
      if (!isGroupAdmin) {
        await dmError(
          `🚫 Only the owner or an admin of "${chatTitle}" can link a plan here.`
        );
        return;
      }
      if (!isApprovedPlanCreator(db, fromId) || !isPlanApproverId(db, plan.id, fromId)) {
        await dmError(
          `🚫 You must be an approved Plan Creator and the owner/admin of "${plan.teamName}" to link it to "${chatTitle}".`
        );
        return;
      }
    }

    const sameChat = plan.linkedChatId === chatId;
    plan.linkedChatId = chatId;
    plan.linkedChatTitle = chatTitle.slice(0, 120);
    plan.linkedChatType = chatType.slice(0, 20);
    if (!sameChat) plan.linkedMessageId = null;
    plan.updatedAt = new Date().toISOString();

    const posted = await postPlanCardToChat(chat.id, plan);
    if (!posted) {
      await dmError(
        `⚠️ Could not post the "Open Plan" button in "${chatTitle}". Make sure @${cleanBotUsername || 'bot'} has permission to send messages there.`
      );
      return;
    }

    // Delete /linkplan only AFTER the pinned launcher is posted, so the invite code stays hidden
    if (msg.message_id) {
      await tgCall('deleteMessage', { chat_id: chat.id, message_id: msg.message_id }).catch(() => {});
    }
    if (chatType !== 'channel' && isNumericTelegramId(fromId)) {
      await tgCall('setMyCommands', {
        commands: [
          { command: 'plan', description: 'Refresh plan launcher button' },
          { command: 'linkplan', description: 'Relink a plan to this group' },
        ],
        scope: { type: 'chat_member', chat_id: chat.id, user_id: Number(fromId) },
      }).catch(() => {});
    }
    await persist(db);
  }

  async function handleMyChatMember(event, db) {
    const chat = event?.chat;
    const oldStatus = event?.old_chat_member?.status;
    const newStatus = event?.new_chat_member?.status;
    const actorId = event?.from?.id ? String(event.from.id) : '';
    if (!chat || (chat.type !== 'group' && chat.type !== 'supergroup' && chat.type !== 'channel')) {
      return;
    }

    // When freshly added to a group/supergroup, enforce: group owner/admin + approved Plan Creator
    const wasOut = !oldStatus || oldStatus === 'left' || oldStatus === 'kicked';
    const isIn = newStatus === 'member' || newStatus === 'administrator';
    if (wasOut && isIn && chat.type !== 'channel' && actorId) {
      const isGroupAdmin = await isTelegramChatAdmin(chat.id, actorId);
      const isCreator = isApprovedPlanCreator(db, actorId);
      if (!isGroupAdmin || !isCreator) {
        await tgCall('leaveChat', { chat_id: chat.id }).catch(() => {});
        if (isNumericTelegramId(actorId)) {
          await tgCall('sendMessage', {
            chat_id: actorId,
            text:
              `🚫 @${cleanBotUsername || 'bot'} can only be added by a group owner/admin who is also an approved Plan Creator.\n` +
              `Use /requestplan to request Plan Creator access first.`,
          }).catch(() => {});
        }
        return;
      }
      if (isNumericTelegramId(actorId)) {
        await tgCall('setMyCommands', {
          commands: [
            { command: 'plan', description: 'Refresh plan launcher button' },
            { command: 'linkplan', description: 'Link a plan to this group' },
          ],
          scope: { type: 'chat_member', chat_id: chat.id, user_id: Number(actorId) },
        }).catch(() => {});
      }
    }

    // Stay completely silent when added; only clean up state if removed/kicked.
    if (newStatus === 'left' || newStatus === 'kicked') {
      const chatId = String(chat.id);
      let changed = false;
      for (const p of Object.values(db.plans)) {
        if (p.linkedChatId === chatId) {
          p.linkedChatId = null;
          p.linkedChatTitle = '';
          p.linkedChatType = '';
          p.linkedMessageId = null;
          changed = true;
        }
      }
      if (changed) await persist(db);
    }
  }

  async function handleMessage(msg, db) {
    if (!msg || !msg.chat) return;
    const chatId = msg.chat.id;
    const chatType = String(msg.chat.type || 'private');
    const isGroupOrChannel = chatType === 'group' || chatType === 'supergroup' || chatType === 'channel';
    const fromId = msg.from ? String(msg.from.id) : '';
    const profile = msg.from
      ? {
          telegramId: fromId,
          firstName: String(msg.from.first_name || 'User'),
          lastName: msg.from.last_name ? String(msg.from.last_name) : '',
          username: msg.from.username ? String(msg.from.username) : '',
          photoUrl: '',
        }
      : null;

    if (msg.web_app_data?.data && fromId) {
      const hasAnyMembership = db.memberships.some(
        (m) => m.userId === fromId && m.status === 'approved'
      );
      if (!hasAnyMembership) {
        await tgCall('sendMessage', {
          chat_id: chatId,
          text: 'Join or create a plan first to share summaries.',
        });
        return;
      }
      try {
        const payload = JSON.parse(msg.web_app_data.data);
        await tgCall('sendMessage', {
          chat_id: chatId,
          text: payload.summary || msg.web_app_data.data,
        });
      } catch {
        await tgCall('sendMessage', { chat_id: chatId, text: msg.web_app_data.data });
      }
      return;
    }

    const text = String(msg.text || '').trim();
    if (!text) return;

    const [rawCmd, arg1, arg2] = text.split(/\s+/);
    const cmd = rawCmd.toLowerCase().split('@')[0];

    // /linkplan <INVITE_CODE> binds a group/channel to a plan and silently pins the minimal launcher
    if (cmd === '/linkplan') {
      const rawArg = text.slice(rawCmd.length).trim();
      await handleLinkPlanCommand(msg, fromId, rawArg, db);
      return;
    }

    // /start [join_<INVITE_CODE>] or /plan
    if (cmd === '/start' || cmd === '/plan') {
      if (isGroupOrChannel) {
        const linkedPlan = Object.values(db.plans).find((p) => p.linkedChatId === String(chatId));
        if (linkedPlan) {
          await postPlanCardToChat(chatId, linkedPlan);
          await persist(db);
        }
        return;
      }

      if (!profile) return;
      const user = upsertTelegramUser(db, profile);
      await persist(db);

      // Deep-link invite join: /start join_XXXX-XXXX
      if (arg1 && arg1.toLowerCase().startsWith('join_')) {
        const code = normalizeInviteCode(arg1.slice(5));
        const res = await requestJoinByInviteCode(db, user, code);
        if (res.error) {
          await tgCall('sendMessage', { chat_id: chatId, text: `⚠️ ${res.error}` });
          return;
        }
        if (res.membership.status === 'approved') {
          const payload = {
            chat_id: chatId,
            text: `✅ You are already a member of "${res.plan.teamName}".`,
          };
          const kb = buildOpenAppKeyboard();
          if (kb) payload.reply_markup = kb;
          await tgCall('sendMessage', payload);
          return;
        }
        if (res.membership.status === 'blocked') {
          await tgCall('sendMessage', {
            chat_id: chatId,
            text: '🚫 Your request for this invite link cannot be processed.',
          });
          return;
        }
        await notifyPlanApproversOfJoinRequest(db, res.plan, user, res.membership);
        await tgCall('sendMessage', {
          chat_id: chatId,
          text: `⏳ Join request sent to the creator/admins of "${res.plan.teamName}".\nYou will be notified here once approved.`,
        });
        return;
      }

      const approvedCount = db.memberships.filter(
        (m) => m.userId === user.telegramId && m.status === 'approved'
      ).length;

      let greeting =
        `Welcome to Plan Tracker!\n\n` +
        (approvedCount > 0
          ? `You have ${approvedCount} active plan(s). Tap below to open the app.`
          : user.creatorStatus === 'approved'
            ? `You are approved to create plans! Tap below to open the app and create your first plan.`
            : user.creatorStatus === 'pending'
              ? `Your request to create plans is pending owner approval.\nOr open the app to join a team plan using an invite code.`
              : `Open the app to join a plan with an invite code or request permission to create your own plan (/requestplan).`);

      const payload = { chat_id: chatId, text: greeting };
      const kb = buildOpenAppKeyboard();
      if (kb) payload.reply_markup = kb;
      await tgCall('sendMessage', payload);
      return;
    }

    // Any user can request Plan Creator status via /requestplan
    if (cmd === '/requestplan' && profile) {
      const user = upsertTelegramUser(db, profile);
      if (user.creatorStatus === 'approved') {
        await tgCall('sendMessage', {
          chat_id: chatId,
          text: '✅ You are already approved to create plans! Open the app to create a new plan.',
        });
        return;
      }
      if (user.creatorStatus === 'revoked') {
        await tgCall('sendMessage', {
          chat_id: chatId,
          text: '🚫 Plan creator access is currently disabled for your account.',
        });
        return;
      }
      user.creatorStatus = 'pending';
      user.creatorRequestedAt = user.creatorRequestedAt || new Date().toISOString();
      await persist(db);
      await notifySuperadminsOfCreatorRequest(db, user, false);
      await tgCall('sendMessage', {
        chat_id: chatId,
        text: `⏳ Request sent to the app owner.\nYour Telegram ID: ${user.telegramId}\nYou will be notified here once approved.`,
      });
      return;
    }

    // Plan owners/admins can view their invite codes via /invite
    if (cmd === '/invite') {
      const adminMemberships = db.memberships.filter(
        (m) =>
          m.userId === fromId &&
          m.status === 'approved' &&
          (m.role === 'owner' || m.role === 'admin')
      );
      if (adminMemberships.length === 0) {
        await tgCall('sendMessage', {
          chat_id: chatId,
          text: 'You are not a creator or admin of any plan yet.',
        });
        return;
      }
      const lines = adminMemberships
        .map((m) => {
          const p = db.plans[m.planId];
          if (!p) return null;
          const link = buildDeepLink(p.inviteCode);
          const groupHint = p.linkedChatTitle
            ? `\n  Group: ${p.linkedChatTitle}`
            : `\n  Group cmd: /linkplan ${p.inviteCode}`;
          return `• ${p.teamName}\n  Code: ${p.inviteCode}${link ? `\n  Link: ${link}` : ''}${groupHint}`;
        })
        .filter(Boolean);
      await tgCall('sendMessage', {
        chat_id: chatId,
        text: `Invite Codes & Links:\n\n${lines.join('\n\n')}`,
      });
      return;
    }

    // /pending shows creator requests (for global superadmin) + join requests (for plans this user owns/admins)
    if (cmd === '/pending') {
      let sent = 0;
      if (isGlobalSuperadminId(db, fromId)) {
        const pendingCreators = db.users.filter((u) => u.creatorStatus === 'pending');
        for (const u of pendingCreators.slice(0, 10)) {
          await tgCall('sendMessage', {
            chat_id: chatId,
            text: `📋 Pending Plan Creator\n${formatUserLabel(u)}`,
            reply_markup: buildCreatorKeyboard(u.telegramId),
          });
          sent++;
        }
      }

      const myAdminPlanIds = new Set(
        db.memberships
          .filter(
            (m) =>
              m.userId === fromId &&
              m.status === 'approved' &&
              (m.role === 'owner' || m.role === 'admin')
          )
          .map((m) => m.planId)
      );
      const pendingJoins = db.memberships.filter(
        (m) => m.status === 'pending' && myAdminPlanIds.has(m.planId)
      );
      for (const m of pendingJoins.slice(0, 10)) {
        const plan = db.plans[m.planId];
        const target = db.users.find((u) => u.telegramId === m.userId);
        if (!plan) continue;
        await tgCall('sendMessage', {
          chat_id: chatId,
          text: `👥 Pending Join — ${plan.teamName}\n${formatUserLabel(target || { telegramId: m.userId })}`,
          reply_markup: buildPlanJoinKeyboard(plan.id, m.userId),
        });
        sent++;
      }

      if (sent === 0) {
        await tgCall('sendMessage', { chat_id: chatId, text: 'No pending requests for you.' });
      }
      return;
    }

    // Global superadmin command shortcuts
    if (cmd === '/approvecreator' && arg1) {
      if (!isGlobalSuperadminId(db, fromId)) {
        await tgCall('sendMessage', { chat_id: chatId, text: 'Unauthorized: superadmin only.' });
        return;
      }
      const updated = await setCreatorStatus(db, arg1, 'approved', fromId);
      if (!updated) {
        await tgCall('sendMessage', { chat_id: chatId, text: `User ${arg1} not found.` });
        return;
      }
      await tgCall('sendMessage', {
        chat_id: chatId,
        text: `✅ Approved ${updated.firstName} as Plan Creator.`,
      });
      await notifyUserCreatorStatusChanged(updated);
      return;
    }

    if (cmd === '/revokecreator' && arg1) {
      if (!isGlobalSuperadminId(db, fromId)) {
        await tgCall('sendMessage', { chat_id: chatId, text: 'Unauthorized: superadmin only.' });
        return;
      }
      const updated = await setCreatorStatus(db, arg1, 'revoked', fromId);
      if (!updated) {
        await tgCall('sendMessage', { chat_id: chatId, text: `User ${arg1} not found.` });
        return;
      }
      await tgCall('sendMessage', {
        chat_id: chatId,
        text: `🚫 Revoked creator status for ${updated.firstName}.`,
      });
      await notifyUserCreatorStatusChanged(updated);
      return;
    }

    // Plan creator/admin shortcut: /approve <planId> <userId>
    if (cmd === '/approve' && arg1 && arg2) {
      if (!isPlanApproverId(db, arg1, fromId)) {
        await tgCall('sendMessage', { chat_id: chatId, text: 'Unauthorized for that plan.' });
        return;
      }
      const plan = db.plans[arg1];
      const updated = await setPlanMemberStatus(db, arg1, arg2, 'approved', fromId);
      if (!plan || !updated) {
        await tgCall('sendMessage', { chat_id: chatId, text: 'Plan or join request not found.' });
        return;
      }
      await tgCall('sendMessage', {
        chat_id: chatId,
        text: `✅ Approved user ${arg2} to join "${plan.teamName}".`,
      });
      await notifyUserMembershipChanged(plan, updated);
    }
  }

  async function handleUpdate(update, providedDb = null) {
    const db = providedDb || (await getDb());
    if (update.callback_query) {
      await handleCallbackQuery(update.callback_query, db);
    } else if (update.my_chat_member) {
      await handleMyChatMember(update.my_chat_member, db);
    } else if (update.channel_post) {
      await handleMessage(update.channel_post, db);
    } else if (update.message) {
      await handleMessage(update.message, db);
    }
  }

  async function configureBot({ webhookUrl, webhookSecret } = {}) {
    if (!enabled) return { configured: false };
    // Clear default/group command menus so regular members (and non-owner admins) never see bot commands in groups
    await tgCall('setMyCommands', { commands: [] });
    await tgCall('setMyCommands', {
      commands: [],
      scope: { type: 'all_group_chats' },
    });
    await tgCall('setMyCommands', {
      commands: [],
      scope: { type: 'all_chat_administrators' },
    });
    await tgCall('setMyCommands', {
      commands: [
        { command: 'start', description: 'Open app or join via invite link' },
        { command: 'requestplan', description: 'Request permission to create plans' },
        { command: 'pending', description: 'Review pending approval requests' },
        { command: 'invite', description: 'Show invite codes for your plans' },
      ],
      scope: { type: 'all_private_chats' },
    });

    let menuButtonSet = false;
    if (hasHttpsWebApp) {
      await tgCall('setChatMenuButton', {
        menu_button: {
          type: 'web_app',
          text: 'Plan App',
          web_app: { url: cleanUrl },
        },
      });
      menuButtonSet = true;
    } else if (isPlaceholderUrl) {
      console.warn(
        '  WEBAPP_URL is unset or still a placeholder (example.com) — skipping Telegram menu button.'
      );
    }

    let webhookSet = false;
    if (webhookUrl && webhookSecret) {
      await tgCall('setWebhook', {
        url: webhookUrl,
        secret_token: webhookSecret,
        allowed_updates: ['message', 'channel_post', 'callback_query', 'my_chat_member'],
      });
      webhookSet = true;
    }

    return { configured: true, menuButtonSet, webhookSet };
  }

  async function startPolling() {
    if (!enabled) return;
    try {
      await configureBot();
      console.log('  Telegram Bot poller:   ACTIVE (two-tier approvals enabled)');
    } catch (err) {
      console.error('Telegram Bot configure error:', err.message);
    }

    let offset = 0;
    while (!stopped) {
      try {
        const updates = await tgCall('getUpdates', {
          offset,
          timeout: 25,
          allowed_updates: ['message', 'channel_post', 'callback_query', 'my_chat_member'],
        });
        for (const update of updates || []) {
          offset = update.update_id + 1;
          await handleUpdate(update);
        }
      } catch (err) {
        console.error('Bot polling error:', err.message);
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  }

  return {
    enabled,
    hasHttpsWebApp,
    buildDeepLink,
    buildMiniAppDirectLink,
    buildAddToGroupLink,
    postPlanCardToChat,
    sendPrivateAnnouncementToUser,
    broadcastPrivateToPlanMembers,
    isTelegramChatMember,
    isTelegramChatAdmin,
    notifySuperadminsOfCreatorRequest,
    notifyUserCreatorStatusChanged,
    notifyPlanApproversOfJoinRequest,
    notifyUserMembershipChanged,
    notifyLinkedChatMemberJoined,
    configureBot,
    handleUpdate,
    startPolling,
    stop: () => {
      stopped = true;
    },
  };
}
