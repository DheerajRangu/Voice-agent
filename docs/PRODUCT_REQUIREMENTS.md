You are acting as a senior full-stack software engineer, AI architect,
UI/UX designer, real-time communication engineer and DevOps engineer.

We are building a commercial AI-powered voice calling platform from
scratch. This is a real client project intended for production use.

Read this entire specification carefully before starting development.

==========================================================
1. PROJECT INFORMATION
==========================================================

Product Name: R-REX Voice
Developed By: R-REX Solutions
First Client: MOMO IT Technologies
Product Type: AI Voice Calling and Business Automation SaaS
Platform: Responsive Web Application
Primary Market: India

We want to develop an intelligent, multilingual AI voice calling
platform that businesses can use to automate sales, customer
engagement, lead qualification, appointment scheduling, customer
support and follow-ups.

Our first customer is MOMO IT Technologies. The architecture must
allow us to onboard additional businesses in the future without
rebuilding the entire application.

The application must be:

- Extremely user-friendly
- Futuristic
- Premium and professional
- Fast and responsive
- Secure
- Scalable
- Cost-efficient
- Easy to maintain
- Modular
- Suitable for non-technical business users
- Ready for future commercial expansion

The final product should feel like a premium AI product combining
the simplicity of Google Gemini, the visual refinement of Apple,
and the usability of modern SaaS platforms.

We want to minimize development and operational expenses wherever
possible without compromising essential functionality, security,
reliability or user experience.

==========================================================
2. UNDERSTAND THE CLIENT REQUIREMENTS
==========================================================

MOMO IT Technologies requires an intelligent AI Voice Calling Agent
that can automate business development, customer engagement and
sales operations.

The AI agent must eventually be capable of:

1. Automatically calling eligible potential leads and customers.
2. Receiving incoming customer calls.
3. Conducting natural real-time voice conversations.
4. Understanding customer enquiries.
5. Answering questions intelligently.
6. Explaining company products and services.
7. Communicating in English, Telugu and Hindi.
8. Understanding mixed-language conversations.
9. Qualifying potential customers.
10. Identifying interested and uninterested customers.
11. Scheduling appointments.
12. Automatically following up with interested leads.
13. Transferring calls to human executives.
14. Integrating with existing CRM systems.
15. Sending WhatsApp messages.
16. Sending emails.
17. Generating conversation transcripts.
18. Generating automatic call summaries.
19. Analysing customer sentiment.
20. Providing intelligent sales reports.
21. Managing customer consent and opt-outs.
22. Monitoring call performance.
23. Managing multiple AI agents.
24. Tracking operating expenses.
25. Providing a centralized business management dashboard.

The business owner should be able to operate the entire platform
without understanding programming, APIs, LLMs, telephony or AI
infrastructure.

==========================================================
3. PRODUCT EXPERIENCE
==========================================================

The complete user journey should be extremely simple.

Step 1:
The business administrator logs into the platform.

Step 2:
They enter their company details, services, business hours,
pricing information and contact details.

Step 3:
They upload company brochures, PDFs, FAQs, documents and other
approved business information.

Step 4:
They create an AI voice agent.

Step 5:
They select the agent's name, voice, language, behaviour,
personality and conversation objective.

Step 6:
They test the AI agent directly through their browser microphone.

Step 7:
They upload customer leads using CSV or Excel.

Step 8:
They create a calling campaign.

Step 9:
The system validates telephone numbers, calling permissions,
consent records, suppression lists and campaign settings.

Step 10:
The administrator reviews estimated usage and starts an eligible
calling campaign.

Step 11:
The AI conducts conversations with customers.

Step 12:
The system automatically generates transcripts, summaries,
lead classifications and recommended next actions.

Step 13:
Interested customers can receive approved follow-ups and
appointment confirmations.

Step 14:
The administrator reviews everything through an analytics dashboard.

The entire experience should require minimal training.

==========================================================
4. UI/UX DESIGN DIRECTION
==========================================================

I have attached two reference images.

Image 1: R-REX Voice Studio.
Image 2: R-REX Voice Campaign Dashboard.

Treat these images as the primary visual design references.

Recreate the overall layout, proportions, spacing, typography,
visual hierarchy, colour combinations and premium appearance
as closely as practical.

Do not display the reference screenshots as the application.

