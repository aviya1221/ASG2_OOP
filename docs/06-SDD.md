# Software Design Document (SDD)

<!--
LECTURER GUIDELINES: SDD, SOFTWARE DESIGN DOCUMENT (lecture 02a, slides 3, 9, 12, 13, 22)
(Hidden on GitHub, visible when editing.)

Assignment step 6: "Define the main software components."

"SDD: the architecture of the whole system."
Answers: How is the system structured?
Written by: architect. Read by: team leads, developers.
When: architecture design. Changes rarely.
Cheat sheet: the parts of the system and how they connect.

What the SDD contains (slide 12):
- Context: users and external systems
- Decomposition: subsystems and components
- Interfaces: how components communicate
- Data: main entities and storage
- Deployment: servers, containers, cloud
- Rationale: alternatives and why this one

Lecturer's example component view (library system):
  Web client, Mobile app
    to API gateway + authentication
      to Loan service, Catalogue service, Notification service
        to PostgreSQL, Message queue

UML diagrams that go in the SDD (slide 9):
- Component: deployable parts and the interfaces between them
- Deployment: servers, devices and what runs on each
- Class: classes, attributes, operations and relationships
  (high level here; the detail goes in the EDD, step 7)

SDD vs EDD (slide 13):
  Scope:          SDD whole system          / EDD one component or feature
  Question:       SDD "What are the parts?" / EDD "How is this part built?"
  Readers:        SDD architects, all teams / EDD implementers, reviewers
  Typical content: SDD block and deployment diagrams / EDD classes, algorithms, schemas
  Changes:        SDD rarely                / EDD often, per feature

Traceability (slide 19): other documents point at SDD sections
(e.g. "SDD §4.2 Loan service"), so number the sections.

PDR (lecture 03a, slide 6): the review package includes a draft SDD
(architecture and main components) and alternatives considered and why
rejected. Exit criterion: every requirement allocated to a component.

FOR OUR PROJECT
Draw diagrams in Mermaid. Section 2 has one numbered subsection per component
(2.1, 2.2, ...) so the traceability matrix can cite "SDD §2.1".
-->

## 1. Context

<!-- Users (student, lecturer) and external systems (LLM API, video source, spreadsheet). Context diagram. -->

The product runs in-person lessons from a phone: attendance that students confirm and one class photo checks, a forum with polls and forms, lesson summaries and homework feedback.

| Actor or system | Role |
|-----------------|------|
| Student | Uses a phone browser to confirm attendance, pick their number in the class photo when asked, write in the forum, answer polls and forms and check homework |
| Teacher | Uses a phone browser to photograph the class, decide picks that wait, change attendance, publish polls, forms and homework and upload recordings |
| Admin | Uses a computer browser to build the timetable |
| Google Gemini | AI service that generates review guides, reviews homework and summarises recordings |
| Browser notification services | Deliver a notification to a student's phone |
| Phone camera | Takes the class photo on the teacher's phone, through the browser |
| Spreadsheet program | Opens the attendance sheet that the teacher downloads |

```mermaid
flowchart LR
    student([Student])
    teacher([Teacher])
    admin([Admin])
    product[Lesson management product]
    gemini[[Google Gemini]]
    push[[Browser notification services]]
    camera[[Phone camera]]
    sheet[[Spreadsheet program]]

    student -- phone browser --> product
    teacher -- phone browser --> product
    admin -- computer browser --> product
    camera -- photos, inside the browser --> product
    product -- files and prompts --> gemini
    product -- notifications --> push
    push -- notification --> student
    product -- attendance sheet file --> sheet
```

## 2. Decomposition

<!-- Component diagram (Mermaid), then one subsection per component:
### 2.n <Component name>
- Responsibility:
- Requirements covered: REQ-nn
-->

The product has three deployable parts: the web client in the browser, our server, and Supabase. The page talks to Supabase directly for data and live updates. It goes through our server only for the four jobs that need a secret key or a decision that a student's phone must not make: starting a round and saving a shared class photo, lesson summaries, homework reviews and sending notifications. A student's confirmation and pick go straight to the database, under its access rules.

