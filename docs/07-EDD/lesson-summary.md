# EDD-LessonSummary: Lesson summary

- Component: SDD §2.7 Lesson summary
- Requirements: REQ-40 to REQ-49, REQ-73, NFR-05
- Use cases: UC-04

## 1. Module and class design

`SummaryPage` runs in the browser and the rest on our server. `LlmClient` and its two implementations already exist.

```mermaid
classDiagram
    class SummaryPage {
        +open(lessonId) void
        +saveText(body) void
        +setPublished(published) void
    }
    class SummaryRoutes {
        +create(request) Response
    }
    class SummaryService {
        +start(lessonId, teacherId, recording) void
        -run(lessonId, recording) void
    }
    class SummaryGenerator {
        +generate(source) GeneratedSummary
        -transcribe(file) Transcript
        -write(transcript) Document
        -review(document, transcript) Document
    }
    class SoundExtractor {
        +extract(path) string
    }
    class SummaryRepository {
        +markStarted(lessonId) void
        +saveReady(lessonId, body) void
        +markFailed(lessonId) void
        +setTopicIfEmpty(lessonId, topic) void
    }
    class LlmClient {
        <<interface>>
        +generateJson(request) LlmJsonResult
        +uploadFile(file) UploadedFile
        +deleteFile(file) void
    }
    class GeminiLlmClient
    class FakeLlmClient
    LlmClient <|.. GeminiLlmClient
    LlmClient <|.. FakeLlmClient
    SummaryPage ..> SummaryRoutes : HTTPS
    SummaryRoutes "1" --> "1" SummaryService
    SummaryService "1" --> "1" SummaryGenerator
    SummaryService "1" --> "1" SoundExtractor
    SummaryService "1" --> "1" SummaryRepository
    SummaryGenerator "1" --> "1" LlmClient
```

## 2. Algorithms and data structures

**Making a summary (REQ-43 to REQ-46).** Three requests through the LLM layer, each with a JSON schema (ADR-2):

1. With the video: a transcript with speaker labels, and what was on the board.
2. From them: one document in Markdown of up to 450 words, and the lecture topic. The document has a title with the topic and a short opening paragraph, a heading for each main topic with short points and key terms in bold, the board content inside its topic only when it adds something new and important, and a last part with the main questions the students asked and the teacher's answers. An empty document, or one over 450 words, gets one more try.
3. A review against the transcript and the board list, which corrects spelling and garbled copying, keeps the headings, points and bold terms, and adds nothing.

**Showing it to the class (REQ-73).** A new summary starts hidden. The teacher publishes it and can hide it again. The read rule of the table lets the teacher of the lesson read the summary at any time, and everyone else linked to the lesson only while it is published. A new upload hides it until the teacher publishes again.

**The page (REQ-45, REQ-47).** The page shows the document with its headings and bold terms, and runs no HTML found in the text. The teacher edits it in one text box with a word count that blocks saving above 450 words. Printing gives one page.

**Sound alone (REQ-44).** `SoundExtractor` copies the sound track with ffmpeg, and request 1 runs on it.

**In the background.** The server answers when the upload ends and continues alone, and the page learns the result from the row in the database.

**Deleting (REQ-48).** The recording is deleted from the server and from Google when the work ends, whether it succeeded or failed.

**The forum title (REQ-49).** If the lesson has no topic, the server copies it from the summary.

**The life of a summary:**

```mermaid
stateDiagram-v2
    [*] --> InProgress: teacher uploads a recording
    InProgress --> Ready: summary saved / delete the recording
    InProgress --> Failed: the AI service fails / delete the recording
    InProgress --> Failed: 15 minutes pass, as shown by the page
    Ready --> InProgress: teacher uploads again / hide it
    Failed --> InProgress: teacher uploads again
    state Ready {
        [*] --> Hidden
        Hidden --> Published: teacher publishes
        Published --> Hidden: teacher hides
    }
```

## 3. Database schema and data formats

| Table | Main columns | Access |
|-------|--------------|--------|
| `lesson_summaries` | `lesson_id` (key), `status`, `started_at`, `finished_at`, `body`, `published` | Read: the teacher of the lesson always, and everyone else linked to the lesson while `published` is true. Write: the server, and the teacher only `body` and `published` |

`status` is one of `in_progress`, `ready` or `failed`. The answer of request 2 has this form:

```json
{
  "document": "# <topic>\n\n<opening paragraph>\n\n## <main topic>\n- **<key term>** ...\n\n## <questions from the lesson>\n...",
  "lesson_topic": "..."
}
```

## 4. Sequence diagrams for key flows

The teacher uploads a recording:

```mermaid
sequenceDiagram
    actor Teacher
    participant Page as SummaryPage
    participant Routes as SummaryRoutes
    participant Service as SummaryService
    participant Repo as SummaryRepository
    participant Gen as SummaryGenerator
    participant Llm as LlmClient
    Teacher->>+Routes: POST /summaries with the recording
    Routes->>+Service: start(lessonId, teacherId, recording)
    Service->>+Repo: markStarted(lessonId)
    Repo-->>-Service: saved
    Service-->>-Routes: started
    Routes-->>-Teacher: 202, in progress
    Service-)+Gen: generate(recording)
    Gen->>+Llm: uploadFile(recording)
    Llm-->>-Gen: file
    Gen->>+Llm: generateJson, transcript and board
    Llm-->>-Gen: transcript
    Gen->>+Llm: generateJson, the document
    Llm-->>-Gen: document
    Gen->>+Llm: generateJson, the review
    Llm-->>-Gen: corrected document
    Gen->>+Llm: deleteFile(file)
    Llm-->>-Gen: deleted
    Gen-->>-Service: summary
    Service->>+Repo: saveReady(lessonId, body)
    Repo-->>-Service: saved
    Repo-)Page: live update, status ready
    Page-->>Teacher: shows the summary
```

## 5. Error handling and edge cases

- **The AI service does not answer (UC-04, 2b):** the status is `failed`, and the teacher can upload again.
- **The server stops in the middle:** the status stays `in_progress`. After 15 minutes the page shows that it failed, and the teacher uploads again.
- **The lesson has not ended:** refused with `lesson_not_ended` (REQ-41).
- **An empty document, or one over 450 words:** one more try, and if that fails too, the status is `failed`.

## 6. Configuration and performance budget

The model is `gemini-3.6-flash` (ADR-2), and a recording can be up to 200 MB. Budget: ready within 5 minutes of the end of the upload, for a 10-minute recording (NFR-05).

## 7. Alternatives considered and trade-offs

- **In the background against waiting for the answer:** a phone can lock its screen during the minutes it takes.
- **Not storing the transcript:** the page does not show it.

## 8. Testing and rollout plan

- **Unit tests:** `SummaryGenerator` with `FakeLlmClient`, and `SummaryService` on success and on failure.
- **Integration tests:** the read rule, before and after the teacher publishes.
- **Real run:** one real recording before each release.
- **Rollout:** built after the forum.
