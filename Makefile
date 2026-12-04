.PHONY: info patch minor major

# La descripción pasa por el entorno, para que sus comillas no lleguen al shell.
export DESC

info:
	@echo "Versión actual: $$(node -p "require('./packages/core/package.json').version")"
	@npx changeset status

patch minor major:
	@node scripts/release.js $@
