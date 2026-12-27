# Product Requirements Document (PRD)
## Personal Itinerary & AI Planning App

**Document version:** 1.0  
**Status:** Draft for product design and development  
**Product type:** Responsive web application / Progressive Web App (PWA), with a future mobile app  
**Working product name:** Personal Itinerary  
**Primary audience:** Individuals who want to plan, organize, and manage their everyday activities, commitments, goals, and study schedules.

---

## 1. Product Overview

### 1.1 Product vision

Build an intelligent personal itinerary application that helps people decide **what to do, when to do it, and how to fit it into the time they actually have**.

Users should be able to enter their commitments, available hours, tasks, goals, and preferences. The app will help arrange those activities into a practical itinerary. Its AI assistant will make planning easier by suggesting schedules, resolving conflicts, prioritizing activities, and adapting plans when circumstances change.

A dedicated study-planning capability will let users upload learning documents. AI will analyze the supplied materials and use the user's available time, target dates, and study preferences to create a structured study plan. Where supported by the uploaded material, the app can also generate revision notes, flashcards, quizzes, and other learning aids.

### 1.2 The problem

People often manage their lives across disconnected tools: calendars, notes, to-do lists, alarms, spreadsheets, and study materials. This can make it difficult to:

- See all commitments and tasks in one place.
- Understand how much free time is genuinely available.
- Fit new activities around existing commitments.
- Decide which activities should take priority.
- Build a realistic study plan from a large amount of material.
- Adjust a plan when an appointment is added, a task takes longer than expected, or a day becomes busy.
- Access a consistent plan across a phone and a laptop.

### 1.3 The proposed solution

A personal planning workspace that combines:

1. A calendar and itinerary timeline.
2. Tasks, goals, and recurring activities.
3. Availability and free/busy time management.
4. An AI planning assistant.
5. A document-based AI study planner.
6. Reminders, progress tracking, and schedule adjustments.
7. Secure synchronization across devices.

### 1.4 Product principles

- **Simple first:** users should be able to create a basic plan without needing to configure many settings.
- **User-controlled AI:** AI proposes changes; users approve them before their schedule is changed.
- **Realistic schedules:** plans should include breaks, travel/preparation buffers where relevant, and reasonable workload limits.
- **One clear source of truth:** the itinerary should show commitments, tasks, and planned activities together.
- **Transparent decisions:** explain why an activity was scheduled at a particular time.
- **Responsive everywhere:** the experience must work well on both mobile and desktop screens.
- **Privacy by design:** personal schedules and uploaded study documents must be protected.

---

## 2. Goals and Non-Goals

### 2.1 Product goals

- Let users create and manage daily, weekly, and monthly itineraries.
- Help users identify free and busy periods.
- Arrange tasks and activities around existing commitments.
- Allow users to set priorities, durations, deadlines, and preferred time windows.
- Provide an AI assistant that can create, review, and suggest improvements to itineraries.
- Let users upload study documents and create a study plan from their contents.
- Help users track planned versus completed activities.
- Synchronize user data across signed-in devices.
- Provide useful reminders without overwhelming users.

### 2.2 Success outcomes

A successful first release should make it possible for a user to:

1. Create an account and set basic planning preferences.
2. Add a fixed appointment or commitment.
3. Add tasks with estimated durations and deadlines.
4. Generate a daily or weekly itinerary from those inputs.
5. Review and manually edit the proposed itinerary.
6. Receive reminders for upcoming activities.
7. Upload study material and generate a study plan.
8. Mark activities complete, skipped, or rescheduled.
9. Open the same itinerary on a phone and a laptop.

### 2.3 Non-goals for the first release

The first release is not intended to be:

- A full project-management platform for large teams.
- A replacement for every external calendar service.
- A travel-booking platform for flights, hotels, or transport.
- A medical, financial, or professional advisory service.
- A learning management system with live classes, teacher portals, or institutional grading.
- An autonomous agent that changes a user's calendar without approval.
- A general-purpose document editor.
- A social network or public itinerary-sharing platform.

These may be considered later if user feedback supports them.

---

## 3. Target Users and Use Cases

### 3.1 Primary user groups

**A. Busy individuals**
- Have work, personal responsibilities, appointments, and errands.
- Need to see available time and avoid overlapping activities.
- Want a practical daily or weekly plan.

**B. Students and independent learners**
- Need to prepare for examinations, courses, or personal learning goals.
- Have multiple subjects or documents to cover.
- Need a study timetable that fits around school, work, and personal commitments.

**C. Goal-oriented users**
- Want to make consistent progress on habits and long-term goals.
- Need recurring time blocks and progress visibility.
- Want help balancing priorities.

### 3.2 Main use cases

- “Plan my day around my existing appointments.”
- “I have three hours free this evening. What tasks can fit?”
- “Arrange these tasks before their deadlines.”
- “Create a weekly study plan from the documents I uploaded.”
- “I missed yesterday's study session. Help me reorganize the remaining plan.”
- “Show me what I have planned tomorrow.”
- “Move this activity to another available time without creating a conflict.”

---

## 4. Scope and Release Strategy

### 4.1 MVP — first usable release

The MVP should include:

