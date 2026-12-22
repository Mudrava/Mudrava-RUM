const fs = require('node:fs');
const path = require('node:path');
const { minify } = require('terser');
const CleanCSS = require('clean-css');

const root = path.join(__dirname, '..');
const check = process.argv.includes('--check');
const assets = [
	{
		source: 'plugin/assets/js/mdvrm-collector.js',
		target: 'plugin/assets/js/mdvrm-collector.min.js',
		type: 'js',
	},
	{
		source: 'plugin/assets/admin/mdvrm-admin.js',
		target: 'plugin/assets/admin/mdvrm-admin.min.js',
		type: 'js',
	},
	{
		source: 'plugin/assets/admin/mdvrm-admin.css',
		target: 'plugin/assets/admin/mdvrm-admin.min.css',
		type: 'css',
	},
];

async function buildAsset(asset) {
	const sourcePath = path.join(root, asset.source);
	const targetPath = path.join(root, asset.target);
	const source = fs.readFileSync(sourcePath, 'utf8');
	let output;

	if (asset.type === 'js') {
		const result = await minify(source, {
			compress: true,
			mangle: true,
			format: { comments: false, ascii_only: true },
		});
		if (result.error) {
			throw result.error;
		}
		output = result.code + '\n';
	} else {
		const result = new CleanCSS({ level: 1 }).minify(source);
		if (result.errors.length) {
			throw new Error(result.errors.join('\n'));
		}
		output = result.styles + '\n';
	}

	const current = fs.existsSync(targetPath) ? fs.readFileSync(targetPath, 'utf8') : null;
	if (current === output) {
		return { asset, changed: false };
	}
	if (check) {
		return { asset, changed: true };
	}
	fs.writeFileSync(targetPath, output);
	return { asset, changed: true };
}

async function main() {
	const results = [];
	for (const asset of assets) {
		results.push(await buildAsset(asset));
	}
	const changed = results.filter((result) => result.changed);
	for (const result of changed) {
		console.log(`${check ? 'Out of date' : 'Built'} ${result.asset.target}`);
	}
	if (check && changed.length) {
		process.exitCode = 1;
		return;
	}
	console.log(check ? 'Assets are synchronized' : `Built ${changed.length} asset(s)`);
}

main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
