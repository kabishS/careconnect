window.DashboardView = {
  chart: null,
  async render(container) {
    const data = await window.PulseAPI.get('/dashboard/stats');
    const { kpis, timeseries, recentConversations, hasDemoData } = data;
    document.getElementById('demoBannerBadge').classList.toggle('d-none', !hasDemoData);

    container.innerHTML = `
      <div class="row g-3 mb-4">
        <div class="col-sm-6 col-xl-3"><div class="kpi-card"><div class="d-flex justify-content-between align-items-center mb-2"><span class="text-muted small fw-semibold">Total Conversations</span><div class="kpi-icon bg-primary-subtle text-primary"><i class="bi bi-chat-dots-fill"></i></div></div><h3 class="fw-bold mb-1">${kpis.totalConversations}</h3><div class="small text-muted">${kpis.unassignedCount} unassigned · ${kpis.openCount} open</div></div></div>
        <div class="col-sm-6 col-xl-3"><div class="kpi-card"><div class="d-flex justify-content-between align-items-center mb-2"><span class="text-muted small fw-semibold">AI Resolution Rate</span><div class="kpi-icon text-primary" style="background:#eef2ff;"><i class="bi bi-robot"></i></div></div><h3 class="fw-bold mb-1">${kpis.aiResolutionRate}%</h3><div class="small text-muted">${kpis.aiHandledCount} chats handled by AI</div></div></div>
        <div class="col-sm-6 col-xl-3"><div class="kpi-card"><div class="d-flex justify-content-between align-items-center mb-2"><span class="text-muted small fw-semibold">Live Visitors & Contacts</span><div class="kpi-icon bg-success-subtle text-success"><i class="bi bi-people-fill"></i></div></div><h3 class="fw-bold mb-1">${kpis.activeVisitors} <span class="fs-6 fw-normal text-muted">online</span></h3><div class="small text-muted">${kpis.totalContacts} total CRM contacts</div></div></div>
        <div class="col-sm-6 col-xl-3"><div class="kpi-card"><div class="d-flex justify-content-between align-items-center mb-2"><span class="text-muted small fw-semibold">Open Tickets & Flows</span><div class="kpi-icon bg-warning-subtle text-warning"><i class="bi bi-lightning-charge-fill"></i></div></div><h3 class="fw-bold mb-1">${kpis.openTickets} <span class="fs-6 fw-normal text-muted">tickets</span></h3><div class="small text-muted">${kpis.totalFlowRuns} automated flow runs</div></div></div>
      </div>
      <div class="row g-3">
        <div class="col-lg-8"><div class="kpi-card h-100"><div class="d-flex justify-content-between align-items-center mb-3"><h6 class="fw-bold mb-0">7-Day Conversation Volume (Database Records)</h6><button class="btn btn-sm btn-primary" onclick="window.Router.navigate('inbox')">Open Inbox</button></div><canvas id="dashboardVolumeChart" height="115"></canvas></div></div>
        <div class="col-lg-4"><div class="kpi-card h-100"><h6 class="fw-bold mb-3">Recent Conversations</h6><div class="list-group list-group-flush">${recentConversations.length ? recentConversations.map((c) => `<button type="button" class="list-group-item list-group-item-action px-0" onclick="window.Router.openConversation('${c.id}')"><div class="d-flex justify-content-between align-items-center"><strong class="small">${escapeHtml(c.contacts?.name || 'Visitor')}</strong><span class="badge bg-${c.status === 'unassigned' ? 'danger' : c.status === 'open' ? 'primary' : 'success'}">${c.status}</span></div><div class="small text-muted text-truncate">${escapeHtml(c.last_message_preview || '')}</div></button>`).join('') : '<div class="text-muted small py-3">No conversations recorded yet.</div>'}</div></div></div>
      </div>`;

    const ctx = document.getElementById('dashboardVolumeChart');
    if (this.chart) this.chart.destroy();
    this.chart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: timeseries.map((d) => d.date.slice(5)),
        datasets: [
          { label: 'Total Chats', data: timeseries.map((d) => d.total), backgroundColor: '#0566ff', borderRadius: 6 },
          { label: 'AI Assisted', data: timeseries.map((d) => d.ai), backgroundColor: '#10b981', borderRadius: 6 }
        ]
      },
      options: { responsive: true, scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } } }
    });
  }
};
