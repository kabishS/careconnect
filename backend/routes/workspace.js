const express = require('express');
const router = express.Router();
const { supabaseAdmin } = require('../config/supabase');
const { requireAuth, requireWorkspace, requireAdminRole } = require('../middleware/auth');
const { sanitizeStr, requireFields } = require('../middleware/validate');

router.get('/', requireAuth, requireWorkspace, async (req, res, next) => {
  try {
    const [wsRes, membersRes, notifRes] = await Promise.all([
      supabaseAdmin.from('workspaces').select('*').eq('id', req.workspaceId).single(),
      supabaseAdmin
        .from('workspace_members')
        .select('id, role, joined_at, profiles(id, full_name, email, agent_status)')
        .eq('workspace_id', req.workspaceId),
      supabaseAdmin
        .from('notifications')
        .select('*')
        .eq('workspace_id', req.workspaceId)
        .eq('user_id', req.user.id)
        .order('created_at', { ascending: false })
        .limit(15)
    ]);

    res.json({
      workspace: wsRes.data,
      members: membersRes.data || [],
      notifications: notifRes.data || []
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/', requireAuth, requireWorkspace, requireAdminRole, async (req, res, next) => {
  try {
    const updates = {};
    if (req.body.name) updates.name = sanitizeStr(req.body.name, 100);
    if (req.body.widget_color) updates.widget_color = sanitizeStr(req.body.widget_color, 20);
    if (req.body.widget_welcome_title) updates.widget_welcome_title = sanitizeStr(req.body.widget_welcome_title, 100);
    if (req.body.widget_welcome_subtitle) updates.widget_welcome_subtitle = sanitizeStr(req.body.widget_welcome_subtitle, 200);
    if (['left', 'right'].includes(req.body.widget_position)) updates.widget_position = req.body.widget_position;
    if (typeof req.body.prechat_enabled === 'boolean') updates.prechat_enabled = req.body.prechat_enabled;

    const { data, error } = await supabaseAdmin
      .from('workspaces')
      .update(updates)
      .eq('id', req.workspaceId)
      .select()
      .single();

    if (error) throw error;
    res.json({ workspace: data });
  } catch (err) {
    next(err);
  }
});

router.post('/members', requireAuth, requireWorkspace, requireAdminRole, requireFields(['email', 'role']), async (req, res, next) => {
  try {
    const email = sanitizeStr(req.body.email, 160).toLowerCase();
    const role = ['admin', 'agent'].includes(req.body.role) ? req.body.role : 'agent';

    const { data: targetProfile } = await supabaseAdmin
      .from('profiles')
      .select('id, full_name, email')
      .eq('email', email)
      .single();

    if (!targetProfile) {
      return res.status(404).json({
        error: 'No registered user found with that email. Ask your teammate to sign up first, then add them here.'
      });
    }

    const { data, error } = await supabaseAdmin
      .from('workspace_members')
      .upsert(
        { workspace_id: req.workspaceId, user_id: targetProfile.id, role },
        { onConflict: 'workspace_id,user_id' }
      )
      .select('id, role, joined_at, profiles(id, full_name, email, agent_status)')
      .single();

    if (error) throw error;
    res.status(201).json({ member: data });
  } catch (err) {
    next(err);
  }
});

router.patch('/notifications/read-all', requireAuth, requireWorkspace, async (req, res, next) => {
  try {
    await supabaseAdmin
      .from('notifications')
      .update({ is_read: true })
      .eq('workspace_id', req.workspaceId)
      .eq('user_id', req.user.id);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
