const express = require('express');
const router = express.Router();
const { supabaseAdmin } = require('../config/supabase');
const { sanitizeStr, requireFields } = require('../middleware/validate');
const { generateBotResponse } = require('../services/aiEngine');
const { runAutomations } = require('../services/automationEngine');

router.get('/:publicKey/boot', async (req, res, next) => {
  try {
    const { data: ws, error } = await supabaseAdmin
      .from('workspaces')
      .select('id, name, public_key, widget_color, widget_welcome_title, widget_welcome_subtitle, widget_position, prechat_enabled')
      .eq('public_key', req.params.publicKey)
      .single();

    if (error || !ws) return res.status(404).json({ error: 'Invalid workspace public key' });

    const { data: onlineMembers } = await supabaseAdmin
      .from('workspace_members')
      .select('profiles!inner(agent_status)')
      .eq('workspace_id', ws.id)
      .eq('profiles.agent_status', 'online');

    const isOnline = (onlineMembers || []).length > 0;
    const visitorToken = sanitizeStr(req.query.visitor_token || '', 120);

    let messages = [];
    let conversationId = null;

    if (visitorToken) {
      const { data: contact } = await supabaseAdmin
        .from('contacts')
        .select('id')
        .eq('workspace_id', ws.id)
        .eq('visitor_token', visitorToken)
        .single();

      if (contact) {
        await supabaseAdmin
          .from('contacts')
          .update({ is_online: true, last_seen_at: new Date().toISOString() })
          .eq('id', contact.id);

        const { data: conv } = await supabaseAdmin
          .from('conversations')
          .select('id')
          .eq('workspace_id', ws.id)
          .eq('contact_id', contact.id)
          .neq('status', 'solved')
          .order('created_at', { ascending: false })
          .limit(1)
          .single();

        if (conv) {
          conversationId = conv.id;
          const { data: msgs } = await supabaseAdmin
            .from('messages')
            .select('id, sender_type, sender_name, content, created_at')
            .eq('conversation_id', conv.id)
            .eq('is_internal_note', false)
            .order('created_at', { ascending: true });
          messages = msgs || [];
        }
      }
    }

    res.json({
      workspace: {
        id: ws.id,
        name: ws.name,
        color: ws.widget_color,
        welcomeTitle: ws.widget_welcome_title,
        welcomeSubtitle: ws.widget_welcome_subtitle,
        position: ws.widget_position,
        prechatEnabled: ws.prechat_enabled,
        status: isOnline ? 'online' : 'offline'
      },
      supabaseConfig: {
        url: process.env.SUPABASE_URL,
        anonKey: process.env.SUPABASE_ANON_KEY
      },
      conversationId,
      messages
    });
  } catch (err) {
    next(err);
  }
});

