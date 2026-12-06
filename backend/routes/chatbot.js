const express = require('express');
const router = express.Router();
const { supabaseAdmin } = require('../config/supabase');
const { requireAuth, requireWorkspace } = require('../middleware/auth');
const { sanitizeStr, requireFields } = require('../middleware/validate');
const { generateBotResponse } = require('../services/aiEngine');

router.get('/', requireAuth, requireWorkspace, async (req, res, next) => {
  try {
    let { data: bot } = await supabaseAdmin
      .from('chatbots')
      .select('*')
      .eq('workspace_id', req.workspaceId)
      .single();

    if (!bot) {
      const created = await supabaseAdmin
        .from('chatbots')
        .insert({ workspace_id: req.workspaceId })
        .select()
        .single();
      bot = created.data;
    }

    const { data: knowledge } = await supabaseAdmin
      .from('chatbot_knowledge')
      .select('*')
      .eq('workspace_id', req.workspaceId)
      .order('created_at', { ascending: false });

    res.json({ chatbot: bot, knowledge: knowledge || [] });
  } catch (err) {
    next(err);
  }
});

router.patch('/', requireAuth, requireWorkspace, async (req, res, next) => {
  try {
    const updates = { updated_at: new Date().toISOString() };
    if (req.body.name) updates.name = sanitizeStr(req.body.name, 80);
    if (typeof req.body.is_active === 'boolean') updates.is_active = req.body.is_active;
    if (['friendly', 'professional', 'concise'].includes(req.body.tone)) updates.tone = req.body.tone;
    if (req.body.welcome_message) updates.welcome_message = sanitizeStr(req.body.welcome_message, 500);
    if (req.body.handoff_message) updates.handoff_message = sanitizeStr(req.body.handoff_message, 500);
    if (req.body.confidence_threshold !== undefined) {
      updates.confidence_threshold = Math.min(0.95, Math.max(0.1, Number(req.body.confidence_threshold)));
    }

    const { data, error } = await supabaseAdmin
      .from('chatbots')
      .update(updates)
      .eq('workspace_id', req.workspaceId)
      .select()
      .single();

    if (error) throw error;
    res.json({ chatbot: data });
  } catch (err) {
    next(err);
  }
});

router.post('/knowledge', requireAuth, requireWorkspace, requireFields(['question_or_title', 'answer_content']), async (req, res, next) => {
  try {
    const { data: bot } = await supabaseAdmin
      .from('chatbots')
      .select('id')
      .eq('workspace_id', req.workspaceId)
      .single();

    const { data, error } = await supabaseAdmin
      .from('chatbot_knowledge')
      .insert({
        workspace_id: req.workspaceId,
        chatbot_id: bot.id,
        source_type: ['qa', 'article', 'url'].includes(req.body.source_type) ? req.body.source_type : 'qa',
        question_or_title: sanitizeStr(req.body.question_or_title, 300),
        answer_content: sanitizeStr(req.body.answer_content, 4000),
        source_url: sanitizeStr(req.body.source_url, 400) || null
      })
      .select()
      .single();

    if (error) throw error;
    res.status(201).json({ item: data });
  } catch (err) {
    next(err);
  }
});

router.delete('/knowledge/:id', requireAuth, requireWorkspace, async (req, res, next) => {
  try {
    const { error } = await supabaseAdmin
      .from('chatbot_knowledge')
      .delete()
      .eq('id', req.params.id)
      .eq('workspace_id', req.workspaceId);

    if (error) throw error;
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

router.post('/playground', requireAuth, requireWorkspace, requireFields(['message']), async (req, res, next) => {
  try {
    const result = await generateBotResponse(req.workspaceId, sanitizeStr(req.body.message, 1000), true);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
