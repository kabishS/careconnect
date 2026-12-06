const express = require('express');
const router = express.Router();
const { supabaseAdmin } = require('../config/supabase');
const { requireAuth, requireWorkspace } = require('../middleware/auth');
const { sanitizeStr, requireFields } = require('../middleware/validate');

router.get('/', requireAuth, requireWorkspace, async (req, res, next) => {
  try {
    const { status } = req.query;
    let query = supabaseAdmin
      .from('tickets')
      .select('*, contacts(name, email), assigned_profile:profiles!tickets_assigned_to_fkey(full_name)')
      .eq('workspace_id', req.workspaceId)
      .order('created_at', { ascending: false });

    if (status && status !== 'all') query = query.eq('status', status);

    const { data, error } = await query;
    if (error) throw error;
    res.json({ tickets: data || [] });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireWorkspace, requireFields(['subject', 'description']), async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('tickets')
      .insert({
        workspace_id: req.workspaceId,
        contact_id: req.body.contact_id || null,
        assigned_to: req.body.assigned_to || req.user.id,
        subject: sanitizeStr(req.body.subject, 200),
        description: sanitizeStr(req.body.description, 4000),
        priority: ['low', 'normal', 'high', 'urgent'].includes(req.body.priority) ? req.body.priority : 'normal',
        status: 'open'
      })
      .select()
      .single();

    if (error) throw error;
    res.status(201).json({ ticket: data });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireAuth, requireWorkspace, async (req, res, next) => {
  try {
    const updates = { updated_at: new Date().toISOString() };
    if (['open', 'pending', 'solved'].includes(req.body.status)) updates.status = req.body.status;
    if (['low', 'normal', 'high', 'urgent'].includes(req.body.priority)) updates.priority = req.body.priority;
    if (req.body.assigned_to !== undefined) updates.assigned_to = req.body.assigned_to || null;

    const { data, error } = await supabaseAdmin
      .from('tickets')
      .update(updates)
      .eq('id', req.params.id)
      .eq('workspace_id', req.workspaceId)
      .select()
      .single();

    if (error) throw error;
    res.json({ ticket: data });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
