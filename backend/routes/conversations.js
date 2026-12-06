const express = require('express');
const router = express.Router();
const { supabaseAdmin } = require('../config/supabase');
const { requireAuth, requireWorkspace } = require('../middleware/auth');
const { sanitizeStr, requireFields } = require('../middleware/validate');

router.get('/', requireAuth, requireWorkspace, async (req, res, next) => {
  try {
    const { status, search } = req.query;
    let query = supabaseAdmin
      .from('conversations')
      .select('*, contacts(*), assigned_profile:profiles!conversations_assigned_to_fkey(id, full_name, email)')
      .eq('workspace_id', req.workspaceId)
      .order('last_message_at', { ascending: false });

    if (status && status !== 'all') query = query.eq('status', status);

    const { data, error } = await query;
    if (error) throw error;

    let items = data || [];
    if (search) {
      const q = search.toLowerCase();
      items = items.filter(
        (c) =>
          c.subject?.toLowerCase().includes(q) ||
          c.last_message_preview?.toLowerCase().includes(q) ||
          c.contacts?.name?.toLowerCase().includes(q) ||
          c.contacts?.email?.toLowerCase().includes(q)
      );
    }

    res.json({ conversations: items });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/messages', requireAuth, requireWorkspace, async (req, res, next) => {
  try {
    const { data: conv, error: cErr } = await supabaseAdmin
      .from('conversations')
      .select('*, contacts(*)')
      .eq('id', req.params.id)
      .eq('workspace_id', req.workspaceId)
      .single();

    if (cErr || !conv) return res.status(404).json({ error: 'Conversation not found' });

    const { data: messages, error: mErr } = await supabaseAdmin
      .from('messages')
      .select('*')
      .eq('conversation_id', conv.id)
      .order('created_at', { ascending: true });

    if (mErr) throw mErr;

    if (conv.unread_count > 0) {
      await supabaseAdmin.from('conversations').update({ unread_count: 0 }).eq('id', conv.id);
    }

    res.json({ conversation: conv, messages: messages || [] });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/messages', requireAuth, requireWorkspace, requireFields(['content']), async (req, res, next) => {
  try {
    const content = sanitizeStr(req.body.content, 5000);
    const isInternal = Boolean(req.body.is_internal_note);

    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('full_name')
      .eq('id', req.user.id)
      .single();

    const { data: msg, error } = await supabaseAdmin
      .from('messages')
      .insert({
        workspace_id: req.workspaceId,
        conversation_id: req.params.id,
        sender_type: 'agent',
        sender_id: req.user.id,
        sender_name: profile?.full_name || req.user.email,
        content,
        is_internal_note: isInternal
      })
      .select()
      .single();

    if (error) throw error;

    const updates = { last_message_at: new Date().toISOString() };
    if (!isInternal) updates.last_message_preview = content;

    const { data: currentConv } = await supabaseAdmin
      .from('conversations')
      .select('status, assigned_to')
      .eq('id', req.params.id)
      .single();

    if (currentConv && currentConv.status === 'unassigned' && !isInternal) {
      updates.status = 'open';
      updates.assigned_to = req.user.id;
    }

    await supabaseAdmin.from('conversations').update(updates).eq('id', req.params.id);

    res.status(201).json({ message: msg });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireAuth, requireWorkspace, async (req, res, next) => {
  try {
    const updates = {};
    if (req.body.status && ['unassigned', 'open', 'solved'].includes(req.body.status)) {
      updates.status = req.body.status;
    }
    if (req.body.assigned_to !== undefined) {
      updates.assigned_to = req.body.assigned_to || null;
      if (req.body.assigned_to && !updates.status) updates.status = 'open';
    }

    const { data, error } = await supabaseAdmin
      .from('conversations')
      .update(updates)
      .eq('id', req.params.id)
      .eq('workspace_id', req.workspaceId)
      .select()
      .single();

    if (error) throw error;
    res.json({ conversation: data });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/convert-ticket', requireAuth, requireWorkspace, async (req, res, next) => {
  try {
    const { data: conv } = await supabaseAdmin
      .from('conversations')
      .select('*')
      .eq('id', req.params.id)
      .eq('workspace_id', req.workspaceId)
      .single();

    if (!conv) return res.status(404).json({ error: 'Conversation not found' });

    const { data: ticket, error } = await supabaseAdmin
      .from('tickets')
      .insert({
        workspace_id: req.workspaceId,
        contact_id: conv.contact_id,
        conversation_id: conv.id,
        assigned_to: conv.assigned_to || req.user.id,
        subject: sanitizeStr(req.body.subject || conv.subject || 'Escalated Chat Ticket', 200),
        description: sanitizeStr(req.body.description || conv.last_message_preview || 'Converted from live chat.', 3000),
        priority: ['low', 'normal', 'high', 'urgent'].includes(req.body.priority) ? req.body.priority : 'normal',
        status: 'open'
      })
      .select()
      .single();

    if (error) throw error;
    res.status(201).json({ ticket });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
