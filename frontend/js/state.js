window.AppState = {
  user: null,
  profile: null,
  workspaces: [],
  workspaceId: localStorage.getItem('pd_workspace_id') || null,
  currentWorkspace: null,
  members: [],
  currentView: 'dashboard',
  activeConversationId: null,
  inboxFilter: 'all',
  realtimeChannel: null,

  initRealtime() {
    if (this.realtimeChannel) {
      window.supabaseClient.removeChannel(this.realtimeChannel);
    }
    if (!this.workspaceId) return;

    this.realtimeChannel = window.supabaseClient
      .channel(`ws-${this.workspaceId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: `workspace_id=eq.${this.workspaceId}` }, (payload) => {
        if (this.currentView === 'inbox' && window.InboxView?.onRealtimeMessage) {
          window.InboxView.onRealtimeMessage(payload.new);
        }
        window.refreshSidebarCounters();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations', filter: `workspace_id=eq.${this.workspaceId}` }, () => {
        if (this.currentView === 'inbox' && window.InboxView?.loadConversations) {
          window.InboxView.loadConversations();
        }
        window.refreshSidebarCounters();
      })
      .subscribe();
  }
};
