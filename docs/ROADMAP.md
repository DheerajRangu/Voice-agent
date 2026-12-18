# Roadmap

1. Frontend demo implemented. See PROGRESS.md for verification and limits.
2. Development foundation implemented with FastAPI, PostgreSQL and Alembic, authentication, organizations, membership and role checks, tenant isolation tests, agent, lead and campaign APIs and frontend integration. Remaining account work includes email verification and recovery, platform administration, stricter database privileges and production controls.
3. Local streaming engine and browser speech controls implemented. Initial language checks complete. Native-speaker evaluation, real-device speech testing and improved multilingual quality remain open.
4. Local document extraction, approval, versioning, embedding and agent-scoped extractive answers implemented. Production parser isolation, retrieval evaluation and large asynchronous indexing jobs remain open.
5. Local call simulation, media framing, offline speech, monitoring, controlled campaign steps, opt-outs, call history and operator takeover implemented. Live carrier integration, webhook authentication, phone routing, production permissions, cost controls, scheduling and retries remain pending. See TELEPHONY.md.
6. Internal appointments, reminders, lead qualification, simulated call outcomes, follow-up approval, local message drafts, CSV export and disconnected integration catalog implemented. External calendar synchronization, WhatsApp, email delivery, CRM connections and background jobs remain pending.
7. Local reporting, usage metering, INR pricing scenarios and campaign budget controls implemented. Provider reconciliation, payments and subscription lifecycle remain disconnected.
8. Local readiness checks and deployment files implemented. See OPERATIONS.md for the outstanding container, device, security and production validation work.