router.post('/:publicKey/message', requireFields(['visitor_token', 'content']), async (req, res, next) => {
  try {
    const { data: ws } = await supabaseAdmin
      .from('workspaces')
      .select('id, created_by')
      .eq('public_key', req.params.publicKey)
      .single();

    if (!ws) return res.status(404).json({ error: 'Invalid workspace public key' });

    const visitorToken = sanitizeStr(req.body.visitor_token, 120);
    const content = sanitizeStr(req.body.content, 3000);
    const visitorName = sanitizeStr(req.body.name || 'Website Visitor', 100);
    const visitorEmail = sanitizeStr(req.body.email || '', 160) || null;
    const currentPage = sanitizeStr(req.body.current_page || '/', 300);

    let { data: contact } = await supabaseAdmin
      .from('contacts')
      .select('*')
      .eq('workspace_id', ws.id)
      .eq('visitor_token', visitorToken)
      .single();

    let isFirstVisit = false;
    if (!contact) {
      isFirstVisit = true;
      const inserted = await supabaseAdmin
        .from('contacts')
        .insert({
          workspace_id: ws.id,
          visitor_token: visitorToken,
          name: visitorName,
          email: visitorEmail,
          current_page: currentPage,
          is_online: true
        })
        .select()
        .single();
      contact = inserted.data;
    } else {
      const contactUpdates = { is_online: true, current_page: currentPage, last_seen_at: new Date().toISOString() };
      if (visitorName && visitorName !== 'Website Visitor') contactUpdates.name = visitorName;
      if (visitorEmail) contactUpdates.email = visitorEmail;
      const updated = await supabaseAdmin
        .from('contacts')
        .update(contactUpdates)
        .eq('id', contact.id)
        .select()
        .single();
      contact = updated.data;
    }

    let { data: conversation } = await supabaseAdmin
      .from('conversations')
      .select('*')
      .eq('workspace_id', ws.id)
      .eq('contact_id', contact.id)
      .neq('status', 'solved')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (!conversation) {
      const createdConv = await supabaseAdmin
        .from('conversations')
        .insert({
          workspace_id: ws.id,
          contact_id: contact.id,
          status: 'unassigned',
          channel: 'live_chat',
          subject: content.slice(0, 60),
          unread_count: 1,
          last_message_preview: content
        })
        .select()
        .single();
      conversation = createdConv.data;

      if (ws.created_by) {
        await supabaseAdmin.from('notifications').insert({
          workspace_id: ws.id,
          user_id: ws.created_by,
          title: `New chat from ${contact.name}`,
          body: content.slice(0, 120),
          link_view: 'inbox'
        });
      }
    } else {
      await supabaseAdmin
        .from('conversations')
        .update({
          unread_count: (conversation.unread_count || 0) + 1,
          last_message_preview: content,
          last_message_at: new Date().toISOString()
        })
        .eq('id', conversation.id);
    }

    const { data: visitorMsg } = await supabaseAdmin
      .from('messages')
      .insert({
        workspace_id: ws.id,
        conversation_id: conversation.id,
        sender_type: 'visitor',
        sender_name: contact.name,
        content,
        is_internal_note: false
      })
      .select()
      .single();

    const botReplies = [];

    if (isFirstVisit) {
      const firstRun = await runAutomations({
        workspaceId: ws.id,
        triggerType: 'first_visit',
        messageText: content,
        contact,
        conversation
      });
      if (firstRun.messages) botReplies.push(...firstRun.messages);
    }

    const keywordRun = await runAutomations({
      workspaceId: ws.id,
      triggerType: 'message_contains',
      messageText: content,
      contact,
      conversation
    });
    if (keywordRun.messages) botReplies.push(...keywordRun.messages);

    if (!conversation.assigned_to && !keywordRun.triggered) {
      const aiResult = await generateBotResponse(ws.id, content, false);
      if (aiResult.handled && aiResult.reply) {
        const { data: aiMsg } = await supabaseAdmin
          .from('messages')
          .insert({
            workspace_id: ws.id,
            conversation_id: conversation.id,
            sender_type: 'bot',
            sender_name: aiResult.botName || 'Nova AI',
            content: aiResult.reply,
            is_internal_note: false,
            metadata: { confidence: aiResult.confidence, handoff: aiResult.handoff }
          })
          .select()
          .single();

        if (aiMsg) botReplies.push(aiMsg);

        await supabaseAdmin
          .from('conversations')
          .update({
            handled_by_ai: !aiResult.handoff,
            ai_handoff_reason: aiResult.handoff ? aiResult.reason : null,
            status: aiResult.handoff ? 'unassigned' : conversation.status,
            last_message_preview: aiResult.reply,
            last_message_at: new Date().toISOString()
          })
          .eq('id', conversation.id);
      }
    }

    res.status(201).json({
      conversationId: conversation.id,
      visitorMessage: visitorMsg,
      botReplies
    });
  } catch (err) {
    next(err);
  }
});

router.post('/:publicKey/csat', requireFields(['conversation_id', 'rating']), async (req, res, next) => {
  try {
    const rating = Math.min(5, Math.max(1, Number(req.body.rating)));
    await supabaseAdmin
      .from('conversations')
      .update({ csat_rating: rating })
      .eq('id', req.body.conversation_id);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