1. Authentication and user profile.
2. Onboarding and planning preferences.
3. Calendar and itinerary views.
4. Manual creation and editing of activities.
5. Tasks, deadlines, priorities, and estimated durations.
6. Availability and free/busy time settings.
7. Basic recurring activities.
8. AI itinerary generation and rescheduling suggestions.
9. Study document upload and AI-generated study plans.
10. Basic study resources generated from supported document content.
11. Reminders and notifications.
12. Activity completion and progress tracking.
13. Cross-device data synchronization.
14. Basic settings, privacy controls, and account management.

### 4.2 Later releases

Potential additions after validating the MVP:

- Google Calendar and Microsoft Outlook calendar integration.
- Native Android and iOS applications.
- Voice-based planning.
- Location-aware travel and preparation buffers.
- Shared household or family itineraries.
- Collaboration and shared schedules.
- Habit analytics and long-term goal dashboards.
- Advanced study analytics and spaced-repetition review.
- Multiple AI planning styles.
- Offline editing with conflict resolution.
- Optional calendar availability sharing.

---

## 5. Functional Requirements

Priority definitions:

- **P0 — Must have:** required for the MVP to be usable.
- **P1 — Should have:** important, but can follow shortly after the core MVP.
- **P2 — Could have:** useful enhancement for a later release.

### 5.1 Authentication and user accounts

**Priority: P0**

Users must be able to:

- Sign up using email and password.
- Sign in and sign out.
- Verify their email address.
- Reset a forgotten password.
- Maintain a personal profile.
- Access their data from more than one signed-in device.
- Delete their account and request deletion of associated personal data.

Profile fields:

- Display name.
- Email address.
- Time zone.
- Preferred language (initially English).
- Preferred time format (12-hour or 24-hour).
- Optional profile image.

**Acceptance criteria**
- A user can register, verify their email, and sign in.
- A user can only access their own private itinerary and uploaded documents.
- Signing out ends access to authenticated pages.
- Account deletion follows a clearly explained deletion process.

### 5.2 Onboarding and planning preferences

**Priority: P0**

On first use, collect only the information needed to produce useful schedules.

Possible onboarding inputs:

- Typical wake-up and sleep times.
- Usual working, school, or busy hours.
- Preferred planning start day.
- Preferred break frequency or duration.
- Preferred activity time windows.
- Whether weekends are available for planning.
- Reminder preferences.

Users must be able to skip nonessential questions and update preferences later.

**Acceptance criteria**
- A user can finish onboarding without filling every optional field.
- Preferences can be edited in settings.
- The app uses the user's time zone when displaying and scheduling activities.

### 5.3 Home dashboard

**Priority: P0**

The dashboard is the user's main overview.

It should show:

- Today's date.
- A short greeting.
- Today's itinerary in chronological order.
- The next upcoming activity.
- Remaining tasks.
- Progress for the day.
- Available time or free periods.
- A quick-add action.
- A clear entry point to the AI assistant.
- A study-plan summary when the user has an active study plan.

**Interactions**
- Tap an activity to view its details.
- Mark an activity as complete.
- Open an activity to edit or reschedule it.
- Add a task or event without leaving the dashboard.
- Ask the AI assistant to plan or review the day.

**Acceptance criteria**
- The dashboard prioritizes information relevant to the current day.
- Empty states explain how to add the first activity.
- The dashboard remains usable on small mobile screens.

### 5.4 Calendar and itinerary management

**Priority: P0**

The app must provide:

- Day view.
- Week view.
- Month view.
- Chronological agenda/list view.
- Clear distinction between fixed commitments and flexible tasks.
- Visual indication of free and busy periods.
- Conflict warnings.
- Activity details and editing.

Each itinerary item should support:

- Title.
- Description or notes.
- Date.
- Start time.
- End time or duration.
- Category.
- Priority.
- Status.
- Recurrence settings, where applicable.
- Reminder settings.
- Optional location.
- Optional preparation or travel buffer.
- Source (manual, AI-generated, or imported in a future release).

Suggested categories:

- Work.
- Study.
- Personal.
- Appointment.
- Errand.
- Health and fitness.
- Family and social.
- Rest.
- Other.

Activity status:

- Planned.
- In progress.
- Completed.
- Skipped.
- Rescheduled.

**Calendar behavior**
- Fixed commitments should not be moved automatically.
- Flexible tasks may be rearranged by the AI, subject to user approval.
- Overlapping activities must be clearly identified.
- Users can drag and drop activities on supported desktop layouts.
- Mobile users can reschedule through a simple edit or move action.
- Changes should be saved and synchronized.

**Acceptance criteria**
- A user can create, edit, delete, and view an activity.
- The app warns about overlapping scheduled activities.
- A user can switch between day, week, month, and agenda views.
- An activity's displayed time respects the user's time zone.

### 5.5 Tasks, deadlines, and priorities

**Priority: P0**

Tasks are flexible items that may be scheduled into available time.

Task fields:

- Title.
- Description.
- Estimated duration.
- Deadline.
- Priority: low, medium, high, urgent.
- Category.
- Optional preferred date or time window.
- Optional recurrence.
- Completion status.
- Optional subtasks.

Users must be able to:

- Add tasks.
- Edit or delete tasks.
- Set deadlines.
- Estimate how long tasks will take.
- Set priorities.
- Break a task into subtasks.
- Mark tasks complete.
- Ask AI to find a suitable time for a task.

