# REA (Reverse Engineer Anything) Investigation Ledger: Tidio Architecture

## 1. Target Decomposition
- **Admin SPA Shell**: Slim left rail (`Dashboard`, `Inbox`, `Tickets`, `AI Agent`, `Flows`, `Customers`, `Analytics`, `Settings`) + bottom agent status switcher (`Online`, `Away`, `Offline`).
- **4-Pane Inbox**: Folder filter rail -> Conversation queue -> Live thread (Public reply, Yellow Internal Note, Quick Macros, Agent assignment, Solve/Reopen, Chat-to-Ticket escalation) -> Right CRM sidebar.
- **AI Agent (Lyro-inspired)**: Knowledge base ingestion (Q&A, docs, URLs), tone & confidence threshold configuration, interactive Playground tester, and automatic human handoff when confidence falls below threshold or visitor requests a human.
- **Visual Flow Builder**: Trigger (`first_visit`, `message_contains`) -> Action (`add_tag`, `send_message`, `assign_agent`, `handoff_human`) execution pipeline.
- **Embeddable Customer Widget**: Shadow-DOM-isolated vanilla JS widget exposing `window.PulseChatApi` (`open`, `close`, `hide`, `show`, `identify`, `on`).