Build the actual interface using functional components,
responsive layouts, SVG graphics, CSS and WebGL where appropriate.

The final application should feel futuristic, elegant,
minimalistic, intelligent and expensive.

DESIGN INSPIRATION:

- Google Gemini conversational interface
- Apple Intelligence colour combinations
- Apple liquid glass
- macOS sidebar layouts
- Apple-style rounded controls
- Soft translucent surfaces
- Aurora gradients
- Floating AI voice orb
- Subtle lighting effects
- Smooth micro-interactions
- Premium typography

Avoid:

- Generic Bootstrap dashboards
- Excessive gradients
- Excessive glassmorphism
- Oversized dashboard cards
- Harsh borders
- Unnecessary decorative elements
- Excessively dark backgrounds
- Cluttered layouts
- Random emoji icons
- Aggressive animations
- Cheap-looking neon effects
- Unnecessary text
- Fake functionality
- Unresponsive buttons
- Excessive empty space

Every screen must follow one consistent design system.

==========================================================
5. COLOUR SYSTEM
==========================================================

Implement a centralized design token system using CSS variables.

LIGHT THEME

Main background:
#FFFFFF

Secondary background:
#F7F9FC

Sidebar background:
#F2F5FA

Card background:
#FFFFFF

Primary text:
#111827

Secondary text:
#64748B

Muted text:
#94A3B8

Primary blue:
#007AFF

Deep blue:
#0057FF

Sky blue:
#40C8FF

Indigo:
#5856D6

Purple:
#8B5CF6

Violet:
#AF52DE

Pink:
#FF5AC8

Coral:
#FF6B81

Success:
#34C759

Warning:
#FF9500

Danger:
#FF3B30

Borders:
#E5EAF2

PRIMARY GRADIENT:

#00C6FF
#007AFF
#5856D6
#AF52DE
#FF5AC8

DARK THEME

Main background:
#090B10

Secondary background:
#11141C

Sidebar:
#10131A

Cards:
#171B24

Primary text:
#F8FAFC

Secondary text:
#A1A8B8

Implement light mode, dark mode and system default.

Light mode should be the initial visual experience.

Use subtle shadows, refined highlights and individually designed
interactive states.

Maintain accessible text contrast in both themes.

==========================================================
6. TYPOGRAPHY AND SPACING
==========================================================

Use:

- Inter or a similar premium open-source font
- Native system fonts where appropriate
- Suitable Telugu and Hindi font fallbacks
- Lucide React icons

Typography hierarchy:

Page titles: 28–34px
Main greeting: 48–64px
Section titles: 20–24px
Card titles: 16–18px
Body text: 14–16px
Secondary text: 13–14px
Captions: 12–13px

Spacing system:

4px
8px
12px
16px
20px
24px
32px
40px
48px

Border radius:

Small controls: 10px
Buttons: 12–16px
Cards: 16–22px
Dialogs: 24px
Pill controls: 999px

Use consistent spacing, visual alignment and responsive grids.

==========================================================
7. TECHNICAL STACK
==========================================================

Use a cost-effective, maintainable architecture.

FRONTEND

- React
- TypeScript
- Vite
- Tailwind CSS
- Motion for React
- Lucide React
- React Router
- Zustand
- TanStack Query
- React Hook Form
- Zod
- Recharts
- Three.js or React Three Fiber for the voice orb

BACKEND

- Python
- FastAPI
- SQLAlchemy
- Pydantic
- Alembic
- WebSockets
- Async programming

DATABASE

- PostgreSQL
- pgvector
- Redis when required

AI AND VOICE

- Provider-independent AI architecture
- Pipecat where appropriate
- Gemini API as an initial LLM candidate
- Sarvam AI as an Indian-language speech provider candidate
- Browser speech capabilities for initial low-cost testing
- Optional local AI models
- Streaming speech recognition
- Streaming speech synthesis
- Voice activity detection
- Retrieval-Augmented Generation

TELEPHONY

- Exotel as the initial integration candidate
- Provider-independent telephony interface
- SIP and WebRTC support where required
- Real-time audio streaming
- Webhook processing

AUTOMATION

- Python background workers
- Redis-backed jobs when required
- Scheduled follow-ups
- Reliable job retries
- Avoid external automation subscriptions initially

DEPLOYMENT