```mermaid
flowchart TB
    subgraph browser[Browser, on a phone or a computer]
        client[2.1 Web client]
        accounts[2.2 Accounts and timetable]
        faces[2.3 Face finder]
        forum[2.5 Forum]
        polls[2.6 Polls and forms]
    end
    subgraph server[Our server]
        attendance[2.4 Attendance]
        summary[2.7 Lesson summary]
        homework[2.8 Homework review]
        notify[2.9 Notifications]
        llm[2.10 LLM layer]
    end
    subgraph supabase[Supabase]
        data[(2.11 Data and live updates)]
    end
    gemini[[Google Gemini]]
    push[[Browser notification services]]

    client --> accounts
    client --> faces
    client --> forum
    client --> polls
    accounts <--> data
    forum <--> data
    polls <--> data
    faces -- face count and numbered photo --> attendance
    client -- confirmations and picks --> data
    client -- recording --> summary
    client -- homework and solution --> homework
    attendance --> data
    summary --> data
    homework --> data
    notify --> data
    attendance --> notify
    summary --> llm
    homework --> llm
    llm --> gemini
    notify --> push
```

### 2.1 Web client

- **Runs in:** the browser, as static files built with React and Vite (ADR-4).
- **Responsibility:** the screens: sign-in, the first screen by role and the lesson page with its three tabs. The first screen of a teacher or a student is a weekly timetable. One bar at the top of every screen shows the user's name and role, a back arrow and sign-out. A store of long actions sits above all the pages, so an action goes on when the user moves to another page, and the top bar shows that it is running. It fits every screen width and calls the other components.
- **Requirements covered:** REQ-06, REQ-71, REQ-72, NFR-07, NFR-12, NFR-13.

### 2.2 Accounts and timetable

- **Runs in:** the web client, with its data in Supabase.
- **Responsibility:** sign-in by email, roles, courses, weekly hours and who is linked to which lesson. Access rules in the database decide who may see and change what.
- **Requirements covered:** REQ-01 to REQ-05.

### 2.3 Face finder

- **Runs in:** the browser on the teacher's phone, with OpenCV.js and the YuNet model (ADR-1, ADR-10).
- **Responsibility:** finds and counts the faces in the class photo, and recognises no one. It keeps the photo and the face boxes on the teacher's phone, draws a number on every face when the photo has to be shared, and deletes the photo when it is no longer needed.
- **Requirements covered:** REQ-10, NFR-04, NFR-10.

### 2.4 Attendance

- **Runs in:** our server for starting a round and saving a shared photo, the database for the confirmations, the picks, the teacher's decisions and the results, and the web client for the screens and the sheet.
- **Responsibility:** opens 4 minutes for confirming, compares the confirmations with the faces, and lets the teacher share the photo when more students confirmed than there are faces. It collects the picks, passes those that wait to the teacher, lets the teacher change any result, works out one result per student by the rules of REQ-13, shows the attendance sheet and writes it as a file (ADR-6). It deletes a shared photo after 24 hours.
- **Requirements covered:** REQ-12 to REQ-19, REQ-76, NFR-03, NFR-09.

### 2.5 Forum

- **Runs in:** the web client, with its data and live updates in Supabase.
- **Responsibility:** one forum per lesson date, with messages, replies, hidden names, deletion by the teacher, the list of forums and the expanded conversation.
- **Requirements covered:** REQ-20 to REQ-29, REQ-70.

### 2.6 Polls and forms

- **Runs in:** the web client, with its data and live updates in Supabase.
- **Responsibility:** quick polls and forms of four question types (ADR-7), opening and closing them, one answer per student, the live chart of a poll, and showing who answered only to the teacher.
- **Requirements covered:** REQ-30 to REQ-39, REQ-60 to REQ-69.

### 2.7 Lesson summary

- **Runs in:** our server, with the summary page in the web client.
- **Responsibility:** receives a recording, sends it to the AI service through the LLM layer (ADR-2), writes and reviews a one-page summary and deletes the recording. It lets the teacher edit the text, and shows the summary to the class only after the teacher has published it.
- **Requirements covered:** REQ-40 to REQ-49, REQ-73, NFR-05.

### 2.8 Homework review

- **Runs in:** our server, with the homework tab in the web client.
- **Responsibility:** generates the review guide when a homework is published, checks a solution against it, calculates the scores on the server, allows 3 checks per student, deletes the solution and feeds the class chart. It deletes a homework, with its file, its review guide and its checks, when the teacher asks. It lists all the homework of a course in the homework tab of every lesson of that course.
- **Requirements covered:** REQ-50 to REQ-59, REQ-74, REQ-75, NFR-01, NFR-06.

