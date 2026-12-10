# Genetics Lab correction — r56

The audit fixes breeding recipes that recreate input clones. The UI checks whether the current input already satisfies the requested goal and shows those clones without starting a search. Search results exclude genotypes already available in the current pool. Preset/count goals compare counts; a custom six-letter code compares exact slot order.

Manual six-letter edits and individual gene-slot selectors support adding clones after import. Invalid input is reported without destroying the previous clone. Bulk drafts survive navigation. Malformed saved entries recover independently, storage failures show a visible export warning, farm selection redraws, and result pagination keeps the first result on every page visible. The tools dropdown stays above the sticky input card.

Verification: ownership/slot-order regression tests, state/parser tests, focused real-browser audit (incremental editing, no redundant breeding, farm controls, cancellation, pagination, mobile/storage), full dashboard browser test, release tests and Node 22 deployment checks.

Limits: the multi-generation search is bounded, not an exhaustive proof that an impossible target is impossible. Conditional donor-order recipes remain optional; no independent slot probabilities are invented.
