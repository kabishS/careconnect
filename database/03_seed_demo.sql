CREATE OR REPLACE FUNCTION public.seed_workspace_demo_data(p_workspace_id UUID, p_owner_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_bot_id UUID;
  v_contact_1 UUID;
  v_contact_2 UUID;
  v_conv_1 UUID;
  v_conv_2 UUID;
  v_flow_1 UUID;
BEGIN
  INSERT INTO public.chatbots (workspace_id, name, is_active, tone, confidence_threshold)
  VALUES (p_workspace_id, 'Nova AI', TRUE, 'friendly', 0.30)
  ON CONFLICT (workspace_id) DO UPDATE SET name = EXCLUDED.name
  RETURNING id INTO v_bot_id;

  INSERT INTO public.chatbot_knowledge (workspace_id, chatbot_id, source_type, question_or_title, answer_content, is_demo)
  VALUES
    (p_workspace_id, v_bot_id, 'qa', 'What are your pricing plans and free trial?', '[DEMO] We offer a 14-day free trial on all paid tiers. Starter begins at $29/mo and Growth at $59/mo with unlimited live chat seats.', TRUE),
    (p_workspace_id, v_bot_id, 'qa', 'How do I track or return my order?', '[DEMO] You can track orders in real time from Account > Orders. Unused items can be returned within 30 days for a full refund.', TRUE),
    (p_workspace_id, v_bot_id, 'article', 'API & Webhook Integration Guide', '[DEMO] Navigate to Settings > Developer to copy your Public Key and embed the JavaScript widget snippet before the closing </body> tag.', TRUE);

  INSERT INTO public.contacts (workspace_id, visitor_token, name, email, country, browser, current_page, tags, is_online, is_demo)
  VALUES (p_workspace_id, 'demo_vis_01', 'Elena Rostova [DEMO]', 'elena.demo@example.com', 'Germany', 'Chrome 131', '/pricing', ARRAY['enterprise-lead', 'demo'], TRUE, TRUE)
  RETURNING id INTO v_contact_1;

  INSERT INTO public.contacts (workspace_id, visitor_token, name, email, country, browser, current_page, tags, is_online, is_demo)
  VALUES (p_workspace_id, 'demo_vis_02', 'Marcus Vance [DEMO]', 'marcus.demo@example.com', 'United States', 'Safari 18', '/checkout', ARRAY['vip', 'demo'], FALSE, TRUE)
  RETURNING id INTO v_contact_2;

  INSERT INTO public.conversations (workspace_id, contact_id, assigned_to, status, handled_by_ai, subject, unread_count, is_demo, last_message_preview)
  VALUES (p_workspace_id, v_contact_1, NULL, 'unassigned', TRUE, 'Enterprise Plan & SSO Inquiry [DEMO]', 1, TRUE, 'Can someone from sales walk me through custom SSO?')
  RETURNING id INTO v_conv_1;

  INSERT INTO public.messages (workspace_id, conversation_id, sender_type, sender_name, content, is_internal_note)
  VALUES
    (p_workspace_id, v_conv_1, 'visitor', 'Elena Rostova [DEMO]', 'Hi! Do you support SAML SSO on the Growth plan?', FALSE),
    (p_workspace_id, v_conv_1, 'bot', 'Nova AI', '[DEMO] Starter begins at $29/mo and Growth at $59/mo. Let me connect you with a human specialist for custom SAML SSO details!', FALSE),
    (p_workspace_id, v_conv_1, 'visitor', 'Elena Rostova [DEMO]', 'Can someone from sales walk me through custom SSO?', FALSE);

  INSERT INTO public.conversations (workspace_id, contact_id, assigned_to, status, handled_by_ai, subject, unread_count, csat_rating, is_demo, last_message_preview)
  VALUES (p_workspace_id, v_contact_2, p_owner_id, 'open', FALSE, 'Webhook signature verification [DEMO]', 0, 5, TRUE, 'Thanks! Adding the X-Signature header fixed it.')
  RETURNING id INTO v_conv_2;

  INSERT INTO public.messages (workspace_id, conversation_id, sender_type, sender_id, sender_name, content, is_internal_note)
  VALUES
    (p_workspace_id, v_conv_2, 'visitor', NULL, 'Marcus Vance [DEMO]', 'Getting a 401 when verifying webhook payloads.', FALSE),
    (p_workspace_id, v_conv_2, 'agent', p_owner_id, 'Support Agent', 'Internal Note: Verified customer is on API v2; sent HMAC header snippet.', TRUE),
    (p_workspace_id, v_conv_2, 'agent', p_owner_id, 'Support Agent', 'Make sure you compute the HMAC-SHA256 over the raw request body using your workspace secret.', FALSE),
    (p_workspace_id, v_conv_2, 'visitor', NULL, 'Marcus Vance [DEMO]', 'Thanks! Adding the X-Signature header fixed it.', FALSE);

  INSERT INTO public.tickets (workspace_id, contact_id, conversation_id, assigned_to, subject, description, priority, status, is_demo)
  VALUES (p_workspace_id, v_contact_1, v_conv_1, p_owner_id, '[DEMO] Custom SAML 2.0 Metadata Exchange', 'Follow up with Elena Rostova regarding IdP XML certificate upload.', 'high', 'open', TRUE);

  INSERT INTO public.automation_flows (workspace_id, name, description, trigger_type, trigger_config, is_active, execution_count, is_demo)
  VALUES (p_workspace_id, 'Pricing Page Discount & Lead Capture [DEMO]', 'Engages visitors asking about pricing or discounts and tags them automatically.', 'message_contains', '{"keywords": ["price", "pricing", "discount", "cost"]}'::jsonb, TRUE, 14, TRUE)
  RETURNING id INTO v_flow_1;

  INSERT INTO public.automation_steps (workspace_id, flow_id, step_order, node_type, action_type, label, config)
  VALUES
    (p_workspace_id, v_flow_1, 1, 'trigger', 'on_trigger', 'Trigger: Visitor mentions pricing/discount', '{"keywords": ["price", "pricing", "discount", "cost"]}'::jsonb),
    (p_workspace_id, v_flow_1, 2, 'action', 'add_tag', 'Action: Tag Contact as "pricing-intent"', '{"tag": "pricing-intent"}'::jsonb),
    (p_workspace_id, v_flow_1, 3, 'action', 'send_message', 'Action: Send Proactive Promo Reply', '{"message": "Looking at plans? Use code WELCOME15 at checkout for 15% off your first 3 months!"}'::jsonb);
END;
$$;
