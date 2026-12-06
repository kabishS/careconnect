window.AnalyticsView = {
  async render(container) {
    const { kpis, topFlows } = await window.PulseAPI.get('/dashboard/stats');
    container.innerHTML = `
      <div class="row g-3 mb-4">
        <div class="col-md-4"><div class="kpi-card"><div class="text-muted small">Human vs AI Split</div><h4 class="fw-bold mt-1">${kpis.totalConversations - kpis.aiHandledCount} Human / ${kpis.aiHandledCount} AI</h4></div></div>
        <div class="col-md-4"><div class="kpi-card"><div class="text-muted small">Resolution Rate</div><h4 class="fw-bold mt-1">${kpis.totalConversations ? Math.round((kpis.solvedCount / kpis.totalConversations) * 100) : 0}% Solved</h4></div></div>
        <div class="col-md-4"><div class="kpi-card"><div class="text-muted small">Average CSAT Score</div><h4 class="fw-bold mt-1">${kpis.avgCsat ? `${kpis.avgCsat} / 5.0 ★` : 'No ratings yet'}</h4></div></div>
      </div>
      <div class="kpi-card">
        <h6 class="fw-bold mb-3">Automation Flow Execution Breakdown</h6>
        <ul class="list-group list-group-flush">${topFlows.map((f) => `<li class="list-group-item d-flex justify-content-between px-0"><span>${escapeHtml(f.name)}</span><strong>${f.execution_count} triggers</strong></li>`).join('')}</ul>
      </div>`;
  }
};
