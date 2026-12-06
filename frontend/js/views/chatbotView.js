window.ChatbotView = {
  async render(container) {
    const { chatbot, knowledge } = await window.PulseAPI.get('/chatbot');
    container.innerHTML = `
      <div class="row g-3">
        <div class="col-lg-7">
          <div class="kpi-card mb-3">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <h6 class="fw-bold mb-0"><i class="bi bi-robot text-primary me-2"></i>AI Agent Configuration</h6>
              <div class="form-check form-switch"><input class="form-check-input" type="checkbox" id="botActiveSwitch" ${chatbot.is_active ? 'checked' : ''} /><label class="form-check-label small fw-semibold" for="botActiveSwitch">Active on Widget</label></div>
            </div>
            <form id="botConfigForm" class="row g-2">
              <div class="col-md-4"><label class="form-label small fw-semibold">Agent Name</label><input type="text" id="botNameInput" class="form-control form-control-sm" value="${escapeHtml(chatbot.name)}" /></div>
              <div class="col-md-4"><label class="form-label small fw-semibold">Tone</label><select id="botToneInput" class="form-select form-select-sm"><option value="friendly" ${chatbot.tone === 'friendly' ? 'selected' : ''}>Friendly</option><option value="professional" ${chatbot.tone === 'professional' ? 'selected' : ''}>Professional</option><option value="concise" ${chatbot.tone === 'concise' ? 'selected' : ''}>Concise</option></select></div>
              <div class="col-md-4"><label class="form-label small fw-semibold">Confidence Threshold</label><input type="number" step="0.05" min="0.1" max="0.9" id="botThresholdInput" class="form-control form-control-sm" value="${chatbot.confidence_threshold}" /></div>
              <div class="col-12"><label class="form-label small fw-semibold">Human Handoff Message</label><input type="text" id="botHandoffInput" class="form-control form-control-sm" value="${escapeHtml(chatbot.handoff_message)}" /></div>
              <div class="col-12 text-end mt-2"><button type="submit" class="btn btn-sm btn-primary">Save AI Settings</button></div>
            </form>
          </div>
          <div class="kpi-card">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <h6 class="fw-bold mb-0">Knowledge Base Sources (${knowledge.length})</h6>
              <button class="btn btn-sm btn-outline-primary" data-bs-toggle="modal" data-bs-target="#addKbModal"><i class="bi bi-plus-lg me-1"></i>Add Q&A / Doc</button>
            </div>
            <div class="list-group list-group-flush">${knowledge.map((k) => `<div class="list-group-item px-0 d-flex justify-content-between align-items-start gap-2"><div><div class="fw-semibold small">${escapeHtml(k.question_or_title)}</div><div class="small text-muted">${escapeHtml(k.answer_content)}</div></div><button class="btn btn-sm btn-outline-danger" onclick="window.ChatbotView.deleteKb('${k.id}')"><i class="bi bi-trash"></i></button></div>`).join('')}</div>
          </div>
        </div>
        <div class="col-lg-5">
          <div class="kpi-card d-flex flex-column" style="height: 540px;">
            <h6 class="fw-bold mb-1">Interactive AI Playground</h6>
            <p class="small text-muted mb-2">Test how ${escapeHtml(chatbot.name)} answers or triggers human handoff.</p>
            <div id="playgroundFeed" class="flex-grow-1 overflow-y-auto bg-light rounded-3 p-3 mb-2 d-flex flex-column"><div class="msg-row bot"><div class="msg-bubble">${escapeHtml(chatbot.welcome_message)}</div></div></div>
            <form id="playgroundForm" class="input-group"><input type="text" id="playgroundInput" class="form-control form-control-sm" placeholder="Ask a test question (e.g., pricing plans)..." required /><button class="btn btn-primary btn-sm" type="submit">Test</button></form>
          </div>
        </div>
      </div>
      <div class="modal fade" id="addKbModal" tabindex="-1"><div class="modal-dialog"><form class="modal-content" id="addKbForm">
        <div class="modal-header"><h6 class="modal-title fw-bold">Train AI with New Knowledge</h6><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
        <div class="modal-body">
          <div class="mb-3"><label class="form-label small fw-semibold">Question or Topic Title</label><input type="text" id="kbTitle" class="form-control" required /></div>
          <div class="mb-3"><label class="form-label small fw-semibold">Verified Answer Content</label><textarea id="kbAnswer" class="form-control" rows="4" required></textarea></div>
        </div>
        <div class="modal-footer"><button type="submit" class="btn btn-primary">Add to Knowledge Base</button></div>
      </form></div></div>`;

    document.getElementById('botConfigForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await window.PulseAPI.patch('/chatbot', {
        name: document.getElementById('botNameInput').value,
        tone: document.getElementById('botToneInput').value,
        confidence_threshold: Number(document.getElementById('botThresholdInput').value),
        handoff_message: document.getElementById('botHandoffInput').value,
        is_active: document.getElementById('botActiveSwitch').checked
      });
      window.showToast('AI configuration saved', 'success');
    });

    document.getElementById('addKbForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await window.PulseAPI.post('/chatbot/knowledge', {
        question_or_title: document.getElementById('kbTitle').value,
        answer_content: document.getElementById('kbAnswer').value
      });
      bootstrap.Modal.getInstance(document.getElementById('addKbModal')).hide();
      window.showToast('Knowledge added', 'success');
      this.render(container);
    });

    document.getElementById('playgroundForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = document.getElementById('playgroundInput');
      const feed = document.getElementById('playgroundFeed');
      const text = input.value.trim();
      if (!text) return;
      input.value = '';
      feed.insertAdjacentHTML('beforeend', `<div class="msg-row agent"><div class="msg-bubble">${escapeHtml(text)}</div></div>`);
      const res = await window.PulseAPI.post('/chatbot/playground', { message: text });
      const badge = res.handoff
        ? `<span class="badge bg-warning text-dark mt-1">Handoff Triggered (${escapeHtml(res.reason)})</span>`
        : `<span class="badge bg-success mt-1">Confidence: ${res.confidence}</span>`;
      feed.insertAdjacentHTML('beforeend', `<div class="msg-row bot"><div class="msg-bubble">${escapeHtml(res.reply)}<div>${badge}</div></div></div>`);
      feed.scrollTop = feed.scrollHeight;
    });
  },
  async deleteKb(id) {
    await window.PulseAPI.delete(`/chatbot/knowledge/${id}`);
    window.showToast('Knowledge item deleted');
    this.render(document.getElementById('viewContainer'));
  }
};
