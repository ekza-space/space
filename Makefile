ts-check:
	npx tsc --noEmit -p .

deploy:
	yarn build && scp -r ./dist/* legacy-host.invalid:/var/www/space/html