- Docker
- Docker Compose
- Nginx or Caddy
- Linux VPS
- HTTPS
- Automated backups
- Structured logs
- Health checks

Use stable, compatible dependency versions.

Verify current official documentation before implementing
third-party integrations.

Do not purchase services, create paid resources or make real
outbound calls during initial development.

==========================================================
8. APPLICATION NAVIGATION
==========================================================

Create a premium collapsible left sidebar similar to the attached
reference images.

Top section:

- R-REX Voice logo
- Collapse and expand control

MAIN NAVIGATION

1. Voice Studio
2. AI Agents
3. Campaigns
4. Leads
5. Live Calls
6. Call History
7. Knowledge Base
8. Appointments
9. Follow-ups
10. Analytics

SECONDARY NAVIGATION

11. Integrations
12. Usage & Billing
13. Settings

Bottom section:

- User profile picture
- User name
- Role
- Workspace settings
- Logout

Group secondary navigation appropriately to prevent clutter.

The sidebar must support:

- Expanded mode
- Compact icon-only mode
- Tooltips
- Smooth transitions
- Active page highlighting
- Mobile drawer
- Keyboard navigation

TOP NAVIGATION BAR

- Current page title
- Workspace selector
- Notifications
- Help
- Theme toggle
- User profile where appropriate

The default workspace is MOMO IT Technologies.

==========================================================
9. VOICE STUDIO — MOST IMPORTANT PAGE
==========================================================

This is the main landing screen after login.

Follow the first attached reference image closely.

The interface should feel like a premium conversational AI
assistant.

The centre of the screen must contain a beautiful animated
three-dimensional AI voice orb.

The orb should feature:

- Liquid glass material
- Flowing internal ribbons
- Transparent layers
- Blue, purple, pink and cyan gradients
- Subtle reflections
- Soft glow
- Smooth organic movement
- Floating animation
- Ambient lighting
- Audio-reactive deformation
- Soft shadow underneath
- Flowing waveform lines extending horizontally

Build the orb using Three.js, React Three Fiber and shaders
where appropriate.

Do not use a static screenshot as the orb.

The orb must support the following states:

IDLE
Slow floating movement and subtle colour changes.

LISTENING
The orb reacts to actual microphone input.
Blue and cyan colours become more prominent.

THINKING
The internal ribbons rotate smoothly.
Purple and indigo colours become more prominent.

SPEAKING
The orb reacts to AI audio playback.
The waveform responds dynamically.

MUTED
Movement reduces and colours become subdued.

ERROR
A subtle warning state appears with a clear recovery action.

CALL ENDED
The orb returns smoothly to its idle state.

Optimize GPU usage.

Provide an attractive lightweight CSS or SVG fallback for
devices that cannot run WebGL efficiently.

Respect reduced-motion preferences.

Below the orb:

Display a personalized greeting.

Example:

Hello, Amrutha

Ready to test your voice agent?

Use a blue-to-purple gradient for the greeting.

Below the greeting:

- AI agent selector
- Language selector

Language options:

- English
- Telugu
- Hindi
- Auto Detect, when supported

Primary action:

Start Test Call

The button should have a microphone icon, premium blue gradient,
subtle shadow and smooth interaction states.

Below this section:

Three shortcut cards:

- Create Campaign
- Import Leads
- Add Knowledge

Each shortcut must navigate to a functional workflow.

==========================================================
10. ACTIVE VOICE CONVERSATION
==========================================================

When the user starts a test call:

- Request microphone permission.
- Clearly identify the selected agent.
- Show the animated voice orb.
- Display the call duration.
- Display the current conversation state.
- Display an optional live transcript.
- Allow microphone muting.
- Allow interrupting AI speech.
- Allow ending the conversation.
- Display audio input and output controls.

Provide a text-based alternative for users who cannot access
their microphone.

Support natural turn-taking.

The user should be able to interrupt the AI while it is speaking.

Cancel outdated AI responses and audio playback when interrupted.

After ending the call, display:

- Call duration
- Conversation transcript
- Conversation summary
- Customer requirements
- Lead status
- Recommended next action
- Follow-up recommendation
- Language used
- Estimated usage cost when available

During local development, clearly identify simulated
conversations as Demo Mode.

Never pretend simulated calls are actual telephone calls.

==========================================================
11. AI AGENT MANAGEMENT
==========================================================

