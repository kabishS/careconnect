(function () {
  const currentScript = document.currentScript;
  const publicKey = currentScript?.getAttribute('data-public-key') || window.PULSEDESK_PUBLIC_KEY;
  const apiOrigin = currentScript ? new URL(currentScript.src).origin : window.location.origin;

  if (!publicKey) {
    console.warn('[PulseDesk Widget] Missing data-public-key attribute.');
    return;
  }

  let visitorToken = localStorage.getItem('pd_visitor_token');
  if (!visitorToken) {
    visitorToken = 'vis_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem('pd_visitor_token', visitorToken);
  }

  let visitorProfile = JSON.parse(localStorage.getItem('pd_visitor_profile') || '{}');
  let conversationId = null;
  let listeners = {};

  function emit(event, payload) {
    (listeners[event] || []).forEach((fn) => fn(payload));
  }

  window.PulseChatApi = {
    on(event, cb) {
      listeners[event] = listeners[event] || [];
      listeners[event].push(cb);
    },
    identify(data) {
      visitorProfile = { ...visitorProfile, ...data };
      localStorage.setItem('pd_visitor_profile', JSON.stringify(visitorProfile));
    },
    open() { toggleWindow(true); },
    close() { toggleWindow(false); },
    hide() { host.style.display = 'none'; },
    show() { host.style.display = 'block'; }
  };

  const host = document.createElement('div');
  host.id = 'pulsedesk-widget-root';
  document.body.appendChild(host);
  const shadow = host.attachShadow({ mode: 'open' });

  let isOpen = false;
  function toggleWindow(force) {
    isOpen = typeof force === 'boolean' ? force : !isOpen;
    const win = shadow.getElementById('pdWin');
    if (win) win.style.display = isOpen ? 'flex' : 'none';
    emit(isOpen ? 'open' : 'close');
  }

  async function init() {
    const res = await fetch(`${apiOrigin}/api/public/widget/${publicKey}/boot?visitor_token=${encodeURIComponent(visitorToken)}`);
    if (!res.ok) return;
    const { workspace, messages, conversationId: existingConvId } = await res.json();
    conversationId = existingConvId;

    const side = workspace.position === 'left' ? 'left: 22px;' : 'right: 22px;';
    shadow.innerHTML = `
      <style>
        .launcher { position: fixed; bottom: 22px; ${side} width: 60px; height: 60px; border-radius: 50%; background: ${workspace.color}; color: #fff; border: none; cursor: pointer; box-shadow: 0 8px 24px rgba(0,0,0,0.22); font-size: 26px; z-index: 999999; display: flex; align-items: center; justify-content: center; transition: transform .2s; }
        .launcher:hover { transform: scale(1.06); }
        .window { position: fixed; bottom: 94px; ${side} width: 365px; max-width: calc(100vw - 32px); height: 510px; background: #fff; border-radius: 16px; box-shadow: 0 12px 40px rgba(15,23,42,0.2); display: none; flex-direction: column; overflow: hidden; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; z-index: 999999; border: 1px solid #e2e8f0; }
        .header { background: ${workspace.color}; color: #fff; padding: 16px 18px; }
        .header h4 { margin: 0 0 4px; font-size: 16px; }
        .header p { margin: 0; font-size: 12px; opacity: 0.9; }
        .status { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: ${workspace.status === 'online' ? '#22c55e' : '#cbd5e1'}; margin-right: 6px; }
        .feed { flex: 1; padding: 14px; overflow-y: auto; background: #f8fafc; display: flex; flex-direction: column; gap: 10px; }
        .msg { max-width: 80%; padding: 9px 13px; border-radius: 14px; font-size: 13.5px; line-height: 1.4; }
        .msg.visitor { align-self: flex-end; background: ${workspace.color}; color: #fff; border-bottom-right-radius: 4px; }
        .msg.bot, .msg.agent { align-self: flex-start; background: #fff; border: 1px solid #e2e8f0; color: #0f172a; border-bottom-left-radius: 4px; }
        .meta { font-size: 10px; opacity: 0.7; margin-bottom: 2px; }
        .footer { padding: 10px; border-top: 1px solid #e2e8f0; display: flex; gap: 8px; background: #fff; }
        .footer input { flex: 1; border: 1px solid #cbd5e1; border-radius: 20px; padding: 8px 14px; font-size: 13.5px; outline: none; }
        .footer button { background: ${workspace.color}; color: #fff; border: none; border-radius: 50%; width: 38px; height: 38px; cursor: pointer; font-weight: bold; }
      </style>
      <button class="launcher" id="pdLauncher" aria-label="Open Chat">💬</button>
      <div class="window" id="pdWin">
        <div class="header">
          <h4>${workspace.welcomeTitle}</h4>
          <p><span class="status"></span>${workspace.name} · ${workspace.status === 'online' ? 'We reply immediately' : 'Leave a message'}</p>
        </div>
        <div class="feed" id="pdFeed"></div>
        <form class="footer" id="pdForm">
          <input type="text" id="pdInput" placeholder="Write a message..." required />
          <button type="submit">➤</button>
        </form>
      </div>`;

    const feed = shadow.getElementById('pdFeed');
    function appendBubble(m) {
      const div = document.createElement('div');
      div.className = `msg ${m.sender_type}`;
      div.innerHTML = `<div class="meta">${m.sender_name}</div><div>${m.content.replace(/</g, '&lt;')}</div>`;
      feed.appendChild(div);
      feed.scrollTop = feed.scrollHeight;
    }

    messages.forEach(appendBubble);

    shadow.getElementById('pdLauncher').addEventListener('click', () => toggleWindow());
    shadow.getElementById('pdForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = shadow.getElementById('pdInput');
      const content = input.value.trim();
      if (!content) return;
      input.value = '';

      appendBubble({ sender_type: 'visitor', sender_name: visitorProfile.name || 'You', content });
      emit('messageFromVisitor', { message: content });

      const sendRes = await fetch(`${apiOrigin}/api/public/widget/${publicKey}/message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitor_token: visitorToken,
          content,
          name: visitorProfile.name,
          email: visitorProfile.email,
          current_page: window.location.pathname
        })
      });
      const data = await sendRes.json();
      conversationId = data.conversationId;
      (data.botReplies || []).forEach((r) => {
        appendBubble(r);
        emit('messageFromOperator', { message: r.content, fromBot: true });
      });
    });

    setInterval(async () => {
      if (!isOpen || !conversationId) return;
      const poll = await fetch(`${apiOrigin}/api/public/widget/${publicKey}/boot?visitor_token=${encodeURIComponent(visitorToken)}`);
      if (!poll.ok) return;
      const latest = await poll.json();
      if (latest.messages && latest.messages.length !== feed.children.length) {
        feed.innerHTML = '';
        latest.messages.forEach(appendBubble);
      }
    }, 3500);

    emit('ready');
  }

  init();
})();
