window.TicketsView = {
  async render(container) {
    const { tickets } = await window.PulseAPI.get('/tickets');
    container.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-3">
        <p class="text-muted small mb-0">Manage asynchronous customer email/escalated tickets.</p>
        <button class="btn btn-primary btn-sm" data-bs-toggle="modal" data-bs-target="#newTicketModal"><i class="bi bi-plus-lg me-1"></i>Create Ticket</button>
      </div>
      <div class="kpi-card p-0 overflow-hidden"><div class="table-responsive"><table class="table table-hover align-middle mb-0">
        <thead class="table-light small"><tr><th>#</th><th>Subject</th><th>Customer</th><th>Priority</th><th>Status</th><th>Created</th></tr></thead>
        <tbody>${tickets.length ? tickets.map((t) => `<tr><td class="fw-semibold text-muted">#${t.ticket_number}</td><td><div class="fw-semibold">${escapeHtml(t.subject)}</div><div class="small text-muted text-truncate" style="max-width:340px;">${escapeHtml(t.description)}</div></td><td class="small">${escapeHtml(t.contacts?.name || 'Manual Entry')}</td><td><span class="badge bg-${t.priority === 'urgent' || t.priority === 'high' ? 'danger' : 'secondary'}">${t.priority}</span></td><td><select class="form-select form-select-sm w-auto" onchange="window.TicketsView.updateStatus('${t.id}', this.value)"><option value="open" ${t.status === 'open' ? 'selected' : ''}>Open</option><option value="pending" ${t.status === 'pending' ? 'selected' : ''}>Pending</option><option value="solved" ${t.status === 'solved' ? 'selected' : ''}>Solved</option></select></td><td class="small text-muted">${new Date(t.created_at).toLocaleDateString()}</td></tr>`).join('') : '<tr><td colspan="6" class="text-center py-4 text-muted">No tickets yet.</td></tr>'}</tbody>
      </table></div></div>
      <div class="modal fade" id="newTicketModal" tabindex="-1"><div class="modal-dialog"><form class="modal-content" id="createTicketForm">
        <div class="modal-header"><h6 class="modal-title fw-bold">New Support Ticket</h6><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
        <div class="modal-body">
          <div class="mb-3"><label class="form-label small fw-semibold">Subject</label><input type="text" id="tSubject" class="form-control" required /></div>
          <div class="mb-3"><label class="form-label small fw-semibold">Priority</label><select id="tPriority" class="form-select"><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></div>
          <div class="mb-3"><label class="form-label small fw-semibold">Description</label><textarea id="tDesc" class="form-control" rows="3" required></textarea></div>
        </div>
        <div class="modal-footer"><button type="submit" class="btn btn-primary">Create Ticket</button></div>
      </form></div></div>`;

    document.getElementById('createTicketForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await window.PulseAPI.post('/tickets', {
        subject: document.getElementById('tSubject').value,
        priority: document.getElementById('tPriority').value,
        description: document.getElementById('tDesc').value
      });
      bootstrap.Modal.getInstance(document.getElementById('newTicketModal')).hide();
      window.showToast('Ticket created', 'success');
      this.render(container);
    });
  },
  async updateStatus(id, status) {
    await window.PulseAPI.patch(`/tickets/${id}`, { status });
    window.showToast('Ticket status updated');
  }
};
