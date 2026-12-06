window.Router = {
  views: {
    dashboard: () => window.DashboardView,
    inbox: () => window.InboxView,
    tickets: () => window.TicketsView,
    contacts: () => window.ContactsView,
    chatbot: () => window.ChatbotView,
    automations: () => window.AutomationsView,
    analytics: () => window.AnalyticsView,
    settings: () => window.SettingsView
  },

  async navigate(viewName) {
    const view = this.views[viewName]?.();
    if (!view) return;
    window.AppState.currentView = viewName;
    document.getElementById('pageTitle').textContent = viewName;
    document.querySelectorAll('#mainNav .pd-nav-item').forEach((el) => {
      el.classList.toggle('active', el.dataset.view === viewName);
    });
    document.getElementById('sidebar').classList.remove('open');
    await view.render(document.getElementById('viewContainer'));
  },

  async openConversation(convId) {
    window.AppState.activeConversationId = convId;
    await this.navigate('inbox');
  }
};
