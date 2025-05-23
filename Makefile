ts-check:
	npx tsc --noEmit -p .

deploy:
	npm run build && scp -r ./dist/* legacy-host.invalid:/var/www/space/html