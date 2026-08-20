ts-check:
	npx tsc --noEmit -p .

build:
	yarn build

# space.ekza.io is hosted on Vercel and redeploys on every push to main.
# The old scp target pointed at a VDS host that no longer resolves.
deploy: ts-check build
	git push origin main
