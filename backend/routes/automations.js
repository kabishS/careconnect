const express = require('express');
const router = express.Router();
const { supabaseAdmin } = require('../config/supabase');
const { requireAuth, requireWorkspace } = require('../middleware/auth');
const { sanitizeStr, requireFields } = require('../middleware/validate');

router.get('/', requireAuth, requireWorkspace, async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('automation_flows')
      .select('*, automation_steps(*)')
      .eq('workspace_id', req.workspaceId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    const flows = (data || []).map((f) => ({
      ...f,
      automation_steps: (f.automation_steps || []).sort((a, b) => a.step_order - b.step_order)
    }));
    res.json({ flows });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireWorkspace, requireFields(['name', 'trigger_type']), async (req, res, next) => {
  try {
    const { name, description, trigger_type, trigger_config, steps } = req.body;

    const { data: flow, error } = await supabaseAdmin
      .from('automation_flows')
      .insert({
        workspace_id: req.workspaceId,
        name: sanitizeStr(name, 120),
        description: sanitizeStr(description || '', 400),
        trigger_type,
        trigger_config: trigger_config || {},
        is_active: true
      })
      .select()
      .single();

    if (error) throw error;

    if (Array.isArray(steps) && steps.length > 0) {
      const stepRows = steps.map((s, idx) => ({
        workspace_id: req.workspaceId,
        flow_id: flow.id,
        step_order: idx + 1,
        node_type: s.node_type || 'action',
        action_type: s.action_type || 'send_message',
        label: sanitizeStr(s.label || `Step ${idx + 1}`, 160),
        config: s.config || {}
      }));
      await supabaseAdmin.from('automation_steps').insert(stepRows);
    }

    res.status(201).json({ flow });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireAuth, requireWorkspace, async (req, res, next) => {
  try {
    const { name, description, trigger_type, trigger_config, is_active, steps } = req.body;
    const updates = { updated_at: new Date().toISOString() };
    if (name) updates.name = sanitizeStr(name, 120);
    if (description !== undefined) updates.description = sanitizeStr(description, 400);
    if (trigger_type) updates.trigger_type = trigger_type;
    if (trigger_config) updates.trigger_config = trigger_config;
    if (typeof is_active === 'boolean') updates.is_active = is_active;

    const { data: flow, error } = await supabaseAdmin
      .from('automation_flows')
      .update(updates)
      .eq('id', req.params.id)
      .eq('workspace_id', req.workspaceId)
      .select()
      .single();

    if (error) throw error;

    if (Array.isArray(steps)) {
      await supabaseAdmin.from('automation_steps').delete().eq('flow_id', flow.id);
      if (steps.length > 0) {
        const stepRows = steps.map((s, idx) => ({
          workspace_id: req.workspaceId,
          flow_id: flow.id,
          step_order: idx + 1,
          node_type: s.node_type || 'action',
          action_type: s.action_type || 'send_message',
          label: sanitizeStr(s.label || `Step ${idx + 1}`, 160),
          config: s.config || {}
        }));
        await supabaseAdmin.from('automation_steps').insert(stepRows);
      }
    }

    res.json({ flow });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, requireWorkspace, async (req, res, next) => {
  try {
    const { error } = await supabaseAdmin
      .from('automation_flows')
      .delete()
      .eq('id', req.params.id)
      .eq('workspace_id', req.workspaceId);

    if (error) throw error;
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
