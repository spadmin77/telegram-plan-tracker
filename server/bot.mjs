const NOTIFY_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes per user

function isNumericTelegramId(id) {
  return typeof id === 'string' && /^\d+$/.test(id);
}

function formatUserLabel(user) {
  const name = [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || 'User';
  const handle = user.username ? ` (@${user.username})` : '';
  return `${name}${handle}\nID: ${user.telegramId}`;
}

export function createBotService({
  botToken,
  webAppUrl,
  superadminIds,
  getDb,
  upsertTelegramUser,
  setUserApproval,
  persist,
  fetchImpl = fetch,
}) {
  const enabled = Boolean(botToken);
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

  function getApproverChatIds(db) {
    const ids = new Set();
    for (const id of superadminIds) {
      if (isNumericTelegramId(id)) ids.add(id);
    }
    for (const u of db.users) {
      if (
        (u.role === 'superadmin' || u.role === 'admin') &&
        u.approvalStatus === 'approved' &&
        isNumericTelegramId(u.telegramId)
      ) {
        ids.add(u.telegramId);
      }
    }
    return [...ids];
  }

  function isApproverId(db, telegramId) {
    const id = String(telegramId);
    if (superadminIds.has(id)) return true;
    const actor = db.users.find((u) => u.telegramId === id);
    return Boolean(
      actor &&
        actor.approvalStatus === 'approved' &&
        (actor.role === 'admin' || actor.role === 'superadmin')
    );
  }

  function buildApprovalKeyboard(targetId) {
    return {
      inline_keyboard: [
        [
          { text: '✅ Approve (Own Plan)', callback_data: `approve:own:${targetId}` },
          { text: '👥 Approve (Shared)', callback_data: `approve:team:${targetId}` },
        ],
        [{ text: '🚫 Block', callback_data: `block:${targetId}` }],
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

  async function notifyAdminsOfAccessRequest(db, user, force = false) {
    if (!enabled || !user || user.approvalStatus !== 'pending') return false;
    const now = Date.now();
    if (!force && user.lastNotifiedAt && now - user.lastNotifiedAt < NOTIFY_COOLDOWN_MS) {
      return false;
    }

    const recipients = getApproverChatIds(db).filter((id) => id !== user.telegramId);
    if (recipients.length === 0) return false;

    user.lastNotifiedAt = now;
    await persist(db);

    const text =
      `🔔 New Access Request\n\n` +
      `${formatUserLabel(user)}\n\n` +
      `Choose how to approve this user:\n` +
      `• Own Plan: gets their own private plan workspace (can import Excel/CSV).\n` +
      `• Shared: joins the shared team plan under the Permission Matrix.`;

    for (const chatId of recipients) {
      try {
        await tgCall('sendMessage', {
          chat_id: chatId,
          text,
          reply_markup: buildApprovalKeyboard(user.telegramId),
        });
      } catch (err) {
        console.error(`Failed to notify admin ${chatId}:`, err.message);
      }
    }
    return true;
  }

  async function notifyUserAccessChanged(user) {
    if (!enabled || !user || !isNumericTelegramId(user.telegramId)) return;
    try {
      if (user.approvalStatus === 'approved') {
        const modeText =
          user.workspaceMode === 'own'
            ? 'You have your own private plan workspace. You can add activities, track budget, or import your own Excel/CSV file.'
            : 'You have been added to the shared team plan.';
        const payload = {
          chat_id: user.telegramId,
          text: `✅ Your access has been approved!\n\n${modeText}`,
        };
        if (hasHttpsWebApp) {
          payload.reply_markup = {
            inline_keyboard: [[{ text: 'Open Mini App', web_app: { url: cleanUrl } }]],
          };
        }
        await tgCall('sendMessage', payload);
      } else if (user.approvalStatus === 'blocked') {
        await tgCall('sendMessage', {
          chat_id: user.telegramId,
          text: '🚫 Your access to this app has been disabled by an administrator.',
        });
      }
    } catch (err) {
      console.error(`Failed to notify user ${user.telegramId}:`, err.message);
    }
  }

  async function handleCallbackQuery(callbackQuery, db) {
    const queryId = callbackQuery.id;
    const fromId = String(callbackQuery.from?.id || '');
    const data = String(callbackQuery.data || '');
    const msg = callbackQuery.message;

    if (!isApproverId(db, fromId)) {
      await tgCall('answerCallbackQuery', {
        callback_query_id: queryId,
        text: 'Unauthorized: admin access required.',
        show_alert: true,
      });
      return;
    }

    const parts = data.split(':');
    let action = null;
    let mode = null;
    let targetId = null;

    if (parts[0] === 'approve' && (parts[1] === 'own' || parts[1] === 'team') && parts[2]) {
      action = 'approved';
      mode = parts[1] === 'team' ? 'shared' : 'own';
      targetId = parts.slice(2).join(':');
    } else if (parts[0] === 'block' && parts[1]) {
      action = 'blocked';
      targetId = parts.slice(1).join(':');
    } else {
      await tgCall('answerCallbackQuery', { callback_query_id: queryId });
      return;
    }

    const updated = await setUserApproval(db, targetId, action, mode, fromId);
    if (!updated) {
      await tgCall('answerCallbackQuery', {
        callback_query_id: queryId,
        text: 'User not found.',
        show_alert: true,
      });
      return;
    }

    const actorName = callbackQuery.from?.first_name || 'Admin';
    const statusLine =
      action === 'approved'
        ? `✅ Approved (${mode === 'own' ? 'Own Plan' : 'Shared Plan'}) by ${actorName}`
        : `🚫 Blocked by ${actorName}`;

    await tgCall('answerCallbackQuery', {
      callback_query_id: queryId,
      text: statusLine,
    });

    if (msg?.chat?.id && msg?.message_id) {
      await tgCall('editMessageText', {
        chat_id: msg.chat.id,
        message_id: msg.message_id,
        text: `${formatUserLabel(updated)}\n\n${statusLine}`,
      }).catch(() => {});
    }

    await notifyUserAccessChanged(updated);
  }

  async function handleMessage(msg, db) {
    if (!msg || !msg.chat || !msg.from) return;
    const chatId = msg.chat.id;
    const fromId = String(msg.from.id);
    const profile = {
      telegramId: fromId,
      firstName: String(msg.from.first_name || 'User'),
      lastName: msg.from.last_name ? String(msg.from.last_name) : '',
      username: msg.from.username ? String(msg.from.username) : '',
      photoUrl: '',
    };

    if (msg.web_app_data?.data) {
      const sender = db.users.find((u) => u.telegramId === fromId);
      if (!sender || sender.approvalStatus !== 'approved') {
        await tgCall('sendMessage', {
          chat_id: chatId,
          text: 'Your account is not approved yet.',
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
        await tgCall('sendMessage', {
          chat_id: chatId,
          text: msg.web_app_data.data,
        });
      }
      return;
    }

    const text = String(msg.text || '').trim();
    if (!text) return;

    const [rawCmd, arg1, arg2] = text.split(/\s+/);
    const cmd = rawCmd.toLowerCase().split('@')[0];

    if (cmd === '/start' || cmd === '/plan') {
      const user = upsertTelegramUser(db, profile, null, false);
      await persist(db);

      if (user.approvalStatus === 'approved') {
        const desc =
          user.workspaceMode === 'own'
            ? 'Your personal plan workspace is ready. Tap below to open the app.'
            : 'Welcome back! Tap below to open the team plan app.';
        const payload = { chat_id: chatId, text: desc };
        const kb = buildOpenAppKeyboard();
        if (kb) payload.reply_markup = kb;
        await tgCall('sendMessage', payload);
      } else if (user.approvalStatus === 'blocked') {
        await tgCall('sendMessage', {
          chat_id: chatId,
          text: '🚫 Access to this app has been disabled for your account.',
        });
      } else {
        await notifyAdminsOfAccessRequest(db, user);
        await tgCall('sendMessage', {
          chat_id: chatId,
          text:
            `⏳ Request sent for approval.\n\n` +
            `Your Telegram ID: ${user.telegramId}\n` +
            `You will receive a message here as soon as an admin allows your access.`,
        });
      }
      return;
    }

    if (['/pending', '/users', '/approve', '/allow', '/block'].includes(cmd)) {
      if (!isApproverId(db, fromId)) {
        await tgCall('sendMessage', {
          chat_id: chatId,
          text: 'Unauthorized: admin command.',
        });
        return;
      }

      if (cmd === '/pending') {
        const pending = db.users.filter((u) => u.approvalStatus === 'pending');
        if (pending.length === 0) {
          await tgCall('sendMessage', { chat_id: chatId, text: 'No pending access requests.' });
          return;
        }
        for (const u of pending.slice(0, 10)) {
          await tgCall('sendMessage', {
            chat_id: chatId,
            text: `⏳ Pending\n${formatUserLabel(u)}`,
            reply_markup: buildApprovalKeyboard(u.telegramId),
          });
        }
        return;
      }

      if (cmd === '/users') {
        if (db.users.length === 0) {
          await tgCall('sendMessage', { chat_id: chatId, text: 'No users yet.' });
          return;
        }
        const lines = db.users.slice(0, 30).map((u) => {
          const badge =
            u.approvalStatus === 'approved' ? '✅' : u.approvalStatus === 'blocked' ? '🚫' : '⏳';
          const mode = u.role === 'user' ? `/${u.workspaceMode}` : '';
          return `${badge} ${u.firstName}${u.username ? ` (@${u.username})` : ''} — ${u.role}${mode} [${u.telegramId}]`;
        });
        await tgCall('sendMessage', { chat_id: chatId, text: lines.join('\n') });
        return;
      }

      if ((cmd === '/approve' || cmd === '/allow') && arg1) {
        const mode = arg2 === 'shared' || arg2 === 'team' ? 'shared' : 'own';
        const updated = await setUserApproval(db, arg1, 'approved', mode, fromId);
        if (!updated) {
          await tgCall('sendMessage', {
            chat_id: chatId,
            text: `User ${arg1} not found. Ask them to send /start first.`,
          });
          return;
        }
        await tgCall('sendMessage', {
          chat_id: chatId,
          text: `✅ Approved ${updated.firstName} (${mode === 'own' ? 'Own Plan' : 'Shared Plan'}).`,
        });
        await notifyUserAccessChanged(updated);
        return;
      }

      if (cmd === '/block' && arg1) {
        const updated = await setUserApproval(db, arg1, 'blocked', null, fromId);
        if (!updated) {
          await tgCall('sendMessage', { chat_id: chatId, text: `User ${arg1} not found.` });
          return;
        }
        await tgCall('sendMessage', {
          chat_id: chatId,
          text: `🚫 Blocked ${updated.firstName} [${updated.telegramId}].`,
        });
        await notifyUserAccessChanged(updated);
        return;
      }

      await tgCall('sendMessage', {
        chat_id: chatId,
        text: 'Usage:\n/pending\n/users\n/approve <telegramId> [own|shared]\n/block <telegramId>',
      });
    }
  }

  async function handleUpdate(update, providedDb = null) {
    const db = providedDb || (await getDb());
    if (update.callback_query) {
      await handleCallbackQuery(update.callback_query, db);
    } else if (update.message) {
      await handleMessage(update.message, db);
    }
  }

  async function configureBot({ webhookUrl, webhookSecret } = {}) {
    if (!enabled) return { configured: false };
    await tgCall('setMyCommands', {
      commands: [
        { command: 'start', description: 'Open app or request access' },
        { command: 'pending', description: 'Admin: review pending requests' },
        { command: 'users', description: 'Admin: list users' },
        { command: 'approve', description: 'Admin: approve <id> [own|shared]' },
        { command: 'block', description: 'Admin: block <id>' },
      ],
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
        allowed_updates: ['message', 'callback_query'],
      });
      webhookSet = true;
    }

    return { configured: true, menuButtonSet, webhookSet };
  }

  async function startPolling() {
    if (!enabled) return;
    try {
      await configureBot();
      console.log('  Telegram Bot poller:   ACTIVE (approval buttons enabled)');
    } catch (err) {
      console.error('Telegram Bot configure error:', err.message);
    }

    let offset = 0;
    while (!stopped) {
      try {
        const updates = await tgCall('getUpdates', {
          offset,
          timeout: 25,
          allowed_updates: ['message', 'callback_query'],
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
    notifyAdminsOfAccessRequest,
    notifyUserAccessChanged,
    configureBot,
    handleUpdate,
    startPolling,
    stop: () => {
      stopped = true;
    },
  };
}