**Acceptance criteria**
- Tasks without a scheduled time remain visible in an unscheduled task list.
- Overdue tasks are clearly identified.
- Completed tasks do not continue appearing as pending.
- A task cannot be scheduled outside its allowed date window without an explicit warning.

### 5.6 Availability and free/busy periods

**Priority: P0**

Users need to tell the app when they are generally available and when they are unavailable.

Availability inputs:

- Regular busy periods, such as work or school.
- Regular free periods.
- One-off unavailable periods.
- Preferred planning hours.
- Optional days off.
- Optional minimum break between demanding activities.

The system should calculate available windows by comparing availability rules with existing itinerary items.

**Rules**
- Fixed appointments take precedence over flexible tasks.
- User-defined unavailable periods must be respected.
- The system must not assume that every unoccupied minute is available for work.
- Breaks and buffers should be included when the user has enabled them.
- Users must be able to override a suggested availability decision.

**Acceptance criteria**
- The app can display free periods for a selected day.
- AI-generated schedules do not intentionally overlap fixed commitments or unavailable periods.
- Users can add one-off exceptions to their normal availability.

### 5.7 AI itinerary assistant

**Priority: P0**

The AI assistant is a central feature. It should help users plan, understand, and adjust their schedules through natural-language instructions.

Example requests:

- “Plan my day using the tasks I have not completed.”
- “I am busy from 9 a.m. to 3 p.m. Arrange the rest of my day.”
- “Give this assignment two hours before Friday.”
- “I want to exercise three times this week.”
- “My meeting has been moved. Help me reorganize the day.”
- “Show me where I have free time tomorrow.”

**Core capabilities**
1. Generate a daily or weekly itinerary.
2. Suggest suitable time slots for tasks.
3. Prioritize tasks based on urgency, importance, and deadlines.
4. Identify scheduling conflicts.
5. Explain why an activity was placed in a particular time slot.
6. Suggest alternatives when the schedule is too full.
7. Reorganize flexible activities after a missed or delayed activity.
8. Summarize the user's day or week.
9. Answer questions about the user's own itinerary.
10. Respect user-defined availability and preferences.

**Planning workflow**
1. User makes a request.
2. AI retrieves the relevant itinerary, tasks, availability, and preferences.
3. AI prepares a proposed schedule.
4. The app displays the proposed changes and any conflicts.
5. User reviews the proposal.
6. User approves, edits, or rejects it.
7. Approved changes are saved.
8. The app confirms what changed.

**Important safeguards**
- AI must not silently overwrite a user's existing schedule.
- Fixed commitments must not be moved without explicit permission.
- AI must not invent appointments, deadlines, or availability.
- If required information is missing, ask a focused clarification question.
- If the requested plan is impossible, explain why and suggest realistic alternatives.
- AI responses must distinguish confirmed schedule data from suggestions.

**Acceptance criteria**
- The assistant can generate a proposed itinerary using saved tasks and availability.
- The user can inspect proposed changes before applying them.
- The assistant identifies conflicts rather than hiding them.
- Rejected suggestions do not change the user's saved itinerary.
- The assistant can explain the reasoning behind its recommendations.

### 5.8 AI study planner and document upload

**Priority: P0**

This feature allows users to upload study materials and receive a study plan based on the actual contents of those materials.

**Supported initial file formats**
- PDF.
- DOCX.
- TXT.

Other formats, such as PPTX, images, and scanned PDFs, can be added when reliable text extraction or OCR is available.

**Study setup inputs**
- Study goal or examination/course name.
- Target examination or completion date.
- Available study days.
- Available study hours.
- Preferred session length.
- Subjects or topics to prioritize.
- Optional current confidence level for each subject.
- Optional rest days.

**Document workflow**
1. User opens Study Planner.
2. User creates a study project.
3. User uploads one or more documents.
4. The app validates file type and size.
5. The system extracts readable text.
6. AI identifies subjects, topics, sections, and relevant learning objectives where possible.
7. The app presents an extracted-content overview for user review.
8. User confirms or edits the topics to study.
9. AI creates a proposed study timetable.
10. User reviews and approves the plan.
11. Approved sessions appear in the main itinerary.

**Study plan fields**
- Study project name.
- Target date.
- Subject.
- Topic or section.
- Estimated study duration.
- Scheduled date and time.
- Priority.
- Completion status.
- Source document reference.
- Optional revision date.

**AI-generated learning materials**
Depending on the quality and content of the source material, the AI may generate:

- Topic summaries.
- Explanations of key terms.
- Flashcards.
- Practice questions.
- Multiple-choice quizzes.
- Revision checklists.
- Topic-by-topic progress lists.

**Source-grounding requirements**
- Learning materials should be based on the uploaded documents.
- The app should identify the document or section used when possible.
- If the source does not contain enough information to answer a question, the AI should say so.
- The AI must not claim that a generated explanation or question appears in the uploaded document if it does not.
- If external knowledge is used in a future feature, it must be clearly distinguished from document-derived content.

**Rescheduling**
If a user misses a study session:
- The session can be marked missed or incomplete.
- AI can propose a revised timetable for the remaining topics.
- Completed topics should not be scheduled again unless the user requests revision.
- The user must approve the revised plan.

**Acceptance criteria**
- A user can upload a supported document.
- The app shows upload and processing status.
- Extracted topics can be reviewed before a study plan is generated.
- The study plan respects the user's stated availability and target date as far as possible.
- Study sessions appear in the main itinerary after approval.
- Users can mark topics and sessions complete.
- The app clearly reports unreadable or unsupported files.

