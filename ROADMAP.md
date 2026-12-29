# Roadmap

Ideas and potential directions for **Rep** to evaluate before moving into development. Feedback and design discussions are welcome via GitHub Issues.

## Ideas Under Consideration

- [ ] **Cohort progress comparison (same training tenure)**
  Add a way to compare progress against other lifters who started training around the same time (same training age / cohort).
  - **Open design questions:**
    - *Reference data source:* Rep currently lives entirely in `localStorage` with no accounts or backend. Possible approaches include static anonymous reference benchmarks by tenure bracket, opt-in anonymous aggregation with a minimal backend, or direct peer-to-peer comparisons with friends via shared links/exports.
    - *What to compare:* Percentage progression over time (works across different splits), matching catalog exercises (same catalog `id`), or loads normalized by bodyweight.
    - *Tone & presentation:* Stay true to Rep's calm aesthetic — useful, legible context without aggressive leaderboards or gamification.

- [ ] **Experimental plans**
  Create a new plan from scratch or duplicate the current one to test different splits, exercises, and set schemes while keeping the ability to switch back to your main plan.
  - **Open design questions:**
    - How to display sessions logged under an experimental plan inside History and Progress charts without muddying long-term trends.

- [ ] **Using Rep with an AI assistant (Claude, ChatGPT)**
  Let an AI read your workout plan and training history to give advice or propose a new plan, then bring the updated plan back into the app.
  - **First step (serverless):** a "Copy for AI" button exporting your plan and history as plain text to paste into a chat, plus importing the plan the AI returns. Data stays on your phone until you explicitly paste it.
  - **Possible next step (MCP server):** direct AI integration, similar to Hevy and Liftosaur. Because this requires accounts, a database, and sync, only pursue it if the first step sees real use.
  - **Open design questions:**
    - *Import format:* easy for an AI to produce and validated by the app before saving, reusing catalog `id`s so exercise history stays connected.
    - *Import behavior:* replace the current plan or save it as an experimental plan (see above). Workout history is never modified.
