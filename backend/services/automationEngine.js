const { supabaseAdmin } = require('../config/supabase');

async function runAutomations({ workspaceId, triggerType, messageText = '', contact, conversation }) {
  const { data: flows } = await supabaseAdmin
    .from('automation_flows')
    .select('*, automation_steps(*)')
    .eq('workspace_id', workspaceId)
    .eq('is_active', true)
    .eq('trigger_type', triggerType);

  if (!flows || flows.length === 0) return { triggered: false };

  let anyTriggered = false;
  const generatedMessages = [];

  for (const flow of flows) {
    const cfg = flow.trigger_config || {};

    if (triggerType === 'message_contains') {
      const keywords = Array.isArray(cfg.keywords) ? cfg.keywords : [];
      const lower = messageText.toLowerCase();
      const matched = keywords.some((k) => k && lower.includes(String(k).toLowerCase()));
      if (!matched) continue;
    }

    anyTriggered = true;
    const steps = (flow.automation_steps || []).sort((a, b) => a.step_order - b.step_order);

    for (const step of steps) {
      if (step.node_type === 'trigger') continue;

      if (step.action_type === 'add_tag' && step.config?.tag && contact) {
        const currentTags = Array.isArray(contact.tags) ? contact.tags : [];
        if (!currentTags.includes(step.config.tag)) {
          const updatedTags = [...currentTags, step.config.tag];
          await supabaseAdmin.from('contacts').update({ tags: updatedTags }).eq('id', contact.id);
          contact.tags = updatedTags;
        }
      }

      if (step.action_type === 'send_message' && step.config?.message && conversation) {
        const { data: msg } = await supabaseAdmin
          .from('messages')
          .insert({
            workspace_id: workspaceId,
            conversation_id: conversation.id,
            sender_type: 'bot',
            sender_name: `Flow: ${flow.name}`,
            content: step.config.message,
            is_internal_note: false
          })
          .select()
          .single();

        if (msg) {
          generatedMessages.push(msg);
          await supabaseAdmin
            .from('conversations')
            .update({
              last_message_preview: step.config.message,
              last_message_at: new Date().toISOString()
            })
            .eq('id', conversation.id);
        }
      }

      if (step.action_type === 'assign_agent' && step.config?.agent_id && conversation) {
        await supabaseAdmin
          .from('conversations')
          .update({ assigned_to: step.config.agent_id, status: 'open' })
          .eq('id', conversation.id);
      }

      if (step.action_type === 'handoff_human' && conversation) {
        await supabaseAdmin
          .from('conversations')
          .update({ status: 'unassigned', handled_by_ai: false })
          .eq('id', conversation.id);
      }
    }

    await supabaseAdmin
      .from('automation_flows')
      .update({ execution_count: (flow.execution_count || 0) + 1 })
      .eq('id', flow.id);
  }

  return { triggered: anyTriggered, messages: generatedMessages };
}

module.exports = { runAutomations };