### 5.9 Reminders and notifications

**Priority: P0 for in-app reminders; P1 for push/email options**

Notification types:

- Upcoming activity.
- Study session reminder.
- Task deadline.
- Overdue task.
- Schedule conflict.
- AI rescheduling proposal.
- Daily itinerary summary (optional).
- Weekly planning reminder (optional).

User controls:

- Enable or disable reminders.
- Choose reminder lead time.
- Choose notification channels when available.
- Set quiet hours.
- Control daily and weekly summaries.

**Acceptance criteria**
- Users can configure reminders.
- The same event should not create repeated duplicate reminders.
- Notification times must respect the user's time zone.
- Users can disable optional notification types.

### 5.10 Progress and history

**Priority: P0 basic; P1 analytics**

Track:

- Completed activities.
- Completed tasks.
- Missed or skipped activities.
- Study sessions completed.
- Topics completed.
- Planned versus actual completion where users provide actual duration.
- Daily and weekly completion rates.

The first release should focus on clear, simple progress indicators rather than complex analytics.

### 5.11 Search and filtering

**Priority: P1**

Users should be able to search and filter their itinerary by:

- Activity title.
- Date range.
- Category.
- Status.
- Priority.
- Study project.
- Subject.

### 5.12 Settings and data controls

**Priority: P0**

Settings should include:

- Profile information.
- Time zone and time format.
- Availability preferences.
- Reminder preferences.
- AI planning preferences.
- Connected integrations (when supported).
- Uploaded document management.
- Account deletion.
- Privacy information.

---

## 6. User Experience and Navigation

### 6.1 Main navigation

Recommended primary navigation:

1. **Home** — today's overview and next activity.
2. **Itinerary** — calendar and agenda.
3. **Tasks** — unscheduled tasks, deadlines, and priorities.
4. **Study Planner** — study projects, uploaded documents, and learning plans.
5. **AI Assistant** — conversational planning and schedule help.

Profile and settings should be accessible from the user's avatar or a clearly labeled menu.

On mobile, use a simple bottom navigation bar for the most important destinations. Less frequently used settings can sit inside the profile menu.

### 6.2 Key screens

**A. Onboarding**
- Short welcome.
- Basic availability setup.
- Preferred planning hours.
- Reminder preferences.
- Option to skip optional setup.

**B. Home dashboard**
- Today's date and overview.
- Next activity.
- Timeline preview.
- Tasks due soon.
- Daily progress.
- Quick-add button.
- AI assistant entry point.

**C. Itinerary**
- Day/week/month switcher.
- Timeline or agenda.
- Free/busy indicators.
- Category and status labels.
- Conflict warnings.

**D. Add/edit activity**
- Title.
- Date and time.
- Duration.
- Category.
- Fixed or flexible setting.
- Priority.
- Reminder.
- Notes and optional location.

**E. Tasks**
- Task list.
- Deadline and priority.
- Estimated duration.
- Unscheduled tasks.
- Quick schedule action.

**F. AI assistant**
- Chat interface.
- Suggested prompts for first-time users.
- Proposed schedule preview.
- Clear approve, edit, and reject actions.

**G. Study Planner**
- Study project list.
- Upload area.
- Processing state.
- Extracted topic review.
- Study plan preview.
- Learning resources.
- Progress view.

**H. Settings**
- Account.
- Availability.
- Time zone.
- Notifications.
- AI preferences.
- Privacy and data controls.

### 6.3 UX guidelines

- Keep the main navigation short and consistent.
- Use plain language rather than technical scheduling terms.
- Make primary actions easy to find.
- Use clear labels for fixed commitments and flexible tasks.
- Do not rely on color alone to communicate status.
- Provide useful empty states and clear error messages.
- Confirm destructive actions such as deleting a study project.
- Make AI-generated changes visually distinct from saved itinerary items until approved.
- Avoid forcing users through long setup forms.
- Ensure important actions are accessible by keyboard and screen reader.

---

## 7. Core User Flows

### 7.1 Create a normal daily itinerary

1. User signs in.
2. User opens Home or Itinerary.
3. User adds fixed commitments.
4. User adds tasks and estimated durations.
5. User sets or confirms availability.
6. User asks AI to plan the day, or uses a manual schedule action.
7. App generates a proposed timeline.
8. User reviews and approves or edits it.
9. Approved activities appear in the itinerary.
10. User receives configured reminders and tracks completion.

### 7.2 Create a study plan from documents

1. User opens Study Planner.
2. User creates a study project.
3. User uploads study documents.
4. App processes the files and extracts text.
5. AI identifies topics and sections.
6. User reviews the extracted topics.
7. User enters target date and study availability.
8. AI generates a proposed timetable.
9. User reviews and approves it.
10. Study sessions appear in the main itinerary.
11. User completes sessions and tracks progress.

### 7.3 Recover from a missed activity

1. User marks an activity as missed or incomplete.
2. App offers to reorganize affected flexible activities.
3. AI checks remaining availability and deadlines.
4. AI presents a revised proposal.
5. User reviews the impact on other activities.
6. User approves or rejects the changes.
7. App updates the itinerary only after approval.

