ODNELAZM_OWNER ?= mwananchi-tech
ODNELAZM_REPO ?= odnelazm
ODNELAZM_REF  ?= main
ODNELAZM_URL  ?= https://github.com/$(ODNELAZM_OWNER)/$(ODNELAZM_REPO)
BINDINGS_DIR   = app/types/generated
ODNELAZM_BINDINGS = https://raw.githubusercontent.com/$(ODNELAZM_OWNER)/$(ODNELAZM_REPO)/$(ODNELAZM_REF)/crates/odnelazm/bindings

.PHONY: sync-types sync-types-from-source

# Sync the TypeScript transcript types from the odnelazm repo. The Rust
# structs there are the source of truth; its CI fails if its committed
# bindings drift, so whatever lands here matches the structs.
#
# This target takes the fast paths: a sibling ../odnelazm checkout when
# present (so unmerged local work can be previewed), otherwise fetching
# the committed bindings from GitHub. ODNELAZM_REF selects the ref, so a
# branch under review works too:
#
#   make sync-types ODNELAZM_REF=feat/some-branch
#
# For regenerating from source instead (no committed bindings required,
# needs the Rust toolchain), use make sync-types-from-source.
sync-types:
	@if [ -d ../odnelazm/crates/odnelazm/bindings ]; then \
		echo "Syncing types from local ../odnelazm checkout"; \
		cp ../odnelazm/crates/odnelazm/bindings/*.ts $(BINDINGS_DIR)/; \
	else \
		echo "Fetching types from $(ODNELAZM_URL) ($(ODNELAZM_REF))"; \
		for f in $$(gh api repos/$(ODNELAZM_OWNER)/$(ODNELAZM_REPO)/contents/crates/odnelazm/bindings?ref=$(ODNELAZM_REF) --jq '.[].name' | grep '\.ts$$'); do \
			curl -fsSL "$(ODNELAZM_BINDINGS)/$$f" -o "$(BINDINGS_DIR)/$$f" || exit 1; \
			echo "  fetched $$f"; \
		done; \
	fi
	@echo "Done. Review the diff and commit: git diff $(BINDINGS_DIR)"

# Regenerate the transcript types from the odnelazm Rust source itself,
# via cargo install --git, so no local odnelazm checkout and no committed
# bindings are required. First run compiles the odnelazm crate (cached in
# ~/.cargo afterwards); use this when previewing type changes from a
# branch whose bindings are not committed, or to verify the committed
# ones. ODNELAZM_REF selects the ref.
sync-types-from-source:
	cargo install --git $(ODNELAZM_URL) --branch $(ODNELAZM_REF) --bin odnelazm-typegen odnelazm
	odnelazm-typegen $(BINDINGS_DIR)
	@echo "Done. Review the diff and commit: git diff $(BINDINGS_DIR)"

