(async function () {
  const { data } = await window.supabaseClient.auth.getSession();
  if (!data?.session) {
    window.location.href = '/index.html';
    return;
  }

  window.AppState.user = data.session.user;

  const boot = await window.PulseAPI.post('/auth/bootstrap', {});
  window.AppState.profile = boot.profile;
  window.AppState.workspaces = boot.workspaces || [];

  if (!window.AppState.workspaceId || !window.AppState.workspaces.some((w) => w.id === window.AppState.workspaceId)) {
    window.AppState.workspaceId = window.AppState.workspaces[0]?.id;
    localStorage.setItem('pd_workspace_id', window.AppState.workspaceId);
  }

  const wsSelect = document.getElementById('workspaceSelect');
  wsSelect.innerHTML = window.AppState.workspaces
    .map((w) => `<option value="${w.id}" ${w.id === window.AppState.workspaceId ? 'selected' : ''}>${escapeHtml(w.name)}</option>`)
    .join('');

  wsSelect.addEventListener('change', async () => {
    window.AppState.workspaceId = wsSelect.value;
    localStorage.setItem('pd_workspace_id', wsSelect.value);
    window.AppState.initRealtime();
    await window.Router.navigate(window.AppState.currentView);
  });

  document.getElementById('currentUserName').textContent = boot.profile.full_name;
  document.getElementById('agentStatusSelect').value = boot.profile.agent_status || 'online';
  document.getElementById('agentStatusSelect').addEventListener('change', async (e) => {
    await window.PulseAPI.patch('/auth/status', { agent_status: e.target.value });
    document.getElementById('agentStatusDot').className = `status-dot ${e.target.value} me-1`;
    window.showToast(`Status set to ${e.target.value}`);
  });

  document.getElementById('logoutBtn').addEventListener('click', async () => {
    await window.supabaseClient.auth.signOut();
    localStorage.removeItem('pd_workspace_id');
    window.location.href = '/index.html';
  });

  document.querySelectorAll('#mainNav .pd-nav-item').forEach((item) => {
    item.addEventListener('click', () => window.Router.navigate(item.dataset.view));
  });
  document.getElementById('openSidebarBtn').addEventListener('click', () => document.getElementById('sidebar').classList.add('open'));
  document.getElementById('closeSidebarBtn').addEventListener('click', () => document.getElementById('sidebar').classList.remove('open'));

  window.refreshSidebarCounters = async function () {
    const [wsData, stats] = await Promise.all([
      window.PulseAPI.get('/workspace'),
      window.PulseAPI.get('/dashboard/stats')
    ]);
    window.AppState.members = wsData.members || [];
    document.getElementById('navUnreadBadge').textContent = stats.kpis.unassignedCount;

    const unreadNotifs = (wsData.notifications || []).filter((n) => !n.is_read);
    const badge = document.getElementById('notifBadge');
    badge.textContent = unreadNotifs.length;
    badge.classList.toggle('d-none', unreadNotifs.length === 0);

    const notifList = document.getElementById('notifList');
    notifList.innerHTML = (wsData.notifications || []).length
      ? wsData.notifications
          .map((n) => `<div class="p-2 border-bottom text-start ${n.is_read ? 'opacity-75' : 'bg-light'}"><div class="fw-semibold">${escapeHtml(n.title)}</div><div class="text-muted">${escapeHtml(n.body)}</div></div>`)
          .join('')
      : '<div class="py-3 text-muted">No notifications</div>';
  };

  document.getElementById('markAllReadBtn').addEventListener('click', async () => {
    await window.PulseAPI.patch('/workspace/notifications/read-all', {});
    await window.refreshSidebarCounters();
  });

  window.AppState.initRealtime();
  await window.refreshSidebarCounters();
  await window.Router.navigate('dashboard');
})();