### 7.4 Add an appointment that conflicts with a task

1. User creates a fixed appointment.
2. App detects an overlap with a flexible task.
3. App explains the conflict.
4. AI suggests another available slot for the task.
5. User approves the alternative.
6. App saves the appointment and approved task change.

---

## 8. AI Planning Logic and Business Rules

AI should make recommendations, but deterministic application logic should validate and enforce scheduling constraints.

### 8.1 Scheduling inputs

- Existing fixed commitments.
- Existing flexible activities.
- User availability.
- Task durations.
- Deadlines.
- Priorities.
- Preferred time windows.
- Recurring rules.
- Break preferences.
- Preparation or travel buffers, if provided.
- Study topic durations and target date.

### 8.2 Scheduling order

A recommended initial scheduling order:

1. Respect unavailable periods and fixed commitments.
2. Respect deadlines and date restrictions.
3. Place urgent and high-priority tasks.
4. Place other tasks according to priority and preference.
5. Place study sessions according to the study plan.
6. Add configured breaks and buffers.
7. Leave reasonable unscheduled space where possible.

### 8.3 Scheduling constraints

- Do not overlap activities unless the user explicitly allows it.
- Do not move fixed commitments without explicit approval.
- Do not schedule outside user-defined availability without warning and approval.
- Do not schedule an activity before its allowed start date.
- Do not silently discard tasks that cannot fit.
- Do not assume a task is complete because its scheduled time has passed.
- Show unscheduled items and explain why they could not be placed.
- Respect the user's time zone and daylight-saving rules where applicable.

### 8.4 AI output structure

The AI should return structured data that the application can validate, not just conversational prose.

A proposed schedule item should include:

- Related task or activity ID, if one exists.
- Title.
- Proposed start and end time.
- Reason for the proposed slot.
- Priority.
- Whether it conflicts with anything.
- Whether it changes an existing item.
- Any assumptions made.

The backend must validate the proposal before showing it as approvable. The frontend should present a human-readable preview.

### 8.5 Failure handling

If the AI service is unavailable:
- Manual itinerary and task management must continue to work.
- Existing saved plans must remain accessible.
- The app should show a clear message and allow the user to retry.

If the AI cannot fit all tasks:
- Show which tasks remain unscheduled.
- Explain the constraints.
- Offer alternatives such as extending the planning period or reducing session duration.
- Do not create an unrealistic schedule simply to fit every task.

---

## 9. Data Model and Supabase Architecture

The recommended initial backend is **Supabase**, using PostgreSQL, Supabase Auth, Storage, and Row Level Security (RLS).

The following is a logical data model. It is not a final SQL migration; field types, indexes, constraints, and policies should be finalized during implementation.

### 9.1 Main tables

#### `profiles`
Stores user-specific profile and preference information.

- `id` — UUID, primary key, references `auth.users.id`.
- `display_name` — text.
- `timezone` — text.
- `time_format` — text, such as `12h` or `24h`.
- `preferred_language` — text.
- `created_at` — timestamp.
- `updated_at` — timestamp.

#### `availability_rules`
Stores recurring availability and busy-time rules.

- `id` — UUID, primary key.
- `user_id` — UUID, references profiles.
- `day_of_week` — integer or equivalent.
- `start_time` — time.
- `end_time` — time.
- `availability_type` — available or unavailable.
- `is_active` — boolean.
- `created_at` — timestamp.

#### `availability_exceptions`
Stores one-off availability changes.

- `id` — UUID, primary key.
- `user_id` — UUID.
- `start_at` — timestamp with time zone.
- `end_at` — timestamp with time zone.
- `exception_type` — available or unavailable.
- `note` — text, optional.

#### `activities`
Stores scheduled itinerary items and appointments.

- `id` — UUID, primary key.
- `user_id` — UUID.
- `title` — text.
- `description` — text, optional.
- `category` — text or controlled enum.
- `start_at` — timestamp with time zone.
- `end_at` — timestamp with time zone.
- `is_fixed` — boolean.
- `priority` — controlled value.
- `status` — controlled value.
- `location` — text, optional.
- `source` — manual, AI, study plan, or integration.
- `created_at` — timestamp.
- `updated_at` — timestamp.

#### `tasks`
Stores flexible tasks that may or may not have a scheduled time.

- `id` — UUID, primary key.
- `user_id` — UUID.
- `title` — text.
- `description` — text, optional.
- `estimated_duration_minutes` — integer.
- `deadline_at` — timestamp with time zone, optional.
- `earliest_start_at` — timestamp with time zone, optional.
- `latest_end_at` — timestamp with time zone, optional.
- `priority` — controlled value.
- `status` — controlled value.
- `category` — text.
- `created_at` — timestamp.
- `updated_at` — timestamp.

#### `subtasks`
Stores optional task breakdowns.

- `id` — UUID, primary key.
- `task_id` — UUID, references tasks.
- `user_id` — UUID.
- `title` — text.
- `is_completed` — boolean.
- `sort_order` — integer.

#### `recurrence_rules`
Stores recurrence information for activities or tasks.

- `id` — UUID, primary key.
- `user_id` — UUID.
- `entity_type` — activity or task.
- `entity_id` — UUID.
- `frequency` — daily, weekly, monthly, or custom.
- `interval` — integer.
- `days_of_week` — optional array.
- `ends_at` — timestamp with time zone, optional.

