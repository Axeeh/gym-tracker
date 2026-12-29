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
