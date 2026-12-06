const { supabaseAdmin } = require('../config/supabase');

const HUMAN_HANDOFF_KEYWORDS = [
  'human', 'agent', 'person', 'representative', 'manager', 'speak to someone', 'real person', 'support agent'
];

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2);
}

async function generateBotResponse(workspaceId, userMessage, isPlayground = false) {
  const { data: bot } = await supabaseAdmin
    .from('chatbots')
    .select('*')
    .eq('workspace_id', workspaceId)
    .single();

  if (!bot || (!bot.is_active && !isPlayground)) {
    return { handled: false, handoff: false, confidence: 0 };
  }

  const lowerMsg = userMessage.toLowerCase();

  if (HUMAN_HANDOFF_KEYWORDS.some((kw) => lowerMsg.includes(kw))) {
    return {
      handled: true,
      handoff: true,
      reason: 'Visitor explicitly requested a human agent',
      confidence: 1.0,
      botName: bot.name,
      reply: bot.handoff_message
    };
  }

  const { data: kbEntries } = await supabaseAdmin
    .from('chatbot_knowledge')
    .select('*')
    .eq('workspace_id', workspaceId)
    .eq('is_active', true);

  if (!kbEntries || kbEntries.length === 0) {
    return {
      handled: true,
      handoff: true,
      reason: 'Knowledge base empty',
      confidence: 0,
      botName: bot.name,
      reply: bot.handoff_message
    };
  }

  const queryTokens = new Set(tokenize(userMessage));
  let bestEntry = null;
  let bestScore = 0;

  for (const entry of kbEntries) {
    const docTokens = tokenize(`${entry.question_or_title} ${entry.answer_content}`);
    if (docTokens.length === 0 || queryTokens.size === 0) continue;

    let matches = 0;
    for (const qt of queryTokens) {
      if (docTokens.includes(qt)) matches++;
    }
    const score = matches / Math.sqrt(queryTokens.size * Math.min(docTokens.length, 18));
    if (score > bestScore) {
      bestScore = score;
      bestEntry = entry;
    }
  }

  const threshold = Number(bot.confidence_threshold || 0.30);

  if (!bestEntry || bestScore < threshold) {
    return {
      handled: true,
      handoff: true,
      reason: `Low confidence (${bestScore.toFixed(2)} < ${threshold})`,
      confidence: Number(bestScore.toFixed(2)),
      botName: bot.name,
      reply: bot.handoff_message
    };
  }

  let finalReply = bestEntry.answer_content;

  if (process.env.LLM_API_KEY) {
    try {
      const llmRes = await fetch(process.env.LLM_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.LLM_API_KEY}`
        },
        body: JSON.stringify({
          model: process.env.LLM_MODEL || 'llama-3.1-8b-instant',
          messages: [
            {
              role: 'system',
              content: `You are ${bot.name}, a ${bot.tone} support AI. Answer strictly using this verified knowledge snippet: "${bestEntry.answer_content}". Keep it under 3 sentences.`
            },
            { role: 'user', content: userMessage }
          ],
          temperature: 0.2
        })
      });
      if (llmRes.ok) {
        const llmJson = await llmRes.json();
        const generated = llmJson.choices?.[0]?.message?.content?.trim();
        if (generated) finalReply = generated;
      }
    } catch (_) {}
  }

  if (!isPlayground) {
    await supabaseAdmin
      .from('chatbots')
      .update({
        conversations_handled: (bot.conversations_handled || 0) + 1,
        conversations_resolved: (bot.conversations_resolved || 0) + 1
      })
      .eq('id', bot.id);
  }

  return {
    handled: true,
    handoff: false,
    confidence: Number(Math.min(0.99, bestScore).toFixed(2)),
    matchedTitle: bestEntry.question_or_title,
    botName: bot.name,
    reply: finalReply
  };
}

module.exports = { generateBotResponse };
