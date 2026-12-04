MSINGI_OWNER ?= mwananchi-tech
MSINGI_REPO ?= msingi
MSINGI_REF  ?= main
MSINGI_URL  ?= https://github.com/$(MSINGI_OWNER)/$(MSINGI_REPO)
BINDINGS_DIR   = app/types/generated
MSINGI_BINDINGS = https://raw.githubusercontent.com/$(MSINGI_OWNER)/$(MSINGI_REPO)/$(MSINGI_REF)/crates/msingi/bindings

.PHONY: sync-types sync-types-from-source

# Sync the TypeScript transcript types from the msingi repo. The Rust
# structs there are the source of truth; its CI fails if its committed
# bindings drift, so whatever lands here matches the structs.
#
# This target takes the fast paths: a sibling ../msingi checkout when
# present (so unmerged local work can be previewed), otherwise fetching
# the committed bindings from GitHub. MSINGI_REF selects the ref, so a
# branch under review works too:
#
#   make sync-types MSINGI_REF=feat/some-branch
#
# For regenerating from source instead (no committed bindings required,
# needs the Rust toolchain), use make sync-types-from-source.
sync-types:
	@if [ -d ../msingi/crates/msingi/bindings ]; then \
		echo "Syncing types from local ../msingi checkout"; \
		cp ../msingi/crates/msingi/bindings/*.ts $(BINDINGS_DIR)/; \
	else \
		echo "Fetching types from $(MSINGI_URL) ($(MSINGI_REF))"; \
		for f in $$(gh api repos/$(MSINGI_OWNER)/$(MSINGI_REPO)/contents/crates/msingi/bindings?ref=$(MSINGI_REF) --jq '.[].name' | grep '\.ts$$'); do \
			curl -fsSL "$(MSINGI_BINDINGS)/$$f" -o "$(BINDINGS_DIR)/$$f" || exit 1; \
			echo "  fetched $$f"; \
		done; \
	fi
	@echo "Done. Review the diff and commit: git diff $(BINDINGS_DIR)"

# Regenerate the transcript types from the msingi Rust source itself,
# via cargo install --git, so no local msingi checkout and no committed
# bindings are required. First run compiles the msingi crate (cached in
# ~/.cargo afterwards); use this when previewing type changes from a
# branch whose bindings are not committed, or to verify the committed
# ones. MSINGI_REF selects the ref.
sync-types-from-source:
	cargo install --git $(MSINGI_URL) --branch $(MSINGI_REF) --bin msingi-typegen msingi
	msingi-typegen $(BINDINGS_DIR)
	@echo "Done. Review the diff and commit: git diff $(BINDINGS_DIR)"