#### `study_projects`
Stores a user's study goals.

- `id` — UUID, primary key.
- `user_id` — UUID.
- `name` — text.
- `goal_description` — text, optional.
- `target_date` — date, optional.
- `status` — active, completed, archived.
- `created_at` — timestamp.
- `updated_at` — timestamp.

#### `study_documents`
Stores metadata for uploaded learning materials.

- `id` — UUID, primary key.
- `user_id` — UUID.
- `study_project_id` — UUID, references study_projects.
- `file_name` — text.
- `storage_path` — text.
- `mime_type` — text.
- `file_size_bytes` — bigint.
- `processing_status` — uploaded, processing, processed, failed.
- `extraction_error` — text, optional.
- `created_at` — timestamp.

#### `study_topics`
Stores topics extracted from documents or entered by the user.

- `id` — UUID, primary key.
- `user_id` — UUID.
- `study_project_id` — UUID.
- `study_document_id` — UUID, optional.
- `title` — text.
- `description` — text, optional.
- `source_reference` — text, optional.
- `estimated_duration_minutes` — integer, optional.
- `priority` — controlled value.
- `status` — not started, in progress, completed.

#### `study_sessions`
Stores scheduled study blocks.

- `id` — UUID, primary key.
- `user_id` — UUID.
- `study_project_id` — UUID.
- `study_topic_id` — UUID, optional.
- `activity_id` — UUID, optional, links the session to the main itinerary.
- `start_at` — timestamp with time zone.
- `end_at` — timestamp with time zone.
- `status` — planned, completed, missed, rescheduled.
- `created_at` — timestamp.

#### `learning_resources`
Stores AI-generated study aids.

- `id` — UUID, primary key.
- `user_id` — UUID.
- `study_project_id` — UUID.
- `study_topic_id` — UUID, optional.
- `resource_type` — summary, flashcards, quiz, practice questions, or checklist.
- `content` — JSONB.
- `source_references` — JSONB, optional.
- `created_at` — timestamp.

#### `notifications`
Stores reminder preferences and scheduled notification records.

- `id` — UUID, primary key.
- `user_id` — UUID.
- `activity_id` — UUID, optional.
- `task_id` — UUID, optional.
- `notification_type` — text.
- `scheduled_for` — timestamp with time zone.
- `sent_at` — timestamp with time zone, optional.
- `status` — pending, sent, cancelled, failed.

#### `ai_plan_proposals`
Stores AI-generated proposals before the user approves them.

- `id` — UUID, primary key.
- `user_id` — UUID.
- `proposal_type` — daily plan, weekly plan, reschedule, study plan.
- `proposal_data` — JSONB.
- `status` — pending, approved, rejected, expired.
- `created_at` — timestamp.
- `decided_at` — timestamp, optional.

### 9.2 Storage buckets

Recommended private Supabase Storage buckets:

- `study-documents` — uploaded PDFs, DOCX, and TXT files.
- `profile-images` — optional profile pictures.

Study documents must not be publicly accessible. Use authenticated access and short-lived signed URLs where file access is needed.

### 9.3 Security and Row Level Security

Enable RLS on all user-owned tables.

Core policy principle:

- A user can select, insert, update, and delete only rows where `user_id = auth.uid()`.
- The `profiles.id` must match `auth.uid()`.
- Related records must be checked so a user cannot attach their record to another user's project, document, task, or activity.
- Storage policies must restrict each user's files to their own authorized paths.
- Privileged service-role credentials must never be exposed in frontend code.

Use database constraints and backend validation in addition to RLS. RLS is essential, but it does not replace application-level validation.

---

## 10. Recommended Technology Stack

This stack is a practical starting point and can be adjusted to match the developer's existing project.

### 10.1 Frontend

- **Next.js** — application framework.
- **TypeScript** — type safety.
- **Tailwind CSS** — styling.
- **shadcn/ui** — accessible interface components.
- **FullCalendar** or a suitable calendar component — calendar and timeline interactions.
- **Zod** — input and API response validation.
- **React Hook Form** — form handling.

### 10.2 Backend and database

- **Supabase PostgreSQL** — relational database.
- **Supabase Auth** — authentication.
- **Supabase Storage** — study document and profile image storage.
- **Supabase Row Level Security** — user data isolation.
- **Supabase Edge Functions or a protected server-side API** — secure backend operations and AI orchestration.

### 10.3 AI services

Use an AI model provider through a server-side integration for:

- Natural-language itinerary requests.
- Task prioritization suggestions.
- Study document topic extraction.
- Study plan generation.
- Summaries, quizzes, and flashcards.

The AI provider should be replaceable without redesigning the entire application. Keep API keys on the server and validate structured model output before saving it.

### 10.4 Document processing

Use server-side document parsing for PDF, DOCX, and TXT. Add OCR for scanned documents only when the product has a reliable OCR pipeline.

Large documents should be processed asynchronously. Store extracted text or structured topic data securely, and avoid sending unnecessary personal information to AI services.

### 10.5 Notifications

For the MVP:
- In-app notifications.
- Browser notifications where permission is granted.
- Email reminders if an email provider is configured.

Push notifications and native mobile notification support can be expanded later.

### 10.6 Deployment and monitoring

