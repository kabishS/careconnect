window.ContactsView = {
  async render(container) {
    const { contacts } = await window.PulseAPI.get('/contacts');
    container.innerHTML = `
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <input type="search" id="contactSearchInput" class="form-control form-control-sm" style="max-width:300px;" placeholder="Filter contacts by name, email, tag..." />
        <button class="btn btn-primary btn-sm" data-bs-toggle="modal" data-bs-target="#addContactModal"><i class="bi bi-person-plus-fill me-1"></i>Add Contact</button>
      </div>
      <div class="kpi-card p-0 overflow-hidden"><div class="table-responsive"><table class="table table-hover align-middle mb-0" id="contactsTable">
        <thead class="table-light small"><tr><th>Customer</th><th>Email</th><th>Status</th><th>Tags</th><th>Last Seen</th><th>Actions</th></tr></thead>
        <tbody>${contacts.map((c) => `<tr><td class="fw-semibold">${escapeHtml(c.name)}</td><td class="small">${escapeHtml(c.email || '—')}</td><td><span class="badge bg-${c.is_online ? 'success' : 'secondary'}">${c.is_online ? 'Online' : 'Offline'}</span></td><td>${(c.tags || []).map((t) => `<span class="badge bg-light text-dark border me-1">${escapeHtml(t)}</span>`).join('')}</td><td class="small text-muted">${new Date(c.last_seen_at).toLocaleString()}</td><td><button class="btn btn-sm btn-outline-danger" onclick="window.ContactsView.remove('${c.id}')"><i class="bi bi-trash"></i></button></td></tr>`).join('')}</tbody>
      </table></div></div>
      <div class="modal fade" id="addContactModal" tabindex="-1"><div class="modal-dialog"><form class="modal-content" id="addContactForm">
        <div class="modal-header"><h6 class="modal-title fw-bold">Add CRM Contact</h6><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
        <div class="modal-body">
          <div class="mb-2"><label class="form-label small fw-semibold">Full Name</label><input type="text" id="cName" class="form-control" required /></div>
          <div class="mb-2"><label class="form-label small fw-semibold">Email</label><input type="email" id="cEmail" class="form-control" /></div>
          <div class="mb-2"><label class="form-label small fw-semibold">Tags (comma-separated)</label><input type="text" id="cTags" class="form-control" placeholder="lead, vip" /></div>
        </div>
        <div class="modal-footer"><button type="submit" class="btn btn-primary">Save Contact</button></div>
      </form></div></div>`;

    document.getElementById('addContactForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await window.PulseAPI.post('/contacts', {
        name: document.getElementById('cName').value,
        email: document.getElementById('cEmail').value,
        tags: document.getElementById('cTags').value.split(',').map((s) => s.trim()).filter(Boolean)
      });
      bootstrap.Modal.getInstance(document.getElementById('addContactModal')).hide();
      window.showToast('Contact saved', 'success');
      this.render(container);
    });
  },
  async remove(id) {
    await window.PulseAPI.delete(`/contacts/${id}`);
    window.showToast('Contact removed');
    this.render(document.getElementById('viewContainer'));
  }
};
