const express = require('express');
const router = express.Router();
const { supabaseAdmin } = require('../config/supabase');
const { requireAuth, requireWorkspace } = require('../middleware/auth');

router.get('/stats', requireAuth, requireWorkspace, async (req, res, next) => {
  try {
    const wsId = req.workspaceId;

    const [convRes, contactsRes, ticketsRes, botRes, flowsRes, recentConvsRes] = await Promise.all([
      supabaseAdmin.from('conversations').select('id, status, handled_by_ai, csat_rating, is_demo, created_at').eq('workspace_id', wsId),
      supabaseAdmin.from('contacts').select('id, is_online, is_demo').eq('workspace_id', wsId),
      supabaseAdmin.from('tickets').select('id, status, priority').eq('workspace_id', wsId),
      supabaseAdmin.from('chatbots').select('*').eq('workspace_id', wsId).single(),
      supabaseAdmin.from('automation_flows').select('id, name, execution_count, is_active').eq('workspace_id', wsId),
      supabaseAdmin
        .from('conversations')
        .select('id, status, subject, last_message_preview, last_message_at, is_demo, contacts(name, email, is_online)')
        .eq('workspace_id', wsId)
        .order('last_message_at', { ascending: false })
        .limit(6)
    ]);

    const conversations = convRes.data || [];
    const contacts = contactsRes.data || [];
    const tickets = ticketsRes.data || [];
    const bot = botRes.data || { conversations_handled: 0, conversations_resolved: 0 };
    const flows = flowsRes.data || [];

    const totalConversations = conversations.length;
    const unassignedCount = conversations.filter((c) => c.status === 'unassigned').length;
    const openCount = conversations.filter((c) => c.status === 'open').length;
    const solvedCount = conversations.filter((c) => c.status === 'solved').length;
    const aiHandledCount = conversations.filter((c) => c.handled_by_ai).length;

    const rated = conversations.filter((c) => typeof c.csat_rating === 'number');
    const avgCsat = rated.length
      ? Number((rated.reduce((acc, c) => acc + c.csat_rating, 0) / rated.length).toFixed(2))
      : null;

    const activeVisitors = contacts.filter((c) => c.is_online).length;
    const openTickets = tickets.filter((t) => t.status !== 'solved').length;
    const totalFlowRuns = flows.reduce((acc, f) => acc + (f.execution_count || 0), 0);

    const dailyMap = {};
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      dailyMap[d] = { date: d, total: 0, ai: 0 };
    }
    for (const c of conversations) {
      const day = new Date(c.created_at).toISOString().slice(0, 10);
      if (dailyMap[day]) {
        dailyMap[day].total += 1;
        if (c.handled_by_ai) dailyMap[day].ai += 1;
      }
    }

    res.json({
      kpis: {
        totalConversations,
        unassignedCount,
        openCount,
        solvedCount,
        aiHandledCount,
        aiResolutionRate: bot.conversations_handled
          ? Math.round((bot.conversations_resolved / bot.conversations_handled) * 100)
          : 0,
        activeVisitors,
        totalContacts: contacts.length,
        openTickets,
        totalFlowRuns,
        avgCsat
      },
      timeseries: Object.values(dailyMap),
      topFlows: flows.slice(0, 5),
      recentConversations: recentConvsRes.data || [],
      hasDemoData: conversations.some((c) => c.is_demo) || contacts.some((c) => c.is_demo)
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
