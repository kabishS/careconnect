const express = require('express');
const router = express.Router();
const { supabaseAdmin } = require('../config/supabase');
const { requireAuth } = require('../middleware/auth');
const { sanitizeStr, requireFields } = require('../middleware/validate');

router.post('/bootstrap', requireAuth, async (req, res, next) => {
  try {
    const userId = req.user.id;
    const email = req.user.email;
    const fullName = sanitizeStr(req.body.full_name || req.user.user_metadata?.full_name || email.split('@')[0], 100);
    const workspaceName = sanitizeStr(req.body.workspace_name || `${fullName}'s Support Hub`, 100);

    const { data: profile, error: profErr } = await supabaseAdmin
      .from('profiles')
      .upsert({ id: userId, email, full_name: fullName }, { onConflict: 'id' })
      .select()
      .single();

    if (profErr) throw profErr;

    const { data: memberships } = await supabaseAdmin
      .from('workspace_members')
      .select('role, workspaces(*)')
      .eq('user_id', userId);

    if (memberships && memberships.length > 0) {
      return res.json({
        profile,
        workspaces: memberships.map((m) => ({ ...m.workspaces, role: m.role }))
      });
    }

    const slug = `${workspaceName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Math.floor(1000 + Math.random() * 9000)}`;
    const { data: workspace, error: wsErr } = await supabaseAdmin
      .from('workspaces')
      .insert({ name: workspaceName, slug, created_by: userId })
      .select()
      .single();

    if (wsErr) throw wsErr;

    await supabaseAdmin.from('workspace_members').insert({
      workspace_id: workspace.id,
      user_id: userId,
      role: 'owner'
    });

    await supabaseAdmin.rpc('seed_workspace_demo_data', {
      p_workspace_id: workspace.id,
      p_owner_id: userId
    });

    res.status(201).json({
      profile,
      workspaces: [{ ...workspace, role: 'owner' }]
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/status', requireAuth, requireFields(['agent_status']), async (req, res, next) => {
  try {
    const allowed = ['online', 'away', 'offline'];
    const status = req.body.agent_status;
    if (!allowed.includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .update({ agent_status: status, updated_at: new Date().toISOString() })
      .eq('id', req.user.id)
      .select()
      .single();

    if (error) throw error;
    res.json({ profile: data });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
