window.InboxView = {
  conversations: [],
  async render(container) {
    container.innerHTML = `
      <div class="inbox-grid">
        <div class="inbox-folders">
          <div class="small text-uppercase fw-bold text-muted mb-2">Live Chats</div>
          <div class="list-group list-group-flush" id="inboxFolderList">
            <button class="list-group-item list-group-item-action border-0 rounded-2 mb-1 active" data-filter="all"><i class="bi bi-chat-left-text me-2"></i>All Chats</button>
            <button class="list-group-item list-group-item-action border-0 rounded-2 mb-1" data-filter="unassigned"><i class="bi bi-exclamation-circle me-2 text-danger"></i>Unassigned</button>
            <button class="list-group-item list-group-item-action border-0 rounded-2 mb-1" data-filter="open"><i class="bi bi-person-check me-2 text-primary"></i>Open</button>
            <button class="list-group-item list-group-item-action border-0 rounded-2 mb-1" data-filter="solved"><i class="bi bi-check-circle me-2 text-success"></i>Solved</button>
          </div>
        </div>
        <div class="inbox-list">
          <div class="p-2 border-bottom"><input type="search" id="inboxSearchInput" class="form-control form-control-sm" placeholder="Search visitor or message..." /></div>
          <div class="inbox-list-scroll" id="inboxQueue"></div>
        </div>
        <div class="inbox-thread" id="inboxThreadPane">
          <div class="d-flex flex-column align-items-center justify-content-center h-100 text-muted p-4"><i class="bi bi-chat-square-heart fs-1 mb-2"></i><p class="mb-0">Select a conversation from the queue to reply in real time.</p></div>
        </div>
        <div class="inbox-crm" id="inboxCrmPane"><div class="text-muted small">Visitor details appear when a conversation is selected.</div></div>
      </div>`;

    document.querySelectorAll('#inboxFolderList button').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#inboxFolderList button').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        window.AppState.inboxFilter = btn.dataset.filter;
        this.loadConversations();
      });
    });

    document.getElementById('inboxSearchInput').addEventListener('input', () => this.loadConversations());
    await this.loadConversations();
    if (window.AppState.activeConversationId) {
      await this.selectConversation(window.AppState.activeConversationId);
    }
  },

  async loadConversations() {
    const search = document.getElementById('inboxSearchInput')?.value || '';
    const status = window.AppState.inboxFilter || 'all';
    const res = await window.PulseAPI.get(`/conversations?status=${status}&search=${encodeURIComponent(search)}`);
    this.conversations = res.conversations || [];
    const queue = document.getElementById('inboxQueue');
    if (!queue) return;

    if (!this.conversations.length) {
      queue.innerHTML = `<div class="p-4 text-center text-muted small">No conversations in this folder.</div>`;
      return;
    }

    queue.innerHTML = this.conversations.map((c) => `
      <div class="conv-item ${c.id === window.AppState.activeConversationId ? 'active' : ''}" onclick="window.InboxView.selectConversation('${c.id}')">
        <div class="d-flex justify-content-between align-items-center mb-1">
          <span class="fw-semibold small text-truncate"><span class="status-dot ${c.contacts?.is_online ? 'online' : 'offline'} me-1"></span>${escapeHtml(c.contacts?.name || 'Visitor')}</span>
          ${c.unread_count > 0 ? `<span class="badge bg-danger rounded-pill">${c.unread_count}</span>` : ''}
        </div>
        <div class="small text-muted text-truncate">${escapeHtml(c.last_message_preview || c.subject)}</div>
        <div class="d-flex justify-content-between align-items-center mt-1">
          <span class="badge bg-light text-dark border" style="font-size:0.7rem;">${c.status}</span>
          ${c.handled_by_ai ? '<span class="badge bg-info-subtle text-info-emphasis" style="font-size:0.7rem;">AI</span>' : ''}
        </div>
      </div>`).join('');
  },

  async selectConversation(id) {
    window.AppState.activeConversationId = id;
    const { conversation, messages } = await window.PulseAPI.get(`/conversations/${id}/messages`);
    const members = window.AppState.members || [];
    const threadPane = document.getElementById('inboxThreadPane');
    const crmPane = document.getElementById('inboxCrmPane');
    if (!threadPane || !crmPane) return;

    threadPane.innerHTML = `
      <div class="p-3 border-bottom d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div><strong>${escapeHtml(conversation.contacts?.name || 'Visitor')}</strong><div class="small text-muted">${escapeHtml(conversation.subject || '')}</div></div>
        <div class="d-flex align-items-center gap-2">
          <select id="assignAgentSelect" class="form-select form-select-sm" style="width:150px;">
            <option value="">Unassigned</option>
            ${members.map((m) => `<option value="${m.profiles.id}" ${conversation.assigned_to === m.profiles.id ? 'selected' : ''}>${escapeHtml(m.profiles.full_name)}</option>`).join('')}
          </select>
          <button class="btn btn-sm btn-outline-secondary" id="convertTicketBtn"><i class="bi bi-ticket-perforated"></i> Ticket</button>
          <button class="btn btn-sm btn-${conversation.status === 'solved' ? 'warning' : 'success'}" id="toggleSolveBtn">${conversation.status === 'solved' ? 'Reopen' : 'Solve'}</button>
        </div>
      </div>
      <div class="inbox-messages d-flex flex-column" id="threadMessageList">${messages.map((m) => this.renderMessageBubble(m)).join('')}</div>
      <form id="replyForm" class="p-3 border-top bg-white">
        <div class="d-flex gap-2 mb-2">
          <div class="btn-group btn-group-sm" role="group">
            <input type="radio" class="btn-check" name="replyMode" id="modePublic" value="public" checked />
            <label class="btn btn-outline-primary" for="modePublic">Public Reply</label>
            <input type="radio" class="btn-check" name="replyMode" id="modeNote" value="note" />
            <label class="btn btn-outline-warning" for="modeNote"><i class="bi bi-sticky me-1"></i>Internal Note</label>
          </div>
          <button type="button" class="btn btn-sm btn-light border ms-auto" id="insertMacroBtn"><i class="bi bi-lightning me-1"></i>Quick Macro</button>
        </div>
        <div class="input-group">
          <input type="text" id="replyInput" class="form-control" placeholder="Write a message to visitor..." required />
          <button class="btn btn-primary px-4" type="submit"><i class="bi bi-send-fill"></i></button>
        </div>
      </form>`;

    const c = conversation.contacts || {};
    crmPane.innerHTML = `
      <h6 class="fw-bold mb-3">Customer Profile</h6>
      <div class="mb-3"><div class="small text-muted">Name</div><div class="fw-semibold">${escapeHtml(c.name || 'Visitor')}</div></div>
      <div class="mb-3"><div class="small text-muted">Email</div><div>${escapeHtml(c.email || 'Not provided')}</div></div>
      <div class="mb-3"><div class="small text-muted">Current Page</div><div class="small text-primary text-truncate">${escapeHtml(c.current_page || '/')}</div></div>
      <div class="mb-3"><div class="small text-muted">Location & Browser</div><div class="small">${escapeHtml(c.country || 'Unknown')} · ${escapeHtml(c.browser || 'Web')}</div></div>
      <div class="mb-3"><div class="small text-muted mb-1">Tags</div><div>${(c.tags || []).map((t) => `<span class="badge bg-secondary me-1">${escapeHtml(t)}</span>`).join('') || '<span class="small text-muted">No tags</span>'}</div></div>`;

    const msgBox = document.getElementById('threadMessageList');
    msgBox.scrollTop = msgBox.scrollHeight;

    document.getElementById('assignAgentSelect').addEventListener('change', async (e) => {
      await window.PulseAPI.patch(`/conversations/${id}`, { assigned_to: e.target.value || null });
      window.showToast('Assignment updated');
      this.loadConversations();
    });

    document.getElementById('toggleSolveBtn').addEventListener('click', async () => {
      const nextStatus = conversation.status === 'solved' ? 'open' : 'solved';
      await window.PulseAPI.patch(`/conversations/${id}`, { status: nextStatus });
      window.showToast(`Conversation marked ${nextStatus}`);
      this.selectConversation(id);
      this.loadConversations();
    });

    document.getElementById('convertTicketBtn').addEventListener('click', async () => {
      await window.PulseAPI.post(`/conversations/${id}/convert-ticket`, { priority: 'high' });
      window.showToast('Converted to support ticket!', 'success');
    });

    document.getElementById('insertMacroBtn').addEventListener('click', () => {
      document.getElementById('replyInput').value = 'Thanks for reaching out! I am checking your account details right now and will update you shortly.';
    });

    document.getElementById('replyForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = document.getElementById('replyInput');
      const isNote = document.querySelector('input[name="replyMode"]:checked').value === 'note';
      const content = input.value.trim();
      if (!content) return;
      input.value = '';
      const { message } = await window.PulseAPI.post(`/conversations/${id}/messages`, { content, is_internal_note: isNote });
      this.onRealtimeMessage(message);
      this.loadConversations();
    });
  },

  renderMessageBubble(m) {
    const cls = m.is_internal_note ? 'internal-note' : m.sender_type;
    return `<div class="msg-row ${cls}" data-msg-id="${m.id}"><div class="small text-muted mb-1 px-1">${m.is_internal_note ? '<i class="bi bi-lock-fill me-1"></i>Internal Note · ' : ''}${escapeHtml(m.sender_name)} · ${new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div><div class="msg-bubble">${escapeHtml(m.content)}</div></div>`;
  },

  onRealtimeMessage(msg) {
    if (!msg || msg.conversation_id !== window.AppState.activeConversationId) return;
    const list = document.getElementById('threadMessageList');
    if (!list || list.querySelector(`[data-msg-id="${msg.id}"]`)) return;
    list.insertAdjacentHTML('beforeend', this.renderMessageBubble(msg));
    list.scrollTop = list.scrollHeight;
  }
};