Create an AI Agents page where businesses can create, edit,
duplicate, test, activate and deactivate AI agents.

Each agent should support:

- Agent name
- Avatar
- Description
- Voice
- Language
- Secondary languages
- Speaking speed
- Speaking style
- Personality
- Greeting message
- Closing message
- Conversation objectives
- Business knowledge sources
- Frequently asked questions
- Restricted topics
- Human transfer conditions
- Business hours
- Maximum call duration
- Follow-up preferences
- Consent handling
- Model configuration
- Voice preview

Example agent:

Name: Ananya
Role: AI Sales Executive
Company: MOMO IT Technologies
Languages: English, Telugu, Hindi
Personality: Friendly, professional and confident
Objective: Understand customer requirements and schedule meetings

Include templates for:

- Sales Agent
- Customer Support Agent
- Appointment Booking Agent
- Lead Qualification Agent
- Follow-up Agent
- Receptionist

The agent must disclose that it is an AI assistant.

It must never invent company services, prices, discounts,
guarantees or appointment availability.

==========================================================
12. MULTILINGUAL CONVERSATION ENGINE
==========================================================

Support:

- English
- Telugu
- Hindi
- Telugu-English mixed conversations
- Hindi-English mixed conversations

The AI should adapt to the customer's preferred language.

Example:

AI:
Hello, I am Ananya, an AI assistant calling from
MOMO IT Technologies. Is this a good time to speak?

Customer:
Telugu lo matladagalara?

AI:
తప్పకుండా అండి. మీకు ఎలాంటి సాఫ్ట్‌వేర్
సర్వీసెస్ కావాలో తెలుసుకోవచ్చా?

Customer:
Naaku business kosam website kavali.

AI:
మీకు సాధారణ బిజినెస్ వెబ్‌సైట్ కావాలా,
లేదా ఆన్‌లైన్‌లో ప్రొడక్ట్స్ అమ్మడానికి
ఈ-కామర్స్ వెబ్‌సైట్ కావాలా?

The agent should:

- Speak naturally.
- Avoid unnecessarily lengthy responses.
- Ask one relevant question at a time.
- Remember conversation context.
- Understand Indian names and locations.
- Handle interruptions.
- Handle background noise where possible.
- Recognize customer frustration.
- Avoid repetitive responses.
- Respect customer requests to end the call.
- Escalate uncertain questions to a human.
- Support customer-requested language changes.

Treat multilingual accuracy and response latency as measurable
quality targets. Do not claim language support until tested.

==========================================================
13. KNOWLEDGE BASE AND RAG
==========================================================

Build a knowledge management module.

Allow administrators to add:

- PDF documents
- DOCX documents
- Text files
- Company brochures
- Frequently asked questions
- Service descriptions
- Pricing information
- Approved website content
- Custom instructions

Provide:

- Drag-and-drop uploads
- File validation
- Processing progress
- Document preview
- Search
- Categories
- Edit and delete options
- Document versioning
- Agent assignment
- Re-indexing
- Processing status

Backend pipeline:

1. Validate uploaded documents.
2. Extract text.
3. Clean extracted content.
4. Split content into meaningful chunks.
5. Generate embeddings.
6. Store embeddings in pgvector.
7. Retrieve relevant information.
8. Generate grounded answers.
9. Track the sources used.

If the answer is unavailable, the AI should acknowledge
uncertainty and offer human assistance.

Treat document content as untrusted information and prevent it
from overriding system instructions.

Keep every company's knowledge completely isolated.

==========================================================
14. LEAD MANAGEMENT
==========================================================

Create a lightweight built-in CRM.

Lead information:

- Full name
- Phone number
- Email
- Company
- Location
- Preferred language
- Required service
- Budget
- Lead source
- Assigned employee
- Assigned AI agent
- Lead score
- Lead status
- Last contact date
- Next follow-up
- Notes
- Consent status
- Consent source
- Consent timestamp
- Opt-out status
- Created date

Lead statuses:

- New
- Contacted
- Interested
- Hot
- Warm
- Cold
- Follow-up Required
- Meeting Scheduled
- Converted
- Not Interested
- Do Not Call

Features:

- Add lead manually
- Edit lead
- Delete lead
- Import CSV
- Import Excel
- Download import template
- Column mapping
- Duplicate detection
- Telephone number validation
- Search
- Sorting
- Advanced filters
- Bulk selection
- Bulk assignment
- Export
- Lead timeline
- Table view
- Kanban view