- Deploy the web app to a suitable hosting provider.
- Use environment variables for all secrets.
- Add error monitoring and structured server logs.
- Configure database backups and a documented recovery process.
- Separate development, staging, and production environments.

---

## 11. API and Backend Capabilities

The exact implementation may use Next.js server actions, API routes, or Supabase Edge Functions. The following are logical operations the backend must support.

### Authentication and profile
- Create/update profile.
- Retrieve user preferences.
- Update availability settings.

### Itinerary
- List activities by date range.
- Create, update, and delete activities.
- Detect scheduling conflicts.
- Retrieve free/busy periods.
- Approve and apply an itinerary proposal.

### Tasks
- Create, update, delete, and list tasks.
- Mark tasks complete.
- Retrieve overdue and unscheduled tasks.

### AI planning
- Submit a planning request.
- Retrieve relevant schedule context.
- Generate a structured proposal.
- Validate proposal constraints.
- Approve or reject a proposal.
- Apply approved changes.

### Study planner
- Create a study project.
- Upload a document.
- Process and extract document content.
- Retrieve extracted topics.
- Generate a study plan proposal.
- Approve and schedule study sessions.
- Generate learning resources.
- Track topic and session progress.

### Notifications
- Create reminder records.
- Process due reminders.
- Cancel reminders when an activity changes.
- Record delivery status.

All backend operations must authenticate the user and enforce ownership checks.

---

## 12. Non-Functional Requirements

### 12.1 Performance

- Main dashboard should feel responsive on a typical mobile connection.
- Common itinerary and task queries should be indexed appropriately.
- Large document processing must not block normal app navigation.
- Show progress states for slow AI or document-processing operations.
- Paginate or progressively load long task and activity histories.

### 12.2 Reliability

- A temporary AI outage must not prevent manual planning.
- Failed document processing should provide a retry option.
- Saving an activity should provide clear success or failure feedback.
- Avoid duplicate activities when a request is retried.
- Use safe handling for partial failures during schedule updates.

### 12.3 Security and privacy

- Enforce authentication and RLS.
- Keep secrets and service-role keys on the server.
- Use HTTPS in production.
- Validate uploaded file type and size.
- Restrict access to private documents.
- Provide account deletion and data export options where feasible.
- Explain how uploaded documents and AI processing are handled.
- Avoid retaining AI prompts or document content longer than necessary for product functionality and applicable policy.
- Do not use private user documents for unrelated purposes.

### 12.4 Accessibility

- Aim for WCAG 2.2 AA.
- Support keyboard navigation.
- Provide visible focus states.
- Use accessible labels and screen-reader descriptions.
- Maintain sufficient contrast.
- Do not use color as the only status indicator.

### 12.5 Responsive design

The app must support:
- Small mobile screens.
- Larger phones.
- Tablets.
- Laptop and desktop screens.

The mobile experience should prioritize agenda and list layouts where a full calendar grid would be cramped.

---

## 13. Analytics and Success Metrics

Collect only the analytics necessary to understand product usage and improve the experience. Do not collect sensitive document contents as product analytics.

### Activation metrics
- Percentage of new users who complete onboarding.
- Percentage who create their first activity.
- Percentage who generate their first itinerary.
- Percentage who create their first study plan.

### Engagement metrics
- Weekly active users.
- Itineraries viewed per user.
- Activities created per user.
- Tasks completed.
- Study sessions completed.
- AI planning requests per active user.

### Quality metrics
- Percentage of AI proposals approved.
- Percentage of proposals edited before approval.
- Scheduling conflict rate.
- Percentage of generated plans with unscheduled items.
- Document-processing success rate.
- Reminder delivery success rate.

### Retention metrics
- Day 1, Day 7, and Day 30 retention.
- Weekly returning users.
- Percentage of users maintaining an active itinerary.

### Suggested MVP targets

These are initial product hypotheses, not guaranteed outcomes. Validate them with real users:

- At least 70% of test users can create a basic itinerary without assistance.
- At least 60% of users who upload a supported study document can reach a usable study-plan proposal.
- At least 50% of AI itinerary proposals are approved or approved after minor edits.
- No known cross-user access to private itinerary data or study documents.
- No critical scheduling defects in core acceptance tests.

---

## 14. Risks and Mitigations

| Risk | Potential impact | Mitigation |
|---|---|---|
| AI creates unrealistic schedules | Users lose trust | Validate proposals against availability, deadlines, durations, and buffers before approval. |
| AI misunderstands uploaded material | Incorrect study plans or resources | Show extracted topics for review and retain source references where possible. |
| Poor document quality or scanned PDFs | Extraction failures | Detect unsupported or unreadable files and explain the limitation; add OCR as a later capability. |
| Too many features make the app confusing | Low adoption | Keep the MVP focused and use progressive disclosure. |
| Time-zone errors | Activities appear at the wrong time | Store timestamps with time-zone awareness and test daylight-saving transitions. |
| Notification fatigue | Users disable reminders | Provide granular controls, quiet hours, and sensible defaults. |
| Private data exposure | Serious privacy harm | Enforce RLS, private storage, server-side secrets, and security testing. |
| AI service outage or high cost | Planning features become unavailable or expensive | Keep manual planning functional, use quotas, monitor usage, and support provider changes. |
| Users do not maintain accurate availability | Poor plans | Make availability easy to edit and show the assumptions used by AI. |

---

## 15. Testing and Quality Assurance

