const express = require('express');
const router = express.Router();
const { supabaseAdmin } = require('../config/supabase');
const { requireAuth, requireWorkspace } = require('../middleware/auth');
const { sanitizeStr, requireFields } = require('../middleware/validate');

router.get('/', requireAuth, requireWorkspace, async (req, res, next) => {
  try {
    const { search, online } = req.query;
    let query = supabaseAdmin
      .from('contacts')
      .select('*')
      .eq('workspace_id', req.workspaceId)
      .order('last_seen_at', { ascending: false });

    if (online === 'true') query = query.eq('is_online', true);

    const { data, error } = await query;
    if (error) throw error;

    let contacts = data || [];
    if (search) {
      const q = search.toLowerCase();
      contacts = contacts.filter(
        (c) =>
          c.name?.toLowerCase().includes(q) ||
          c.email?.toLowerCase().includes(q) ||
          (c.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    }

    res.json({ contacts });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireWorkspace, requireFields(['name']), async (req, res, next) => {
  try {
    const tags = Array.isArray(req.body.tags)
      ? req.body.tags.map((t) => sanitizeStr(t, 40)).filter(Boolean)
      : [];

    const { data, error } = await supabaseAdmin
      .from('contacts')
      .insert({
        workspace_id: req.workspaceId,
        name: sanitizeStr(req.body.name, 120),
        email: sanitizeStr(req.body.email, 160) || null,
        phone: sanitizeStr(req.body.phone, 40) || null,
        country: sanitizeStr(req.body.country || 'Unknown', 80),
        tags
      })
      .select()
      .single();

    if (error) throw error;
    res.status(201).json({ contact: data });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireAuth, requireWorkspace, async (req, res, next) => {
  try {
    const updates = {};
    if (req.body.name) updates.name = sanitizeStr(req.body.name, 120);
    if (req.body.email !== undefined) updates.email = sanitizeStr(req.body.email, 160) || null;
    if (req.body.phone !== undefined) updates.phone = sanitizeStr(req.body.phone, 40) || null;
    if (Array.isArray(req.body.tags)) {
      updates.tags = req.body.tags.map((t) => sanitizeStr(t, 40)).filter(Boolean);
    }

    const { data, error } = await supabaseAdmin
      .from('contacts')
      .update(updates)
      .eq('id', req.params.id)
      .eq('workspace_id', req.workspaceId)
      .select()
      .single();

    if (error) throw error;
    res.json({ contact: data });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, requireWorkspace, async (req, res, next) => {
  try {
    const { error } = await supabaseAdmin
      .from('contacts')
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