### 2.9 Notifications

- **Runs in:** our server.
- **Responsibility:** keeps each student's browser subscription. It notifies the course when the teacher takes the class photo, and the students who confirmed when the teacher shares it.
- **Requirements covered:** REQ-11.

### 2.10 LLM layer

- **Runs in:** our server. It already exists in [app/server/src/llm/](../app/server/src/llm/).
- **Responsibility:** the only path to the AI service. It hides the provider, allows a fake in tests and keeps the key on the server.
- **Requirements covered:** NFR-08.

### 2.11 Data and live updates

- **Runs in:** Supabase (ADR-3).
- **Responsibility:** the database, sign-in, files and access rules per table, sending new rows to connected pages, and a job that runs every minute to close the polls that were published before the end of their lesson.
- **Requirements covered:** NFR-02.

## 3. Interfaces

<!-- How the components communicate: REST endpoints, realtime events, external APIs. -->

| From | To | How | What passes |
|------|----|-----|-------------|
| Web client | Data and live updates | HTTPS through the Supabase client library, with the public key and the user's sign-in token | Reading and writing the data that the access rules allow |
| Data and live updates | Web client | A WebSocket connection | New forum messages, poll answers, confirmations, picks and the teacher's attendance decisions, as database changes |
| Web client | Our server | HTTPS with JSON or a file, and the user's sign-in token | The calls in the table below |
| Our server | Data and live updates | HTTPS with the secret key | Rounds, shared photos, homework results and summaries, and the tables closed to the page |
| LLM layer | Google Gemini | HTTPS through the Google SDK, with the service key | Files and prompts, and answers in a fixed structure |
| Notifications | Browser notification services | Web Push | A notification to each subscribed student |
| Face finder | Phone camera | The browser's camera interface | The class photo, which stays on the teacher's phone until it is shared |

The calls to our server:

| Call | Caller | Purpose |
|------|--------|---------|
| `GET /health` | Web client | Wakes the server when the teacher opens the lesson |
| `POST /attendance/class` | Teacher | Sends the number of faces in the class photo, and starts the 4 minutes for confirming |
| `POST /attendance/recount` | Teacher | After the 4 minutes, saves a lower face count, when the phone found the faces again more strictly |
| `POST /attendance/photos` | Teacher | Shares the class photo with a number on every face, when the confirmations do not match the faces |
| `POST /notifications/subscribe` | Student | Saves the browser's subscription |
| `POST /summaries` | Teacher | Uploads a recording and starts the summary |
| `POST /homework` | Teacher | Publishes a homework PDF and generates its review guide |
| `POST /homework/{id}/checks` | Student | Uploads a solution and returns the report |
| `DELETE /homework/{id}` | Teacher | Deletes a homework with its file, its review guide and its checks |

The server checks the sign-in token on every call. The page waits for the answer of every call except one. When the user moves to another page, the page goes on waiting in the background and shows the answer when it arrives. A lesson summary takes minutes, so `POST /summaries` answers as soon as the upload ends, before it calls the AI service, and its answer says only that the work has started. The server then creates the summary in the background and writes its status (in progress, ready or failed) and its text to the database. The page receives the change as a live update, or reads it when it is opened again. If the server stops in the middle, for example because it went to sleep 15 minutes after its last incoming request, the status stays in progress. After 15 minutes the page shows that the summary failed and lets the teacher upload the recording again. The requests and responses of each call are in the EDD of its component.

## 4. Data

<!-- Main entities and where they are stored. -->

All lasting data is in Supabase, because the server's disk is temporary (ADR-5). The entities are those of the [SRS data dictionary](04-SRS.md).