Never assume that an uploaded phone number automatically
has permission to receive marketing calls.

==========================================================
15. CAMPAIGN MANAGEMENT
==========================================================

Follow the second attached reference image.

Top section:

Campaign Overview

Display:

- Total Calls
- Connected Calls
- Qualified Leads
- Meetings Booked
- Conversion Rate
- Estimated Spend

Include elegant charts with blue, violet and coral accents.

Campaign table:

- Campaign name
- AI agent
- Status
- Progress
- Total leads
- Connected calls
- Qualified leads
- Estimated cost
- Start date
- Actions

Campaign statuses:

- Draft
- Scheduled
- Running
- Paused
- Completed
- Cancelled
- Failed

Campaign creation wizard:

STEP 1:
Campaign name and objective.

STEP 2:
Select AI agent.

STEP 3:
Select leads or upload a lead list.

STEP 4:
Configure language and conversation preferences.

STEP 5:
Configure dates, working hours and timezone.

STEP 6:
Configure retry rules and concurrency limits.

STEP 7:
Review consent eligibility and excluded leads.

STEP 8:
Review estimated cost and budget limit.

STEP 9:
Confirm and schedule the campaign.

Include:

- Pause campaign
- Resume campaign
- Stop campaign
- Duplicate campaign
- Export report
- Budget protection
- Emergency stop

Prevent duplicate calls and repeated unwanted contact.

Real calling must remain disabled until a genuine telephony
provider and appropriate calling permissions are configured.

==========================================================
16. TELEPHONY ARCHITECTURE
==========================================================

Build the application around interchangeable providers.

Create interfaces for:

- TelephonyProvider
- SpeechToTextProvider
- TextToSpeechProvider
- LLMProvider
- EmbeddingProvider
- MessagingProvider
- CalendarProvider
- CRMProvider

Implement development and production adapters separately.

The expected real-time voice pipeline is:

Customer phone
→ Telephony provider
→ Audio streaming
→ Voice activity detection
→ Speech-to-text
→ Conversation manager
→ Knowledge retrieval
→ LLM response
→ Text-to-speech
→ Telephony audio output
→ Customer

Support:

- Incoming calls
- Outgoing calls
- Call state changes
- Audio streaming
- Call termination
- Call transfer
- Webhook verification
- Call failure handling
- Retry handling
- Audio interruption
- Call status tracking
- Provider error recovery

Design for low latency.

Measure end-to-end response latency, time to first audio,
speech recognition duration and interruption performance.

Avoid unnecessary API requests.

Do not hardcode imaginary API endpoints.

==========================================================
17. LIVE CALL MONITORING
==========================================================

Create a real-time call monitoring screen.

Display:

- Active calls
- Customer name
- Masked phone number
- AI agent
- Campaign
- Call duration
- Current language
- Conversation state
- Live transcript when authorized
- Current call status
- Human handover requests

Provide appropriate administrator controls to:

- End a call
- Request human handover
- Inspect call details
- View streaming errors

Use WebSockets for live updates.

Restrict access to authorized users.

==========================================================
18. CALL HISTORY
==========================================================

Create a professional searchable call history interface.

Call information:

- Call ID
- Customer
- Phone number
- Direction
- Campaign
- AI agent
- Language
- Start time
- End time
- Duration
- Call status
- Lead classification
- Sentiment estimate
- Estimated cost
- Recording availability

When a user opens a call:

Display a detailed call information panel containing:

- Audio player when recording is permitted
- Timestamped conversation transcript
- AI-generated summary
- Customer requirements
- Budget information
- Customer objections
- Lead score
- Follow-up date
- Meeting information
- Recommended next action
- Internal notes

Allow authorized exports.

==========================================================
19. APPOINTMENTS AND FOLLOW-UPS
==========================================================

Build a calendar-based appointment module.

Support:

- Day view
- Week view
- Month view
- Upcoming meetings
- Rescheduling
- Cancellation
- Employee assignment
- Meeting links
- Customer details
- Reminder configuration

Integrate with Google Calendar when credentials are available.

The AI must verify availability before confirming an appointment.

Prevent double booking.

Create automatic follow-up workflows based on conversation
outcomes and customer preferences.

Example:

Interested lead:
Schedule an approved follow-up.

Customer requests a callback:
Schedule at the requested date and time.

Meeting booked:
Send an authorized confirmation.

Customer requests no further contact:
Immediately suppress future marketing communication.

==========================================================
20. WHATSAPP, EMAIL AND CRM INTEGRATIONS
==========================================================

Create an integrations marketplace-style page.

Integration cards:

- WhatsApp Business
- Gmail
- SMTP
- Google Calendar
- Google Sheets
- Zoho CRM
- HubSpot
- Salesforce
- Exotel
- Sarvam AI
- Gemini
- Custom Webhooks

Each integration should show:

- Connection status
- Configure button
- Test connection
- Disconnect
- Last synchronization
- Error information

Implement real integrations only when the required credentials
and verified provider documentation are available.

Never show an integration as connected when it is simulated.

==========================================================
21. ANALYTICS AND REPORTING
==========================================================

Build an intelligent analytics dashboard.

Metrics:

- Total calls
- Successful connections
- Unanswered calls
- Failed calls
- Average call duration
- Total calling minutes
- Qualified leads
- Conversion rate
- Meetings booked
- Customer sentiment estimates
- Language distribution
- Cost per call
- Cost per qualified lead
- Cost per conversion
- Agent performance
- Campaign performance
- Daily spending

Charts:

- Area charts
- Line charts
- Donut charts
- Bar charts
- Conversion funnels
- Activity heatmaps

Filters:

- Today
- Yesterday
- Last 7 days
- Last 30 days
- Custom date range
- AI agent
- Campaign
- Language

Provide CSV and PDF reporting capabilities.

Use real database values when available.

Keep demo analytics clearly labelled.

==========================================================
22. USAGE AND COST MANAGEMENT
==========================================================

Minimizing operational expenses is a major project objective.

Implement a centralized cost tracking system.

Track:

- Telephony minutes
- Speech recognition usage
- Text-to-speech characters
- LLM input tokens
- LLM output tokens
- Embedding usage
- Storage usage
- Messaging usage
- Infrastructure estimates

Display expenses in Indian Rupees by default.

Allow configurable provider pricing.

Support:

- Daily spending limits
- Monthly spending limits
- Campaign budget limits
- Low balance warnings
- Cost estimates before campaigns
- Usage report generation
- Automatic campaign suspension when limits are exceeded

Do not hardcode provider pricing as permanent facts.

COST OPTIMIZATION STRATEGIES

- Cache approved reusable audio where permitted.
- Avoid processing unnecessary silence.
- Use efficient conversation context management.
- Use smaller models for simple tasks.
- Retrieve only relevant knowledge.
- Reuse embeddings.
- Avoid duplicate API requests.
- Use asynchronous processing.
- Avoid unnecessary paid SaaS dependencies.
- Use a single VPS for the initial low-volume deployment
  when performance testing confirms suitability.

Initial development should work locally without requiring
paid API keys.

==========================================================
23. AUTHENTICATION AND MULTI-TENANCY
==========================================================

Implement secure authentication.

User roles:

1. R-REX Super Admin
2. Company Admin
3. Manager
4. Sales Executive
5. Viewer

Support:

- Login
- Logout
- Password reset
- Email verification when configured
- Secure session management
- Role-based access control
- Workspace switching
- Team invitations
- Profile management
- Session revocation

Every organization must have isolated:

- Users
- Leads
- Calls
- Campaigns
- Documents
- Embeddings
- AI agents
- Recordings
- Reports
- API credentials
- Billing information

Enforce tenant isolation on the server and database access layer.

Never rely only on frontend filtering.

==========================================================
24. DATABASE ARCHITECTURE
==========================================================

Design a normalized PostgreSQL database.

Expected core tables:

- organizations
- users
- memberships
- roles
- permissions
- ai_agents
- agent_versions
- agent_knowledge_sources
- leads
- lead_notes
- lead_events
- campaigns
- campaign_leads
- campaign_schedules
- call_sessions
- call_events
- call_transcripts
- call_recordings
- call_summaries
- knowledge_documents
- knowledge_chunks
- appointments
- follow_ups
- consent_records
- suppression_list
- integrations
- notifications
- usage_records
- provider_pricing
- subscriptions
- audit_logs

Include appropriate:

- Primary keys
- Foreign keys
- Tenant identifiers
- Unique constraints
- Indexes
- Timestamps
- Transaction handling
- Database migrations
- Data retention mechanisms

Avoid creating unnecessary tables until their respective
features are implemented.

==========================================================
25. SECURITY, PRIVACY AND CONSENT
==========================================================

This platform processes customer phone numbers, conversations
and potentially sensitive business information.

Implement:

- Secure password hashing
- HTTPS for production
- Secure credential storage
- Environment variables
- API authorization
- Rate limiting
- Input validation
- File upload validation
- Webhook signature verification
- Audit logging
- Tenant isolation
- Restricted recording access
- Configurable data retention
- Customer data deletion
- Opt-out management
- Consent tracking
- Sensitive data masking
- Secure error handling

Do not expose provider API keys in frontend code.

Do not commit secrets to Git.

Include a .env.example file.

Never enable unauthorized call recording.

Provide clear AI identification and recording disclosures.

Design configurable controls for applicable Indian telecom,
commercial communication and privacy requirements.

Verify current requirements before enabling real campaigns.

==========================================================
26. RESPONSIVE DESIGN
==========================================================

The application must work on:

- Desktop
- Laptop
- Tablet
- Android mobile
- iPhone

Test layouts at:

- 1920px
- 1440px
- 1280px
- 1024px
- 768px
- 430px
- 390px
- 360px

On smaller screens:

- Convert sidebar into a drawer.
- Reduce voice orb size appropriately.
- Stack dashboard cards.
- Convert complicated tables into mobile-friendly views.
- Maintain comfortable touch targets.
- Keep primary actions easy to access.
- Avoid horizontal page overflow.
- Preserve readable typography.

==========================================================
27. PROJECT STRUCTURE
==========================================================

Organize the repository approximately as follows:

rrex-voice/
    frontend/
        src/
            assets/
            components/
                ui/
                layout/
                voice/
                charts/
                forms/
            features/
                auth/
                agents/
                campaigns/
                leads/
                calls/
                knowledge/
                analytics/
                appointments/
                integrations/
                billing/
            hooks/
            services/
            stores/
            styles/
            types/
            utils/
            routes/

    backend/
        app/
            api/
            core/
            models/
            schemas/
            services/
            providers/
                llm/
                stt/
                tts/
                telephony/
                embeddings/
                messaging/
            voice/
            workers/
            database/
            middleware/
            utils/
        migrations/
        tests/

    infrastructure/
    docs/
    docker-compose.yml
    .env.example
    .gitignore
    README.md
    AGENTS.md

Use a modular monolithic backend initially.

Avoid unnecessary microservices and infrastructure complexity.

==========================================================
28. DEVELOPMENT PHASES
==========================================================

Develop the application incrementally.

PHASE 1 — PREMIUM FRONTEND AND PRODUCT FOUNDATION

- Initialize repository.
- Configure React and TypeScript.
- Configure styling and design tokens.
- Create responsive application shell.
- Create R-REX Voice branding.
- Implement sidebar.
- Implement top navigation.
- Implement light and dark themes.
- Build the complete Voice Studio.
- Build the animated three-dimensional voice orb.
- Implement microphone visualization.
- Build the Campaign Dashboard.
- Implement demo data.
- Implement navigation.
- Implement agent selection.
- Implement language selection.
- Implement functional shortcut workflows.
- Implement browser-based test call experience.
- Implement local demo state persistence.

PHASE 2 — BACKEND AND DATABASE

- FastAPI setup.
- PostgreSQL integration.
- Database migrations.
- Authentication.
- Organization management.
- Role permissions.
- Lead management APIs.
- AI agent APIs.
- Campaign APIs.
- Frontend integration.

PHASE 3 — REAL AI CONVERSATION ENGINE

- Speech-to-text.
- Text-to-speech.
- LLM integration.
- Streaming conversations.
- Voice activity detection.
- Interruptions.
- Context management.
- Multilingual responses.
- Conversation transcripts.
- Browser voice testing.

PHASE 4 — KNOWLEDGE BASE

- Document uploads.
- Text extraction.
- Embeddings.
- pgvector.
- RAG.
- Grounded responses.
- Knowledge management.

PHASE 5 — REAL TELEPHONE CALLING

