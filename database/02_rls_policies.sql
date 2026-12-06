CREATE OR REPLACE FUNCTION public.is_workspace_member(ws_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.workspace_members
    WHERE workspace_id = ws_id AND user_id = auth.uid()
  );
$$;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chatbots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chatbot_knowledge ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_flows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view profiles in shared workspaces" ON public.profiles
  FOR SELECT USING (
    id = auth.uid() OR EXISTS (
      SELECT 1 FROM public.workspace_members wm1
      JOIN public.workspace_members wm2 ON wm1.workspace_id = wm2.workspace_id
      WHERE wm1.user_id = auth.uid() AND wm2.user_id = profiles.id
    )
  );
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE USING (id = auth.uid());
CREATE POLICY "Users insert own profile" ON public.profiles FOR INSERT WITH CHECK (id = auth.uid());

CREATE POLICY "Members read their workspaces" ON public.workspaces FOR SELECT USING (public.is_workspace_member(id));
CREATE POLICY "Authenticated users create workspaces" ON public.workspaces FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Owners and admins update workspace" ON public.workspaces
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.workspace_members
      WHERE workspace_id = workspaces.id AND user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

CREATE POLICY "Members view roster" ON public.workspace_members FOR SELECT USING (public.is_workspace_member(workspace_id));
CREATE POLICY "Admins manage members" ON public.workspace_members
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.workspace_members wm
      WHERE wm.workspace_id = workspace_members.workspace_id
        AND wm.user_id = auth.uid()
        AND wm.role IN ('owner', 'admin')
    )
  );

CREATE POLICY "Workspace isolation: contacts" ON public.contacts FOR ALL USING (public.is_workspace_member(workspace_id));
CREATE POLICY "Workspace isolation: conversations" ON public.conversations FOR ALL USING (public.is_workspace_member(workspace_id));
CREATE POLICY "Workspace isolation: messages" ON public.messages FOR ALL USING (public.is_workspace_member(workspace_id));
CREATE POLICY "Workspace isolation: tickets" ON public.tickets FOR ALL USING (public.is_workspace_member(workspace_id));
CREATE POLICY "Workspace isolation: chatbots" ON public.chatbots FOR ALL USING (public.is_workspace_member(workspace_id));
CREATE POLICY "Workspace isolation: chatbot_knowledge" ON public.chatbot_knowledge FOR ALL USING (public.is_workspace_member(workspace_id));
CREATE POLICY "Workspace isolation: automation_flows" ON public.automation_flows FOR ALL USING (public.is_workspace_member(workspace_id));
CREATE POLICY "Workspace isolation: automation_steps" ON public.automation_steps FOR ALL USING (public.is_workspace_member(workspace_id));
CREATE POLICY "Users manage own notifications" ON public.notifications FOR ALL USING (user_id = auth.uid());
