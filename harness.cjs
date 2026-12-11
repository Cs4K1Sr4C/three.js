// Scratchpad-only harness. Usage from a scenario script (CommonJS):
//
//   const { withPage } = require( '/tmp/claude-0/s/109114456749/scratchpad/harness/harness.cjs' );
//   await withPage( { codeRoot: 'baseline' /* or 'repo' */ }, async ( page ) => {
//       const result = await page.evaluate( async () => {
//           const THREE = await import( 'three' );             // import map -> /src/Three.js
//           const H = window.__H;                              // instrumentation (see instrument.js)
//           ...
//           return { ... };                                    // must be JSON-serialisable
//       } );
//   } );
//
// codeRoot 'baseline'  -> untouched a8286671 snapshot of src/ and examples/jsm/ (read-only reference)
// codeRoot 'repo'      -> the live checkout in /home/user/three.js (may contain patches)
// Everything that is not /src/ or /examples/jsm/ is always served from the live checkout (models, textures, ...).

const http = require( 'http' );
const fs = require( 'fs' );
const path = require( 'path' );
const { chromium } = require( 'playwright' );

const REPO = process.env.THREE_REPO || '/home/user/three.js';
const SCRATCH = '/tmp/claude-0/s/109114456749/scratchpad';
const BASELINE = path.join( SCRATCH, 'baseline' );

const MIME = {
	'.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript', '.css': 'text/css', '.json': 'application/json',
	'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.wasm': 'application/wasm',
	'.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.hdr': 'application/octet-stream',
	'.exr': 'application/octet-stream', '.ktx2': 'image/ktx2', '.basis': 'application/octet-stream', '.drc': 'application/octet-stream', '.txt': 'text/plain'
};

function resolveCodeRoot( codeRoot ) {

	if ( codeRoot === 'baseline' ) return BASELINE;
	if ( codeRoot === undefined || codeRoot === 'repo' ) return REPO;
	return codeRoot; // absolute path

}

function startServer( { codeRoot = 'repo', mounts = {} } = {} ) {

	const codeDir = resolveCodeRoot( codeRoot );

	const server = http.createServer( ( req, res ) => {

		const pathname = decodeURIComponent( req.url.split( '?' )[ 0 ] );
		const isCode = pathname.startsWith( '/src/' ) || pathname.startsWith( '/examples/jsm/' );
		let root = isCode ? codeDir : REPO;
		let file = path.join( root, pathname );

		// options.mounts: { '/__deps/': '/abs/dir/' } serves a directory below a URL prefix ( third party packages for the import map )
		for ( const prefix of Object.keys( mounts ) ) {

			if ( pathname.startsWith( prefix ) ) { root = mounts[ prefix ]; file = path.join( root, pathname.slice( prefix.length ) ); break; }

		}

		if ( ! file.startsWith( root ) || ! fs.existsSync( file ) || ! fs.statSync( file ).isFile() ) {

			res.writeHead( 404 ); res.end( 'not found' ); return;

		}

		res.writeHead( 200, { 'Content-Type': MIME[ path.extname( file ).toLowerCase() ] || 'application/octet-stream', 'Cache-Control': 'no-store' } );
		fs.createReadStream( file ).pipe( res );

	} );

	return new Promise( resolve => server.listen( 0, '127.0.0.1', () => resolve( { server, port: server.address().port, codeDir } ) ) );

}

const pageHtml = ( extra = {} ) => `<!DOCTYPE html><html><head><meta charset="utf-8"><title>harness</title>
<script type="importmap">${ JSON.stringify( { imports: { 'three': '/src/Three.js', 'three/webgpu': '/src/Three.WebGPU.js', 'three/tsl': '/src/Three.TSL.js', 'three/addons/': '/examples/jsm/', ...extra } } ) }</script></head><body></body></html>`;
const PAGE_HTML = pageHtml();

const CHROME_ARGS = [
	'--no-sandbox', '--js-flags=--expose-gc', '--enable-unsafe-webgpu', '--enable-features=Vulkan', '--disable-vulkan-surface',
	'--ignore-gpu-blocklist', '--disable-gpu-driver-bug-workarounds', '--enable-unsafe-swiftshader', '--hide-scrollbars'
];

async function withPage( options, fn ) {

	if ( typeof options === 'function' ) { fn = options; options = {}; }

	const { server, port, codeDir } = await startServer( options );
	const browser = await chromium.launch( { headless: true, executablePath: '/opt/pw-browsers/chromium', args: CHROME_ARGS } );

	try {

		const context = await browser.newContext( { viewport: { width: 640, height: 480 } } );
		if ( ! options.noInstrument ) await context.addInitScript( { path: path.join( __dirname, 'instrument.js' ) } ); // noInstrument: the page runs without the GPU object tracking (it pins undestroyed textures with a strong Map)
		await context.route( '**/__harness.html', route => route.fulfill( { contentType: 'text/html', body: options.html || ( options.imports ? pageHtml( options.imports ) : PAGE_HTML ) } ) );

		const page = await context.newPage();
		const consoleLog = [];
		page.on( 'console', m => { const t = m.type(); if ( t === 'error' || t === 'warning' || options.verbose ) consoleLog.push( `[${t}] ${m.text().split( '\n' )[ 0 ].slice( 0, 300 )}` ); } );
		page.on( 'pageerror', e => consoleLog.push( `[pageerror] ${String( e.message ).slice( 0, 300 )}` ) );
		page.consoleLog = consoleLog;
		page.codeDir = codeDir;

		await page.goto( `http://127.0.0.1:${port}/__harness.html` );

		return await fn( page, { port, codeDir, consoleLog } );

	} finally {

		await browser.close();
		server.close();

	}

}

module.exports = { withPage, startServer, REPO, BASELINE, SCRATCH, CHROME_ARGS };
