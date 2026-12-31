# FlowPilot

[![Checks](https://github.com/jayampatel55/FlowPilot/actions/workflows/checks.yml/badge.svg)](https://github.com/jayampatel55/FlowPilot/actions/workflows/checks.yml)

A customer says they were charged twice and wants both payments refunded. What should the support agent say? What happens if the policy lookup times out, the reviewer closes their laptop, or two people approve the same reply?

I built FlowPilot to work through those questions. It routes fictional tickets, retrieves a local policy, and drafts a reply for a person to review. You can inspect every step, change the wording, and approve the final copy into a SQLite outbox. Everything stays local.

![FlowPilot showing a duplicate charge, the policy behind the draft, and a recovered lookup timeout](docs/review-queue.png)

## Run it locally

Use Python 3.12 and Node.js 22.12+ with npm. The default demo works offline after installation.

```sh
git clone https://github.com/jayampatel55/FlowPilot.git
cd FlowPilot
python -m venv .venv
```

Activate the environment with `.venv\Scripts\Activate.ps1` in PowerShell or `source .venv/bin/activate` in Bash.

```sh
python -m pip install -r requirements.txt
npm ci
npm run build
python -m uvicorn app:app
```

Open [the review queue](http://127.0.0.1:8000) or explore the [API](http://127.0.0.1:8000/docs).

<details>
<summary>Run the offline demo with Docker</summary>

```sh
docker build -t flowpilot .
docker run --rm -p 127.0.0.1:8000:8000 -v flowpilot-data:/data flowpilot
```

The named volume keeps tickets between runs.

</details>

## Try a failure first

1. Click **New ticket** and leave **Simulate one policy timeout** checked.
2. Click **Run agent**. Expand **Lookup timed out** and **Find policy** to compare the two attempts.
3. Restart the server and refresh the page. The draft and its policy are still waiting for review.
4. Edit the reply and click **Approve to outbox**. Open **Outbox** to compare your version with the original draft.

The outbox is a local table. FlowPilot has no email or payment integration.

## How it works

```mermaid
stateDiagram-v2
    [*] --> Received
    Received --> Review: Route, retrieve and draft
    Received --> Failed: Tool error
    Failed --> Received: Reviewer retries
    Review --> Sent: Reviewer approves
    Sent --> [*]
```

| Decision | Why it matters |
| --- | --- |
| Save the request before running tools | Interrupted tickets stay available for a retry. Reusing a request ID with different text returns a conflict. |
| Keep a copy of the cited policy | Reviewers see the exact passage used when the draft was created, even if the library changes later. |
| Commit the approval and outbox write together | A unique ticket ID prevents duplicate deliveries. A competing edit gets a conflict. |
| Give the model one output field | It can suggest reply text. The API owns state changes and checks the review version. |

[FastAPI and SQLite](app.py) handle persistence and approval. [The agent](agent.py) ranks topics by keyword matches and looks up the corresponding entry in [the policy library](policies.json). [React and TypeScript](main.tsx) render the review desk and run history.

### Optional local AI drafting

Offline mode uses a hand-written reply for each policy. To generate a fresh draft, start Ollama locally with an installed chat model that supports structured output. Set `FLOWPILOT_MODEL` to its model name before starting Uvicorn. For example, in PowerShell with that model installed:

```powershell
$env:FLOWPILOT_MODEL = "qwen2.5:3b"
python -m uvicorn app:app
```

The adapter calls `127.0.0.1:11434` and validates the reply with Pydantic. Routing and retrieval stay deterministic. If the model is unavailable, restore it and click **Retry run**. The adapter test uses a simulated response.

## Verification

```sh
python -m pip install pytest
python -m pytest -q
python evaluate.py
npx playwright install chromium
npm test
```

| Local check | Result |
| --- | --- |
| API and workflow tests | 8 passed, including four concurrent approvals for one ticket |
| Topic and policy selection | 12/12 on the [fixed example set](evaluate.py) |
| Browser workflow | Passed in Chrome, including reload, editing, mobile width and outbox verification |

The first routing run missed “Please stop my membership.” Adding that phrase to the cancellation policy brought the score from 11 to 12. These examples are regression checks. Measuring performance on unfamiliar wording would require a separate test set.

## Scope

This is a single-user sandbox for fictional data. Anyone with access to the API can approve a reply. Keep it on localhost. A shared deployment would need authentication and reviewer permissions. Generated replies can still contain mistakes, so the reviewer sees the source alongside the draft. Reply edits survive reloads in the same tab. Reset restores the original draft. Approval clears the saved edit, and closing the tab ends the editing session.