| Entity | Stored in | Who can read it | Note |
|--------|-----------|-----------------|------|
| User (email, name, role), course, lesson | Database | Everyone linked to them | A user has an internal id that no screen shows |
| Class photo | The teacher's phone | Nobody else | Deleted after sharing, or within 1 minute of the end of the 4 minutes when there is no need to share (NFR-10) |
| Round: the face count and the end of the 4 minutes | Database | Everyone linked to the lesson | Written only by the server |
| Confirmation | Database | The student and the teacher | Added by the student within the 4 minutes |
| Shared class photo, with a number on every face | File storage | The teacher and the students who confirmed | Deleted 24 hours after sharing (NFR-09) |
| Number pick | Database | The student and the teacher | |
| Teacher's attendance decision | Database | The teacher | |
| Attendance result | Worked out by a database view, not stored | The student and the teacher | |
| Forum message | Database | Everyone linked to the lesson | |
| Writer of a message with a hidden name | Database, apart from the message | The teacher | |
| Poll and form | Database | Everyone linked to the lesson | |
| Answer | Database | A poll's totals: everyone linked. Who answered, and all form answers: the teacher | |
| Lesson summary | Database | The teacher of the lesson always, and everyone linked to the lesson after the teacher has published it | Holds its status (in progress, ready or failed) and whether it is published |
| Recording | The server's temporary disk | The server | Deleted once the summary is ready (REQ-48) |
| Homework file | File storage | Everyone linked to the course | |
| Review guide | Database, closed to the page | The server | It holds the expected answers |
| Solution file | The server's memory | The server | Deleted within 1 minute (REQ-59) |
| Homework check | Database | The report: that student. The scores: everyone linked, for the chart | |
| Browser subscription | Database, closed to the page | The server | |
| Attendance sheet | Not stored | The teacher | Written in the browser from the attendance results |

## 5. Deployment

<!-- Deployment diagram: student phone (browser), lecturer laptop, server / BaaS, external APIs. -->

```mermaid
flowchart TB
    subgraph devices[Users' devices]
        phone[Student and teacher phones: browser]
        computer[Admin computer: browser]
    end
    subgraph netlify[Netlify]
        site[Static site: the web client]
    end
    subgraph render[Render, Frankfurt]
        service[Free web service: our Node.js server]
    end
    subgraph sb[Supabase, Frankfurt]
        db[(Database, sign-in, files, live updates)]
    end
    gemini[[Google Gemini]]
    push[[Browser notification services]]

    phone -- downloads the page --> site
    computer -- downloads the page --> site
    phone -- data and live updates --> db
    computer -- data and live updates --> db
    phone -- face count, shared photo and files --> service
    service --> db
    service --> gemini
    service --> push
    push --> phone
```

| Part | Where it runs | Plan |
|------|---------------|------|
| Web client | Static site on Netlify, served from its CDN | Free: 300 credits a month |
| Our server | Web service on Render, in Frankfurt | Free: 0.1 CPU and 512 MB of memory |
| Data | Supabase, in Frankfurt | Free |
| AI service | Google Gemini | Free tier |

The static site does not depend on our server, so the forum, the polls and the forms keep working while the server sleeps. The server sleeps after 15 minutes without traffic, and the page wakes it when the teacher opens a lesson (ADR-5). Each production publish on Netlify uses 15 of the 300 monthly credits, and at zero the site stops until the next month, so automatic publishing is off and the team publishes at milestones (R22).

## 6. Rationale

<!-- Alternatives and why this one. Link to the ADRs in 02-tools-report.md. -->

The choice of each tool, with its alternatives, is in the ADRs of the [tools report](02-tools-report.md): ADR-1 to ADR-10. These are the decisions about the structure:

| Decision | Alternative | Why this one | Record |
|----------|-------------|--------------|--------|
| The page talks to the database directly, and goes through our server for four jobs only | All traffic through our server | A sleeping server would stop the whole site, and 0.1 CPU would carry all the traffic. Access rules per table replace a single gate | ADR-3, ADR-5 |
| One server for all the server jobs | A separate service per feature | One class needs one deployment, and a free plan runs one small instance | This section |
| Students confirm by themselves, and the class photo only counts faces | Recognising each face in the photo | In a real hall, recognition marked a student present on another person's face | ADR-10 |
| The class photo stays on the teacher's phone, and reaches the server only when it has to be shared | Uploading every class photo | The photo is needed only when more students confirmed than there are faces | [F1 decisions](features/F1-attendance-strategy.md) |
| The web client is a separate static site, on Netlify | Our server also serves the page | The site stays up while the server sleeps | ADR-4, ADR-5 |
| A summary runs in the background | The page waits for the answer | A phone can lock its screen during the minutes the summary takes | This section |
| Long actions run in a store that sits above all the pages | Each page keeps its own action | Moving to another page loses neither the action nor its result | [UI decision 18](features/UI-strategy.md) |

## 7. Requirement allocation

