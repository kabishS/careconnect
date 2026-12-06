window.AutomationsView = {
  async render(container) {
    const { flows } = await window.PulseAPI.get('/automations');
    container.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-3">
        <p class="text-muted small mb-0">Build visual trigger-to-action automation flows for website visitors.</p>
        <button class="btn btn-primary btn-sm" data-bs-toggle="modal" data-bs-target="#newFlowModal"><i class="bi bi-plus-lg me-1"></i>New Automation Flow</button>
      </div>
      <div class="row g-3">${flows.map((f) => `
        <div class="col-lg-6"><div class="kpi-card h-100">
          <div class="d-flex justify-content-between align-items-start mb-2">
            <div><h6 class="fw-bold mb-1">${escapeHtml(f.name)}</h6><span class="badge bg-primary-subtle text-primary">Trigger: ${escapeHtml(f.trigger_type)}</span><span class="badge bg-light text-dark border ms-1">${f.execution_count} runs</span></div>
            <div class="d-flex align-items-center gap-2"><div class="form-check form-switch mb-0"><input class="form-check-input" type="checkbox" ${f.is_active ? 'checked' : ''} onchange="window.AutomationsView.toggle('${f.id}', this.checked)" /></div><button class="btn btn-sm btn-outline-danger" onclick="window.AutomationsView.remove('${f.id}')"><i class="bi bi-trash"></i></button></div>
          </div>
          <div class="flow-canvas mt-3">${(f.automation_steps || []).map((s, idx) => `${idx > 0 ? '<div class="flow-connector"></div>' : ''}<div class="flow-node ${s.node_type}"><div class="small fw-bold text-uppercase text-muted">${escapeHtml(s.node_type)}</div><div class="fw-semibold small">${escapeHtml(s.label)}</div></div>`).join('')}</div>
        </div></div>`).join('')}</div>
      <div class="modal fade" id="newFlowModal" tabindex="-1"><div class="modal-dialog"><form class="modal-content" id="newFlowForm">
        <div class="modal-header"><h6 class="modal-title fw-bold">Visual Flow Builder</h6><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
        <div class="modal-body">
          <div class="mb-2"><label class="form-label small fw-semibold">Flow Name</label><input type="text" id="flowName" class="form-control" required placeholder="Discount Offer Flow" /></div>
          <div class="mb-2"><label class="form-label small fw-semibold">Trigger Event</label><select id="flowTrigger" class="form-select"><option value="message_contains">Visitor Message Contains Keywords</option><option value="first_visit">First Visit on Site</option></select></div>
          <div class="mb-2"><label class="form-label small fw-semibold">Keywords (comma-separated)</label><input type="text" id="flowKeywords" class="form-control" placeholder="refund, shipping, discount" /></div>
          <div class="mb-2"><label class="form-label small fw-semibold">Action 1: Apply Contact Tag</label><input type="text" id="flowTag" class="form-control" placeholder="vip-support" /></div>
          <div class="mb-2"><label class="form-label small fw-semibold">Action 2: Automated Reply Message</label><textarea id="flowReply" class="form-control" rows="2" required placeholder="Hi! Here is our instant shipping guide..."></textarea></div>
        </div>
        <div class="modal-footer"><button type="submit" class="btn btn-primary">Publish Flow</button></div>
      </form></div></div>`;

    document.getElementById('newFlowForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const keywords = document.getElementById('flowKeywords').value.split(',').map((s) => s.trim()).filter(Boolean);
      const tag = document.getElementById('flowTag').value.trim();
      const reply = document.getElementById('flowReply').value.trim();
      const triggerType = document.getElementById('flowTrigger').value;
      const steps = [{ node_type: 'trigger', action_type: 'on_trigger', label: `Trigger: ${triggerType}`, config: { keywords } }];
      if (tag) steps.push({ node_type: 'action', action_type: 'add_tag', label: `Tag Contact: "${tag}"`, config: { tag } });
      steps.push({ node_type: 'action', action_type: 'send_message', label: `Send Message: "${reply.slice(0, 42)}..."`, config: { message: reply } });

      await window.PulseAPI.post('/automations', {
        name: document.getElementById('flowName').value,
        trigger_type: triggerType,
        trigger_config: { keywords },
        steps
      });
      bootstrap.Modal.getInstance(document.getElementById('newFlowModal')).hide();
      window.showToast('Automation flow published', 'success');
      this.render(container);
    });
  },
  async toggle(id, is_active) {
    await window.PulseAPI.put(`/automations/${id}`, { is_active });
    window.showToast(`Flow ${is_active ? 'activated' : 'paused'}`);
  },
  async remove(id) {
    await window.PulseAPI.delete(`/automations/${id}`);
    window.showToast('Flow deleted');
    this.render(document.getElementById('viewContainer'));
  }
};
