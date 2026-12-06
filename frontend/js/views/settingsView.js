window.SettingsView = {
  async render(container) {
    const { workspace, members } = await window.PulseAPI.get('/workspace');
    const embedSnippet = `<script src="${window.location.origin}/widget/pulsedesk-widget.js" data-public-key="${workspace.public_key}" async></script>`;
    container.innerHTML = `
      <div class="row g-3">
        <div class="col-lg-6">
          <div class="kpi-card mb-3">
            <h6 class="fw-bold mb-3">Workspace & Chat Widget Appearance</h6>
            <form id="wsSettingsForm">
              <div class="mb-2"><label class="form-label small fw-semibold">Workspace Name</label><input type="text" id="wsName" class="form-control form-control-sm" value="${escapeHtml(workspace.name)}" /></div>
              <div class="row g-2 mb-2">
                <div class="col-6"><label class="form-label small fw-semibold">Brand Accent Color</label><input type="color" id="wsColor" class="form-control form-control-color w-100" value="${workspace.widget_color}" /></div>
                <div class="col-6"><label class="form-label small fw-semibold">Screen Position</label><select id="wsPosition" class="form-select form-select-sm"><option value="right" ${workspace.widget_position === 'right' ? 'selected' : ''}>Bottom Right</option><option value="left" ${workspace.widget_position === 'left' ? 'selected' : ''}>Bottom Left</option></select></div>
              </div>
              <div class="mb-2"><label class="form-label small fw-semibold">Widget Welcome Title</label><input type="text" id="wsTitle" class="form-control form-control-sm" value="${escapeHtml(workspace.widget_welcome_title)}" /></div>
              <div class="mb-3"><label class="form-label small fw-semibold">Widget Subtitle</label><input type="text" id="wsSubtitle" class="form-control form-control-sm" value="${escapeHtml(workspace.widget_welcome_subtitle)}" /></div>
              <button type="submit" class="btn btn-primary btn-sm">Save Appearance</button>
            </form>
          </div>
          <div class="kpi-card">
            <h6 class="fw-bold mb-2">Install Embeddable Customer Widget</h6>
            <p class="small text-muted">Paste this single script tag before <code>&lt;/body&gt;</code> on any website:</p>
            <textarea class="form-control form-control-sm font-monospace bg-light mb-2" rows="3" readonly id="embedCodeBox">${escapeHtml(embedSnippet)}</textarea>
            <button class="btn btn-sm btn-outline-primary" id="copyEmbedBtn"><i class="bi bi-clipboard me-1"></i>Copy Embed Code</button>
          </div>
        </div>
        <div class="col-lg-6">
          <div class="kpi-card">
            <h6 class="fw-bold mb-3">Team Members & Roles (${members.length})</h6>
            <form id="inviteMemberForm" class="input-group input-group-sm mb-3">
              <input type="email" id="inviteEmail" class="form-control" placeholder="Registered teammate email..." required />
              <select id="inviteRole" class="form-select" style="max-width:110px;"><option value="agent">Agent</option><option value="admin">Admin</option></select>
              <button class="btn btn-primary" type="submit">Add</button>
            </form>
            <ul class="list-group list-group-flush">${members.map((m) => `<li class="list-group-item px-0 d-flex justify-content-between align-items-center"><div><div class="fw-semibold small">${escapeHtml(m.profiles.full_name)}</div><div class="small text-muted">${escapeHtml(m.profiles.email)}</div></div><span class="badge bg-secondary text-uppercase">${m.role}</span></li>`).join('')}</ul>
          </div>
        </div>
      </div>`;

    document.getElementById('wsSettingsForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await window.PulseAPI.patch('/workspace', {
        name: document.getElementById('wsName').value,
        widget_color: document.getElementById('wsColor').value,
        widget_position: document.getElementById('wsPosition').value,
        widget_welcome_title: document.getElementById('wsTitle').value,
        widget_welcome_subtitle: document.getElementById('wsSubtitle').value
      });
      window.showToast('Workspace settings updated', 'success');
    });

    document.getElementById('copyEmbedBtn').addEventListener('click', () => {
      navigator.clipboard.writeText(embedSnippet);
      window.showToast('Embed snippet copied to clipboard', 'success');
    });

    document.getElementById('inviteMemberForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await window.PulseAPI.post('/workspace/members', {
        email: document.getElementById('inviteEmail').value,
        role: document.getElementById('inviteRole').value
      });
      window.showToast('Team member added', 'success');
      this.render(container);
    });
  }
};