| Requirement | Component (SDD §) |
|-------------|-------------------|
| NFR-01 | §2.8 Homework review |
| NFR-02 | §2.11 Data and live updates |
| NFR-03 | §2.4 Attendance |
| NFR-04 | §2.3 Face finder |
| NFR-05 | §2.7 Lesson summary |
| NFR-06 | §2.8 Homework review |
| NFR-07 | §2.1 Web client |
| NFR-08 | §2.10 LLM layer |
| NFR-09 | §2.4 Attendance |
| NFR-10 | §2.3 Face finder |
| NFR-11 | §5 Deployment |
| NFR-12 | §2.1 Web client |
| NFR-13 | §2.1 Web client |
| REQ-01 | §2.2 Accounts and timetable |
| REQ-02 | §2.2 Accounts and timetable |
| REQ-03 | §2.2 Accounts and timetable |
| REQ-04 | §2.2 Accounts and timetable |
| REQ-05 | §2.2 Accounts and timetable |
| REQ-06 | §2.1 Web client |
| REQ-10 | §2.3 Face finder |
| REQ-11 | §2.9 Notifications |
| REQ-12 | §2.4 Attendance |
| REQ-13 | §2.4 Attendance |
| REQ-14 | §2.4 Attendance |
| REQ-15 | §2.4 Attendance |
| REQ-16 | §2.4 Attendance |
| REQ-17 | §2.4 Attendance |
| REQ-18 | §2.4 Attendance |
| REQ-19 | §2.4 Attendance |
| REQ-20 | §2.5 Forum |
| REQ-21 | §2.5 Forum |
| REQ-22 | §2.5 Forum |
| REQ-23 | §2.5 Forum |
| REQ-24 | §2.5 Forum |
| REQ-25 | §2.5 Forum |
| REQ-26 | §2.5 Forum |
| REQ-27 | §2.5 Forum |
| REQ-28 | §2.5 Forum |
| REQ-29 | §2.5 Forum |
| REQ-30 | §2.6 Polls and forms |
| REQ-31 | §2.6 Polls and forms |
| REQ-32 | §2.6 Polls and forms |
| REQ-33 | §2.6 Polls and forms |
| REQ-34 | §2.6 Polls and forms |
| REQ-35 | §2.6 Polls and forms |
| REQ-36 | §2.6 Polls and forms |
| REQ-37 | §2.6 Polls and forms |
| REQ-38 | §2.6 Polls and forms |
| REQ-39 | §2.6 Polls and forms |
| REQ-40 | §2.7 Lesson summary |
| REQ-41 | §2.7 Lesson summary |
| REQ-42 | §2.7 Lesson summary |
| REQ-43 | §2.7 Lesson summary |
| REQ-44 | §2.7 Lesson summary |
| REQ-45 | §2.7 Lesson summary |
| REQ-46 | §2.7 Lesson summary |
| REQ-47 | §2.7 Lesson summary |
| REQ-48 | §2.7 Lesson summary |
| REQ-49 | §2.7 Lesson summary |
| REQ-50 | §2.8 Homework review |
| REQ-51 | §2.8 Homework review |
| REQ-52 | §2.8 Homework review |
| REQ-53 | §2.8 Homework review |
| REQ-54 | §2.8 Homework review |
| REQ-55 | §2.8 Homework review |
| REQ-56 | §2.8 Homework review |
| REQ-57 | §2.8 Homework review |
| REQ-58 | §2.8 Homework review |
| REQ-59 | §2.8 Homework review |
| REQ-60 | §2.6 Polls and forms |
| REQ-61 | §2.6 Polls and forms |
| REQ-62 | §2.6 Polls and forms |
| REQ-63 | §2.6 Polls and forms |
| REQ-64 | §2.6 Polls and forms |
| REQ-65 | §2.6 Polls and forms |
| REQ-66 | §2.6 Polls and forms |
| REQ-67 | §2.6 Polls and forms |
| REQ-68 | §2.6 Polls and forms |
| REQ-69 | §2.6 Polls and forms |
| REQ-70 | §2.5 Forum |
| REQ-71 | §2.1 Web client |
| REQ-72 | §2.1 Web client |
| REQ-73 | §2.7 Lesson summary |
| REQ-74 | §2.8 Homework review |
| REQ-75 | §2.8 Homework review |
| REQ-76 | §2.4 Attendance |