### 15.1 Functional testing

Test:
- Registration, login, logout, and password reset.
- Profile and preference updates.
- Activity creation, editing, deletion, and recurrence.
- Task creation, deadlines, and completion.
- Day, week, month, and agenda views.
- Availability rules and exceptions.
- Conflict detection.
- AI proposal review and approval.
- Document upload, extraction, and failure handling.
- Study plan generation and rescheduling.
- Notifications and reminder cancellation.
- Cross-device synchronization.

### 15.2 Security testing

- Verify RLS for every user-owned table.
- Verify storage isolation.
- Attempt unauthorized access to another user's IDs and file paths.
- Confirm that service-role credentials are not present in frontend bundles.
- Test expired and invalid authentication sessions.
- Validate file uploads and reject disallowed content types.

### 15.3 AI testing

Test a range of cases:
- A day with plenty of free time.
- A day with very limited availability.
- Conflicting fixed commitments.
- Tasks with urgent deadlines.
- Tasks that cannot fit before their deadlines.
- Missing task durations.
- A missed study session.
- A study document with clear headings.
- A document with poor or incomplete extraction.
- A user request that conflicts with saved availability.

Expected behavior should be evaluated for correctness, transparency, and whether the app avoids unauthorized schedule changes.

### 15.4 Usability testing

Ask test users to:
- Add a fixed appointment.
- Create and schedule a task.
- Generate a daily itinerary.
- Move an activity.
- Upload a study document.
- Generate and approve a study plan.
- Find their next activity on mobile.

Observe where users hesitate or misunderstand the interface.

---

## 16. MVP Delivery Plan

A suggested sequence for implementation:

### Phase 1 — Foundation
- Set up the project and design system.
- Configure Supabase.
- Implement authentication.
- Create profiles and user preferences.
- Configure RLS and private storage.

### Phase 2 — Core planning
- Build dashboard.
- Build itinerary calendar and agenda.
- Implement activities and tasks.
- Implement availability rules.
- Add conflict detection.
- Add responsive mobile layouts.

### Phase 3 — AI itinerary assistant
- Build secure AI integration.
- Implement schedule-context retrieval.
- Generate structured itinerary proposals.
- Validate proposals.
- Add review, approve, and reject flows.
- Test scheduling constraints.

### Phase 4 — Study planner
- Build study projects.
- Implement document upload and processing.
- Extract topics and show them for review.
- Generate study-plan proposals.
- Add study sessions to the itinerary.
- Generate initial learning resources.

### Phase 5 — Reminders and progress
- Implement reminders.
- Add activity and study completion tracking.
- Add daily and weekly progress summaries.
- Test synchronization and notification behavior.

### Phase 6 — Quality and launch
- Conduct functional, security, and usability testing.
- Fix critical defects.
- Configure production monitoring and backups.
- Prepare onboarding and help content.
- Release to a small group of users before wider launch.

---

## 17. MVP Acceptance Checklist

The MVP is ready for initial release when:

- [ ] Users can register, sign in, and manage their profiles.
- [ ] Users can set their normal availability and busy periods.
- [ ] Users can create, edit, and delete itinerary activities.
- [ ] Users can create tasks with durations, priorities, and deadlines.
- [ ] Users can view their schedule by day, week, month, and agenda.
- [ ] The app detects overlapping activities.
- [ ] Users can generate an AI itinerary proposal.
- [ ] Users can review, edit, approve, or reject AI proposals.
- [ ] Fixed commitments are protected from unauthorized changes.
- [ ] Users can upload supported study documents.
- [ ] The app extracts and displays study topics for review.
- [ ] Users can generate and approve a study plan.
- [ ] Approved study sessions appear in the main itinerary.
- [ ] Users can track completed and missed activities.
- [ ] Users can configure basic reminders.
- [ ] Data synchronizes across signed-in devices.
- [ ] RLS and private storage policies prevent cross-user access.
- [ ] Core features remain usable when the AI service is unavailable.
- [ ] The app works on common mobile, tablet, and desktop screen sizes.

---

## 18. Open Product Decisions

These decisions should be confirmed before or during detailed design. The MVP can proceed with sensible defaults where appropriate.

1. **Product name:** What should the app be called?
2. **Audience focus:** Should the first release target general personal planning equally with study planning, or prioritize students?
3. **Calendar integrations:** Should Google Calendar integration be included in the MVP, or follow after launch?
4. **Study file limits:** What maximum file size and number of documents should be allowed per study project?
5. **AI provider:** Which AI provider and model should power planning and document analysis?
6. **Notifications:** Should the first release use in-app and email reminders, with browser push added later?
7. **Platforms:** Should the first release be a responsive web app/PWA, with native mobile apps later?
8. **Pricing:** Will the product be free initially, subscription-based, or use free and paid tiers?

---

## 19. Final Product Definition

The Personal Itinerary App is an AI-assisted planning workspace for everyday life and learning.

Its central promise is:

**“Tell the app what you need to do, when you are available, and what you want to achieve. It helps you turn that information into a realistic plan you can manage and adjust.”**

The itinerary is the central experience. Tasks, appointments, availability, study sessions, reminders, and AI recommendations should all connect to it.

The product should not feel like several unrelated tools placed in one interface. It should feel like one clear planning system that helps users understand their time, make realistic plans, and keep those plans up to date.