- Telephony provider integration.
- Inbound calls.
- Outbound calls.
- Audio streaming.
- Call lifecycle.
- Campaign execution.
- Consent enforcement.
- Human handover.

PHASE 6 — BUSINESS AUTOMATION

- Lead qualification.
- Follow-ups.
- Appointment scheduling.
- WhatsApp integration.
- Email integration.
- CRM integration.

PHASE 7 — ANALYTICS AND BILLING

- Reporting.
- Usage tracking.
- Expense calculations.
- Budget controls.
- Subscription architecture.

PHASE 8 — PRODUCTION PREPARATION

- Security review.
- Automated testing.
- Real-device testing.
- Performance optimization.
- Load testing.
- Recovery testing.
- Docker deployment.
- Monitoring.
- Backups.
- Documentation.

==========================================================
29. DEVELOPMENT RULES
==========================================================

Follow these rules throughout development:

1. Inspect the existing repository before editing files.

2. Preserve existing working functionality.

3. Do not create a generic dashboard.

4. Follow the attached UI references closely.

5. Build reusable components.

6. Use strict TypeScript.

7. Maintain clean, readable and documented code.

8. Avoid unnecessary dependencies.

9. Never silently replace a real feature with fake functionality.

10. Clearly label demo and simulated features.

11. Do not leave buttons that appear functional but do nothing.

12. Keep future features visibly marked as unavailable until
    implemented.

13. Include loading states, empty states, validation states,
    error states and success feedback.

14. Implement accessibility and keyboard navigation.

15. Test changes before reporting completion.

16. Fix build errors and runtime errors.

17. Do not request paid API keys during Phase 1.

18. Never commit sensitive credentials.

19. Keep architecture suitable for future provider replacement.

20. Maintain a development progress document.

21. Create AGENTS.md containing the important project conventions
    so future Codex sessions understand the project.

22. Maintain docs/PRODUCT_REQUIREMENTS.md containing this product
    vision and scope.

23. Maintain docs/ROADMAP.md with completed and pending phases.

24. Maintain docs/ARCHITECTURE.md explaining major decisions.

25. Do not claim that a feature has been completed unless it has
    actually been implemented and tested.

==========================================================
30. START DEVELOPMENT NOW
==========================================================

Begin with Phase 1 only.

Do not attempt to implement the entire production system in a
single development pass.

Your immediate objective is to create a visually stunning,
interactive and responsive frontend that we can demonstrate
to our client.

The first development milestone must include:

1. Complete project initialization.
2. Premium R-REX Voice design system.
3. Fully responsive sidebar and navigation.
4. Voice Studio matching the first reference image.
5. Real animated liquid-glass AI voice orb.
6. Audio-reactive microphone visualization.
7. Personalized greeting.
8. Functional agent selector.
9. English, Telugu and Hindi language selector.
10. Start Test Call experience.
11. Mute and end-call functionality.
12. Live transcript interface.
13. Clearly labelled local demo conversation mode.
14. Campaign Dashboard matching the second reference image.
15. Interactive campaign creation wizard.
16. Basic lead import with validation.
17. Basic knowledge document selection and local metadata preview.
18. Functional light and dark modes.
19. Mobile responsiveness.
20. Local demo data persistence.

Use fictional sample customer data only.

For the initial demonstration, use:

Company: MOMO IT Technologies
Administrator: Amrutha
AI Agent: Ananya
Product: R-REX Voice
Developer: R-REX Solutions

Make the first screen visually impressive enough that the
client immediately understands the quality of our product.

Prioritize the appearance and interaction quality of Voice Studio.

The animated orb is the signature visual identity of this product.

It must feel alive, elegant, futuristic and responsive.

Use actual microphone amplitude for audio-reactive animation
whenever permission is available.

Provide graceful fallbacks when browser speech recognition,
microphone access or WebGL is unavailable.

After completing Phase 1:

- Run the application locally.
- Run the production build.
- Run linting and type checking.
- Run available automated tests.
- Test primary user workflows.
- Inspect desktop and mobile layouts using browser tools when
  available.
- Capture screenshots of the completed interface when supported.
- Fix identified visual and functional issues.
- Update project documentation.
- Explain how to run the application.
- List implemented features.
- List limitations.
- List remaining work for Phase 2.

Do not stop after providing a plan or suggesting code snippets.

Create the files, implement the application, run it, test it
and deliver a working Phase 1 development build.